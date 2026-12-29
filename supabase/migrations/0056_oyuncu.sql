-- 0056: Deneme profilleri yalnız sınıf sahibi öğretmenin oyuncu görünümündedir.
begin;
set local lock_timeout = '4s';

-- Öğrenci görünürlüğü kimlik üzerinden belirlenir. Satırlar ve eski kayıtlar korunur.
create or replace view odev_private.players as
  select s.* from public.students s where not exists (
    select from odev_private.test_profiles t where t.student_id = s.id);
create or replace view odev_private.player_games as
  select m.* from odev_private.mangala_games m where not exists (
    select from odev_private.test_profiles t where t.student_id in (m.host, m.guest));
revoke all on odev_private.players, odev_private.player_games from public, anon, authenticated;

-- Herkese açık ad seçiminde, öğretmen oturumu açık olsa bile yalnız öğrenciler bulunur.
create or replace function public.roster(p_class_code text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  c public.classes;
begin
  select * into c from public.classes where code=p_class_code;
  if not found then raise exception 'SINIF_YOK'; end if;
  return jsonb_build_object(
    'class',jsonb_build_object('name',c.name),
    'students',(select coalesce(jsonb_agg(jsonb_build_object(
      'id',s.id,'display_name',s.display_name,'animal',s.animal,'grade',s.grade,
      'equipped',s.equipped,'gender',s.gender,'has_pin',s.pin is not null
    ) order by s.display_name,s.id),'[]'::jsonb)
    from odev_private.players s where s.class_id=c.id)
  );
end;
$$;

-- Şifre kilidi ve hareket kaydı iki girişte de aynıdır. Öğrenci uç noktası
-- bilinen deneme kimliğini de tanımaz ve öğretmenin kilit sayacını etkilemez.
create or replace function odev_private.profile_login(p_class_code text, p_student_id uuid, p_pin text, p_test boolean)
returns jsonb language plpgsql security invoker set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_now timestamptz;
  v_count integer;
  v_first timestamptz;
  v_last timestamptz;
  v_error text;
  v_token text;
  v_hash text;
  v_valid boolean;
begin
  select s.* into v_student from public.students s
  join public.classes c on c.id = s.class_id
  where c.code = p_class_code and s.id = p_student_id
    and (not p_test or c.teacher_id = auth.uid())
    and p_test = exists (select from odev_private.test_profiles t where t.student_id = s.id)
    for update of s;
  if not found then
    if p_test then raise exception 'YETKISIZ'; end if;
    raise exception 'PIN_HATALI';
  end if;
  v_now := clock_timestamp();

  select count(*), min(at), max(at) into v_count, v_first, v_last
  from (select at from public.login_attempts where student_id = p_student_id
    order by at desc limit 5) recent;
  if v_count = 5 and v_last - v_first <= interval '10 minutes'
     and v_now < v_last + interval '10 minutes' then
    perform odev_private.record_activity(v_student, 'login_locked', null, v_now);
    -- PostgREST hata kodunu döndürür, satır ve deneme geri alınmaz.
    perform set_config('response.status', '429', true);
    return jsonb_build_object('code', 'KILITLI', 'message', 'KILITLI');
  end if;
  delete from public.login_attempts where student_id = p_student_id and at <= v_now - interval '10 minutes';

  select pin_hash into v_hash from odev_private.test_profiles where student_id = p_student_id;
  if p_test is distinct from (v_hash is not null) then raise exception 'PIN_HATALI'; end if;
  v_valid := case
    when v_hash is null then v_student.pin = p_pin
    when p_pin ~ '^[0-9]{4}$' then extensions.crypt(p_pin, v_hash) = v_hash
    else false end;
  if v_valid is not true then
    insert into public.login_attempts(student_id, at) values (p_student_id, v_now);
    select count(*) into v_count from public.login_attempts where student_id = p_student_id;
    v_error := case when v_count >= 5 then 'KILITLI' else 'PIN_HATALI' end;
    perform odev_private.record_activity(v_student, 'login_failed', v_error, v_now);
    perform set_config('response.status', case when v_count >= 5 then '429' else '403' end, true);
    return jsonb_build_object('code', v_error, 'message', v_error);
  end if;

  if v_hash is not null then
    perform odev_private.record_activity(v_student, 'login_ok', null, v_now);
    return jsonb_build_object('test_profile', jsonb_build_object(
      'me', jsonb_build_object('id', v_student.id, 'display_name', v_student.display_name,
        'grade', v_student.grade, 'animal', v_student.animal, 'gender', v_student.gender,
        'stars', odev_private.balance(p_student_id), 'equipped', v_student.equipped),
      'owned', odev_private.owned(p_student_id)
    ));
  end if;
  delete from public.student_sessions where student_id = p_student_id and expires_at <= v_now;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.student_sessions(token, student_id, expires_at)
    values (v_token, p_student_id, v_now + interval '60 days');
  perform odev_private.record_activity(v_student, 'login_ok', null, v_now);
  return jsonb_build_object('token', v_token);
end;
$$;

revoke all on function odev_private.profile_login(text,uuid,text,boolean) from public, anon, authenticated;

create or replace function public.student_login(p_class_code text, p_student_id uuid, p_pin text)
returns jsonb language sql security definer set search_path = pg_catalog as $$
  select odev_private.profile_login(p_class_code,p_student_id,p_pin,false);
$$;

-- 0053 sürüm seçimi korunur. Yalnız özel girişin çağırdığı kopya,
-- öğretmen ve sınıf doğrulamasını yine kendi içinde yapar.
do $copy$
declare
  body text := pg_get_functiondef('public.teacher_student_preview(uuid,uuid)'::regprocedure);
begin
  if strpos(body,'odev_private.preview_for_teacher(')=0 then
    if strpos(body,'FUNCTION public.teacher_student_preview(')=0 or strpos(body,'c.teacher_id = auth.uid()')=0
      then raise exception 'Önizleme sözleşmesi değişti'; end if;
    execute replace(body,'FUNCTION public.teacher_student_preview(','FUNCTION odev_private.preview_for_teacher(');
  end if;
end;
$copy$;
revoke all on function odev_private.preview_for_teacher(uuid,uuid) from public,anon,authenticated;
create or replace function public.teacher_student_preview(p_class_id uuid,p_student_id uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
begin
  if exists(select from odev_private.test_profiles t where t.student_id=p_student_id) then
    raise exception 'YETKISIZ';
  end if;
  return odev_private.preview_for_teacher(p_class_id,p_student_id);
end;
$$;

do $install$
declare
  list_rpc regprocedure := to_regprocedure('public.teacher_test_profiles(text)');
  login_rpc regprocedure := to_regprocedure('public.teacher_test_login(text,uuid,text)');
  enable_list boolean := list_rpc is null or has_function_privilege('authenticated',list_rpc,'execute');
  enable_login boolean := login_rpc is null or has_function_privilege('authenticated',login_rpc,'execute');
begin
create or replace function public.teacher_test_profiles(p_class_code text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  cid uuid;
begin
  select id into cid from public.classes where code=p_class_code and teacher_id=auth.uid();
  if not found then raise exception 'YETKISIZ'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',s.id,'display_name',s.display_name,'animal',s.animal,'grade',s.grade,
    'equipped',s.equipped,'gender',s.gender,'has_pin',true,'is_test',true
  ) order by s.grade,s.display_name,s.id),'[]'::jsonb)
  from public.students s join odev_private.test_profiles t on t.student_id=s.id
  where s.class_id=cid);
