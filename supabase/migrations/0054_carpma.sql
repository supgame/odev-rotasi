-- 0054: 4. sınıf çarpma yarışı. Öğrenci başına tek deneme, 20 işlem, 5 dakika.
begin;
set local lock_timeout = '4s';

create table if not exists odev_private.multiplication_runs (
  student_id uuid primary key references public.students(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  started_at timestamptz not null,
  questions jsonb not null check (jsonb_array_length(questions) = 20),
  answers jsonb not null default '[]' check (jsonb_array_length(answers) <= 20),
  correct smallint not null default 0 check (correct between 0 and jsonb_array_length(answers)),
  seconds smallint check (seconds between 0 and 300),
  check ((seconds is not null) = (jsonb_array_length(answers) = 20))
);
alter table odev_private.multiplication_runs enable row level security;
revoke all on odev_private.multiplication_runs from public, anon, authenticated;

-- Yarım kalan deneme, öğrenci geri dönmese de tam 300. saniyede sıralamaya girer.
create or replace function odev_private.multiplication_ranks(p_class uuid, p_me uuid, p_now timestamptz)
returns jsonb language sql stable set search_path = pg_catalog as $$
  with results as (
    select s.id, s.display_name, r.correct, coalesce(r.seconds, 300) as seconds
    from odev_private.multiplication_runs r
    join public.students s on s.id = r.student_id and s.class_id = r.class_id and s.grade = 4
    where r.class_id = p_class and (r.seconds is not null or r.started_at + interval '300 seconds' <= p_now)
  ), ranked as (
    select *, rank() over (order by correct desc, seconds) as place from results
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'rank', place, 'name', display_name, 'mine', id is not distinct from p_me,
    'correct', correct, 'seconds', seconds, 'points', correct * 1000 + 300 - seconds
  ) order by place, display_name, id), '[]'::jsonb) from ranked;
$$;
revoke all on function odev_private.multiplication_ranks(uuid,uuid,timestamptz) from public, anon, authenticated;

-- Süresi yeni dolan bir turda, vaktinde gelip öğrenci kilidinde bekleyen
-- son kayıt tamamlanmadan eksik puan gösterme. Aktif tura kilit konmaz.
create or replace function odev_private.multiplication_settle(p_class uuid, p_now timestamptz)
returns void language plpgsql set search_path = pg_catalog as $$
begin
  perform s.id from public.students s join odev_private.multiplication_runs r
    on r.student_id = s.id and s.class_id = r.class_id
    where r.class_id = p_class and r.seconds is null and r.started_at + interval '300 seconds' <= p_now
    order by s.id for share of s;
end;
$$;
revoke all on function odev_private.multiplication_settle(uuid,timestamptz) from public, anon, authenticated;

-- Yeniden kurulumda bakım amacıyla kapatılmış erişimleri açma.
do $install$
declare
  student_rpc regprocedure := to_regprocedure('public.multiplication_race(text,text,jsonb)');
  teacher_rpc regprocedure := to_regprocedure('public.teacher_multiplication_ranks(text)');
  student_enabled boolean := student_rpc is null or has_function_privilege('anon',student_rpc,'execute');
  teacher_enabled boolean := teacher_rpc is null or has_function_privilege('authenticated',teacher_rpc,'execute');
