-- 0051: Karşılıklı iki yıldızlı Mangala. Önceki maç ve bakiyeleri koru.
begin;

-- Varsayılan 0, eski davetlerin ve devam eden maçların koşullarını değiştirmez.
-- Yeni davetler açıkça 2 yazar. Göç tekrarlanırsa mevcut maçlara dokunulmaz.
alter table odev_private.mangala_games
  add column if not exists stake integer not null default 0 check (stake in (0,2));

-- Bir kazanç ve bir kayıp tek INSERT ile yazılır. Geçici tahtanın silinmesi
-- ya da karşı oyuncunun ayrılması öğrencinin kendi hareketini silmez.
create table if not exists odev_private.mangala_transfers (
  game_id uuid not null,
  student_id uuid not null references public.students(id) on delete cascade,
  delta integer not null check (delta in (-2,2)),
  primary key (game_id, student_id),
  unique (game_id, delta)
);
create index if not exists mangala_transfers_student_idx on odev_private.mangala_transfers(student_id);
alter table odev_private.mangala_transfers enable row level security;
revoke all on table odev_private.mangala_transfers from public, anon, authenticated;

-- Önceki ücretleri, ödülleri ve biten maçları gerçek bakiyeye kat.
create or replace function odev_private.mangala_funds(p_student_id uuid)
returns bigint language sql stable security definer set search_path = pg_catalog as $$
  select coalesce((select sum(s.stars_earned) from public.submissions s where s.student_id = p_student_id), 0)
       + coalesce((select s.stars_bonus::bigint from public.students s where s.id = p_student_id), 0)
       + coalesce((select sum(r.earned) from odev_private.mangala_rewards r where r.student_id = p_student_id), 0)
       - coalesce((select sum(p.price_paid) from public.purchases p where p.student_id = p_student_id), 0)
       - coalesce((select sum(f.paid) from odev_private.mangala_fees f where f.student_id = p_student_id), 0)
       + coalesce((select sum(t.delta) from odev_private.mangala_transfers t where t.student_id = p_student_id), 0);
$$;

-- Yalnız süresi dolmamış, oynanan maçta yıldız ayır. Kaynak sonradan
-- azalırsa gerçek hesabı koru, harcanabilecek tutarı sıfırın altına düşürme.
create or replace function odev_private.mangala_balance_at(p_student_id uuid, p_at timestamptz)
returns bigint language sql stable security definer set search_path = pg_catalog as $$
  select greatest(0, odev_private.mangala_funds(p_student_id)
       - coalesce((select sum(m.stake) from odev_private.mangala_games m
                     where p_student_id in (m.host,m.guest) and m.status = 'playing' and m.expires_at > p_at), 0));
$$;

-- Mağaza, öğrenci kilidinde bekleyebilir. İşlem başlangıcı yerine kilitten
-- sonra bakiyenin okunduğu anı kullan.
create or replace function odev_private.balance(p_student_id uuid)
returns bigint language sql volatile security definer set search_path = pg_catalog as $$
  select odev_private.mangala_balance_at(p_student_id, clock_timestamp());
$$;

create or replace function public.student_social(
  p_token text, p_action text default 'state', p_target uuid default null,
  p_game uuid default null, p_pit integer default null, p_version integer default null
) returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  me uuid := odev_private.session_student(p_token);
  my_class uuid;
  peer uuid;
  g odev_private.mangala_games;
  step record;
  ts timestamptz;
  locked_students integer;
  result jsonb;
