-- Boş test veritabanında 0027 sonrasında çalıştır. 0046 öncesinde öğrenci şifresi boştur ve ilk giriş '4826'yı
-- belirler; 0046 ve sonrasında şifreyi sistem verir, test o şifreyle girer.
begin;
do $$
declare
  v_teacher uuid := gen_random_uuid();
  v_other_teacher uuid := gen_random_uuid();
  v_class uuid := gen_random_uuid();
  v_other_class uuid := gen_random_uuid();
  v_student uuid := gen_random_uuid();
  v_second_student uuid := gen_random_uuid();
  v_unassigned_student uuid := gen_random_uuid();
  v_foreign_student uuid := gen_random_uuid();
  v_student_token text;
  v_second_token text;
  v_unassigned_token text;
  v_foreign_token text;
  v_pin_1 text;
  v_pin_2 text;
  v_pin_3 text;
  v_pin_4 text;
  v_photo_task uuid;
  v_audio_task uuid;
  v_tasks jsonb;
  v_bad record;
  v_photo text := 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAACAAIBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAABv/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8APv/Z';
  v_audio text := 'data:audio/webm;codecs=opus;base64,AA==';
begin
  insert into auth.users (id) values (v_teacher), (v_other_teacher);
  insert into public.classes (id, name, code, teacher_id)
  values (v_class, 'Deneme', v_class::text, v_teacher),
         (v_other_class, 'Başka sınıf', v_other_class::text, v_other_teacher);
  insert into public.students (id, class_id, display_name, animal, grade)
  values (v_student, v_class, 'Deneme 1', 'A', 3),
         (v_second_student, v_class, 'Deneme 2', 'A', 4),
         (v_unassigned_student, v_class, 'Deneme 3', 'A', 3),
         (v_foreign_student, v_other_class, 'Deneme 4', 'A', 3);
  -- Yetki rolüne geçmeden önce her öğrencinin geçerli şifresi okunur.
  select coalesce(max(pin) filter (where id = v_student), '4826'), coalesce(max(pin) filter (where id = v_second_student), '4826'),
    coalesce(max(pin) filter (where id = v_unassigned_student), '4826'), coalesce(max(pin) filter (where id = v_foreign_student), '4826')
  into v_pin_1, v_pin_2, v_pin_3, v_pin_4 from public.students where id in (v_student, v_second_student, v_unassigned_student, v_foreign_student);

  if has_schema_privilege('anon', 'odev_private', 'USAGE')
     or has_table_privilege('anon', 'odev_private.individual_task_media', 'SELECT')
     or has_table_privilege('authenticated', 'odev_private.individual_task_media', 'SELECT')
     or has_function_privilege('anon', 'public.teacher_create_task(uuid,uuid[],text,text,text,timestamptz)', 'EXECUTE')
     or has_function_privilege('anon', 'public.teacher_tasks(uuid)', 'EXECUTE')
     or has_function_privilege('anon', 'public.teacher_task_media(uuid,uuid)', 'EXECUTE')
     or has_function_privilege('anon', 'public.teacher_delete_task(uuid)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.student_tasks(text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.submit_task(text,uuid,text)', 'EXECUTE')
  then
    raise exception 'Bireysel ödev yetkileri açık';
  end if;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_teacher::text, true);
  for v_bad in select * from (values
    (v_class, array[v_student, v_foreign_student], 'Harfler', 'Yaz.', 'photo', now() + interval '1 day', 'GOREV_GECERSIZ'),
    (v_class, array[v_student, v_student], 'Harfler', 'Yaz.', 'photo', now() + interval '1 day', 'GOREV_GECERSIZ'),
    (v_class, array[]::uuid[], 'Harfler', 'Yaz.', 'photo', now() + interval '1 day', 'GOREV_GECERSIZ'),
    (v_class, array[v_student], repeat('A', 121), 'Yaz.', 'photo', now() + interval '1 day', 'GOREV_GECERSIZ'),
    (v_class, array[v_student], 'Harfler', E'  \t ', 'photo', now() + interval '1 day', 'GOREV_GECERSIZ'),
    (v_class, array[v_student], 'Harfler', 'Yaz.', null, now() + interval '1 day', 'GOREV_GECERSIZ'),
    (v_class, array[v_student], 'Harfler', 'Yaz.', 'photo', now() - interval '1 day', 'GOREV_GECERSIZ'),
    (v_other_class, array[v_foreign_student], 'Harfler', 'Yaz.', 'photo', now() + interval '1 day', 'YETKISIZ')
  ) as cases(class_id, students, title, instruction, kind, closes_at, expected) loop
    begin
      perform public.teacher_create_task(v_bad.class_id, v_bad.students, v_bad.title, v_bad.instruction, v_bad.kind, v_bad.closes_at);
      raise exception 'Geçersiz atama kabul edildi';
    exception when raise_exception then
      if sqlerrm <> v_bad.expected then raise; end if;
    end;
  end loop;
  if public.teacher_tasks(v_class) <> '[]'::jsonb then raise exception 'Geçersiz atama ödev bıraktı'; end if;

  perform public.teacher_create_task(v_class, array[v_student, v_second_student], ' Harfler ', 'A ve E yaz.', 'photo', now() + interval '1 day');
  if to_regprocedure('public.teacher_create_audio_task(uuid,uuid[],text,text,timestamptz,integer)') is null then
    perform public.teacher_create_task(v_class, array[v_student], 'Okuma', 'Aşağıdaki metni oku.', 'audio', now() + interval '1 day');
  else
    perform public.teacher_create_audio_task(v_class, array[v_student], 'Okuma', 'Aşağıdaki metni oku.', now() + interval '1 day', 1);
  end if;
  v_tasks := public.teacher_tasks(v_class);
  select (item->>'id')::uuid into strict v_photo_task from jsonb_array_elements(v_tasks) item where item->>'title' = 'Harfler'
    and jsonb_array_length(item->'recipients') = 2 and item->'recipients'->0->'submitted_at' = 'null'::jsonb;
  select (item->>'id')::uuid into strict v_audio_task from jsonb_array_elements(v_tasks) item where item->>'kind' = 'audio'
    and jsonb_array_length(item->'recipients') = 1;

  perform set_config('role', 'anon', true);
  v_student_token := public.student_login(v_class::text, v_student, v_pin_1)->>'token';
  v_second_token := public.student_login(v_class::text, v_second_student, v_pin_2)->>'token';
  v_unassigned_token := public.student_login(v_class::text, v_unassigned_student, v_pin_3)->>'token';
  v_foreign_token := public.student_login(v_other_class::text, v_foreign_student, v_pin_4)->>'token';
  v_tasks := public.student_tasks(v_student_token);
  if jsonb_array_length(v_tasks) <> 2 or v_tasks::text like '%recipients%'
     or jsonb_array_length(public.student_tasks(v_second_token)) <> 1
     or public.student_tasks(v_unassigned_token) <> '[]'::jsonb
     or public.student_tasks(v_foreign_token) <> '[]'::jsonb
  then
    raise exception 'Öğrencinin ödev listesi hatalı';
  end if;
  begin
    perform public.student_tasks('invalid');
    raise exception 'Geçersiz oturum ödev listesine erişti';
  exception when raise_exception then
    if sqlerrm <> 'OTURUM_YOK' then raise; end if;
  end;

  for v_bad in select * from (values
    (v_unassigned_token, v_photo_task, v_photo, 'SET_KAPALI'),
    (v_foreign_token, v_photo_task, v_photo, 'SET_KAPALI'),
    (v_second_token, v_audio_task, v_audio, 'SET_KAPALI'),
    (v_student_token, v_audio_task, v_photo, 'MEDYA_GECERSIZ'),
    (v_student_token, v_photo_task, v_audio, 'MEDYA_GECERSIZ'),
    (v_student_token, v_photo_task, 'data:image/jpeg;base64,AA==', 'MEDYA_GECERSIZ'),
    (v_student_token, v_photo_task, 'data:image/svg+xml;base64,AA==', 'MEDYA_GECERSIZ'),
    (v_student_token, v_audio_task, 'data:audio/webm;base64,A', 'MEDYA_GECERSIZ'),
    (v_student_token, v_audio_task, 'data:audio/webm;base64,' || repeat('A', 1398104), 'MEDYA_GECERSIZ')
  ) as cases(token, task_id, media, expected) loop
    begin
      perform public.submit_task(v_bad.token, v_bad.task_id, v_bad.media);
      raise exception 'Geçersiz teslim kabul edildi';
    exception when raise_exception then
      if sqlerrm <> v_bad.expected then raise; end if;
    end;
  end loop;
  if exists (select from jsonb_array_elements(public.student_tasks(v_student_token)) item where item->>'submitted_at' is not null)
  then
    raise exception 'Geçersiz teslim kaydı oluştu';
  end if;

  perform public.submit_task(v_student_token, v_photo_task, v_photo);
  perform public.submit_task(v_student_token, v_audio_task, v_audio);
  begin
    perform public.submit_task(v_student_token, v_photo_task, v_photo);
    raise exception 'Aynı öğrenci aynı ödevi tekrar teslim etti';
  exception when raise_exception then
    if sqlerrm <> 'ZATEN_GONDERILDI' then raise; end if;
  end;
  if public.student_tasks(v_second_token)->0->>'submitted_at' is not null then
    raise exception 'Bir öğrencinin teslimi başka öğrenciyi etkiledi';
  end if;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_other_teacher::text, true);
  if public.teacher_tasks(v_class) <> '[]'::jsonb then raise exception 'Başka sınıfın ödevleri göründü'; end if;
  begin
    perform public.teacher_task_media(v_photo_task, v_student);
    raise exception 'Başka sınıfın fotoğrafı açıldı';
  exception when raise_exception then
    if sqlerrm <> 'MEDYA_YOK' then raise; end if;
  end;
  begin
    perform public.teacher_delete_task(v_photo_task);
    raise exception 'Başka sınıfın ödevi silindi';
  exception when raise_exception then
    if sqlerrm <> 'YETKISIZ' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub', v_teacher::text, true);
  if public.teacher_task_media(v_photo_task, v_student) <> v_photo
     or public.teacher_task_media(v_audio_task, v_student) <> 'data:audio/webm;base64,AA=='
     or public.teacher_tasks(v_class)::text like '%base64%'
  then
    raise exception 'Öğretmene dönen teslim hatalı';
  end if;
  perform set_config('role', 'none', true);
  if not exists (
    select from odev_private.individual_task_media m
    join odev_private.individual_task_recipients r using (task_id, student_id)
    where m.task_id = v_photo_task and r.student_id = v_student
      and m.expires_at = r.submitted_at + interval '168 hours'
  ) then
    raise exception 'Medya saklama süresi yedi gün değil';
  end if;
  update odev_private.individual_task_media set expires_at = now() - interval '1 second' where task_id = v_photo_task;
  update odev_private.individual_tasks set closes_at = now() - interval '1 second' where id = v_photo_task;

  perform set_config('role', 'anon', true);
  if public.student_tasks(v_second_token) <> '[]'::jsonb then raise exception 'Kapalı ödev öğrenci listesinde'; end if;
  begin
    perform public.submit_task(v_second_token, v_photo_task, v_photo);
    raise exception 'Süresi dolan ödev teslim edildi';
  exception when raise_exception then
    if sqlerrm <> 'SET_KAPALI' then raise; end if;
  end;
  perform set_config('role', 'authenticated', true);
  begin
    perform public.teacher_task_media(v_photo_task, v_student);
    raise exception 'Süresi dolmuş fotoğraf açıldı';
  exception when raise_exception then
    if sqlerrm <> 'MEDYA_YOK' then raise; end if;
  end;

  perform set_config('role', 'none', true);
  select command into strict v_bad from cron.job
  where jobname = 'odev-rotasi-expired-task-media' and schedule = '* * * * *' and active;
  execute v_bad.command;
  if exists (select from odev_private.individual_task_media where task_id = v_photo_task)
     or not exists (select from odev_private.individual_task_recipients where task_id = v_photo_task and submitted_at is not null)
     or not exists (select from odev_private.individual_task_media where task_id = v_audio_task and student_id = v_student)
  then
    raise exception 'Medya temizliği teslim bilgisini korumadı';
  end if;

  perform set_config('role', 'authenticated', true);
  perform public.teacher_delete_task(v_audio_task);
  perform set_config('role', 'none', true);
  if exists (select from odev_private.individual_task_recipients where task_id = v_audio_task)
     or exists (select from odev_private.individual_task_media where task_id = v_audio_task)
  then
    raise exception 'Silinen ödevin teslimi kaldı';
  end if;
  raise notice 'PASS: bireysel atama, öğrenci ve öğretmen yetkileri, fotoğraf ve ses, süre, temizlik ve silme';
end;
$$;
rollback;