begin
create or replace function public.multiplication_race(p_token text, p_action text, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  received_at timestamptz := clock_timestamp();
  me public.students;
  run odev_private.multiplication_runs;
  session_row public.student_sessions;
  ts timestamptz;
  elapsed numeric;
  state text := 'ready';
  remaining int := 300000;
begin
  if p_action = 'read' then
    select * into me from public.students where id = odev_private.session_student(p_token);
    if not found then raise exception 'OTURUM_YOK'; end if;
  else
    me := odev_private.lock_student(p_token);
  end if;
  if me.grade <> 4 then raise exception 'OYUN_YOK'; end if;
  if p_action is null or p_action not in ('read','start','save') then raise exception 'ISLEM_GECERSIZ'; end if;
  if jsonb_typeof(p_answers) is distinct from 'array' then raise exception 'CEVAP_GECERSIZ'; end if;
  if (p_action <> 'save' and p_answers <> '[]') or jsonb_array_length(p_answers) > 20 or exists (
    select from jsonb_array_elements(p_answers) a where jsonb_typeof(a) <> 'number' or a::text !~ '^[0-9]{1,4}$'
  ) then raise exception 'CEVAP_GECERSIZ'; end if;

  -- Yazmalar öğrenci kilidini alır. Oturum kilitten sonra da geçerli olmalı.
  -- Puan ve süre sınırında sunucuya giriş zamanı esas alınır.
  if p_action = 'read' then
    perform odev_private.multiplication_settle(me.class_id, received_at);
  end if;
  select * into run from odev_private.multiplication_runs where student_id = me.id;
  if run.class_id <> me.class_id then raise exception 'OYUN_YOK'; end if;
  select * into session_row from public.student_sessions where token = p_token and student_id = me.id for share;
  ts := clock_timestamp();
  if session_row.token is null or ts < session_row.created_at or ts >= session_row.expires_at then
    raise exception 'OTURUM_YOK';
  end if;

  if p_action = 'read' then
    if not exists (select from public.students s where s.id = me.id and s.grade = 4 and s.class_id = me.class_id)
      then raise exception 'OYUN_YOK'; end if;
    ts := received_at;
  end if;

  if run.student_id is null and p_action = 'start' then
    insert into odev_private.multiplication_runs(student_id, class_id, started_at, questions)
    select me.id, me.class_id, ts, jsonb_agg(q order by random())
    from jsonb_array_elements('[
      [89,10],[64,100],[12,25],[14,50],[37,10],[23,100],[24,25],[26,50],[56,10],[47,100],
      [36,25],[38,50],[72,10],[81,100],[48,25],[54,50],[94,10],[95,100],[76,25],[86,50]
    ]') q returning * into run;
  end if;

  if run.student_id is not null then
    elapsed := greatest(0, extract(epoch from ts - run.started_at));
    -- Eski veya çakışan sekme yalnız geçerli durumu alır. Kayıtlı yanıtlar değişmez.
    if p_action = 'save' and received_at >= run.started_at
      and received_at < run.started_at + interval '300 seconds' and jsonb_array_length(p_answers) > jsonb_array_length(run.answers)
      and not exists (select from jsonb_array_elements(run.answers) with ordinality x(a,n)
                      where a <> p_answers->(n::int - 1)) then
      update odev_private.multiplication_runs set
        answers = p_answers,
        correct = (select count(*) from jsonb_array_elements(run.questions) with ordinality x(q,n)
                   where p_answers->(n::int - 1) = to_jsonb((q->>0)::int * (q->>1)::int)),
        seconds = case when jsonb_array_length(p_answers) = 20 then ceil(extract(epoch from received_at - run.started_at))::int end
      where student_id = me.id returning * into run;
    end if;
    if run.seconds is not null or elapsed >= 300 then
      state := 'finished';
      remaining := 0;
    else
      state := 'playing';
      remaining := ceil((300 - elapsed) * 1000)::int;
    end if;
  end if;

  -- Kalan süre ve sunucu saati aynı ölçüme aittir.
  return (case when state = 'finished' then '{}'::jsonb
    else jsonb_build_object('serverMs',floor(extract(epoch from ts)*1000)::bigint) end) || jsonb_build_object(
    'state', state, 'remainingMs', remaining,
    'questions', case when state = 'playing' then run.questions else '[]'::jsonb end,
    'answers', case when state = 'playing' then run.answers else '[]'::jsonb end,
    'rows', odev_private.multiplication_ranks(me.class_id, me.id, ts)
  );
end;
$$;

create or replace function public.teacher_multiplication_ranks(p_class_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  my_class uuid;
  ts timestamptz := clock_timestamp();
begin
  select id into my_class from public.classes where code = p_class_code and teacher_id = auth.uid() for share;
  if not found then raise exception 'YETKISIZ'; end if;
  perform odev_private.multiplication_settle(my_class, ts);
  return odev_private.multiplication_ranks(my_class, null, ts);
end;
$$;

revoke all on function public.multiplication_race(text,text,jsonb), public.teacher_multiplication_ranks(text)
  from public, anon, authenticated;
if student_enabled and has_function_privilege('anon','public.student_home(text)','execute') then
  grant execute on function public.multiplication_race(text,text,jsonb) to anon;
end if;
if teacher_enabled and has_function_privilege('authenticated','public.teacher_student_preview(uuid,uuid)','execute') then
  grant execute on function public.teacher_multiplication_ranks(text) to authenticated;
end if;
end;
$install$;
notify pgrst, 'reload schema';
commit;
