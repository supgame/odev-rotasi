-- etkinlik_gecis.sql ile 0034 verisi hazırlandıktan ve 0035 uygulandıktan sonra çalıştır.
do $$
declare
  teacher_rpc regprocedure := 'public.teacher_activity(uuid,uuid,uuid,text,timestamptz,timestamptz,text)';
  student_rpc regprocedure := 'public.student_activity(text,text,text,uuid,uuid)';
  a uuid := '20000000-0000-0000-0000-000000000001';
  moved uuid := '20000000-0000-0000-0000-000000000007';
begin
  assert has_function_privilege('authenticated', teacher_rpc, 'execute');
  assert not has_function_privilege('anon', teacher_rpc, 'execute');
  assert not has_function_privilege('disarida', teacher_rpc, 'execute');
  assert has_function_privilege('anon', student_rpc, 'execute');
  assert not has_function_privilege('authenticated', student_rpc, 'execute');
  assert not has_function_privilege('disarida', student_rpc, 'execute');
  assert not has_schema_privilege('anon', 'odev_private', 'usage');
  assert not has_table_privilege('anon', 'odev_private.activity_events', 'select,insert,update,delete');
  assert not has_table_privilege('authenticated', 'odev_private.activity_events', 'select,insert,update,delete');
  assert to_regprocedure('public.teacher_review_message(uuid,boolean)') is null;
  assert to_regprocedure('public.teacher_pending_messages(uuid)') is null;
  assert (select status = 'approved' and delivered_at > created_at
    from odev_private.classmate_messages where id = '30000000-0000-0000-0000-000000000001');
  assert (select status = 'rejected' and delivered_at is null
    from odev_private.classmate_messages where id = '30000000-0000-0000-0000-000000000002');
  assert (select count(*) = 3 from odev_private.classmate_messages where status = 'pending' and delivered_at is null);
  assert (select count(*) = 5 from odev_private.activity_events where message_id is not null);
  assert (select count(*) = 1 from odev_private.activity_events where student_id = a and kind = 'login_failed');
  assert (select count(*) = 1 from odev_private.activity_events where student_id = a and kind = 'buy');
  assert (select detail = 'Sihirbaz silindiri' from odev_private.activity_events where student_id = a and kind = 'buy');
  assert not exists (select from odev_private.activity_events where student_id = moved and kind in ('login_failed', 'buy'));
  assert (select schedule = '17 * * * *' and active from cron.job where jobname = 'odev-rotasi-expired-messages');
  assert (select schedule = '* * * * *' and active from cron.job where jobname = 'odev-rotasi-expired-task-media');
  assert (select schedule = '23 * * * *' and active from cron.job where jobname = 'odev-rotasi-expired-activity');
end $$;

insert into public.assignments (id, class_id, grade, title, opens_at, closes_at, questions) values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 3, 'Saat okuma',
    now() - interval '2 hours', now() + interval '2 days',
    '[{"id":"q","type":"tf","text":"Soru","options":["Doğru","Yanlış"],"answer":0}]'),
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 3, 'Başka sınıfın başlığı',
    now() - interval '2 hours', now() + interval '2 days',
    '[{"id":"q","type":"tf","text":"Soru","options":["Doğru","Yanlış"],"answer":0}]');
do $$ begin
  if to_regprocedure('public.teacher_create_audio_task(uuid,uuid[],text,text,timestamptz,integer)') is null then
    insert into odev_private.individual_tasks (id, class_id, title, instruction, kind, closes_at)
    values ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
      'Okuma kaydı', 'Sesli oku.', 'audio', now() + interval '1 day');
  else
    insert into odev_private.individual_tasks (id, class_id, title, instruction, kind, closes_at, expected_clips)
    values ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
      'Okuma kaydı', 'Sesli oku.', 'audio', now() + interval '1 day', 1);
  end if;
end $$;
insert into odev_private.individual_task_recipients (task_id, student_id)
values ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001');