end;
$$;

create or replace function public.teacher_test_login(p_class_code text,p_student_id uuid,p_pin text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  result jsonb;
  cid uuid;
  snapshot jsonb;
  prizes jsonb;
  ts timestamptz := clock_timestamp();
begin
  select c.id into cid from public.classes c join public.students s on s.class_id=c.id
    join odev_private.test_profiles t on t.student_id=s.id
    where c.code=p_class_code and c.teacher_id=auth.uid() and t.student_id=p_student_id for share of c;
  if not found then raise exception 'YETKISIZ'; end if;
  result := odev_private.profile_login(p_class_code,p_student_id,p_pin,true);
  if not result ? 'test_profile' then return result; end if;
  snapshot := odev_private.preview_for_teacher(cid,p_student_id);
  -- Öğretmen kopyası da yalnız bu sınıfın sonuçlanmış ödüllerini görür.
  select jsonb_build_object(
    'closes_at',e.closes_at,'server_now',ts,'final',e.closes_at<=ts,
    'winners',case when e.closes_at>ts then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('rank',r.place,'stars',odev_private.ice_stars(r.place),
        'display_name',s.display_name,'mine',false) order by r.place,s.display_name,s.id)
      from odev_private.ice_ranks(e.assignment_id) r join odev_private.players s
        on s.id=r.student_id and s.class_id=e.class_id and s.grade=e.grade
      where r.place<=3),'[]'::jsonb) end)
    into prizes from odev_private.ice_events e
    where e.class_id=cid and e.grade=(snapshot#>>'{home,me,grade}')::int and e.enabled;
  return result || jsonb_build_object('snapshot',snapshot, 'prizes',prizes);
end;
$$;
revoke all on function public.teacher_test_profiles(text), public.teacher_test_login(text,uuid,text)
  from public, anon, authenticated;
if has_function_privilege('authenticated','public.teacher_student_preview(uuid,uuid)','execute') then
  if enable_list then grant execute on function public.teacher_test_profiles(text) to authenticated; end if;
  if enable_login then grant execute on function public.teacher_test_login(text,uuid,text) to authenticated; end if;
end if;
end;
$install$;

-- 0053'teki gibi kurulu sürümün soru, defter ve ödül kurallarını değiştirmeden
-- ilgili okumaların kaynağını değiştir. Beklenmedik bir tanımda tüm geçiş geri alınır.
do $filter$
declare
  spec record;
  definition text;
begin
  for spec in select * from (values
    ('public.student_home(text)', 'from public.students ', 'from odev_private.players '),
    ('public.student_home(text)', 'join public.students ', 'join odev_private.players '),
    -- Öğretmen denemeyi açabilsin. Arkadaşlar ve sınıf sandığı gerçek sınıfla eşleşsin.
    ('odev_private.preview_for_teacher(uuid,uuid)', 'from public.students s where', 'from odev_private.players s where'),
    ('odev_private.preview_for_teacher(uuid,uuid)', 'from public.students st where', 'from odev_private.players st where'),
    ('odev_private.preview_for_teacher(uuid,uuid)', 'join public.students st on', 'join odev_private.players st on'),
    ('public.student_activity(text,text,text,uuid,uuid)', 'from public.students s', 'from odev_private.players s'),
    ('public.student_social(text,text,uuid,uuid,integer,integer)', 'from public.students ', 'from odev_private.players '),
    ('public.student_social(text,text,uuid,uuid,integer,integer)', 'from odev_private.mangala_games ', 'from odev_private.player_games '),
    ('odev_private.mangala_balance_at(uuid,timestamptz)', 'from odev_private.mangala_games ', 'from odev_private.player_games '),
    ('public.save_review_round(text,uuid,jsonb)', 'join public.students s on', 'join odev_private.players s on'),
    ('public.save_star_round(text,uuid,jsonb)', 'join public.students s on', 'join odev_private.players s on'),
    ('odev_private.ice_refresh(uuid,boolean)', 'join public.students s on', 'join odev_private.players s on'),
    ('public.student_ice_prizes(text)', 'join public.students s on', 'join odev_private.players s on')
  ) x(signature, original, filtered)
  loop
    definition := pg_get_functiondef(spec.signature::regprocedure);
    if strpos(definition,spec.original)>0 then
      execute replace(definition,spec.original,spec.filtered);
    elsif strpos(definition,spec.filtered)=0 then
      raise exception 'Beklenmeyen işlev tanımı: %', spec.signature;
    end if;
  end loop;
end;
$filter$;

-- Puanların sırası hesaplanmadan önce denemeler atlanır. Silinen gerçek
-- hesapların daha önce kesinleşmiş sıralarıyla ilgili kurallar değişmez.
create or replace function odev_private.ice_ranks(p_assignment_id uuid)
returns table(student_id uuid, place bigint) language sql stable set search_path = pg_catalog as $$
  select i.student_id,rank() over (order by i.best_score desc)
  from odev_private.ice_entries i where i.assignment_id=p_assignment_id
    and not exists(select from odev_private.test_profiles t where t.student_id=i.student_id);
$$;
revoke all on function odev_private.ice_ranks(uuid) from public,anon,authenticated;
notify pgrst, 'reload schema';
commit;
