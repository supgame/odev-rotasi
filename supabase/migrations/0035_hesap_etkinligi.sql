-- 0035: Sınıf mesajları doğrudan teslim edilir. Öğretmen kendi sınıfının 30 günlük hesap geçmişini görebilir.
begin;

create table odev_private.activity_events (
  id bigint generated always as identity primary key,
  class_id uuid not null references public.classes(id) on delete cascade,
  at timestamptz not null default clock_timestamp(),
  kind text not null,
  category text generated always as (
    case
      when kind in ('login_ok', 'login_first', 'login_failed', 'login_locked', 'logout', 'pin_reset') then 'login'
      when kind in ('message_sent', 'message_read', 'profile', 'conversation') then 'messages'
      when kind in ('homework_open', 'question', 'answer', 'submission', 'result', 'answers_view',
        'task_open', 'task_submit', 'task_file', 'task_record', 'task_play', 'task_photo') then 'homework'
      when kind in ('shop_open', 'shop_tab', 'shop_filter', 'try_on', 'try_off', 'mirror',
        'buy_open', 'buy', 'equip', 'unequip') then 'shop'
      when kind in ('home', 'avatar', 'pet', 'gender', 'stars', 'reward', 'teacher_update') then 'other'
    end
  ) stored not null,
  -- Hesap adı değişse veya hesap silinse de eski olayın kimliği ve adı korunur.
  student_id uuid not null,
  student_name text not null,
  peer_id uuid,
  peer_name text,
  detail text check (char_length(detail) <= 120),
  source text not null check (source in ('server', 'app')),
  client_event_id uuid check (client_event_id is null or source = 'app'),
  -- Metin yalnız mesaj tablosunda durur ve süresi dolduğunda geçmişle birlikte silinir.
  message_id uuid references odev_private.classmate_messages(id) on delete cascade,
  check ((peer_id is null) = (peer_name is null)),
  check (message_id is null or kind in ('message_sent', 'message_read'))
);
create index activity_events_class_time_idx on odev_private.activity_events (class_id, at desc, id desc);
create index activity_events_time_idx on odev_private.activity_events (at);
create unique index activity_events_client_idx on odev_private.activity_events (student_id, client_event_id)
  where client_event_id is not null;
create index activity_events_message_idx on odev_private.activity_events (message_id) where message_id is not null;
alter table odev_private.activity_events enable row level security;
revoke all on table odev_private.activity_events from public, anon, authenticated;
revoke all on sequence odev_private.activity_events_id_seq from public, anon, authenticated;

create function odev_private.activity_detail(p_text text)
returns text language sql immutable set search_path = pg_catalog as $$
  select nullif(left(btrim(regexp_replace(regexp_replace(p_text, U&'[\007F-\009F]', ' ', 'g'),
    '[[:cntrl:][:space:]]+', ' ', 'g')), 120), '');
$$;

create function odev_private.record_activity(
  p_student public.students, p_kind text, p_detail text default null, p_at timestamptz default clock_timestamp()
)
returns void language sql set search_path = pg_catalog as $$
  insert into odev_private.activity_events (class_id, at, kind, student_id, student_name, detail, source)
  values (p_student.class_id, p_at, p_kind, p_student.id, p_student.display_name,
    odev_private.activity_detail(p_detail), 'server');
$$;

alter table odev_private.classmate_messages drop constraint classmate_messages_body_check;
alter table odev_private.classmate_messages add constraint classmate_messages_body_check
  check (octet_length(body) between 1 and 65536);
drop function public.teacher_pending_messages(uuid);
drop function public.teacher_review_message(uuid, boolean);

-- Taşınmış hesaplara ya da ilk PIN'ini oluşturmamış alıcıya geçmişten mesaj açılmaz.
update odev_private.classmate_messages m
set status = 'approved', delivered_at = statement_timestamp()
where m.status = 'pending' and m.expires_at > statement_timestamp()
  and exists (select from public.students s where s.id = m.sender_id and s.class_id = m.class_id)
  and exists (select from public.students s
    where s.id = m.recipient_id and s.class_id = m.class_id and s.pin is not null);
drop index odev_private.classmate_messages_pending_idx;

-- Son 30 günden veritabanında hâlâ mevcut olan kayıtlar. Silinmiş giriş ve okuma geçmişi türetilemez.
insert into odev_private.activity_events
  (class_id, at, kind, student_id, student_name, peer_id, peer_name, source, message_id)
select m.class_id, entry.at, entry.kind, entry.student_id, entry.student_name,
  entry.peer_id, entry.peer_name, 'server', m.id
