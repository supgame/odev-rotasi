-- Yalnız scripts/pg-adim-ses-test.sh tarafından kurulan geçici test veritabanı.
do $$
declare
  v_submit oid := 'public.submit_task_clips(text,uuid,text[])'::regprocedure;
  v_read oid := 'public.teacher_task_clips(uuid,uuid)'::regprocedure;
  v_multi uuid := t.id('multi');
  v_second_task uuid := coalesce(t.id('multi-second'), v_multi);
  v_photo uuid := t.id('legacy-photo');
  v_a uuid := t.id('A');
  v_b uuid := t.id('B');
  v_first text := 'data:audio/webm;codecs=opus;base64,AA==';
  v_second text := 'data:audio/ogg;codecs=opus;base64,AQ==';
  v_photo_url text := 'data:image/jpeg;base64,/9j/2Q==';
  v_max text := 'data:audio/mp4;base64,' || replace(encode(decode(repeat('ab', 1048576), 'hex'), 'base64'), E'\n', '');
  v_oversize text := 'data:audio/mp4;base64,' || replace(encode(decode(repeat('ab', 1048577), 'hex'), 'base64'), E'\n', '');
  v_full text[];
  v_case record;
  v_list text[];
  v_cron text;
begin
  assert (select count(*) = 2 from pg_proc where oid in (v_submit, v_read) and prosecdef
    and proconfig = array['search_path=pg_catalog']);
  assert has_function_privilege('anon', v_submit, 'execute') and not has_function_privilege('authenticated', v_submit, 'execute')
    and not has_function_privilege('disarida', v_submit, 'execute');
  assert has_function_privilege('authenticated', v_read, 'execute') and not has_function_privilege('anon', v_read, 'execute')
    and not has_function_privilege('disarida', v_read, 'execute');
  assert (select relrowsecurity from pg_class where oid = 'odev_private.individual_task_clips'::regclass);
  assert not has_table_privilege('anon', 'odev_private.individual_task_clips', 'select,insert,update,delete')
    and not has_table_privilege('authenticated', 'odev_private.individual_task_clips', 'select,insert,update,delete');
  assert not has_schema_privilege('anon', 'odev_private', 'usage') and not has_schema_privilege('authenticated', 'odev_private', 'create');

  perform set_config('role', 'anon', true);
  begin
    perform public.teacher_task_clips(t.id('legacy-audio'), v_a);
    raise exception 'Öğrenci medya okudu';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from odev_private.individual_task_clips;
    raise exception 'Öğrenci özel tabloyu okudu';
  exception when insufficient_privilege then null;
  end;

  for v_case in select * from (values
    ('wrong-token', v_multi, array[v_first, v_second], 'OTURUM_YOK'),
    ('expired', v_multi, array[v_first, v_second], 'OTURUM_YOK'),
    ('tok-X', v_multi, array[v_first, v_second], 'SET_KAPALI'),
    ('tok-Y', v_multi, array[v_first, v_second], 'SET_KAPALI'),
    ('tok-A', t.id('close'), array[v_first, v_second], 'SET_KAPALI'),
    ('tok-B', v_photo, array[v_first, v_second], 'MEDYA_GECERSIZ'),
    ('tok-B', v_photo, array[v_photo_url, v_second], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, null::text[], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[]::text[], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[v_first], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array_fill(v_first, array[17]), 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[[v_first, v_second],[v_first, v_second]], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array_fill(v_first, array[2], array[0]), 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[null, v_second], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[v_first, null], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[v_photo_url, v_second], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[v_first, v_second, v_photo_url], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array['data:audio/webm;base64,A', v_second], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[v_first, 'data:audio/webm;base64,A'], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[v_first, 'data:audio/webm;base64,'], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[v_first, 'data:audio/webm;base64,AA==?'], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[v_first, 'data:audio/webm;base64,AA== '], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[v_first, 'data:audio/webm;codecs="opus";base64,AA=='], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[v_first, 'data:audio/flac;base64,AA=='], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[v_oversize, v_second], 'MEDYA_GECERSIZ'),
    ('tok-A', v_multi, array[v_first, v_second, v_oversize], 'MEDYA_GECERSIZ')
  ) as cases(token, task_id, clips, expected) loop
    begin
      perform public.submit_task_clips(v_case.token, v_case.task_id, v_case.clips);
      raise exception 'Geçersiz teslim kabul edildi';
    exception when raise_exception then
      if sqlerrm <> v_case.expected then raise; end if;
    end;
  end loop;

  perform set_config('role', 'none', true);
  assert not exists (select from odev_private.individual_task_recipients where task_id in (v_multi, t.id('close')) and submitted_at is not null);
  assert not exists (select from odev_private.individual_task_recipients where task_id = v_photo and student_id = v_b and submitted_at is not null);
  assert not exists (select from odev_private.individual_task_media where task_id in (v_multi, t.id('close')) or (task_id = v_photo and student_id = v_b));
  assert not exists (select from odev_private.individual_task_clips), 'Bozuk kayıt kısmi teslim bıraktı';

  -- İlk ve son kayıt da dahil 1 MiB sınırı ile 16 kaydı doğrula.
  v_full := array[v_max, v_second, 'data:audio/aac;base64,Ag==', 'data:audio/wav;base64,Aw==',
    'data:audio/mpeg;base64,BA==', t.clip(5)] || array(select t.clip(n) from generate_series(6, 14) n order by n) || array[v_max];
  assert cardinality(v_full) = 16;
  perform set_config('role', 'anon', true);
  perform public.submit_task_clips('tok-A', v_multi, v_full);
  perform public.submit_task_clips('tok-B', v_second_task, array[v_first, v_second]);
  perform public.submit_task_clips('tok-A', t.id('delete'), array[v_first, v_second]);
  perform public.submit_task_clips('tok-B', t.id('student-delete'), array[v_first, v_second]);

  for v_case in select * from (values (v_multi), (t.id('legacy-audio'))) as cases(task_id) loop
    begin
      perform public.submit_task_clips('tok-A', v_case.task_id, array[v_first, v_second]);
      raise exception 'Tekrar teslim kabul edildi';
    exception when raise_exception then
      if sqlerrm <> 'ZATEN_GONDERILDI' then raise; end if;
    end;
  end loop;
  begin
    perform public.submit_task('tok-A', v_multi, v_first);
    raise exception 'Eski RPC ile tekrar teslim kabul edildi';
  exception when raise_exception then
    if sqlerrm <> 'ZATEN_GONDERILDI' then raise; end if;
  end;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
  begin
    perform public.submit_task_clips('tok-A', v_multi, array[v_first, v_second]);
    raise exception 'Öğretmen öğrenci RPC çağırdı';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from odev_private.individual_task_clips;
    raise exception 'Öğretmen özel tabloyu okudu';
  exception when insufficient_privilege then null;
  end;
  assert public.teacher_task_clips(t.id('legacy-audio'), v_a) = array[t.clip(1)];
  assert public.teacher_task_clips(v_photo, v_a) = array[v_photo_url];
  v_list := public.teacher_task_clips(v_multi, v_a);
  v_full[2] := 'data:audio/ogg;base64,AQ==';
  assert v_list = v_full, '16 sesin sırası veya içeriği hatalı';
  assert public.teacher_task_media(v_multi, v_a) = v_max;
  assert public.teacher_task_clips(v_second_task, v_b) = array[t.clip(0), 'data:audio/ogg;base64,AQ=='];
  assert public.teacher_tasks(t.id('C1'))::text not like '%base64%';
  begin
    perform public.teacher_task_clips(v_multi, t.id('X'));
    raise exception 'Atanmamış öğrencinin kaydı bulundu';
  exception when raise_exception then
    if sqlerrm <> 'MEDYA_YOK' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
  begin
    perform public.teacher_task_clips(v_multi, v_a);
    raise exception 'Başka sınıfın kayıtları okundu';
  exception when raise_exception then
    if sqlerrm <> 'MEDYA_YOK' then raise; end if;
  end;
  perform set_config('role', 'none', true);
  assert (select array_agg(clip_no::int order by clip_no) from odev_private.individual_task_clips where task_id = v_multi and student_id = v_a)
    = array(select generate_series(2, 16));
  assert (select m.expires_at = r.submitted_at + interval '168 hours'
    from odev_private.individual_task_media m join odev_private.individual_task_recipients r using (task_id, student_id)
    where m.task_id = v_multi and m.student_id = v_a);
  update odev_private.individual_task_media set expires_at = now() - interval '1 second' where task_id = v_multi and student_id = v_a;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
  begin
    perform public.teacher_task_clips(v_multi, v_a);
    raise exception 'Süresi dolmuş sesler okundu';
  exception when raise_exception then
    if sqlerrm <> 'MEDYA_YOK' then raise; end if;
  end;
  perform public.teacher_delete_task(t.id('delete'));

  perform set_config('role', 'none', true);
  select command into strict v_cron from cron.job where jobname = 'odev-rotasi-expired-task-media' and active and schedule = '* * * * *';
  execute v_cron;
  assert not exists (select from odev_private.individual_task_clips where task_id = v_multi and student_id = v_a);
  assert not exists (select from odev_private.individual_task_media where task_id = v_multi and student_id = v_a);
  assert exists (select from odev_private.individual_task_recipients where task_id = v_multi and student_id = v_a and submitted_at is not null);
  assert exists (select from odev_private.individual_task_clips where task_id = v_second_task and student_id = v_b);
  assert not exists (select from odev_private.individual_task_clips where task_id = t.id('delete'));
  delete from public.students where id = v_b;
  assert not exists (select from odev_private.individual_task_clips where student_id = v_b);
  assert not exists (select from odev_private.individual_task_media where student_id = v_b);
  raise notice 'PASS: eski ve çoklu sesler, 16 kayıt, 1 MiB, yetki, sıra, atomiklik, süre ve silme';
