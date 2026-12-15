-- 0031: Sınıf içi kısa mesajlar. Hazır notlar doğrudan, çocuğun kendi yazdığı öğretmen onayıyla ulaşır; 30 gün sonra silinir.
begin;

create table odev_private.classmate_messages (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  class_id uuid not null references public.classes(id) on delete cascade,
  sender_id uuid not null references public.students(id) on delete cascade,
  recipient_id uuid not null references public.students(id) on delete cascade,
  -- Hazır notun yalnız kodu saklanır. Metinler: src/data/messages.ts
  note text check (note in ('merhaba', 'tebrik', 'tesekkur', 'oyun', 'olur', 'gorunum', 'gecmis_olsun', 'iyi_ki')),
  body text check (char_length(body) between 1 and 140),
  status text not null check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default clock_timestamp(),
  delivered_at timestamptz,
  read_at timestamptz,
  expires_at timestamptz not null,
  check (sender_id <> recipient_id),
  check (num_nonnulls(note, body) = 1),
  check (note is null or status = 'approved'),
  check ((status = 'approved') = (delivered_at is not null)),
  unique (sender_id, client_id)
);
create index classmate_messages_sender_idx on odev_private.classmate_messages (sender_id, created_at desc);
create index classmate_messages_recipient_idx on odev_private.classmate_messages (recipient_id, sender_id);
create index classmate_messages_pending_idx on odev_private.classmate_messages (class_id, created_at) where status = 'pending';
create index classmate_messages_expiry_idx on odev_private.classmate_messages (expires_at);

alter table odev_private.classmate_messages enable row level security;
revoke all on table odev_private.classmate_messages from public, anon, authenticated;

create function odev_private.purge_messages()
returns void language sql security definer set search_path = pg_catalog as $$
  delete from odev_private.classmate_messages where id in (
    select id from odev_private.classmate_messages where expires_at <= clock_timestamp() for update skip locked
  );
$$;

-- Öğrencinin göreceği alanlar. Onay ve teslim durumu yalnız gönderene döner, okundu bilgisi gönderene verilmez.
create function odev_private.message_view(m odev_private.classmate_messages, p_student_id uuid)
returns jsonb language sql immutable set search_path = pg_catalog as $$
  select jsonb_build_object(
    'id', m.id, 'mine', m.sender_id = p_student_id, 'note', m.note, 'text', m.body,
    'status', case when m.sender_id <> p_student_id or m.status = 'approved' then 'sent' else m.status end,
    'unread', m.sender_id <> p_student_id and m.read_at is null,
    'at', coalesce(m.delivered_at, m.created_at)
  );
$$;