from odev_private.classmate_messages m
join public.students s on s.id = m.sender_id and s.class_id = m.class_id
join public.students r on r.id = m.recipient_id and r.class_id = m.class_id
cross join lateral (values
  (coalesce(m.delivered_at, m.created_at), 'message_sent', s.id, s.display_name, r.id, r.display_name),
  (m.read_at, 'message_read', r.id, r.display_name, s.id, s.display_name)
) entry(at, kind, student_id, student_name, peer_id, peer_name)
where m.expires_at > statement_timestamp() and entry.at > statement_timestamp() - interval '720 hours'
  and entry.at <= statement_timestamp()
order by entry.at, m.id, entry.kind;

-- Oturum veya ortak ödev teslimi varken hesabın sınıfı değişemez.
-- Eski PIN denemesi ve alışverişte sınıf bilgisi yoktur. İlk saklanan dayanak öncesine gidilmez.
with fixed_class_since as (
  select anchor.student_id, min(anchor.at) as since
  from (
    -- Eski giriş RPC'si bitiş zamanını sunucuda, PIN kontrolü sırasında hesaplar.
    select student_id, greatest(created_at, expires_at - interval '60 days') as at
    from public.student_sessions
    union all
    select sub.student_id, sub.created_at
    from public.submissions sub
    join public.assignments a on a.id = sub.assignment_id
    join public.students s on s.id = sub.student_id and s.class_id = a.class_id
  ) anchor
  where isfinite(anchor.at)
  group by anchor.student_id
)
insert into odev_private.activity_events (class_id, at, kind, student_id, student_name, detail, source)
select s.class_id, history.at, history.kind, s.id, s.display_name, odev_private.activity_detail(history.detail), 'server'
from (
  select student_id, created_at as at, 'login_ok' as kind, null::text as detail, null::uuid as class_id
  from public.student_sessions
  union all
  select sub.student_id, sub.created_at, 'submission', a.title, a.class_id
    from public.submissions sub join public.assignments a on a.id = sub.assignment_id
  union all
  select r.student_id, r.submitted_at, 'task_submit', t.title, t.class_id
    from odev_private.individual_task_recipients r join odev_private.individual_tasks t on t.id = r.task_id
  union all
  select attempt.student_id, attempt.at, 'login_failed', null, null
    from public.login_attempts attempt
    join fixed_class_since known on known.student_id = attempt.student_id and attempt.at >= known.since
  union all
  select p.student_id, p.created_at, 'buy', i.name, null
    from public.purchases p join public.shop_items i on i.id = p.item_id
    join fixed_class_since known on known.student_id = p.student_id and p.created_at >= known.since
) history
join public.students s on s.id = history.student_id
  and (history.class_id is null or history.class_id = s.class_id)
where history.at > statement_timestamp() - interval '720 hours'
  and history.at <= statement_timestamp();

create function odev_private.audit_message()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  if tg_op = 'INSERT' then
    insert into odev_private.activity_events
      (class_id, at, kind, student_id, student_name, peer_id, peer_name, source, message_id)
    select new.class_id, coalesce(new.delivered_at, new.created_at), 'message_sent',
      s.id, s.display_name, r.id, r.display_name, 'server', new.id
    from public.students s join public.students r on r.class_id = s.class_id
    where s.class_id = new.class_id and s.id = new.sender_id and r.id = new.recipient_id;
  elsif old.read_at is null and new.read_at is not null then
    insert into odev_private.activity_events
      (class_id, at, kind, student_id, student_name, peer_id, peer_name, source, message_id)
    select new.class_id, new.read_at, 'message_read',
      r.id, r.display_name, s.id, s.display_name, 'server', new.id
    from public.students s join public.students r on r.class_id = s.class_id
    where s.class_id = new.class_id and s.id = new.sender_id and r.id = new.recipient_id;
  end if;
  return null;
end;
$$;
create trigger classmate_messages_activity after insert or update of read_at on odev_private.classmate_messages
for each row execute function odev_private.audit_message();

-- Mesajın süresi ve teslim/okuma olaylarının süresi farklı günlerde dolabilir.
create function odev_private.detach_expired_message_activity()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  if old.expires_at <= clock_timestamp() then
    update odev_private.activity_events set message_id = null
    where message_id = old.id and at > statement_timestamp() - interval '720 hours';
  end if;
  return old;
end;
$$;
create trigger classmate_messages_keep_recent_activity before delete on odev_private.classmate_messages
for each row execute function odev_private.detach_expired_message_activity();

