-- 0046: Sınıf sohbeti kapanır. Her öğrencinin sistemin verdiği, sınıfında benzersiz 5 haneli şifresi olur.
-- İkinci çalıştırma şifreleri ve oturumları değiştirmez. Hiçbir işlevin çalıştırma izni açılmaz.
begin;

-- Giriş ve sıfırlama işlemleri geçiş bitene kadar bekler.
lock table public.students in access exclusive mode;

-- Mesaj satırları, etkinlik geçmişi ve saatlik temizlik işleri durur. Yalnız erişim yolları kaldırılır.
drop function if exists public.student_message_counts(text), public.student_messages(text, uuid),
  public.student_messages_with_wait(text, uuid), public.student_read_messages(text, uuid, uuid[]),
  public.student_send_message(text, uuid, uuid, text, text), public.student_send_outfit(text, uuid, uuid, jsonb);

-- Sınıf kilidi, aynı anda üretilen iki şifrenin çakışmasını önler.
create or replace function odev_private.new_pin(p_class_id uuid)
returns text language plpgsql set search_path = pg_catalog as $$
declare
  v_pin text;
begin
  perform pg_advisory_xact_lock(hashtextextended('ogrenci-sifresi:' || p_class_id, 0));
  loop
    -- 0–131071 eşit olasılıklıdır. Aralık dışı, tek rakamlı ve ardışık sayılar yeniden çekilir.
    v_pin := (10000 + ('x' || left(gen_random_uuid()::text, 8))::bit(32)::bigint % 131072)::text;
    exit when length(v_pin) = 5 and v_pin !~ '^(.)\1+$'
      and strpos('01234567890', v_pin) = 0 and strpos('09876543210', v_pin) = 0
      and not exists (select from public.students where class_id = p_class_id and pin = v_pin);
  end loop;
  return v_pin;
end;
$$;

alter table public.students drop constraint if exists students_pin_check;

-- Oturum satırı kalır. Bitişi açılış anına çekildiği için bekleyen istekler de geçersiz olur.
do $$
declare
  v_student record;
begin
  for v_student in select id, class_id from public.students where pin is null or pin !~ '^[1-9][0-9]{4}$' loop
    update public.students set pin = odev_private.new_pin(v_student.class_id) where id = v_student.id;
    update public.student_sessions set expires_at = created_at + interval '1 microsecond'
      where student_id = v_student.id;
  end loop;
end;
$$;

alter table public.students alter column pin set not null,
  add constraint students_pin_check check (pin ~ '^[1-9][0-9]{4}$' and pin !~ '^(.)\1+$'
    and strpos('01234567890', pin) = 0 and strpos('09876543210', pin) = 0);
create unique index if not exists students_class_pin_idx on public.students (class_id, pin);

-- Yeni hesap ve sınıf değişikliği, gönderilen değere bakmadan yeni şifre alır.
create or replace function odev_private.assign_pin()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  if tg_op = 'INSERT' or new.class_id is distinct from old.class_id then
    new.pin := odev_private.new_pin(new.class_id);
  end if;
  return new;
end;
$$;
create or replace trigger students_assign_pin before insert or update of class_id on public.students
for each row execute function odev_private.assign_pin();

revoke all on function odev_private.new_pin(uuid), odev_private.assign_pin() from public, anon, authenticated;

