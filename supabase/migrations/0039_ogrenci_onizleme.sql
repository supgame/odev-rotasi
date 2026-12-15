-- 0039: Öğretmen aynı sınıftaki öğrencinin önizlemesini kendi oturumuyla okur.
begin;

create function public.teacher_student_preview(p_class_id uuid, p_student_id uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_student record;
  v_assignment public.assignments%rowtype;
  v_open_assignment jsonb;
  v_result jsonb;
  v_home jsonb;
  v_topics text[];
  v_practice jsonb;
  v_tasks jsonb;
begin
  select s.display_name, s.animal, s.grade, s.equipped, s.gender, c.goal_target, c.goal_reward
    into v_student
  from public.students s
  join public.classes c on c.id = s.class_id
  where s.id = p_student_id and c.id = p_class_id and c.teacher_id = auth.uid();
  if not found then raise exception 'YETKISIZ'; end if;

  -- Sıralama ve zaman sınırı student_home ile aynı.
  select a.* into v_assignment from public.assignments a
  where a.class_id = p_class_id and a.grade = v_student.grade
    and transaction_timestamp() between a.opens_at and a.closes_at
  order by a.opens_at desc, a.created_at desc, a.id desc limit 1;
  if found then
    v_open_assignment := jsonb_build_object(
      'id', v_assignment.id, 'title', v_assignment.title, 'closes_at', v_assignment.closes_at,
      'questions', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.value->>'id', 'type', q.value->>'type',
        'text', q.value->>'text', 'options', q.value->'options'
      ) order by q.ordinality), '[]'::jsonb)
      from jsonb_array_elements(v_assignment.questions) with ordinality as q(value, ordinality))
    );
    select odev_private.result(s) into v_result from public.submissions s
    where s.assignment_id = v_assignment.id and s.student_id = p_student_id;
  end if;

  v_home := jsonb_build_object(
    'me', jsonb_build_object(
      'id', p_student_id, 'display_name', v_student.display_name,
      'animal', v_student.animal, 'grade', v_student.grade,
      'stars', odev_private.balance(p_student_id), 'equipped', v_student.equipped,
      'gender', v_student.gender
    ),
    'owned', odev_private.owned(p_student_id),
    'assignment', v_open_assignment,
    'my_result', v_result,
    'past', (select coalesce(jsonb_agg(jsonb_build_object(
      'title', a.title, 'correct', s.correct, 'total', s.total,
      'stars_earned', s.stars_earned, 'created_at', s.created_at
    ) order by s.created_at desc, s.id desc), '[]'::jsonb)
    from public.submissions s join public.assignments a on a.id = s.assignment_id
    -- Önizlemenin geçmişi de seçilen sınıfla sınırlıdır.
    where s.student_id = p_student_id and a.class_id = p_class_id and a.id is distinct from v_assignment.id),
    'classmates', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'display_name', s.display_name, 'animal', s.animal, 'equipped', s.equipped,
      'gender', s.gender
    ) order by s.display_name, s.id), '[]'::jsonb)
    from public.students s where s.class_id = p_class_id and s.id <> p_student_id),
    'goal', jsonb_build_object(
      'target', v_student.goal_target, 'reward', v_student.goal_reward,
      'current', coalesce((select sum(s.stars_earned)::bigint from public.submissions s
        join public.students st on st.id = s.student_id where st.class_id = p_class_id), 0)
      + coalesce((select sum(st.stars_bonus)::bigint from public.students st where st.class_id = p_class_id), 0)
    )
  );

  if v_assignment.id is null then
    -- Takvim kuralları student_home_with_schedule ile aynı.
    select a.* into v_assignment from public.assignments a
    where a.class_id = p_class_id and a.grade = v_student.grade
      and a.opens_at > transaction_timestamp() and isfinite(a.opens_at)
    order by a.opens_at, a.created_at desc, a.id desc limit 1;

    v_home := v_home || jsonb_build_object('next_opens_at', v_assignment.opens_at);
    v_topics := regexp_match(v_assignment.title,
      '^[A-Za-zÇĞİÖŞÜçğıöşü]+(?: [A-Za-zÇĞİÖŞÜçğıöşü]+)* ve [A-Za-zÇĞİÖŞÜçğıöşü]+(?: [A-Za-zÇĞİÖŞÜçğıöşü]+)* [0-9]{2}\.[0-9]{2}\.[0-9]{2}–[0-9]{2}\.[0-9]{2}\.[0-9]{2} ([^\s/](?:[^/\r\n]*[^\s/])?) / ([^\s/](?:[^/\r\n]*[^\s/])?)$');
    if v_topics is not null then v_home := v_home || jsonb_build_object('next_topics', v_topics); end if;
  end if;

  if v_assignment.id is not null then
    v_practice := jsonb_build_object(
      'id', v_assignment.id, 'grade', v_assignment.grade, 'title', v_assignment.title,
      'opens_at', v_assignment.opens_at, 'closes_at', v_assignment.closes_at,
      'questions', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', q.value->>'id', 'type', q.value->>'type', 'text', q.value->>'text',
        'options', q.value->'options', 'answer', q.value->'answer', 'explanation', q.value->>'explanation'
      )) order by q.ordinality), '[]'::jsonb)
      from jsonb_array_elements(v_assignment.questions) with ordinality as q(value, ordinality))
    );
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'title', t.title, 'instruction', t.instruction, 'kind', t.kind,
    'closes_at', t.closes_at, 'submitted_at', r.submitted_at
  ) order by (r.submitted_at is null) desc, t.created_at desc, t.id), '[]'::jsonb)
    into v_tasks
  from odev_private.individual_task_recipients r
  join odev_private.individual_tasks t on t.id = r.task_id
  where r.student_id = p_student_id and t.class_id = p_class_id and t.closes_at > statement_timestamp();

  return jsonb_build_object('home', v_home, 'tasks', v_tasks, 'practice', v_practice);
end;
$$;

revoke all on function public.teacher_student_preview(uuid, uuid) from public, anon, authenticated;
grant execute on function public.teacher_student_preview(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