set role anon;
do $$
declare
  account uuid := '20000000-0000-0000-0000-000000000005';
begin
  for i in 1..4 loop
    assert public.student_login('ETKINLIK', account, '0000')->>'code' = 'PIN_HATALI';
    assert current_setting('response.status') = '403';
  end loop;
  assert public.student_login('ETKINLIK', account, '0000')->>'code' = 'KILITLI';
  assert current_setting('response.status') = '429';
end $$;
-- Yeni işlemde doğru PIN de kilide takılır; öncekiler geri alınmamıştır.
do $$ begin
  assert public.student_login('ETKINLIK', '20000000-0000-0000-0000-000000000005', '1276')->>'code' = 'KILITLI';
  assert current_setting('response.status') = '429';
end $$;
reset role;
do $$
declare account uuid := '20000000-0000-0000-0000-000000000005';
begin
  assert (select count(*) = 5 from public.login_attempts where student_id = account);
  assert (select count(*) = 5 from odev_private.activity_events where student_id = account and kind = 'login_failed');
  assert (select count(*) = 1 from odev_private.activity_events where student_id = account and kind = 'login_locked');
end $$;

set role anon;
do $$
declare
  a uuid := '20000000-0000-0000-0000-000000000001';
  b uuid := '20000000-0000-0000-0000-000000000002';
  c uuid := '20000000-0000-0000-0000-000000000003';
  d uuid := '20000000-0000-0000-0000-000000000004';
  assignment text := '40000000-0000-0000-0000-000000000001';
  task text := '50000000-0000-0000-0000-000000000001';
  atoken text := public.student_login('ETKINLIK', a, '3728')->>'token';
  btoken text := public.student_login('ETKINLIK', b, '8345')->>'token';
  dtoken text := public.student_login('BASKA', d, '6591')->>'token';
  ftoken text := public.student_login('ETKINLIK', '20000000-0000-0000-0000-000000000006', '9876')->>'token';
  raw text := E' \t\r\nMerhaba  arkadaşım\r\n\rDersler nasıl? 🙂\t' || repeat('ş', 1500) || E' \n';
  normal text := E'Merhaba  arkadaşım\n\nDersler nasıl? 🙂\t' || repeat('ş', 1500);
  client_id uuid := gen_random_uuid();
  event_id uuid := gen_random_uuid();
  msg jsonb;
  seen jsonb;
  bad record;