begin
  if p_action in ('state','state2') then
    null;
  elsif p_action in ('touch','touch2') then
    perform odev_private.lock_student(p_token);
    insert into odev_private.student_presence(student_id, last_seen) values (me, clock_timestamp())
      on conflict (student_id) do update set last_seen = excluded.last_seen;
  else
    -- Eski istemciler ücretsiz davet gösterir. Onların başlatmasına izin verme.
    if p_action in ('invite','accept') then raise exception 'GUNCELLE'; end if;
    select class_id into my_class from public.students where id = me;
    if p_action = 'invite2' then
      select id into peer from public.students where id = p_target and id <> me and class_id = my_class;
      if not found then raise exception 'ARKADAS_YOK'; end if;
    elsif p_action in ('cancel','cancel2','decline','decline2','accept2','resign','resign2','move','move2') then
      select case when host = me then guest else host end into peer
        from odev_private.mangala_games where id = p_game and me in (host,guest);
      if not found then raise exception 'OYUN_YOK'; end if;
    else
      raise exception 'ISLEM_GECERSIZ';
    end if;

    -- Davetler, maç işlemleri ve mağaza aynı öğrenci kilitlerini kullanır.
    -- İki öğrenciyi daima aynı sırada kilitle, sonra oturumu ve durumu yeniden oku.
    perform 1 from public.students where id in (me,peer) and class_id = my_class order by id for update;
    get diagnostics locked_students = row_count;
    ts := clock_timestamp();
    if not exists (select from public.student_sessions where token = p_token
      and student_id = me and expires_at > ts) then raise exception 'OTURUM_YOK'; end if;
    -- Beklerken iki öğrenciden herhangi biri sınıf değiştirmiş olabilir.
    if locked_students <> 2 then
      raise exception 'ARKADAS_YOK';
    end if;

    if p_action = 'invite2' then
      if exists (select from odev_private.mangala_games m where m.expires_at > ts
          and m.status in ('pending','playing') and (m.host in (me,peer) or m.guest in (me,peer))) then
        raise exception 'OYUN_MESGUL';
      end if;
      if exists (select from odev_private.mangala_games m where m.host = me and m.status = 'closed'
          and m.expires_at > ts and (m.guest = peer or m.expires_at > ts + interval '90 seconds')) then
        raise exception 'DAVET_BEKLE';
      end if;
      if odev_private.mangala_balance_at(me, ts) < 2 then raise exception 'YILDIZ_YETERSIZ'; end if;
      -- Zaman aşımı okuma sırasında da geçerlidir. Eski tahtalar ilk yeni davette temizlenir.
      delete from odev_private.mangala_games m where m.expires_at <= ts
        and (m.host in (me,peer) or m.guest in (me,peer));
      insert into odev_private.mangala_games(host, guest, turn, stake, expires_at)
        values (me, peer, me, 2, ts + interval '5 minutes');
    else
      select * into g from odev_private.mangala_games where id = p_game and expires_at > ts
        and me in (host,guest) and peer in (host,guest) for update;
      if not found then raise exception 'OYUN_YOK'; end if;
      if g.stake = 2 and p_action in ('cancel','decline','move','resign') then
        raise exception 'GUNCELLE';
      end if;
      if g.status = 'pending' and ((p_action in ('cancel','cancel2') and me = g.host)
         or (p_action in ('decline','decline2') and me = g.guest)) then
        g.status := 'closed';
      elsif g.status = 'pending' and p_action = 'accept2' and me = g.guest then
        if g.stake <> 2 then raise exception 'GUNCELLE'; end if;
        g.turn := case when random() < 0.5 then g.host else g.guest end;
        g.status := 'playing';
      elsif g.status = 'playing' and p_action in ('resign','resign2') then
        g.status := 'finished';
        g.reason := 'resign';
        g.winner := peer;
      elsif g.status = 'playing' and p_action in ('move','move2') then
        if p_version is distinct from g.version then raise exception 'OYUN_GUNCELLENDI'; end if;
        if g.turn <> me then raise exception 'SIRA_SENDE_DEGIL'; end if;
        select * into strict step from odev_private.mangala_move(g.board, g.host = me, p_pit);
        g.board := step.board;
        if step.done then
          g.status := 'finished';
          g.reason := 'complete';
          g.winner := case when g.board[7] > g.board[14] then g.host
                           when g.board[14] > g.board[7] then g.guest end;
        elsif not step.again then
          g.turn := peer;
        end if;
      else
        raise exception 'OYUN_YOK';
      end if;

      if g.stake = 2 and (p_action = 'accept2' or g.status = 'finished') then
        -- Öğretmen bir ödevi silince ona bağlı teslimler de silinir. Yalnız
        -- kabulde ve bitişte ilgili ödevleri silmeye karşı kilitle. Normal
        -- hamlelerde bu kilit alınmaz. Bonus ve alışveriş öğrenci kilidindedir.
        perform 1 from public.assignments a where a.id in (
          select s.assignment_id from public.submissions s where s.student_id in (me,peer)
        ) order by a.id for key share;
        -- Önceden başlayan bir silme işlemini beklediysek yeni görüntüden oku.
        ts := clock_timestamp();
        if g.expires_at <= ts then raise exception 'OYUN_YOK'; end if;
        if p_action = 'accept2' then
          if odev_private.mangala_balance_at(me, ts) < g.stake then raise exception 'YILDIZ_YETERSIZ'; end if;
          if odev_private.mangala_balance_at(peer, ts) < g.stake then raise exception 'OYUN_BASLAYAMADI'; end if;
        elsif (g.winner is distinct from me and odev_private.mangala_funds(me) < g.stake)
           or (g.winner is distinct from peer and odev_private.mangala_funds(peer) < g.stake) then
          -- Kaybedenin yıldızı geri alınmışsa borç yazma. Kazananın kendi geliri ödemeyi etkilemez.
          g.stake := 0;
        end if;
      end if;

      g.expires_at := ts + case g.status when 'closed' then interval '2 minutes'
        when 'finished' then interval '5 minutes' else interval '24 hours' end;
      -- Yalnız bu çağrıda biten, kazananı olan yıldızlı maçta aktarım yap.
      -- Durum ve iki hareket aynı işlemde kesinleşir. Tekrarda oyun artık playing değildir.
      if g.status = 'finished' and g.stake = 2 and g.winner is not null then
        insert into odev_private.mangala_transfers(game_id, student_id, delta)
          values (g.id, g.winner, g.stake),
                 (g.id, case when g.winner = g.host then g.guest else g.host end, -g.stake);
      end if;
      update odev_private.mangala_games set status = g.status, board = g.board, turn = g.turn, stake = g.stake,
        version = g.version + 1, winner = g.winner, reason = g.reason, expires_at = g.expires_at
        where id = g.id;
    end if;
  end if;

  -- Maç görünürlüğü, yıldızlar ve oturum için aynı anı ve veri görüntüsünü kullan.
  with instant as materialized (select clock_timestamp() as at_time)
  select jsonb_build_object(
    'seen', coalesce((select jsonb_object_agg(s.id, case
        when p.last_seen >= i.at_time - interval '5 minutes' then 'recent'
        when (p.last_seen at time zone 'Europe/Istanbul')::date = (i.at_time at time zone 'Europe/Istanbul')::date then 'today'
        when (p.last_seen at time zone 'Europe/Istanbul')::date = (i.at_time at time zone 'Europe/Istanbul')::date - 1 then 'yesterday'
        else 'older' end)
      from public.students s join odev_private.student_presence p on p.student_id = s.id
      where s.class_id = viewer.class_id and s.id <> me), '{}'::jsonb),
    'stars', odev_private.mangala_balance_at(me, i.at_time),
    -- Yalnız ilgili öğrencinin süresi dolan tahtası. Gizli sekme eski bir sonucu kaçırmış olabilir.
    'expired_game', (select m.id from odev_private.mangala_games m
      where p_action = 'state2' and me in (m.host,m.guest) and m.stake = 2
        and m.status = 'playing' and m.expires_at <= i.at_time
      order by m.expires_at desc limit 1),
    'game', (select jsonb_build_object('id', m.id, 'host', m.host, 'guest', m.guest,
        'status', m.status, 'board', m.board, 'turn', m.turn, 'version', m.version,
        'winner', m.winner, 'reason', m.reason, 'expires_at', m.expires_at,
        'stake', m.stake)
      from odev_private.mangala_games m where me in (m.host,m.guest)
        and m.status <> 'closed' and m.expires_at > i.at_time
        and (m.stake = 0 or p_action in ('state2','touch2','invite2','accept2','cancel2','decline2','move2','resign2'))
      order by (m.status = 'finished'), m.expires_at desc limit 1)
  ) into result from public.student_sessions ss
    join public.students viewer on viewer.id = ss.student_id
    cross join instant i
    where ss.token = p_token and ss.student_id = me and ss.expires_at > i.at_time;
  if not found then raise exception 'OTURUM_YOK'; end if;
  return result;
end;
$$;

revoke all on function odev_private.balance(uuid), odev_private.mangala_funds(uuid),
  odev_private.mangala_balance_at(uuid,timestamptz)
  from public, anon, authenticated;

-- CREATE OR REPLACE mevcut anon iznini korur. Bakımda kapatılmış RPC'yi açma.
revoke all on function public.student_social(text,text,uuid,uuid,integer,integer) from public, authenticated;
do $$
begin
  if not has_function_privilege('anon','public.student_home(text)','execute') then
    revoke all on function public.student_social(text,text,uuid,uuid,integer,integer) from anon;
  end if;
end;
$$;
notify pgrst, 'reload schema';
commit;