end $$;

-- Sayısı bilinen yeni görevlerde atama yetkisi ve eski görevlerin korunması.
do $$
declare
  v_create oid := 'public.teacher_create_audio_task(uuid,uuid[],text,text,timestamptz,integer)'::regprocedure;
  v_check oid := 'odev_private.check_task_clip_count()'::regprocedure;
  v_require oid := 'odev_private.require_task_clip_count()'::regprocedure;
  v_case record;
begin
  assert not exists (select from odev_private.individual_tasks where title like 'typed-%');
  assert has_function_privilege('authenticated', v_create, 'execute')
    and not has_function_privilege('anon', v_create, 'execute')
    and not has_function_privilege('disarida', v_create, 'execute');
  assert not has_function_privilege('anon', v_check, 'execute')
    and not has_function_privilege('authenticated', v_check, 'execute')
    and not has_function_privilege('disarida', v_check, 'execute');
  assert not has_function_privilege('anon', v_require, 'execute')
    and not has_function_privilege('authenticated', v_require, 'execute')
    and not has_function_privilege('disarida', v_require, 'execute');
  assert (select count(*) = 2 from pg_proc where oid in (v_create, v_check) and prosecdef
    and proconfig = array['search_path=pg_catalog']);
  assert (select tgdeferrable and tginitdeferred from pg_trigger
    where tgrelid = 'odev_private.individual_task_media'::regclass and tgname = 'individual_task_clip_count');

  perform set_config('role', 'anon', true);
  begin
    perform public.teacher_create_audio_task(t.id('C1'), array[t.id('A')], 'İş', 'Oku.', now() + interval '1 day', 2);
    raise exception 'Öğrenci görev oluşturdu';
  exception when insufficient_privilege then null;
  end;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
  -- 0027 istemcisi yeni sesli görev açamaz; fotoğrafı 0027 testi sınar.
  begin
    perform public.teacher_create_task(t.id('C1'), array[t.id('A')], 'typed-old', 'Oku.', 'audio', now() + interval '1 day');
    raise exception 'Eski öğretmen RPC sayısız yeni sesli görev açtı';
  exception when raise_exception then
    if sqlerrm <> 'GOREV_GECERSIZ' then raise; end if;
  end;
  for v_case in select * from (values
    (t.id('C2'), array[t.id('Y')], 'İş', 'Oku.', now() + interval '1 day', 2, 'YETKISIZ'),
    (t.id('C1'), array[t.id('A'), t.id('Y')], 'İş', 'Oku.', now() + interval '1 day', 2, 'GOREV_GECERSIZ'),
    (t.id('C1'), array[t.id('A'), t.id('A')], 'İş', 'Oku.', now() + interval '1 day', 2, 'GOREV_GECERSIZ'),
    (t.id('C1'), array[]::uuid[], 'İş', 'Oku.', now() + interval '1 day', 2, 'GOREV_GECERSIZ'),
    (t.id('C1'), array[t.id('A')], repeat('A', 121), 'Oku.', now() + interval '1 day', 2, 'GOREV_GECERSIZ'),
    (t.id('C1'), array[t.id('A')], 'İş', E' \t ', now() + interval '1 day', 2, 'GOREV_GECERSIZ'),
    (t.id('C1'), array[t.id('A')], 'İş', 'Oku.', now() - interval '1 day', 2, 'GOREV_GECERSIZ'),
    (t.id('C1'), array[t.id('A')], 'İş', 'Oku.', now() + interval '1 day', null::integer, 'GOREV_GECERSIZ'),
    (t.id('C1'), array[t.id('A')], 'İş', 'Oku.', now() + interval '1 day', 0, 'GOREV_GECERSIZ'),
    (t.id('C1'), array[t.id('A')], 'İş', 'Oku.', now() + interval '1 day', 17, 'GOREV_GECERSIZ')
  ) as cases(class_id, students, title, instruction, closes, clips, expected) loop
    begin
      perform public.teacher_create_audio_task(v_case.class_id, v_case.students, v_case.title, v_case.instruction, v_case.closes, v_case.clips);
      raise exception 'Geçersiz sesli görev kabul edildi';
    exception when raise_exception then
      if sqlerrm <> v_case.expected then raise; end if;
    end;
  end loop;
  perform set_config('role', 'none', true);
  assert not exists (select from odev_private.individual_tasks where title like 'typed-%');

  perform set_config('role', 'authenticated', true);
  perform public.teacher_create_audio_task(t.id('C1'), array[t.id('A')], ' typed-one ', ' Oku. ', now() + interval '1 day', 1);
  perform public.teacher_create_audio_task(t.id('C1'), array[t.id('A'), t.id('X')], 'typed-three', 'Oku.', now() + interval '1 day', 3);
  perform public.teacher_create_audio_task(t.id('C1'), array[t.id('A')], 'typed-race', 'Oku.', now() + interval '1 day', 2);
  perform public.teacher_create_audio_task(t.id('C1'), array[t.id('A')], 'typed-max', 'Oku.', now() + interval '1 day', 16);
  perform set_config('role', 'none', true);
  assert (select array_agg(expected_clips::int order by expected_clips) from odev_private.individual_tasks where title like 'typed-%') = array[1,2,3,16];
  assert (select count(*) = 4 from odev_private.individual_tasks where title like 'typed-%' and kind = 'audio' and instruction = 'Oku.');
end $$;
insert into t.ids select title, id from odev_private.individual_tasks where title like 'typed-%';
