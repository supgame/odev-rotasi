begin;

create extension if not exists pg_cron with schema pg_catalog;

create table odev_private.individual_tasks (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  instruction text not null check (char_length(instruction) between 1 and 4000),
  kind text not null check (kind in ('audio', 'photo')),
  closes_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp()
);
create index individual_tasks_class_idx on odev_private.individual_tasks (class_id, created_at desc);

create table odev_private.individual_task_recipients (
  task_id uuid not null references odev_private.individual_tasks(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  submitted_at timestamptz,
  primary key (task_id, student_id)
);
create index individual_task_recipients_student_idx on odev_private.individual_task_recipients (student_id);

-- Silinen medyadan sonra da teslim tarihi görünür.
create table odev_private.individual_task_media (
  task_id uuid not null,
  student_id uuid not null,
  mime text not null check (mime in ('image/jpeg', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg', 'audio/aac')),
  content bytea not null check (octet_length(content) between 1 and 1048576),
  expires_at timestamptz not null,
  primary key (task_id, student_id),
  foreign key (task_id, student_id)
    references odev_private.individual_task_recipients(task_id, student_id) on delete cascade
);
create index individual_task_media_expiry_idx on odev_private.individual_task_media (expires_at);

alter table odev_private.individual_tasks enable row level security;
alter table odev_private.individual_task_recipients enable row level security;
alter table odev_private.individual_task_media enable row level security;
revoke all on table odev_private.individual_tasks, odev_private.individual_task_recipients,
  odev_private.individual_task_media from public, anon, authenticated;

create function public.teacher_create_task(
  p_class_id uuid, p_student_ids uuid[], p_title text, p_instruction text,
  p_kind text, p_closes_at timestamptz
)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_task_id uuid;
  v_student_ids uuid[];
  v_title text := regexp_replace(p_title, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_instruction text := regexp_replace(p_instruction, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  perform 1 from public.classes where id = p_class_id and teacher_id = auth.uid() for share;
  if not found then raise exception 'YETKISIZ'; end if;
  if p_student_ids is null or cardinality(p_student_ids) = 0
     or v_title is null or char_length(v_title) not between 1 and 120
     or v_instruction is null or char_length(v_instruction) not between 1 and 4000
     or p_kind is null or p_kind not in ('audio', 'photo')
     or p_closes_at is null or not isfinite(p_closes_at) or p_closes_at <= clock_timestamp()
  then
    raise exception 'GOREV_GECERSIZ';
  end if;

  -- Atama sırasında seçilen öğrencilerin sınıfı değişemez.
  select array(select id from public.students
    where class_id = p_class_id and id = any(p_student_ids) order by id for share)
    into v_student_ids;
  if cardinality(v_student_ids) <> cardinality(p_student_ids) then
    raise exception 'GOREV_GECERSIZ';
  end if;

  insert into odev_private.individual_tasks (class_id, title, instruction, kind, closes_at)
    values (p_class_id, v_title, v_instruction, p_kind, p_closes_at)
    returning id into v_task_id;
  insert into odev_private.individual_task_recipients (task_id, student_id)
    select v_task_id, unnest(v_student_ids);
end;
$$;

create function public.teacher_tasks(p_class_id uuid)
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'title', t.title, 'instruction', t.instruction, 'kind', t.kind, 'closes_at', t.closes_at,
    'recipients', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'student_id', r.student_id, 'submitted_at', r.submitted_at,
        'expires_at', r.submitted_at + interval '168 hours'
      ) order by s.display_name, r.student_id), '[]'::jsonb)
      from odev_private.individual_task_recipients r
      join public.students s on s.id = r.student_id and s.class_id = t.class_id
      where r.task_id = t.id
    )
  ) order by t.created_at desc, t.id), '[]'::jsonb)
  from odev_private.individual_tasks t
  join public.classes c on c.id = t.class_id
  where t.class_id = p_class_id and c.teacher_id = auth.uid();
$$;

create function public.student_tasks(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_student_id uuid := odev_private.session_student(p_token);
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id, 'title', t.title, 'instruction', t.instruction, 'kind', t.kind,
      'closes_at', t.closes_at, 'submitted_at', r.submitted_at
    ) order by (r.submitted_at is null) desc, t.created_at desc, t.id), '[]'::jsonb)
    from odev_private.individual_task_recipients r
    join odev_private.individual_tasks t on t.id = r.task_id
    join public.students s on s.id = r.student_id and s.class_id = t.class_id
    where r.student_id = v_student_id and t.closes_at > statement_timestamp()
  );
end;
$$;