create or replace function public.student_send_message(p_token text, p_peer_id uuid, p_client_id uuid, p_note text, p_text text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_me uuid := odev_private.session_student(p_token);
  v_student public.students;
  v_text text;
  v_now timestamptz;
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
    return odev_private.message_view(v_row, v_student.id);
  end if;

  v_now := clock_timestamp();
  if exists (select from odev_private.classmate_messages
    where sender_id = v_student.id and recipient_id = p_peer_id
      and note = p_note and created_at > v_now - interval '10 minutes') then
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

  perform odev_private.purge_messages();
  insert into odev_private.classmate_messages
    (client_id, class_id, sender_id, recipient_id, note, body, status, created_at, delivered_at, expires_at)
  values (p_client_id, v_student.class_id, v_student.id, p_peer_id, p_note, v_text,
    'approved', v_now, v_now, v_now + interval '720 hours')
  returning * into v_row;
  return odev_private.message_view(v_row, v_student.id);
end;
$$;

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

  if p_pin is null or p_pin !~ '^[0-9]{4}$'
     or (v_student.pin is not null and v_student.pin <> p_pin) then
    insert into public.login_attempts(student_id, at) values (p_student_id, v_now);
    select count(*) into v_count from public.login_attempts where student_id = p_student_id;
    v_error := case when v_count >= 5 then 'KILITLI' else 'PIN_HATALI' end;
    perform odev_private.record_activity(v_student, 'login_failed', v_error, v_now);
    perform set_config('response.status', case when v_count >= 5 then '429' else '403' end, true);
    return jsonb_build_object('code', v_error, 'message', v_error);
  end if;

  if v_student.pin is null then
    update public.students set pin = p_pin where id = p_student_id;
  end if;
  delete from public.student_sessions where student_id = p_student_id and expires_at <= v_now;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.student_sessions(token, student_id, expires_at)
    values (v_token, p_student_id, v_now + interval '60 days');
  perform odev_private.record_activity(v_student,
    case when v_student.pin is null then 'login_first' else 'login_ok' end, null, v_now);
  return jsonb_build_object('token', v_token);
end;
$$;

create or replace function public.student_logout(p_token text)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_expires timestamptz;
begin
  select s.* into v_student from public.students s
  join public.student_sessions sess on sess.student_id = s.id
  where sess.token = p_token for update of s;
  if not found then return; end if;
  delete from public.student_sessions where token = p_token returning expires_at into v_expires;
  if v_expires > statement_timestamp() then
    perform odev_private.record_activity(v_student, 'logout');
  end if;
end;
$$;

create or replace function public.teacher_reset_pin(p_student_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_next text;
  v_sample integer;
begin
  select s.* into v_student from public.students s join public.classes c on c.id = s.class_id
    where s.id = p_student_id and c.teacher_id = auth.uid() for update of s for share of c;
  if not found then raise exception 'YETKISIZ'; end if;
  if exists (select from odev_private.classmate_messages
      where (recipient_id = p_student_id or sender_id = p_student_id) and expires_at > clock_timestamp()) then
    loop
      v_sample := ('x' || left(gen_random_uuid()::text, 4))::bit(16)::integer;
      if v_sample >= 60000 then continue; end if;
      v_next := lpad((v_sample % 10000)::text, 4, '0');
      exit when v_next is distinct from v_student.pin;
    end loop;
  end if;
  update public.students set pin = v_next where id = p_student_id;
  delete from public.student_sessions where student_id = p_student_id;
  delete from public.login_attempts where student_id = p_student_id;
  perform odev_private.record_activity(v_student, 'pin_reset');
end;
$$;

create function odev_private.audit_student_write()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_kind text;
  v_detail text;
begin
  case tg_table_name
    when 'purchases' then
      v_kind := 'buy';
      select i.name into v_detail from public.shop_items i where i.id = new.item_id;
    when 'submissions' then
      v_kind := 'submission';
      select a.title || case when new.source = 'kagit' then ' (kâğıt)' else '' end into v_detail
      from public.assignments a where a.id = new.assignment_id;
    when 'individual_task_recipients' then
      v_kind := 'task_submit';
      select t.title into v_detail from odev_private.individual_tasks t where t.id = new.task_id;
  end case;
  select s.* into strict v_student from public.students s where s.id = new.student_id;
  perform odev_private.record_activity(v_student, v_kind, v_detail);
  return null;
end;
$$;

create trigger purchases_activity after insert on public.purchases
for each row execute function odev_private.audit_student_write();
create trigger submissions_activity after insert on public.submissions
for each row execute function odev_private.audit_student_write();
create trigger task_submission_activity after update of submitted_at on odev_private.individual_task_recipients
for each row when (old.submitted_at is null and new.submitted_at is not null)
execute function odev_private.audit_student_write();

create function odev_private.audit_student_account()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students := case when tg_op = 'DELETE' then old else new end;
  v_changes text[] := array[]::text[];
begin
  if tg_op = 'UPDATE' then
    if new.equipped is distinct from old.equipped then
      -- Sadece katalog ürünleri. Çok parçalı değişiklik ve eski ürünün çıkışı ayrı görünür.
      perform odev_private.record_activity(new, changes.kind, i.name)
      from (
        select 'unequip' as kind, part.item from jsonb_each_text(old.equipped) part(slot, item)
          where new.equipped->>part.slot is distinct from part.item
        union all
        select 'equip' as kind, part.item from jsonb_each_text(new.equipped) part(slot, item)
          where old.equipped->>part.slot is distinct from part.item
      ) changes join public.shop_items i on i.id = changes.item;
    end if;
    if new.gender is distinct from old.gender then
      perform odev_private.record_activity(new, 'gender', case new.gender when 'kiz' then 'Kız' when 'erkek' then 'Erkek' end);
    end if;
    if new.stars_bonus is distinct from old.stars_bonus then
      perform odev_private.record_activity(new, 'stars', (new.stars_bonus::bigint - old.stars_bonus)::text);
    end if;
  end if;

  if not exists (select from public.classes c where c.id = v_student.class_id and c.teacher_id = auth.uid()) then
    return null;
  end if;
  if tg_op = 'INSERT' then
    perform odev_private.record_activity(new, 'teacher_update', 'Hesap oluşturuldu');
  elsif tg_op = 'DELETE' then
    perform odev_private.record_activity(old, 'teacher_update', 'Hesap silindi');
  else
    if new.display_name is distinct from old.display_name then v_changes := array_append(v_changes, 'Ad'); end if;
    if new.grade is distinct from old.grade then v_changes := array_append(v_changes, 'Sınıf düzeyi'); end if;
    if new.class_id is distinct from old.class_id then v_changes := array_append(v_changes, 'Sınıf'); end if;
    if new.animal is distinct from old.animal then v_changes := array_append(v_changes, 'Hayvan'); end if;
    if cardinality(v_changes) > 0 then
      perform odev_private.record_activity(new, 'teacher_update', array_to_string(v_changes, ', '));
    end if;
  end if;
  return null;
end;
$$;
create trigger student_account_activity after insert or update or delete on public.students
for each row execute function odev_private.audit_student_account();

create function public.student_activity(p_token text, p_kind text, p_detail text, p_peer_id uuid, p_event_id uuid default null)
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
     or (p_kind in ('profile', 'conversation')) is distinct from (p_peer_id is not null) then
    raise exception 'ETKINLIK_GECERSIZ';
  end if;

  case
    when p_kind in ('profile', 'conversation') and p_detail is null then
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

create function public.teacher_activity(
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
      'detail', case when e.kind = 'message_sent' and m.status <> 'approved' then m.status else e.detail end,
      'text', m.body, 'note', m.note,
      'read_at', case when e.kind = 'message_read' then e.at else m.read_at end, 'source', e.source
    ) order by e.at desc, e.id desc), '[]'::jsonb)
    from (
      select a.* from odev_private.activity_events a
      where a.class_id = p_class_id and a.at > v_after
        and (p_student_id is null or p_student_id in (a.student_id, a.peer_id))
        and (p_peer_id is null or (a.peer_id is not null and p_peer_id in (a.student_id, a.peer_id)))
        and (p_category is null or a.category = p_category
          or (p_category = 'correspondence' and a.kind = 'message_sent')
          or (p_category = 'failures' and a.kind in ('login_failed', 'login_locked')))
        and (p_from is null or a.at >= p_from) and (p_until is null or a.at < p_until)
        and (v_before_id is null or (a.at, a.id) < (v_before_at, v_before_id))
      order by a.at desc, a.id desc limit 50
    ) e
    left join odev_private.classmate_messages m on m.id = e.message_id and m.class_id = e.class_id
      and m.expires_at > statement_timestamp()
  );