create function public.student_message_counts(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_student_id uuid := odev_private.session_student(p_token);
begin
  return (
    select coalesce(jsonb_object_agg(x.sender_id, x.unread), '{}'::jsonb)
    from (
      select m.sender_id, count(*) as unread
      from odev_private.classmate_messages m
      join public.students me on me.id = m.recipient_id and me.class_id = m.class_id
      join public.students s on s.id = m.sender_id and s.class_id = m.class_id
      where m.recipient_id = v_student_id and m.status = 'approved' and m.read_at is null
        and m.expires_at > statement_timestamp()
      group by m.sender_id
    ) x
  );
end;
$$;

create function public.student_messages(p_token text, p_peer_id uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_student_id uuid := odev_private.session_student(p_token);
  v_class_id uuid;
begin
  select me.class_id into v_class_id from public.students me
  join public.students peer on peer.class_id = me.class_id and peer.id <> me.id
  where me.id = v_student_id and peer.id = p_peer_id;
  if not found then raise exception 'ARKADAS_YOK'; end if;
  if exists (select from public.students where id = p_peer_id and pin is null) then
    raise exception 'ARKADAS_HAZIR_DEGIL';
  end if;
  return (
    select coalesce(jsonb_agg(odev_private.message_view(x.m, v_student_id)
      order by coalesce((x.m).delivered_at, (x.m).created_at), (x.m).id), '[]'::jsonb)
    from (
      select m from odev_private.classmate_messages m
      where m.class_id = v_class_id and m.expires_at > statement_timestamp()
        and ((m.sender_id = v_student_id and m.recipient_id = p_peer_id)
          or (m.sender_id = p_peer_id and m.recipient_id = v_student_id and m.status = 'approved'))
      -- Okunmamış mesaj 50 sınırının dışında kalıp rozeti takılı bırakmasın.
      order by (m.recipient_id = v_student_id and m.read_at is null) desc, coalesce(m.delivered_at, m.created_at) desc, m.id desc
      limit 50
    ) x
  );
end;
$$;

create function public.student_read_messages(p_token text, p_peer_id uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students := odev_private.lock_student(p_token);
begin
  if p_ids is null or cardinality(p_ids) > 50 then raise exception 'MESAJ_GECERSIZ'; end if;
  update odev_private.classmate_messages set read_at = clock_timestamp()
  where id = any(p_ids) and recipient_id = v_student.id and sender_id = p_peer_id
    and class_id = v_student.class_id and status = 'approved' and read_at is null
    and expires_at > statement_timestamp()
    and exists (select from public.students where id = p_peer_id and class_id = v_student.class_id);
end;
$$;

create function public.student_send_message(p_token text, p_peer_id uuid, p_client_id uuid, p_note text, p_text text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_me uuid := odev_private.session_student(p_token);
  v_student public.students;
  v_text text := btrim(regexp_replace(p_text, '[[:space:]]+', ' ', 'g'));
  v_now timestamptz;
  v_row odev_private.classmate_messages;
begin
  -- İki arkadaş aynı anda birbirine yazarsa kilitlenmesin: satırlar hep aynı sırayla kilitlenir.
  perform 1 from public.students
    where id in (v_me, p_peer_id) and class_id = (select class_id from public.students where id = v_me)
    order by id for update;
  v_student := odev_private.lock_student(p_token); -- oturum bu arada kapandıysa durur
  if p_peer_id is null or p_peer_id = v_student.id
     or not exists (select from public.students where id = p_peer_id and class_id = v_student.class_id) then
    raise exception 'ARKADAS_YOK';
  end if;
  -- İlk şifreyi henüz oluşturmamış bir hesapta yazışma birikmesin.
  if exists (select from public.students where id = p_peer_id and pin is null) then
    raise exception 'ARKADAS_HAZIR_DEGIL';
  end if;
  if p_client_id is null or num_nonnulls(p_note, v_text) <> 1
     or p_note not in ('merhaba', 'tebrik', 'tesekkur', 'oyun', 'olur', 'gorunum', 'gecmis_olsun', 'iyi_ki')
     or char_length(v_text) not between 1 and 140 or v_text ~ '[[:cntrl:]]' then
    raise exception 'MESAJ_GECERSIZ';
  end if;

  -- Yanıtı kaybolan gönderim aynı kimlikle yinelenir; ikinci kayıt açılmaz.
  select * into v_row from odev_private.classmate_messages where sender_id = v_student.id and client_id = p_client_id;
  if found then
    if v_row.class_id <> v_student.class_id or v_row.expires_at <= clock_timestamp()
       or v_row.recipient_id <> p_peer_id or v_row.note is distinct from p_note or v_row.body is distinct from v_text then
      raise exception 'MESAJ_GECERSIZ';
    end if;
    return odev_private.message_view(v_row, v_student.id);
  end if;

  v_now := clock_timestamp();
  if exists (select from odev_private.classmate_messages
    where sender_id = v_student.id and recipient_id = p_peer_id
      and ((note = p_note and created_at > v_now - interval '10 minutes')
        or (body = v_text and created_at > v_now - interval '24 hours'))) then
    raise exception 'MESAJ_TEKRAR';
  end if;
  if (select count(*) from odev_private.classmate_messages
      where sender_id = v_student.id and created_at > v_now - interval '1 minute') >= 5 then
    raise exception 'MESAJ_HIZLI';
  end if;
  if (select count(*) from odev_private.classmate_messages
      where sender_id = v_student.id and created_at > v_now - interval '24 hours') >= 30 then
    raise exception 'MESAJ_GUNLUK';
  end if;
  if v_text is not null and (select count(*) from odev_private.classmate_messages
      where sender_id = v_student.id and status = 'pending' and expires_at > v_now) >= 5 then
    raise exception 'MESAJ_BEKLEYEN';
  end if;

  perform odev_private.purge_messages();
  insert into odev_private.classmate_messages
    (client_id, class_id, sender_id, recipient_id, note, body, status, created_at, delivered_at, expires_at)
  values (p_client_id, v_student.class_id, v_student.id, p_peer_id, p_note, v_text,
    case when p_note is null then 'pending' else 'approved' end, v_now,
    case when p_note is null then null else v_now end, v_now + interval '30 days')
  returning * into v_row;
  return odev_private.message_view(v_row, v_student.id);
end;
$$;

create function public.teacher_pending_messages(p_class_id uuid)
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id, 'sender', x.sender, 'recipient', x.recipient, 'text', x.body, 'created_at', x.created_at
  ) order by x.created_at, x.id), '[]'::jsonb)
  from (
    select m.id, s.display_name as sender, r.display_name as recipient, m.body, m.created_at
    from odev_private.classmate_messages m
    join public.classes c on c.id = m.class_id and c.teacher_id = auth.uid()
    join public.students s on s.id = m.sender_id and s.class_id = m.class_id
    join public.students r on r.id = m.recipient_id and r.class_id = m.class_id
    where m.class_id = p_class_id and m.status = 'pending' and m.expires_at > statement_timestamp()
    order by m.created_at, m.id
    limit 200
  ) x;
$$;

create function public.teacher_review_message(p_message_id uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  if p_approve is null then raise exception 'MESAJ_GECERSIZ'; end if;
  update odev_private.classmate_messages m
  set status = case when p_approve then 'approved' else 'rejected' end,
      delivered_at = case when p_approve then v_now end
  from public.classes c
  where m.id = p_message_id and c.id = m.class_id and c.teacher_id = auth.uid()
    and m.status = 'pending' and m.expires_at > v_now
    and exists (select from public.students where id = m.sender_id and class_id = m.class_id)
    and exists (select from public.students where id = m.recipient_id and class_id = m.class_id and (not p_approve or pin is not null));
  if not found then raise exception 'MESAJ_YOK'; end if;
end;
$$;

-- Yazışması bulunan bir çocuğun hesabı sıfırlama sonrası ilk tıklayanın olmasın.
-- Eski oturumlar kapanır. İlk girişte ve yazışmasız hesaplarda önceki kural korunur.
create or replace function public.teacher_reset_pin(p_student_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_old text;
  v_next text;
  v_sample integer;
begin
  select s.pin into v_old from public.students s join public.classes c on c.id = s.class_id
    where s.id = p_student_id and c.teacher_id = auth.uid() for update of s for share of c;
  if not found then raise exception 'YETKISIZ'; end if;
  if exists (select 1 from odev_private.classmate_messages
      where (recipient_id = p_student_id or sender_id = p_student_id) and expires_at > clock_timestamp()) then
    loop
      v_sample := ('x' || left(gen_random_uuid()::text, 4))::bit(16)::integer;
      if v_sample >= 60000 then continue; end if;
      v_next := lpad((v_sample % 10000)::text, 4, '0');
      exit when v_next is distinct from v_old;
    end loop;
  end if;
  update public.students set pin = v_next where id = p_student_id;
  delete from public.student_sessions where student_id = p_student_id;
  delete from public.login_attempts where student_id = p_student_id;
end;
$$;

revoke all on function public.teacher_reset_pin(uuid) from public, anon;
grant execute on function public.teacher_reset_pin(uuid) to authenticated;

revoke all on function odev_private.purge_messages(),
  odev_private.message_view(odev_private.classmate_messages, uuid),
  public.student_message_counts(text), public.student_messages(text, uuid),
  public.student_read_messages(text, uuid, uuid[]), public.student_send_message(text, uuid, uuid, text, text),
  public.teacher_pending_messages(uuid), public.teacher_review_message(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.student_message_counts(text), public.student_messages(text, uuid),
  public.student_read_messages(text, uuid, uuid[]), public.student_send_message(text, uuid, uuid, text, text) to anon;
grant execute on function public.teacher_pending_messages(uuid), public.teacher_review_message(uuid, boolean) to authenticated;

-- Süresi dolan mesaj hiçbir sorguda dönmez; satırı saatlik iş ve her yeni gönderim siler.
do $$
begin
  if exists (select from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('odev-rotasi-expired-messages', '17 * * * *', 'select odev_private.purge_messages()');
  end if;
end;
$$;

commit;
