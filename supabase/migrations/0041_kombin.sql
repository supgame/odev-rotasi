-- 0041: Sınıf sohbetinde denenen bir kombini kart olarak paylaşma.
begin;

alter table odev_private.classmate_messages
  add column outfit jsonb,
  add constraint classmate_messages_outfit_check check (
    outfit is null or (
      jsonb_typeof(outfit) = 'object' and outfit <> '{}'::jsonb
      and body is not null and status = 'approved'
    )
  );

create or replace function odev_private.message_view(m odev_private.classmate_messages, p_student_id uuid)
returns jsonb language sql immutable set search_path = pg_catalog as $$
  select jsonb_build_object(
    'id', m.id, 'mine', m.sender_id = p_student_id, 'note', m.note, 'text', m.body,
    'status', case when m.sender_id <> p_student_id or m.status = 'approved' then 'sent' else m.status end,
    'unread', m.sender_id <> p_student_id and m.read_at is null,
    'at', coalesce(m.delivered_at, m.created_at)
  ) || case when m.outfit is null then '{}'::jsonb else jsonb_build_object('outfit', m.outfit) end;
$$;

create function public.student_send_outfit(p_token text, p_peer_id uuid, p_client_id uuid, p_outfit jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_me uuid := odev_private.session_student(p_token);
  v_prior odev_private.classmate_messages;
  v_body text;
  v_result jsonb;
begin
  if p_outfit is null or jsonb_typeof(p_outfit) <> 'object' or p_outfit = '{}'::jsonb then
    raise exception 'KOMBIN_GECERSIZ';
  end if;

  -- İstemci kimliğini okurken normal mesaj gönderimiyle aynı öğrenci kilitlerini aynı sırada al.
  perform 1 from public.students
    where id in (v_me, p_peer_id) and class_id = (select class_id from public.students where id = v_me)
    order by id for update;

  select * into v_prior from odev_private.classmate_messages
  where sender_id = v_me and client_id = p_client_id
  for update;
  if found then
    if v_prior.outfit is distinct from p_outfit or v_prior.recipient_id is distinct from p_peer_id then
      raise exception 'MESAJ_GECERSIZ';
    end if;
    -- Aynı kartın tekrarı, katalog adı değişse de ilk gönderimin gövdesini kullanır.
    return public.student_send_message(p_token, p_peer_id, p_client_id, null, v_prior.body);
  end if;

  select case when count(*) = count(i.id) then 'Kombin: ' || string_agg(i.name, ', ' order by part.slot) end
  into v_body
  from jsonb_each(p_outfit) part(slot, item)
  left join public.shop_items i
    on jsonb_typeof(part.item) = 'string' and i.id = part.item #>> '{}' and i.slot = part.slot;
  if v_body is null then raise exception 'KOMBIN_GECERSIZ'; end if;

  -- Sınıf ve oturum kontrolleri, bekleme, teslim ve öğretmen etkinliği normal gönderimden gelir.
  v_result := public.student_send_message(p_token, p_peer_id, p_client_id, null, v_body);
  update odev_private.classmate_messages set outfit = p_outfit
  where id = (v_result->>'id')::uuid;
  return v_result || jsonb_build_object('outfit', p_outfit);
end;
$$;

revoke all on function public.student_send_outfit(text, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.student_send_outfit(text, uuid, uuid, jsonb) to anon;

notify pgrst, 'reload schema';

commit;