begin
  assert public.student_message_counts(btoken)->>a::text = '1';
  assert exists (select from jsonb_array_elements(public.student_messages(btoken, a)) e where e->>'text' = 'Eski bekleyen');
  assert not exists (select from jsonb_array_elements(public.student_messages(btoken, a)) e where e->>'text' = 'Eski reddedilen');

  for bad in select * from (values
    (c, 'kısa', 'ARKADAS_HAZIR_DEGIL'), (d, 'kısa', 'ARKADAS_YOK'), (a, 'kısa', 'ARKADAS_YOK'),
    (b, E' \t\r\n ', 'MESAJ_GECERSIZ'), (b, ('a' || chr(11) || 'b'), 'MESAJ_GECERSIZ'),
    (b, U&'a\0085b', 'MESAJ_GECERSIZ'), (b, repeat('🙂', 16385), 'MESAJ_BUYUK')
  ) x(peer, body, error) loop
    begin
      perform public.student_send_message(atoken, bad.peer, gen_random_uuid(), null, bad.body);
      raise exception 'Geçersiz mesaj kabul edildi (% bekleniyordu)', bad.error;
    exception when raise_exception then
      if sqlerrm <> bad.error then raise; end if;
    end;
  end loop;

  msg := public.student_send_message(atoken, b, client_id, null, raw);
  assert msg->>'text' = normal and msg->>'status' = 'sent';
  assert public.student_send_message(atoken, b, client_id, null, normal) = msg;
  begin
    perform public.student_send_message(atoken, b, client_id, null, 'Başka metin');
    raise exception 'Aynı istemci kimliğiyle farklı mesaj kabul edildi';
  exception when raise_exception then
    if sqlerrm <> 'MESAJ_GECERSIZ' then raise; end if;
  end;
  assert public.student_send_message(atoken, b, gen_random_uuid(), null, normal)->>'id' <> msg->>'id';
  assert public.student_send_message(atoken, b, gen_random_uuid(), null, repeat('🙂', 16384))->>'status' = 'sent';
  assert public.student_send_message(atoken, b, gen_random_uuid(), 'merhaba', null)->>'status' = 'sent';
  begin
    perform public.student_send_message(atoken, b, gen_random_uuid(), 'merhaba', null);
    raise exception 'Hazır not bekleme süresi uygulanmadı';
  exception when raise_exception then
    if sqlerrm <> 'MESAJ_TEKRAR' then raise; end if;
  end;
  perform public.student_send_message(atoken, b, gen_random_uuid(), null, 'Bir tane daha');
  begin
    perform public.student_send_message(atoken, b, gen_random_uuid(), null, 'Dakikadaki altıncı');
    raise exception 'Dakika sınırı uygulanmadı';
  exception when raise_exception then
    if sqlerrm <> 'MESAJ_HIZLI' then raise; end if;
  end;

  assert public.student_message_counts(btoken)->>a::text = '6';
  select e into strict seen from jsonb_array_elements(public.student_messages(btoken, a)) e where e->>'id' = msg->>'id';
  assert (seen->>'unread')::boolean and not (seen ? 'read_at');
  perform public.student_read_messages(atoken, b, array[(msg->>'id')::uuid]);
  assert public.student_message_counts(btoken)->>a::text = '6';
  perform public.student_read_messages(btoken, a, array[(msg->>'id')::uuid]);
  perform public.student_read_messages(btoken, a, array[(msg->>'id')::uuid]);
  assert public.student_message_counts(btoken)->>a::text = '5';
  assert public.student_send_message(btoken, a, gen_random_uuid(), null, 'B’den A’ya')->>'status' = 'sent';
  assert public.student_login('ETKINLIK', c, '6193') ? 'token';

  for bad in select * from (values
    (atoken, 'login_ok', null, null::uuid, 'ETKINLIK_GECERSIZ'),
    (atoken, 'submission', null, null, 'ETKINLIK_GECERSIZ'),
    (atoken, 'message_sent', 'sahte', b, 'ETKINLIK_GECERSIZ'),
    (atoken, 'home', '3728', null, 'ETKINLIK_GECERSIZ'),
    (atoken, 'home', null, b, 'ETKINLIK_GECERSIZ'),
    (atoken, 'conversation', null, d, 'ARKADAS_YOK'),
    (atoken, 'answer', '3728:PIN', null, 'ETKINLIK_GECERSIZ'),
    (atoken, 'homework_open', '40000000-0000-0000-0000-000000000002', null, 'ETKINLIK_GECERSIZ'),
    (btoken, 'task_open', task, null, 'ETKINLIK_GECERSIZ'),
    ('invalid', 'home', null, null, 'OTURUM_YOK')
  ) x(token, kind, detail, peer, error) loop
    begin
      perform public.student_activity(bad.token, bad.kind, bad.detail, bad.peer);
      raise exception 'Sahte etkinlik kabul edildi';
    exception when raise_exception then
      if sqlerrm <> bad.error then raise; end if;
    end;
  end loop;

  perform public.student_activity(atoken, 'conversation', null, b, event_id);
  perform public.student_activity(atoken, 'conversation', null, b, event_id);
  perform public.student_activity(atoken, 'profile', null, b, event_id);
  perform public.student_activity(btoken, 'profile', null, a, event_id);
  perform set_config('test.local_app_event', event_id::text, false);
  perform set_config('test.local_received_at', statement_timestamp()::text, false);
  perform public.student_activity(atoken, 'profile', null, c);
  perform public.student_activity(atoken, 'homework_open', assignment, null);
  perform public.student_activity(atoken, 'question', '1', null);
  perform public.student_activity(atoken, 'answer', '1 A', null);
  perform public.submit_assignment(atoken, assignment::uuid, '{"q":0}');
  perform public.student_activity(atoken, 'result', assignment, null);
  perform public.student_activity(atoken, 'task_open', task, null);
  perform public.student_activity(atoken, 'task_record', task, null);
  perform public.submit_task(atoken, task::uuid, 'data:audio/webm;codecs=opus;base64,AA==');
  perform public.student_activity(atoken, 'shop_tab', 'face', null);
  perform public.student_activity(atoken, 'shop_filter', 'unisex', null);
  perform public.student_activity(atoken, 'try_on', 'hat_frog', null);
  perform public.student_activity(atoken, 'try_on', 'missing_free_item', null);
  perform public.student_activity(atoken, 'try_off', null, null);
  perform public.student_activity(atoken, 'buy_open', 'hat_frog', null);
  perform public.buy_item(atoken, 'hat_frog');
  perform public.buy_item(atoken, 'hat_frog');
  perform public.equip_item(atoken, 'hat', 'hat_frog');
  perform public.equip_item(atoken, 'hat', null);
  perform public.set_my_gender(atoken, 'kiz');
  perform public.student_activity(dtoken, 'home', null, null);
  perform public.student_logout(atoken);
  perform public.student_logout(atoken);
  begin
    perform public.student_activity(atoken, 'conversation', null, b, event_id);
    raise exception 'Kapanan oturumun etkinlik tekrarı kabul edildi';
  exception when raise_exception then
    if sqlerrm <> 'OTURUM_YOK' then raise; end if;
  end;
  perform set_config('test.local_b', btoken, false);
  perform set_config('test.local_f', ftoken, false);
  perform set_config('test.local_a', atoken, false);
  perform set_config('test.local_message', msg->>'id', false);
