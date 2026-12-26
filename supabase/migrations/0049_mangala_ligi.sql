-- 0049: Ücretsiz Mangala, İstanbul haftasına göre sınıf sıralaması ve galibiyet ödülü.
begin;

-- Öğrencinin yalnız son oynadığı haftanın en iyi hazine sayısı gerekir.
create table if not exists odev_private.mangala_scores (
  student_id uuid primary key references public.students(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  best integer not null check (best between 0 and 48)
);

-- Tahta silinse veya öğrenci sınıf değiştirse de ödül ve haftalık sınır korunur.
-- Bu nedenle game_id, geçici maç tablosuna yabancı anahtarla bağlı değildir.
create table if not exists odev_private.mangala_rewards (
  student_id uuid not null references public.students(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  game_id uuid not null unique,
  earned integer not null default 2 check (earned = 2),
  primary key (student_id, week_start)
);

alter table odev_private.mangala_scores enable row level security;
alter table odev_private.mangala_rewards enable row level security;
revoke all on table odev_private.mangala_scores, odev_private.mangala_rewards
  from public, anon, authenticated;

-- Eski ücretler bakiyede kalır. Yeni davet ve kabuller ücret kaydı oluşturmaz.
create or replace function odev_private.balance(p_student_id uuid)
returns bigint language sql stable security definer set search_path = pg_catalog as $$
  select coalesce((select sum(s.stars_earned) from public.submissions s where s.student_id = p_student_id), 0)
       + coalesce((select s.stars_bonus::bigint from public.students s where s.id = p_student_id), 0)
       + coalesce((select sum(r.earned) from odev_private.mangala_rewards r where r.student_id = p_student_id), 0)
       - coalesce((select sum(p.price_paid) from public.purchases p where p.student_id = p_student_id), 0)
       - coalesce((select sum(f.paid) from odev_private.mangala_fees f where f.student_id = p_student_id), 0);
$$;

-- Öğretmen öğrenciyi başka sınıfa taşıdığında önceki sınıfın oyununu ve etkinliğini taşıma.
create or replace function odev_private.clear_social_on_transfer()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  delete from odev_private.mangala_games where old.id in (host,guest);
  delete from odev_private.mangala_scores where student_id = old.id;
  delete from odev_private.student_presence where student_id = old.id;
  return new;
end;
$$;

-- Çevrimiçi, kâğıt ve defter teslimlerinde aynı koşul aranır.
create or replace function odev_private.mangala_homework(
  p_student uuid, p_class uuid, p_week date, p_at timestamptz
) returns boolean language sql stable set search_path = pg_catalog as $$
  select exists (
    select from public.submissions sub
    join public.assignments a on a.id = sub.assignment_id
    where sub.student_id = p_student and a.class_id = p_class
      and sub.created_at >= (p_week::timestamp at time zone 'Europe/Istanbul')
      and sub.created_at < p_at
  );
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
  today date;
  monday date;
  locked_students integer;
  result jsonb;
begin
  if p_action = 'state' then
    null;
  elsif p_action = 'touch' then
    perform odev_private.lock_student(p_token);
    insert into odev_private.student_presence(student_id, last_seen) values (me, clock_timestamp())
      on conflict (student_id) do update set last_seen = excluded.last_seen;
  else
    select class_id into my_class from public.students where id = me;
    if p_action = 'invite' then
      select id into peer from public.students where id = p_target and id <> me and class_id = my_class;
      if not found then raise exception 'ARKADAS_YOK'; end if;
    elsif p_action in ('cancel','decline','accept','resign','move') then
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

    if p_action = 'invite' then
      if exists (select from odev_private.mangala_games m where m.expires_at > ts
          and m.status in ('pending','playing') and (m.host in (me,peer) or m.guest in (me,peer))) then
        raise exception 'OYUN_MESGUL';
      end if;
      if exists (select from odev_private.mangala_games m where m.host = me and m.status = 'closed'
          and m.expires_at > ts and (m.guest = peer or m.expires_at > ts + interval '90 seconds')) then
        raise exception 'DAVET_BEKLE';
      end if;
      -- Zaman aşımı okuma sırasında da geçerlidir. Eski tahtalar ilk yeni davette temizlenir.
      delete from odev_private.mangala_games m where m.expires_at <= ts
        and (m.host in (me,peer) or m.guest in (me,peer));
      insert into odev_private.mangala_games(host, guest, turn, expires_at)
        values (me, peer, me, ts + interval '5 minutes');
    else
      select * into g from odev_private.mangala_games where id = p_game and expires_at > ts
        and me in (host,guest) and peer in (host,guest) for update;
      if not found then raise exception 'OYUN_YOK'; end if;
      if g.status = 'pending' and ((p_action = 'cancel' and me = g.host)
         or (p_action = 'decline' and me = g.guest)) then
        g.status := 'closed';
        g.expires_at := ts + interval '2 minutes';
      elsif g.status = 'pending' and p_action = 'accept' and me = g.guest then
        g.turn := case when random() < 0.5 then g.host else g.guest end;
        g.status := 'playing';
        g.expires_at := ts + interval '24 hours';
      elsif g.status = 'playing' and p_action = 'resign' then
        g.status := 'finished';
        g.reason := 'resign';
        g.winner := peer;
        g.expires_at := ts + interval '5 minutes';
      elsif g.status = 'playing' and p_action = 'move' then
        if p_version is distinct from g.version then raise exception 'OYUN_GUNCELLENDI'; end if;
        if g.turn <> me then raise exception 'SIRA_SENDE_DEGIL'; end if;
        select * into strict step from odev_private.mangala_move(g.board, g.host = me, p_pit);
        g.board := step.board;
        if step.done then
          g.status := 'finished';
          g.reason := 'complete';
          g.winner := case when g.board[7] > g.board[14] then g.host
                           when g.board[14] > g.board[7] then g.guest end;
          g.expires_at := ts + interval '5 minutes';

          -- Yalnız normal bitiş. Beraberlikte de iki skor kaydedilir.
          monday := date_trunc('week', ts at time zone 'Europe/Istanbul')::date;
          insert into odev_private.mangala_scores as prev (student_id, week_start, best)
            values (g.host, monday, g.board[7]), (g.guest, monday, g.board[14])
            on conflict (student_id) do update set
              week_start = excluded.week_start,
              best = case when prev.week_start = excluded.week_start
                          then greatest(prev.best, excluded.best) else excluded.best end;

          -- Son hamleyi kaybeden de yapabilir. Teslim, galibiyetten önce olmalı.
          if g.winner is not null
             and odev_private.mangala_homework(g.winner, my_class, monday, ts) then
            insert into odev_private.mangala_rewards(student_id, week_start, game_id)
              values (g.winner, monday, g.id)
              on conflict (student_id, week_start) do nothing;
          end if;
        else
          if not step.again then g.turn := peer; end if;
          g.expires_at := ts + interval '24 hours';
        end if;
      else
        raise exception 'OYUN_YOK';
      end if;
      update odev_private.mangala_games set status = g.status, board = g.board, turn = g.turn,
        version = g.version + 1, winner = g.winner, reason = g.reason, expires_at = g.expires_at
        where id = g.id;
    end if;
  end if;

  ts := clock_timestamp();
  today := (ts at time zone 'Europe/Istanbul')::date;
  monday := date_trunc('week', ts at time zone 'Europe/Istanbul')::date;
  -- Oturum, güncel sınıf ve sonuç tek anlık görüntüden okunur.
  -- Sınıfa yalnız kimlik ve skor görünür. Teslim ve ödül bilgisi kişiseldir.
  select jsonb_build_object(
    'seen', coalesce((select jsonb_object_agg(s.id, case
        when p.last_seen >= ts - interval '5 minutes' then 'recent'
        when (p.last_seen at time zone 'Europe/Istanbul')::date = today then 'today'
        when (p.last_seen at time zone 'Europe/Istanbul')::date = today - 1 then 'yesterday'
        else 'older' end)
      from public.students s join odev_private.student_presence p on p.student_id = s.id
      where s.class_id = viewer.class_id and s.id <> me), '{}'::jsonb),
    'stars', odev_private.balance(me),
    'league', jsonb_build_object(
      'week', to_char(monday, 'YYYY-MM-DD'),
      'reward', case
        when exists (select from odev_private.mangala_rewards r
                     where r.student_id = me and r.week_start = monday) then 'earned'
        when odev_private.mangala_homework(me, viewer.class_id, monday, ts) then 'ready'
        else 'homework' end,
      'scores', coalesce((select jsonb_agg(jsonb_build_object('id', sc.student_id, 'best', sc.best)
                                            order by sc.best desc, sc.student_id)
        from odev_private.mangala_scores sc join public.students s on s.id = sc.student_id
        where s.class_id = viewer.class_id and sc.week_start = monday), '[]'::jsonb)
    ),
    'game', (select jsonb_build_object('id', m.id, 'host', m.host, 'guest', m.guest,
        'status', m.status, 'board', m.board, 'turn', m.turn, 'version', m.version,
        'winner', m.winner, 'reason', m.reason, 'expires_at', m.expires_at,
        'rewarded', exists (select from odev_private.mangala_rewards r
                            where r.game_id = m.id and r.student_id = me))
      from odev_private.mangala_games m where me in (m.host,m.guest)
        and m.status <> 'closed' and m.expires_at > ts
      order by (m.status = 'finished'), m.expires_at desc limit 1)
  ) into result from public.student_sessions ss
    join public.students viewer on viewer.id = ss.student_id
    where ss.token = p_token and ss.student_id = me and ss.expires_at > ts;
  if not found then raise exception 'OTURUM_YOK'; end if;
  return result;
end;
$$;

revoke all on function odev_private.balance(uuid), odev_private.clear_social_on_transfer(),
  odev_private.mangala_homework(uuid,uuid,date,timestamptz) from public, anon, authenticated;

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
