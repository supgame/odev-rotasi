-- Yalnız yerel test veritabanında çalıştırılır. Önce pg-mesaj-bekleme-test.sh örnek hesapları hazırlar.
do $$
declare
  rpc regprocedure;
  role_name text;
begin
  foreach rpc in array array[
    'public.student_send_message(text,uuid,uuid,text,text)'::regprocedure,
    'public.student_messages(text,uuid)'::regprocedure,
    'public.student_messages_with_wait(text,uuid)'::regprocedure
  ] loop
    assert (select prosecdef and proconfig = array['search_path=pg_catalog'] from pg_proc where oid = rpc);
    assert has_function_privilege('anon', rpc, 'execute');
    assert not has_function_privilege('authenticated', rpc, 'execute');
    assert not has_function_privilege('disarida', rpc, 'execute');
  end loop;
  foreach role_name in array array['anon', 'authenticated', 'disarida'] loop
    assert not has_function_privilege(role_name, 'odev_private.message_wait(uuid,uuid,uuid,timestamptz)', 'execute');
    assert not has_table_privilege(role_name, 'odev_private.classmate_messages', 'select,insert,update,delete');
  end loop;
  assert (select count(*) = 31 from odev_private.classmate_messages where body = 'Eski mesaj' or note = 'merhaba');
  assert (select count(*) = 31 from odev_private.activity_events where kind = 'message_sent' and message_id is not null);
end $$;

set role anon;
do $$
declare
  a uuid := '20000000-0000-0000-0000-000000000001';
  b uuid := '20000000-0000-0000-0000-000000000002';
  c uuid := '20000000-0000-0000-0000-000000000003';
  client uuid := '30000000-0000-0000-0000-000000000001';
  response jsonb;
  snapshot jsonb;
  retry jsonb;
  bad record;
begin
  for bad in select * from (values
    ('gecersiz', b, 'OTURUM_YOK'),
    ('suresi-dolmus', b, 'OTURUM_YOK'),
    ('mesaj-a', a, 'ARKADAS_YOK'),
    ('mesaj-a', null, 'ARKADAS_YOK'),
    ('mesaj-a', '20000000-0000-0000-0000-000000000004'::uuid, 'ARKADAS_YOK'),
    ('mesaj-a', '20000000-0000-0000-0000-000000000005'::uuid, 'ARKADAS_HAZIR_DEGIL')
  ) x(token, peer, error) loop
    begin
      perform public.student_messages_with_wait(bad.token, bad.peer);
      raise exception 'Yetkisiz sohbet sorgusu kabul edildi';
    exception when raise_exception then
      if sqlerrm <> bad.error then raise; end if;
    end;
  end loop;

  snapshot := public.student_messages_with_wait('mesaj-a', b);
  assert (snapshot->>'wait_ms')::integer = 0 and snapshot->'wait_message_id' = 'null'::jsonb;
  assert snapshot->'messages' = public.student_messages('mesaj-a', b);
  assert jsonb_array_length(snapshot->'messages') = 31;

  -- Aynı gün ve son 10 dakika içinde eski hazır not olsa da yeni not gönderilebilir.
  response := public.student_send_message('mesaj-a', b, client, 'merhaba', null);
  assert response->>'status' = 'sent' and (response->>'wait_ms')::integer between 1 and 2000;
  assert response->>'wait_message_id' = response->>'id';
  retry := public.student_send_message('mesaj-a', b, client, 'merhaba', null);
  assert retry - 'wait_ms' = response - 'wait_ms';
  assert (retry->>'wait_ms')::integer between 1 and (response->>'wait_ms')::integer;
  begin
    perform public.student_send_message('mesaj-a', b, client, 'tebrik', null);
    raise exception 'Aynı gönderim kimliği farklı içerikle kabul edildi';
  exception when raise_exception then
    if sqlerrm <> 'MESAJ_GECERSIZ' then raise; end if;
  end;
  begin
    perform public.student_send_message('mesaj-a', b, gen_random_uuid(), 'merhaba', null);
    raise exception 'Bekleme uygulanmadı';
  exception when raise_exception then
    if sqlerrm !~ '^MESAJ_BEKLE:[1-9][0-9]{0,3}$'
      or split_part(sqlerrm, ':', 2)::integer > (retry->>'wait_ms')::integer then raise; end if;
  end;

  snapshot := public.student_messages_with_wait('mesaj-a', b);
  assert (snapshot->>'wait_ms')::integer between 1 and (retry->>'wait_ms')::integer;
  assert snapshot->'messages' = public.student_messages('mesaj-a', b);
  assert snapshot->>'wait_message_id' = response->>'id';
  assert snapshot->'messages'->31 = response - 'wait_ms' - 'wait_message_id';

  assert (public.student_messages_with_wait('mesaj-b', a)->>'wait_ms')::integer = 0;
  assert (public.student_messages_with_wait('mesaj-a', c)->>'wait_ms')::integer = 0;
  response := public.student_send_message('mesaj-a', c, gen_random_uuid(), null, 'Ayrı sohbet');
  assert (response->>'wait_ms')::integer between 1 and 2000;