end;
$$;

create function odev_private.purge_activity()
returns void language sql security definer set search_path = pg_catalog as $$
  delete from odev_private.activity_events where id in (
    select id from odev_private.activity_events
    where at <= statement_timestamp() - interval '720 hours' for update skip locked
  );
  delete from public.login_attempts where ctid in (
    select ctid from public.login_attempts
    where at <= statement_timestamp() - interval '720 hours' for update skip locked
  );
$$;

revoke all on function odev_private.activity_detail(text),
  odev_private.record_activity(public.students, text, text, timestamptz),
  odev_private.audit_message(), odev_private.detach_expired_message_activity(),
  odev_private.audit_student_write(), odev_private.audit_student_account(),
  odev_private.purge_activity(), public.student_activity(text, text, text, uuid, uuid),
  public.teacher_activity(uuid, uuid, uuid, text, timestamptz, timestamptz, text)
from public, anon, authenticated;
grant execute on function public.student_activity(text, text, text, uuid, uuid) to anon;
grant execute on function public.teacher_activity(uuid, uuid, uuid, text, timestamptz, timestamptz, text) to authenticated;

select cron.schedule('odev-rotasi-expired-activity', '23 * * * *', 'select odev_private.purge_activity()');
notify pgrst, 'reload schema';

commit;