create or replace function public.teacher_reset_pin(p_student_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
begin
  select s.* into v_student from public.students s join public.classes c on c.id = s.class_id
    where s.id = p_student_id and c.teacher_id = auth.uid() for update of s for share of c;
  if not found then raise exception 'YETKISIZ'; end if;
  -- Öğrencinin eski şifresi hâlâ satırda olduğundan yenisi ondan da farklıdır.
  update public.students set pin = odev_private.new_pin(v_student.class_id) where id = p_student_id;
  delete from public.student_sessions where student_id = p_student_id;
  delete from public.login_attempts where student_id = p_student_id;
  perform odev_private.record_activity(v_student, 'pin_reset');
end;
$$;

-- 0035'ten farkı: öğrenci şifre belirleyemez, yalnız atanmış şifre kabul edilir.
create or replace function public.student_login(p_class_code text, p_student_id uuid, p_pin text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_now timestamptz;
  v_count integer;
  v_first timestamptz;
  v_last timestamptz;
  v_error text;
  v_token text;
begin
  select s.* into v_student from public.students s
  join public.classes c on c.id = s.class_id
  where c.code = p_class_code and s.id = p_student_id for update of s;
  if not found then raise exception 'PIN_HATALI'; end if;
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

  if p_pin is null or v_student.pin is distinct from p_pin then
    insert into public.login_attempts(student_id, at) values (p_student_id, v_now);
    select count(*) into v_count from public.login_attempts where student_id = p_student_id;
    v_error := case when v_count >= 5 then 'KILITLI' else 'PIN_HATALI' end;
    perform odev_private.record_activity(v_student, 'login_failed', v_error, v_now);
    perform set_config('response.status', case when v_count >= 5 then '429' else '403' end, true);
    return jsonb_build_object('code', v_error, 'message', v_error);
  end if;

  delete from public.student_sessions where student_id = p_student_id and expires_at <= v_now;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.student_sessions(token, student_id, expires_at)
    values (v_token, p_student_id, v_now + interval '60 days');
  perform odev_private.record_activity(v_student, 'login_ok', null, v_now);
  return jsonb_build_object('token', v_token);
end;
$$;

-- 0035'ten farkı: 'conversation' kabul edilmez.
create or replace function public.student_activity(p_token text, p_kind text, p_detail text, p_peer_id uuid, p_event_id uuid default null)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students := odev_private.lock_student(p_token);
  v_peer_name text;
  v_detail text;
begin
  -- Yetkili bir tekrar, ilk kayıt durduğu sürece ikinci kez yazılmaz.
  if p_event_id is not null and exists (select from odev_private.activity_events event
    where event.student_id = v_student.id and event.client_event_id = p_event_id) then
    return;
  end if;
  if p_kind is null or char_length(p_detail) > 120 or p_detail ~ '[[:cntrl:]]'
     or (p_kind = 'profile') is distinct from (p_peer_id is not null) then
    raise exception 'ETKINLIK_GECERSIZ';
  end if;

  case
    when p_kind = 'profile' and p_detail is null then
      select s.display_name into v_peer_name from public.students s
      where s.id = p_peer_id and s.class_id = v_student.class_id and s.id <> v_student.id;
      if not found then raise exception 'ARKADAS_YOK'; end if;
    when p_kind in ('homework_open', 'result', 'answers_view') then
      select a.title into v_detail from public.assignments a
      where a.id::text = p_detail and a.class_id = v_student.class_id and a.grade = v_student.grade;
      if not found then raise exception 'ETKINLIK_GECERSIZ'; end if;
    when p_kind in ('task_open', 'task_file', 'task_record', 'task_play', 'task_photo') then
      select t.title into v_detail from odev_private.individual_tasks t
      join odev_private.individual_task_recipients r on r.task_id = t.id and r.student_id = v_student.id
      where t.id::text = p_detail and t.class_id = v_student.class_id;
      if not found then raise exception 'ETKINLIK_GECERSIZ'; end if;
    when p_kind = 'question' and p_detail ~ '^[1-9][0-9]{0,3}$' then
      v_detail := p_detail || '. soru';
    when p_kind = 'answer' and p_detail ~ '^[1-9][0-9]{0,3} [A-D]$' then
      v_detail := split_part(p_detail, ' ', 1) || '. soru · ' || right(p_detail, 1);
    when p_kind in ('try_on', 'try_off', 'buy_open') and p_detail ~ '^[a-z][a-z0-9_]{0,119}$' then
      select i.name into v_detail from public.shop_items i where i.id = p_detail;
      -- Katalogda henüz bulunmayan bir önizleme de kaydedilir; istemcinin metni saklanmaz.
      if v_detail is null and p_kind = 'buy_open' then raise exception 'ETKINLIK_GECERSIZ'; end if;
    when p_kind = 'try_off' and p_detail is null then
      v_detail := 'Tüm denemeler';
    when p_kind = 'shop_tab' then
      v_detail := case p_detail
        when 'skin' then 'Ten rengi' when 'fshape' then 'Yüz şekli' when 'ears' then 'Kulak'
        when 'eyes' then 'Göz' when 'cheek' then 'Yanak' when 'hair' then 'Saç'
        when 'hcolor' then 'Saç rengi' when 'hat' then 'Şapka' when 'glasses' then 'Gözlük'
        when 'clothes' then 'Kıyafet' when 'ccolor' then 'Kıyafet rengi' when 'face' then 'Yüz'
        when 'mouth' then 'Ağız' when 'nose' then 'Burun' when 'brow' then 'Kaş'
        when 'eshape' then 'Göz biçimi' when 'pet' then 'Hayvan' when 'pose' then 'Poz'
        when 'bg' then 'Arka plan' when 'held' then 'Elimdeki eşya' end;
      if v_detail is null then raise exception 'ETKINLIK_GECERSIZ'; end if;
    when p_kind = 'shop_filter' then
      v_detail := case p_detail
        when 'kiz' then 'Kız' when 'erkek' then 'Erkek' when 'unisex' then 'Herkese uygun' when 'all' then 'Tümü' end;
      if v_detail is null then raise exception 'ETKINLIK_GECERSIZ'; end if;
    when p_kind in ('home', 'avatar', 'pet', 'shop_open', 'mirror', 'reward') and p_detail is null then
      null;
    else
      raise exception 'ETKINLIK_GECERSIZ';
  end case;

  -- Ekran hareketinin saati, isteğin sunucuya ulaştığı PostgreSQL işleminden gelir.
  insert into odev_private.activity_events
    (class_id, at, kind, student_id, student_name, peer_id, peer_name, detail, source, client_event_id)
  values (v_student.class_id, statement_timestamp(), p_kind, v_student.id, v_student.display_name, p_peer_id,
    v_peer_name, odev_private.activity_detail(v_detail), 'app', p_event_id)
  on conflict (student_id, client_event_id) where client_event_id is not null do nothing;
end;
$$;

-- 0035'ten farkı: sohbet olayları ve mesaj içeriği dönmez. Profil ziyaretleri 'messages' altında kalır.
create or replace function public.teacher_activity(
  p_class_id uuid, p_student_id uuid default null, p_peer_id uuid default null,
  p_category text default null, p_from timestamptz default null, p_until timestamptz default null,
  p_before text default null
)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog set timezone = 'UTC' as $$
declare
  v_before_id bigint;
  v_before_at timestamptz;
  v_before_us bigint;
  v_cursor_id text;
  v_after timestamptz := statement_timestamp() - interval '720 hours';
begin
  if not exists (select from public.classes c where c.id = p_class_id and c.teacher_id = auth.uid()) then
    raise exception 'YETKISIZ';
  end if;
  if p_before is not null then
    if p_before ~ '^[0-9]{1,18}/[1-9][0-9]{0,18}$' then
      v_cursor_id := split_part(p_before, '/', 2);
      if v_cursor_id::numeric > 9223372036854775807 then return '[]'::jsonb; end if;
      v_before_id := v_cursor_id::bigint;
      v_before_us := split_part(p_before, '/', 1)::bigint;
      -- UTC gün ve gün içindeki mikrosaniye ayrı tutulur, alt saniye değeri yuvarlanmaz.
      v_before_at := 'epoch'::timestamptz + (v_before_us / 86400000000) * interval '1 day'
        + (v_before_us % 86400000000) * interval '1 microsecond';
    else
      if p_before !~ '^[1-9][0-9]{0,18}$' then return '[]'::jsonb; end if;
      if p_before::numeric > 9223372036854775807 then return '[]'::jsonb; end if;
      select e.id, e.at into v_before_id, v_before_at from odev_private.activity_events e
      where e.id = p_before::bigint and e.class_id = p_class_id and e.at > v_after;
      if not found then return '[]'::jsonb; end if;
    end if;
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id::text, 'cursor', (extract(epoch from e.at) * 1000000)::bigint::text || '/' || e.id,
      'at', e.at, 'kind', e.kind,
      'student_id', e.student_id, 'student_name', e.student_name,
      'peer_id', e.peer_id, 'peer_name', e.peer_name,
      'detail', e.detail, 'source', e.source
    ) order by e.at desc, e.id desc), '[]'::jsonb)
    from (
      select a.* from odev_private.activity_events a
      where a.class_id = p_class_id and a.at > v_after
        and a.kind not in ('message_sent', 'message_read', 'conversation')
        and (p_student_id is null or p_student_id in (a.student_id, a.peer_id))
        and (p_peer_id is null or (a.peer_id is not null and p_peer_id in (a.student_id, a.peer_id)))
        and (p_category is null or a.category = p_category
          or (p_category = 'failures' and a.kind in ('login_failed', 'login_locked')))
        and (p_from is null or a.at >= p_from) and (p_until is null or a.at < p_until)
        and (v_before_id is null or (a.at, a.id) < (v_before_at, v_before_id))
      order by a.at desc, a.id desc limit 50
    ) e
  );
end;
$$;

notify pgrst, 'reload schema';

commit;