end $$;
reset role;

do $$
declare
  class_id uuid := '10000000-0000-0000-0000-000000000001';
  other_class uuid := '10000000-0000-0000-0000-000000000002';
  a uuid := '20000000-0000-0000-0000-000000000001';
  b uuid := '20000000-0000-0000-0000-000000000002';
  c uuid := '20000000-0000-0000-0000-000000000003';
  client uuid := '30000000-0000-0000-0000-000000000001';
  first_id uuid;
  response jsonb;
  expected_ms integer;
  last_at timestamptz;
  test_at timestamptz;
begin
  select id, delivered_at into strict first_id, last_at
    from odev_private.classmate_messages where client_id = client;
  assert (select wait_ms = 2000 and wait_message_id = first_id from odev_private.message_wait(class_id, a, b, last_at));
  assert (select wait_ms = 1 and wait_message_id = first_id
    from odev_private.message_wait(class_id, a, b, last_at + interval '1.9995 seconds'));
  assert (select wait_ms = 0 and wait_message_id is null
    from odev_private.message_wait(class_id, a, b, last_at + interval '2 seconds'));
  assert (select count(*) = 1 from odev_private.activity_events where message_id = first_id and kind = 'message_sent');
  assert (select expires_at - created_at = interval '720 hours' from odev_private.classmate_messages where id = first_id);

  -- Sonraki gönderimler için saati ilerletmek yerine test satırlarının zamanını geriye al.
  for i in 2..12 loop
    expected_ms := least(i - 1, 10) * 2000;
    update odev_private.classmate_messages m set
      created_at = m.created_at - expected_ms * interval '1 millisecond',
      delivered_at = m.delivered_at - expected_ms * interval '1 millisecond',
      expires_at = m.expires_at - expected_ms * interval '1 millisecond'
      where m.sender_id = a and m.recipient_id = b;
    response := public.student_send_message('mesaj-a', b, gen_random_uuid(), 'merhaba', null);
    expected_ms := least(i, 10) * 2000;
    assert (response->>'wait_ms')::integer between expected_ms - 500 and expected_ms, response::text;
    assert (select wait_ms = expected_ms and wait_message_id = (response->>'id')::uuid
      from odev_private.message_wait(class_id, a, b, (response->>'at')::timestamptz));
  end loop;

  update odev_private.classmate_messages m set
    created_at = m.created_at - interval '2 seconds', delivered_at = m.delivered_at - interval '2 seconds'
    where m.sender_id = a and m.recipient_id = b;
  last_at := (response->>'at')::timestamptz - interval '2 seconds';
  test_at := last_at + interval '1 second';
  insert into odev_private.classmate_messages
    (client_id, class_id, sender_id, recipient_id, body, status, created_at, delivered_at, expires_at)
  values
    (gen_random_uuid(), class_id, b, a, 'Eski bekleyen', 'pending', test_at, null, test_at + interval '1 day'),
    (gen_random_uuid(), class_id, b, a, 'Eski reddedilen', 'rejected', test_at, null, test_at + interval '1 day'),
    (gen_random_uuid(), class_id, b, a, 'Süresi dolan', 'approved', test_at, test_at, test_at),
    (gen_random_uuid(), other_class, b, a, 'Eski sınıf', 'approved', test_at, test_at, test_at + interval '1 day');
  assert (select wait_ms = 19000 and wait_message_id = (response->>'id')::uuid
    from odev_private.message_wait(class_id, a, b, test_at));
  assert (select wait_ms = 0 and wait_message_id is null from odev_private.message_wait(class_id, b, a, test_at));

  -- Alıcının yanıtı gönderene ait seriyi siler; yanıtlayan kendi serisine başlar.
  response := public.student_send_message('mesaj-b', a, gen_random_uuid(), null, 'Yanıt geldi');
  assert (response->>'wait_ms')::integer between 1 and 2000;
  assert (public.student_messages_with_wait('mesaj-a', b)->>'wait_ms')::integer = 0;
  assert (public.student_send_message('mesaj-a', b, client, 'merhaba', null)->>'wait_ms')::integer = 0;
  response := public.student_send_message('mesaj-a', b, gen_random_uuid(), 'merhaba', null);
  assert (response->>'wait_ms')::integer between 1 and 2000;

  -- 60 saniyelik boşluk yeni bir seri başlatır. Tam eşik, son teslim üzerinden ölçülür.
  select delivered_at into strict last_at from odev_private.classmate_messages where sender_id = a and recipient_id = c;
  insert into odev_private.classmate_messages
    (client_id, class_id, sender_id, recipient_id, body, status, created_at, delivered_at, expires_at)
  values (gen_random_uuid(), class_id, a, c, 'Yeni seri', 'approved',
    last_at + interval '60 seconds', last_at + interval '60 seconds', last_at + interval '30 days');
  assert (select wait_ms = 2000 from odev_private.message_wait(class_id, a, c, last_at + interval '60 seconds'));

  update odev_private.classmate_messages m set
    created_at = m.created_at - interval '121 seconds', delivered_at = m.delivered_at - interval '121 seconds'
    where m.sender_id = a and m.recipient_id = c;
  response := public.student_send_message('mesaj-a', c, gen_random_uuid(), null, 'Aradan sonra');
  assert (response->>'wait_ms')::integer between 1 and 2000;
  assert public.student_messages_with_wait('mesaj-a', c)->'messages' = public.student_messages('mesaj-a', c);
  assert not exists (select from odev_private.classmate_messages where body = 'Süresi dolan');