end $$;
reset role;

insert into odev_private.classmate_messages
  (client_id, class_id, sender_id, recipient_id, body, status, created_at, delivered_at, expires_at)
select gen_random_uuid(), '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000006',
  '20000000-0000-0000-0000-000000000002', 'Günlük sınır verisi', 'approved', now() - interval '1 hour',
  now() - interval '1 hour', now() + interval '29 days'
from generate_series(1, 30);

set role anon;
do $$ begin
  begin
    perform public.student_send_message(current_setting('test.local_f'), '20000000-0000-0000-0000-000000000002',
      gen_random_uuid(), null, 'Günlük sınırı aş');
    raise exception 'Günlük sınır uygulanmadı';
  exception when raise_exception then
    if sqlerrm <> 'MESAJ_GUNLUK' then raise; end if;
  end;

  for i in 1..110 loop
    perform public.student_activity(current_setting('test.local_b'), 'mirror', null, null);
  end loop;
end $$;
reset role;
update odev_private.activity_events set at = statement_timestamp() where kind = 'mirror';

set role authenticated;
do $$
declare
  first_teacher text := '00000000-0000-0000-0000-000000000001';
  second_teacher text := '00000000-0000-0000-0000-000000000002';
  class_id uuid := '10000000-0000-0000-0000-000000000001';
  foreign_class uuid := '10000000-0000-0000-0000-000000000002';
  a uuid := '20000000-0000-0000-0000-000000000001';
  b uuid := '20000000-0000-0000-0000-000000000002';
  e uuid := '20000000-0000-0000-0000-000000000005';
  page1 jsonb;
  page2 jsonb;
  page3 jsonb;
  events jsonb;
  read_event jsonb;