create function public.submit_task(p_token text, p_task_id uuid, p_media text)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students := odev_private.lock_student(p_token);
  v_kind text;
  v_closes_at timestamptz;
  v_submitted_at timestamptz;
  v_header text;
  v_encoded text;
  v_mime text;
  v_content bytea;
begin
  select t.kind, t.closes_at, r.submitted_at into v_kind, v_closes_at, v_submitted_at
  from odev_private.individual_tasks t
  join odev_private.individual_task_recipients r on r.task_id = t.id
  where t.id = p_task_id and t.class_id = v_student.class_id and r.student_id = v_student.id
  for share of t;
  if not found then raise exception 'SET_KAPALI'; end if;
  if v_submitted_at is not null then raise exception 'ZATEN_GONDERILDI'; end if;
  if clock_timestamp() >= v_closes_at then raise exception 'SET_KAPALI'; end if;

  if p_media is null or octet_length(p_media) > 1398359 then raise exception 'MEDYA_GECERSIZ'; end if;
  v_header := split_part(p_media, ',', 1);
  v_encoded := substr(p_media, length(v_header) + 2);
  if length(v_encoded) > 1398104 or v_encoded !~ '^[A-Za-z0-9+/]+={0,2}$'
     or (v_kind = 'photo' and v_header <> 'data:image/jpeg;base64')
     or (v_kind = 'audio' and v_header !~ '^data:audio/(webm|ogg|mp4|wav|mpeg|aac)(;codecs=[A-Za-z0-9.,_-]+)?;base64$')
  then
    raise exception 'MEDYA_GECERSIZ';
  end if;
  begin
    v_content := decode(v_encoded, 'base64');
  exception when invalid_parameter_value then
    raise exception 'MEDYA_GECERSIZ';
  end;
  if octet_length(v_content) not between 1 and 1048576 then raise exception 'MEDYA_GECERSIZ'; end if;
  if v_kind = 'photo' and (
    octet_length(v_content) < 4 or substring(v_content for 2) <> decode('ffd8', 'hex')
    or substring(v_content from octet_length(v_content) - 1) <> decode('ffd9', 'hex')
  ) then
    raise exception 'MEDYA_GECERSIZ';
  end if;
  v_mime := split_part(substr(v_header, 6), ';', 1);

  v_submitted_at := clock_timestamp();
  if v_submitted_at >= v_closes_at then raise exception 'SET_KAPALI'; end if;
  update odev_private.individual_task_recipients
    set submitted_at = v_submitted_at
    where task_id = p_task_id and student_id = v_student.id and submitted_at is null;
  if not found then raise exception 'ZATEN_GONDERILDI'; end if;
  insert into odev_private.individual_task_media (task_id, student_id, mime, content, expires_at)
    values (p_task_id, v_student.id, v_mime, v_content, v_submitted_at + interval '168 hours');
end;
$$;

create function public.teacher_task_media(p_task_id uuid, p_student_id uuid)
returns text language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_media text;
begin
  select 'data:' || m.mime || ';base64,' || replace(encode(m.content, 'base64'), E'\n', '')
  into v_media from odev_private.individual_task_media m
  join odev_private.individual_tasks t on t.id = m.task_id
  join public.classes c on c.id = t.class_id
  join public.students s on s.id = m.student_id and s.class_id = t.class_id
  where m.task_id = p_task_id and m.student_id = p_student_id
    and c.teacher_id = auth.uid() and m.expires_at > statement_timestamp();
  if not found then raise exception 'MEDYA_YOK'; end if;
  return v_media;
end;
$$;

create function public.teacher_delete_task(p_task_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog as $$
begin
  delete from odev_private.individual_tasks t using public.classes c
  where t.id = p_task_id and c.id = t.class_id and c.teacher_id = auth.uid();
  if not found then raise exception 'YETKISIZ'; end if;
end;
$$;

revoke all on function public.teacher_create_task(uuid, uuid[], text, text, text, timestamptz),
  public.teacher_tasks(uuid), public.teacher_task_media(uuid, uuid), public.teacher_delete_task(uuid),
  public.student_tasks(text), public.submit_task(text, uuid, text) from public, anon, authenticated;
grant execute on function public.teacher_create_task(uuid, uuid[], text, text, text, timestamptz),
  public.teacher_tasks(uuid), public.teacher_task_media(uuid, uuid), public.teacher_delete_task(uuid) to authenticated;
grant execute on function public.student_tasks(text), public.submit_task(text, uuid, text) to anon;

select cron.schedule('odev-rotasi-expired-task-media', '* * * * *',
  'delete from odev_private.individual_task_media where expires_at <= statement_timestamp()');

commit;
