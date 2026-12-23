-- 0048: Sınıf arkadaşları, yaklaşık etkinlik ve iki kişilik Türk Mangala.
begin;

-- Geçmiş hareket listesi tutma. Saati istemci belirleyemez veya okuyamaz.
create table if not exists odev_private.student_presence (
  student_id uuid primary key references public.students(id) on delete cascade,
  last_seen timestamptz not null
);

create table if not exists odev_private.mangala_games (
  id uuid primary key default gen_random_uuid(),
  host uuid not null references public.students(id) on delete cascade,
  guest uuid not null references public.students(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','playing','finished','closed')),
  board integer[] not null default '{4,4,4,4,4,4,0,4,4,4,4,4,4,0}',
  turn uuid not null,
  version integer not null default 0,
  winner uuid,
  reason text check (reason in ('resign','complete')),
  expires_at timestamptz not null,
  check (host <> guest and turn in (host,guest) and (winner is null or winner in (host,guest))),
  check (array_dims(board) = '[1:14]' and array_position(board,null) is null and 0 <= all(board))
);
create index if not exists mangala_host_idx on odev_private.mangala_games(host, expires_at);
create index if not exists mangala_guest_idx on odev_private.mangala_games(guest, expires_at);

-- Oyun veya rakip silinse de harcama korunur. Aynı maç için en fazla bir kesinti.
create table if not exists odev_private.mangala_fees (
  game_id uuid primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  paid integer not null check (paid = 2)
);
create index if not exists mangala_fees_student_idx on odev_private.mangala_fees(student_id);

alter table odev_private.student_presence enable row level security;
alter table odev_private.mangala_games enable row level security;
alter table odev_private.mangala_fees enable row level security;
revoke all on table odev_private.student_presence, odev_private.mangala_games,
  odev_private.mangala_fees from public, anon, authenticated;

create or replace function odev_private.balance(p_student_id uuid)
returns bigint language sql stable security definer set search_path = pg_catalog as $$
  select coalesce((select sum(s.stars_earned) from public.submissions s where s.student_id = p_student_id), 0)
       + coalesce((select s.stars_bonus::bigint from public.students s where s.id = p_student_id), 0)
       - coalesce((select sum(p.price_paid) from public.purchases p where p.student_id = p_student_id), 0)
       - coalesce((select sum(f.paid) from odev_private.mangala_fees f where f.student_id = p_student_id), 0);
$$;

-- Öğretmen öğrenciyi başka sınıfa taşıdığında önceki sınıfın oyununu ve etkinliğini taşıma.
create or replace function odev_private.clear_social_on_transfer()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  delete from odev_private.mangala_games where old.id in (host,guest);
  delete from odev_private.student_presence where student_id = old.id;
  return new;
end;
$$;
create or replace trigger students_clear_social after update of class_id on public.students
  for each row when (old.class_id is distinct from new.class_id)
  execute function odev_private.clear_social_on_transfer();

-- RPC kuyuları 0..13 olarak alır. PostgreSQL dizisinde karşılıklı kuyuların indis toplamı 14.
create or replace function odev_private.mangala_move(p_board integer[], p_host boolean, p_pit integer)
returns table(board integer[], again boolean, done boolean)
language plpgsql immutable set search_path = pg_catalog as $$
declare
  home integer := case when p_host then 7 else 14 end;
  pos integer;
  stones integer;
  left_host integer;
  left_guest integer;
begin
  if p_pit is null or p_pit not between home - 7 and home - 2 then
    raise exception 'HAMLE_GECERSIZ';
  end if;
  board := p_board;
  pos := p_pit + 1;
  stones := board[pos];
  if stones <= 0 then raise exception 'HAMLE_GECERSIZ'; end if;
  board[pos] := case when stones = 1 then 0 else 1 end;
  stones := stones - board[pos];
  while stones > 0 loop
    pos := pos % 14 + 1;
    if pos = 21 - home then continue; end if;
    board[pos] := board[pos] + 1;
    stones := stones - 1;
  end loop;

  again := pos = home;
  if not again then
    if pos between home - 6 and home - 1 then
      if board[pos] = 1 and board[14-pos] > 0 then
        board[home] := board[home] + 1 + board[14-pos];
        board[pos] := 0;
        board[14-pos] := 0;
      end if;
    elsif board[pos] % 2 = 0 then
      board[home] := board[home] + board[pos];
      board[pos] := 0;
    end if;
  end if;

  select sum(v) into left_host from unnest(board[1:6]) v;
  select sum(v) into left_guest from unnest(board[8:13]) v;
  done := left_host = 0 or left_guest = 0;
  if done then
    board[7] := board[7] + left_guest;
    board[14] := board[14] + left_host;
    board[1:6] := array_fill(0, array[6]);
    board[8:13] := array_fill(0, array[6]);
  end if;
  return next;
end;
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
  result jsonb;
begin
  select class_id into my_class from public.students where id = me;
  if p_action = 'state' then
    null;
  elsif p_action = 'touch' then
    perform odev_private.lock_student(p_token);
    insert into odev_private.student_presence(student_id, last_seen) values (me, clock_timestamp())
      on conflict (student_id) do update set last_seen = excluded.last_seen;
  else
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
    ts := clock_timestamp();
    if not exists (select from public.student_sessions where token = p_token
      and student_id = me and expires_at > ts) then raise exception 'OTURUM_YOK'; end if;
    if not exists (select from public.students where id = peer and class_id = my_class) then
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
      if odev_private.balance(me) < 2 then raise exception 'YETERSIZ_YILDIZ'; end if;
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
        if odev_private.balance(g.host) < 2 then raise exception 'YETERSIZ_YILDIZ'; end if;
        insert into odev_private.mangala_fees(game_id, student_id, paid) values (g.id,g.host,2);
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
  -- Tek anlık görüntü: kabul ile kesinti birlikte görünür. Yalnız iki katılımcı tahtayı görebilir.
  select jsonb_build_object(
    'seen', coalesce((select jsonb_object_agg(s.id, case
        when p.last_seen >= ts - interval '5 minutes' then 'recent'
        when (p.last_seen at time zone 'Europe/Istanbul')::date = today then 'today'
        when (p.last_seen at time zone 'Europe/Istanbul')::date = today - 1 then 'yesterday'
        else 'older' end)
      from public.students s join odev_private.student_presence p on p.student_id = s.id
      where s.class_id = my_class and s.id <> me), '{}'::jsonb),
    'stars', odev_private.balance(me),
    'game', (select jsonb_build_object('id', m.id, 'host', m.host, 'guest', m.guest,
        'status', m.status, 'board', m.board, 'turn', m.turn, 'version', m.version,
        'winner', m.winner, 'reason', m.reason, 'expires_at', m.expires_at)
      from odev_private.mangala_games m where me in (m.host,m.guest)
        and m.status <> 'closed' and m.expires_at > ts
      order by (m.status = 'finished'), m.expires_at desc limit 1)
  ) into result from public.student_sessions ss
    where ss.token = p_token and ss.student_id = me and ss.expires_at > ts;
  if not found then raise exception 'OTURUM_YOK'; end if;
  return result;
end;
$$;

revoke all on function odev_private.clear_social_on_transfer(),
  odev_private.mangala_move(integer[],boolean,integer),
  public.student_social(text,text,uuid,uuid,integer,integer) from public, anon, authenticated;
-- Bakımda öğrenci girişleri kapalıysa bu RPC de kapalı kalır.
do $$
begin
  if has_function_privilege('anon','public.student_home(text)','execute') then
    grant execute on function public.student_social(text,text,uuid,uuid,integer,integer) to anon;
  end if;
end;
$$;
notify pgrst, 'reload schema';
commit;