begin
  perform set_config('request.jwt.claim.sub', second_teacher, true);
  assert jsonb_array_length(public.teacher_activity(foreign_class)) = 2;
  begin
    perform public.teacher_activity(class_id);
    raise exception 'Başka sınıfın geçmişi açıldı';
  exception when raise_exception then
    if sqlerrm <> 'YETKISIZ' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', first_teacher, true);

  page1 := public.teacher_activity(class_id, b, p_category => 'shop');
  page2 := public.teacher_activity(class_id, b, p_category => 'shop', p_before => page1->49->>'cursor');
  assert page2 = public.teacher_activity(class_id, b, p_category => 'shop', p_before => page1->49->>'id');
  page3 := public.teacher_activity(class_id, b, p_category => 'shop', p_before => page2->49->>'cursor');
  assert jsonb_array_length(page1) = 50 and jsonb_array_length(page2) = 50 and jsonb_array_length(page3) = 10;
  assert (select count(distinct x->>'id') = 110 from jsonb_array_elements(page1 || page2 || page3) x);
  assert public.teacher_activity(class_id, b, p_category => 'shop', p_before => page3->9->>'id') = '[]';
  assert public.teacher_activity(class_id, p_before => '9999999999999999999') = '[]';
  assert public.teacher_activity(class_id, p_before => '123/9223372036854775808') = '[]';
  assert public.teacher_activity(class_id, p_before => '-999999999999999999/2') = '[]';
  assert public.teacher_activity(class_id, p_before => '123/2/3') = '[]';
  assert page1->0->>'at' = page2->49->>'at';
  assert page1->0->>'at' like '%+00:00';
  assert public.teacher_activity(class_id, b, p_category => 'shop', p_from => (page1->0->>'at')::timestamptz) = page1;
  assert public.teacher_activity(class_id, b, p_category => 'shop', p_until => (page1->0->>'at')::timestamptz) = '[]';

  events := public.teacher_activity(class_id, p_peer_id => a);
  assert exists (select from jsonb_array_elements(events) x where x->>'student_id' = a::text and x->>'peer_id' = b::text);
  assert exists (select from jsonb_array_elements(events) x where x->>'student_id' = b::text and x->>'peer_id' = a::text);
  assert not exists (select from jsonb_array_elements(events) x where x->>'peer_id' is null);
  assert public.teacher_activity(class_id, p_peer_id => a, p_category => 'shop') = '[]';

  events := public.teacher_activity(class_id, a, b, 'messages');
  assert events = public.teacher_activity(class_id, b, a, 'messages');
  assert exists (select from jsonb_array_elements(events) x where x->>'text' = 'Eski reddedilen' and x->>'detail' = 'rejected');
  assert exists (select from jsonb_array_elements(events) x where x->>'text' = 'Eski bekleyen' and x->'detail' = 'null');
  assert exists (select from jsonb_array_elements(events) x where x->>'note' = 'merhaba' and x->>'kind' = 'message_sent');
  assert exists (select from jsonb_array_elements(events) x where x->>'text' = 'B’den A’ya'
    and x->>'student_id' = b::text and x->>'peer_id' = a::text);
  assert exists (select from jsonb_array_elements(events) x where x->>'kind' = 'conversation' and x->>'source' = 'app');
  select x into strict read_event from jsonb_array_elements(events) x where x->>'kind' = 'message_read'
    and x->>'text' like 'Merhaba%';
  assert read_event->>'student_id' = b::text and read_event->>'peer_id' = a::text;
  assert read_event->>'at' = read_event->>'read_at';
  assert exists (select from jsonb_array_elements(events) x where x->>'kind' = 'message_sent'
    and x->>'text' = read_event->>'text' and x->>'read_at' = read_event->>'at');
  assert exists (select from jsonb_array_elements(events) x where x->>'text' = repeat('🙂', 16384));
  assert not exists (select from jsonb_array_elements(events) x where x->>'text' = 'Alıcı sınıf dışında');
  assert public.teacher_activity(class_id, a, '20000000-0000-0000-0000-000000000004', 'messages') = '[]';
  events := public.teacher_activity(class_id, a, b, 'correspondence');
  assert events = public.teacher_activity(class_id, b, a, 'correspondence');
  assert not exists (select from jsonb_array_elements(events) x where x->>'kind' <> 'message_sent');
  assert exists (select from jsonb_array_elements(events) x where x->>'text' = read_event->>'text'
    and x->>'read_at' = read_event->>'at');
  events := public.teacher_activity(class_id, e, p_category => 'failures');
  assert jsonb_array_length(events) = 6;
  assert not exists (select from jsonb_array_elements(events) x where x->>'kind' not in ('login_failed', 'login_locked'));

  events := public.teacher_activity(class_id, a, p_category => 'shop');
  assert (select count(*) = 1 from jsonb_array_elements(events) x where x->>'kind' = 'buy'
    and x->>'detail' = 'Kurbağa şapkası' and x->>'source' = 'server');
  assert (select count(*) = 2 from jsonb_array_elements(events) x where x->>'kind' in ('equip','unequip')
    and x->>'detail' = 'Kurbağa şapkası' and x->>'source' = 'server');
  assert exists (select from jsonb_array_elements(events) x where x->>'kind' = 'shop_filter' and x->>'detail' = 'Herkese uygun');
  events := public.teacher_activity(class_id, a, p_category => 'homework');
  assert exists (select from jsonb_array_elements(events) x where x->>'kind' = 'homework_open' and x->>'detail' = 'Saat okuma');
  assert exists (select from jsonb_array_elements(events) x where x->>'kind' = 'answer' and x->>'detail' = '1. soru · A');
  assert exists (select from jsonb_array_elements(events) x where x->>'kind' = 'submission'
    and x->>'detail' = 'Saat okuma' and x->>'source' = 'server');
  assert exists (select from jsonb_array_elements(events) x where x->>'kind' = 'task_submit'
    and x->>'detail' = 'Okuma kaydı' and x->>'source' = 'server');
  assert events::text not like '%base64%';
  assert exists (select from jsonb_array_elements(public.teacher_activity(class_id, a, p_category => 'other')) x
    where x->>'kind' = 'gender');
  assert (select count(*) = 1 from jsonb_array_elements(public.teacher_activity(class_id, a, p_category => 'login')) x
    where x->>'kind' = 'logout');
  assert exists (select from jsonb_array_elements(public.teacher_activity(class_id, p_category => 'login')) x
    where x->>'kind' = 'login_first');
  perform public.teacher_reset_pin(e);
  assert exists (select from jsonb_array_elements(public.teacher_activity(class_id, e, p_category => 'login')) x
    where x->>'kind' = 'pin_reset');
  update public.students set display_name = 'A Yeni', stars_bonus = 120 where id = a;
  assert exists (select from jsonb_array_elements(public.teacher_activity(class_id, a, p_category => 'other')) x
    where x->>'kind' = 'stars' and x->>'detail' = '20');
  assert exists (select from jsonb_array_elements(public.teacher_activity(class_id, a, p_category => 'other')) x
    where x->>'kind' = 'teacher_update' and x->>'detail' = 'Ad');
  assert exists (select from jsonb_array_elements(public.teacher_activity(class_id, a, b, 'messages')) x
    where x->>'student_id' = a::text and x->>'student_name' = 'A');