end $$;

-- 50 okunmamış mesaj görünür listenin tamamını doldurduğunda bekleme kimliği yine döner.
do $$
declare
  a uuid := '20000000-0000-0000-0000-000000000001';
  c uuid := '20000000-0000-0000-0000-000000000003';
  old_client uuid := gen_random_uuid();
  first_send jsonb;
  second_send jsonb;
  snapshot jsonb;
  retry jsonb;
begin
  update odev_private.classmate_messages m set
    created_at = m.created_at - interval '65 seconds', delivered_at = m.delivered_at - interval '65 seconds'
    where m.sender_id = a and m.recipient_id = c;
  insert into odev_private.classmate_messages
    (client_id, class_id, sender_id, recipient_id, body, status, created_at, delivered_at, expires_at)
  select gen_random_uuid(), '10000000-0000-0000-0000-000000000001', c, a, 'Okunmamış geçmiş', 'approved',
    created_at, created_at, created_at + interval '720 hours'
  from generate_series(1, 50) i
  cross join lateral (select statement_timestamp() - interval '1 day' - i * interval '1 second' as created_at) history;

  first_send := public.student_send_message('mesaj-a', c, old_client, 'merhaba', null);
  assert first_send->>'wait_message_id' = first_send->>'id';
  snapshot := public.student_messages_with_wait('mesaj-a', c);
  assert snapshot->'messages' = public.student_messages('mesaj-a', c);
  assert jsonb_array_length(snapshot->'messages') = 50;
  assert not exists (select from jsonb_array_elements(snapshot->'messages') m where not (m->>'unread')::boolean);
  assert (snapshot->>'wait_ms')::integer between 1 and 2000;
  assert snapshot->>'wait_message_id' = first_send->>'id';

  update odev_private.classmate_messages m set
    created_at = m.created_at - interval '2 seconds', delivered_at = m.delivered_at - interval '2 seconds'
    where m.client_id = old_client;
  second_send := public.student_send_message('mesaj-a', c, gen_random_uuid(), 'merhaba', null);
  assert second_send->>'wait_message_id' = second_send->>'id';
  retry := public.student_send_message('mesaj-a', c, old_client, 'merhaba', null);
  assert retry - array['wait_ms', 'wait_message_id', 'at'] = first_send - array['wait_ms', 'wait_message_id', 'at'];
  assert (retry->>'at')::timestamptz = (first_send->>'at')::timestamptz - interval '2 seconds';
  assert retry->>'wait_message_id' = second_send->>'id';
  assert (retry->>'wait_ms')::integer between 1 and (second_send->>'wait_ms')::integer;
  assert (select count(*) = 1 from odev_private.classmate_messages where client_id = old_client);
  snapshot := public.student_messages_with_wait('mesaj-a', c);
  assert snapshot->>'wait_message_id' = second_send->>'id';
  assert not exists (select from jsonb_array_elements(snapshot->'messages') m where (m->>'mine')::boolean);

  update odev_private.classmate_messages m set
    created_at = m.created_at - interval '4 seconds', delivered_at = m.delivered_at - interval '4 seconds'
    where m.sender_id = a and m.recipient_id = c;
  snapshot := public.student_messages_with_wait('mesaj-a', c);
  retry := public.student_send_message('mesaj-a', c, old_client, 'merhaba', null);
  assert (snapshot->>'wait_ms')::integer = 0 and snapshot->'wait_message_id' = 'null'::jsonb;
  assert (retry->>'wait_ms')::integer = 0 and retry->'wait_message_id' = 'null'::jsonb;
end $$;

select 'erişim, kota kalkışı, bekleme çizelgesi, yalnız onaylı sınıf geçmişi, tekrar, yanıt ve süre geçti' as mesaj_bekleme;
