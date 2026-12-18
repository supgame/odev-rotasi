-- 0042: Etkileşimli defter (aralik18-v1). Eski soru setleri aynen geçerli kalır;
-- en az bir 'open' soru içeren set yalnız defter kurallarıyla doğrulanır.
begin;

create or replace function odev_private.valid_questions(p_questions jsonb)
returns boolean language plpgsql immutable set search_path = pg_catalog
as $$
declare q jsonb; option_value jsonb; seen_ids text[] := array[]::text[]; question_id text; pos bigint;
begin
  -- Eski kurallar 'open' türünü hiç kabul etmediğinden bu dal eski setlerin sonucunu değiştirmez.
  if jsonb_typeof(p_questions) = 'array' and exists (
    select from jsonb_array_elements(p_questions) e
    where jsonb_typeof(e) = 'object' and e->'type' = '"open"'
  ) then
    if jsonb_array_length(p_questions) not in (70, 77) then return false; end if;
    for q, pos in select value, ordinality from jsonb_array_elements(p_questions) with ordinality loop
      if jsonb_typeof(q) <> 'object'
         or jsonb_typeof(q->'id') is distinct from 'string' or length(btrim(q->>'id')) = 0
         or jsonb_typeof(q->'text') is distinct from 'string' or length(btrim(q->>'text')) = 0
         or (q ? 'explanation' and jsonb_typeof(q->'explanation') <> 'string')
         or jsonb_typeof(q->'options') is distinct from 'array'
         or (q->>'id') = any(seen_ids)
      then return false; end if;
      seen_ids := array_append(seen_ids, q->>'id');
      if pos = 1 then
        if jsonb_typeof(q->'defterHtml') is distinct from 'string'
           or length(q->>'defterHtml') not between 70000 and 400000
           or q->'defterSurum' is distinct from '"aralik18-v1"'::jsonb
        then return false; end if;
      elsif q ?| array['defterHtml', 'defterSurum'] then return false;
      end if;
      if q->'type' = '"open"' then
        if q->'options' <> '[]'::jsonb or q ? 'answer' then return false; end if;
      elsif q->'type' = '"mc"' then
        if jsonb_array_length(q->'options') < 2 or jsonb_typeof(q->'answer') is distinct from 'number'
           or (q->>'answer') !~ '^(0|[1-9][0-9]*)$'
           or (q->>'answer')::numeric >= jsonb_array_length(q->'options')
        then return false; end if;
        for option_value in select value from jsonb_array_elements(q->'options') loop
          if jsonb_typeof(option_value) <> 'string' or length(btrim(option_value #>> '{}')) = 0 then return false; end if;
        end loop;
      else return false;
      end if;
    end loop;
    return true;
  end if;

  -- Aşağısı 0001'deki gövdenin aynısıdır.
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then return false; end if;
  if jsonb_array_length(p_questions) = 0 then return false; end if;
  for q in select value from jsonb_array_elements(p_questions) loop
    if jsonb_typeof(q) <> 'object'
       or not (q ?& array['id','type','text','options','answer'])
       or jsonb_typeof(q->'id') <> 'string' or length(btrim(q->>'id')) = 0
       or jsonb_typeof(q->'type') <> 'string' or q->>'type' not in ('mc','tf')
       or jsonb_typeof(q->'text') <> 'string' or length(btrim(q->>'text')) = 0
       or (q ? 'explanation' and jsonb_typeof(q->'explanation') <> 'string')
       or jsonb_typeof(q->'options') <> 'array'
       or jsonb_typeof(q->'answer') <> 'number'
    then return false; end if;
    question_id := q->>'id';
    if question_id = any(seen_ids) then return false; end if;
    seen_ids := array_append(seen_ids, question_id);
    if jsonb_array_length(q->'options') < 2 then return false; end if;
    for option_value in select value from jsonb_array_elements(q->'options') loop
      if jsonb_typeof(option_value) <> 'string' or length(btrim(option_value #>> '{}')) = 0 then return false; end if;
    end loop;
    if q->>'type' = 'tf' and q->'options' <> '["Doğru","Yanlış"]'::jsonb then return false; end if;
    if (q->>'answer') !~ '^(0|[1-9][0-9]*)$' then return false; end if;
    if (q->>'answer')::numeric >= jsonb_array_length(q->'options') then return false; end if;
  end loop;
  return true;
end;
$$;

-- Tabloda yalnız geçerli setler bulunur; 'open' soru varsa set defter kurallarından geçmiştir.
create function public.read_workbook(p_token text, p_assignment_id uuid)
returns text language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_student_id uuid := odev_private.session_student(p_token);
  v_set public.assignments;
begin
  select a.* into v_set from public.assignments a
  join public.students s on s.class_id = a.class_id and s.grade = a.grade
  where a.id = p_assignment_id and s.id = v_student_id;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  if v_set.questions->0->'defterSurum' is distinct from '"aralik18-v1"'::jsonb
     or not exists (select from jsonb_array_elements(v_set.questions) q where q->'type' = '"open"') then
    raise exception 'DEFTER_YOK';
  end if;
  return v_set.questions->0->>'defterHtml';
end;
$$;

create function public.submit_workbook(p_token text, p_assignment_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_set public.assignments;
  v_submission public.submissions;
  v_answers jsonb;
  v_correct integer;
  v_items jsonb;
begin
  v_student := odev_private.lock_student(p_token);
  select * into v_set from public.assignments where id = p_assignment_id
    and class_id = v_student.class_id and grade = v_student.grade for share;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  if v_set.questions->0->'defterSurum' is distinct from '"aralik18-v1"'::jsonb
     or not exists (select from jsonb_array_elements(v_set.questions) q where q->'type' = '"open"') then
    raise exception 'DEFTER_YOK';
  end if;
  if exists (select from public.submissions where student_id = v_student.id
             and assignment_id = v_set.id) then raise exception 'ZATEN_GONDERILDI'; end if;
  if jsonb_typeof(p_answers) is distinct from 'object' then raise exception 'CEVAP_GECERSIZ'; end if;

  -- Her soru tam bir kez: şık 0-based tam sayı, açık uç kırpılmış 1..1200 harf/rakam içeren metin.
  select jsonb_object_agg(q->>'id', case when q->'type' = '"mc"'
      then to_jsonb((p_answers->>(q->>'id'))::numeric::integer)
      else to_jsonb(regexp_replace(p_answers->>(q->>'id'), '^[[:space:]]+|[[:space:]]+$', '', 'g')) end)
    into v_answers
  from jsonb_array_elements(v_set.questions) q
  where case when q->'type' = '"mc"' then exists (
      select from generate_series(0, jsonb_array_length(q->'options') - 1) idx
      where p_answers->(q->>'id') = to_jsonb(idx))
    else jsonb_typeof(p_answers->(q->>'id')) = 'string'
      and length(regexp_replace(p_answers->>(q->>'id'), '^[[:space:]]+|[[:space:]]+$', '', 'g')) between 1 and 1200
      and p_answers->>(q->>'id') ~ '[0-9A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]' end;
  if v_answers is null or (select count(*) from jsonb_object_keys(p_answers)) <> jsonb_array_length(v_set.questions)
     or (select count(*) from jsonb_object_keys(v_answers)) <> jsonb_array_length(v_set.questions) then
    raise exception 'CEVAP_GECERSIZ';
  end if;

  -- Yalnız şıklı sorular puanlanır; açık uçlar yanlış sayılmaz, istemci ayrıca sayar.
  select count(*) filter (where ok), coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', id, 'given', given, 'answer', answer, 'ok', ok, 'explanation', explanation
  )) order by pos), '[]'::jsonb) into v_correct, v_items
  from (
    select q->>'id' as id, v_answers->(q->>'id') as given, q->'answer' as answer,
      nullif(q->>'explanation', '') as explanation, v_answers->(q->>'id') = q->'answer' as ok, pos
    from jsonb_array_elements(v_set.questions) with ordinality as questions(q, pos)
    where q->'type' = '"mc"'
  ) graded;
  insert into public.submissions(assignment_id, student_id, answers, correct, total, stars_earned, source, result_items)
    values (v_set.id, v_student.id, v_answers, v_correct, jsonb_array_length(v_set.questions), 10 + v_correct, 'online', v_items)
    on conflict (assignment_id, student_id) do nothing returning * into v_submission;
  if not found then raise exception 'ZATEN_GONDERILDI'; end if;
  return odev_private.result(v_submission);
end;
$$;

revoke all on function public.read_workbook(text, uuid), public.submit_workbook(text, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.read_workbook(text, uuid), public.submit_workbook(text, uuid, jsonb) to anon;

notify pgrst, 'reload schema';

commit;
