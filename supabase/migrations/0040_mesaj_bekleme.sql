-- 0040: Her sohbetin bekleme süresi, o sohbetteki son mesajlardan hesaplanır.
begin;

create index classmate_messages_conversation_idx on odev_private.classmate_messages
  (class_id, least(sender_id, recipient_id), greatest(sender_id, recipient_id), delivered_at desc, created_at desc, id desc)
  where status = 'approved';

create function odev_private.message_wait(p_class_id uuid, p_student_id uuid, p_peer_id uuid, p_now timestamptz)
returns table(wait_ms integer, wait_message_id uuid) language plpgsql stable set search_path = pg_catalog as $$
declare
  v_message record;
  v_newer_at timestamptz := p_now;
  v_latest_at timestamptz;
  v_latest_id uuid;
  v_run integer := 0;
begin
  -- Üst sınıra 10 mesajda ulaşılır. Seri, karşıdan gelen mesajda veya 60 saniyelik arada biter.
  for v_message in
    select m.id, m.sender_id, m.delivered_at
    from odev_private.classmate_messages m
    where m.class_id = p_class_id and m.status = 'approved' and m.expires_at > p_now
      and least(m.sender_id, m.recipient_id) = least(p_student_id, p_peer_id)
      and greatest(m.sender_id, m.recipient_id) = greatest(p_student_id, p_peer_id)
    order by m.delivered_at desc, m.created_at desc, m.id desc
    limit 10
  loop
    exit when v_message.sender_id <> p_student_id or v_newer_at - v_message.delivered_at >= interval '60 seconds';
    v_latest_at := coalesce(v_latest_at, v_message.delivered_at);
    v_latest_id := coalesce(v_latest_id, v_message.id);
    v_newer_at := v_message.delivered_at;
    v_run := v_run + 1;
  end loop;

  wait_ms := least(v_run * 2000, greatest(0,
    ceil(extract(epoch from (v_latest_at + v_run * interval '2 seconds' - p_now)) * 1000)
  ))::integer;
  wait_message_id := case when wait_ms > 0 then v_latest_id end;
  return next;
end;
$$;

create function public.student_messages_with_wait(p_token text, p_peer_id uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_messages jsonb := public.student_messages(p_token, p_peer_id);
  v_student_id uuid := odev_private.session_student(p_token);
  v_class_id uuid;
begin
  select class_id into v_class_id from public.students where id = v_student_id;
  return jsonb_build_object('messages', v_messages) ||
    (select to_jsonb(w) from odev_private.message_wait(v_class_id, v_student_id, p_peer_id, clock_timestamp()) w);
end;
$$;

create or replace function public.student_send_message(p_token text, p_peer_id uuid, p_client_id uuid, p_note text, p_text text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_me uuid := odev_private.session_student(p_token);
  v_student public.students;
  v_text text;
  v_now timestamptz;
  v_wait_ms integer;
  v_row odev_private.classmate_messages;
begin
  -- Aynı anda ters yönlerde gelen yazışmalar için kilit sırası ortaktır.
  perform 1 from public.students
    where id in (v_me, p_peer_id) and class_id = (select class_id from public.students where id = v_me)
    order by id for update;
  v_student := odev_private.lock_student(p_token);
  if p_peer_id is null or p_peer_id = v_student.id
     or not exists (select from public.students where id = p_peer_id and class_id = v_student.class_id) then
    raise exception 'ARKADAS_YOK';
  end if;
  if exists (select from public.students where id = p_peer_id and pin is null) then
    raise exception 'ARKADAS_HAZIR_DEGIL';
  end if;
  if octet_length(p_text) > 65536 then raise exception 'MESAJ_BUYUK'; end if;
  v_text := btrim(replace(replace(p_text, E'\r\n', E'\n'), E'\r', E'\n'), E' \n\t');
  if p_client_id is null or num_nonnulls(p_note, v_text) <> 1
     or p_note not in ('merhaba', 'tebrik', 'tesekkur', 'oyun', 'olur', 'gorunum', 'gecmis_olsun', 'iyi_ki')
     or v_text = '' or translate(v_text, E'\n\t', '') ~ '[[:cntrl:]]' or v_text ~ U&'[\007F-\009F]' then
    raise exception 'MESAJ_GECERSIZ';
  end if;

  select * into v_row from odev_private.classmate_messages
  where sender_id = v_student.id and client_id = p_client_id;
  if found then
    if v_row.class_id <> v_student.class_id or v_row.expires_at <= clock_timestamp()
       or v_row.recipient_id <> p_peer_id or v_row.note is distinct from p_note or v_row.body is distinct from v_text then
      raise exception 'MESAJ_GECERSIZ';
    end if;
  else
    select w.wait_ms into v_wait_ms
    from odev_private.message_wait(v_student.class_id, v_student.id, p_peer_id, clock_timestamp()) w;
    if v_wait_ms > 0 then raise exception 'MESAJ_BEKLE:%', v_wait_ms; end if;

    perform odev_private.purge_messages();
    v_now := clock_timestamp();
    insert into odev_private.classmate_messages
      (client_id, class_id, sender_id, recipient_id, note, body, status, created_at, delivered_at, expires_at)
    values (p_client_id, v_student.class_id, v_student.id, p_peer_id, p_note, v_text,
      'approved', v_now, v_now, v_now + interval '720 hours')
    returning * into v_row;
  end if;

  return odev_private.message_view(v_row, v_student.id) ||
    (select to_jsonb(w) from odev_private.message_wait(v_student.class_id, v_student.id, p_peer_id, clock_timestamp()) w);
end;
$$;

revoke all on function odev_private.message_wait(uuid, uuid, uuid, timestamptz),
  public.student_messages_with_wait(text, uuid) from public, anon, authenticated;
grant execute on function public.student_messages_with_wait(text, uuid) to anon;

notify pgrst, 'reload schema';

commit;