end $$;
reset role;

do $$
declare
  c uuid := '10000000-0000-0000-0000-000000000001';
  a uuid := '20000000-0000-0000-0000-000000000001';
  b uuid := '20000000-0000-0000-0000-000000000002';
  m uuid := current_setting('test.local_message')::uuid;
  migrated_message uuid := '30000000-0000-0000-0000-000000000001';
  deletable_message uuid := gen_random_uuid();
  deletable_student uuid := '20000000-0000-0000-0000-000000000007';
  expired_event bigint;
  receipt_cursor text;
  receipt_id bigint;
  delivery_id bigint;
  receipt jsonb;
  expected_page jsonb;
  event_id uuid := current_setting('test.local_app_event')::uuid;
begin
  assert (select count(*) = 2 from odev_private.activity_events where client_event_id = event_id);
  assert (select kind = 'conversation' and at = current_setting('test.local_received_at')::timestamptz
    from odev_private.activity_events where student_id = a and client_event_id = event_id);
  assert (select kind = 'profile' from odev_private.activity_events where student_id = b and client_event_id = event_id);
  assert not exists (select from public.login_attempts where student_id = '20000000-0000-0000-0000-000000000005');
  assert (select count(*) = 5 from odev_private.activity_events where student_id = '20000000-0000-0000-0000-000000000005'
    and kind = 'login_failed');
  assert not exists (select from odev_private.activity_events
    where detail in ('0000', '3728', '8345', '1276', 'old-local-session', current_setting('test.local_a')));
  assert public.student_message_counts(current_setting('test.local_b'))->>a::text = '5';

  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
  select x->>'cursor', (x->>'id')::bigint into strict receipt_cursor, receipt_id
  from jsonb_array_elements(public.teacher_activity(c, a, b, 'messages')) x
  where x->>'kind' = 'message_read' and x->>'text' like 'Merhaba%';
  select id into strict delivery_id from odev_private.activity_events
  where message_id = migrated_message and kind = 'message_sent';

  update odev_private.classmate_messages set expires_at = statement_timestamp() - interval '1 second'
  where id in (m, migrated_message);
  select x into strict receipt from jsonb_array_elements(public.teacher_activity(c, a, b, 'messages')) x
  where (x->>'id')::bigint = receipt_id;
  assert receipt->'text' = 'null' and receipt->'note' = 'null' and receipt->>'student_id' = b::text
    and receipt->>'peer_id' = a::text and receipt->>'student_name' = 'B' and receipt->>'peer_name' = 'A';
  assert receipt->>'read_at' = receipt->>'at';
  assert exists (select from jsonb_array_elements(public.teacher_activity(c, a, b, 'correspondence')) x
    where (x->>'id')::bigint = delivery_id and x->'text' = 'null' and x->'note' = 'null' and x->>'at' is not null);
  assert exists (select from odev_private.classmate_messages where id = m);
  expected_page := public.teacher_activity(c, a, b, 'messages', p_before => receipt_cursor);
  assert jsonb_array_length(expected_page) > 0;

  execute (select command from cron.job where jobname = 'odev-rotasi-expired-messages');
  assert not exists (select from odev_private.classmate_messages where id in (m, migrated_message));
  assert exists (select from jsonb_array_elements(public.teacher_activity(c, a, b, 'messages')) x where x = receipt);
  assert exists (select from odev_private.activity_events where id = delivery_id and message_id is null);

  select id into expired_event from odev_private.activity_events where kind = 'gender' and student_id = a;
  update odev_private.activity_events set at = statement_timestamp() - interval '31 days'
  where id in (expired_event, receipt_id);
  assert not exists (select from jsonb_array_elements(public.teacher_activity(c, a, b, 'messages')) x
    where (x->>'id')::bigint = receipt_id);
  execute (select command from cron.job where jobname = 'odev-rotasi-expired-activity');
  assert not exists (select from odev_private.activity_events where id in (expired_event, receipt_id));
  assert public.teacher_activity(c, a, b, 'messages', p_before => receipt_cursor) = expected_page;

  insert into odev_private.classmate_messages
    (id, client_id, class_id, sender_id, recipient_id, body, status, delivered_at, expires_at)
  values (deletable_message, gen_random_uuid(), c, b, deletable_student, 'Silinecek mesaj',
    'approved', clock_timestamp(), clock_timestamp() + interval '30 days');
  assert exists (select from odev_private.activity_events where message_id = deletable_message);
  delete from public.students where id = deletable_student;
  assert not exists (select from odev_private.classmate_messages where id = deletable_message);
  assert not exists (select from odev_private.activity_events
    where kind in ('message_sent', 'message_read') and peer_id = deletable_student);
  assert exists (select from odev_private.activity_events where kind = 'buy' and student_id = a);
end $$;
