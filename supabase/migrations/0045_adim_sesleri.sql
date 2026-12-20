-- Sesli bireysel ödevin ilk kaydı 0027 medya tablosunda, sonraki kayıtları sıra ile saklanır.
begin;

-- Eski görevlere geriye dönük kayıt sayısı atanmaz.
alter table odev_private.individual_tasks add column expected_clips smallint
  check (expected_clips is null or (kind = 'audio' and expected_clips between 1 and 16));

-- Yalnız yeni sesli atamalarda adım sayısı zorunludur; eski satırlara dokunulmaz.
create function odev_private.require_task_clip_count()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  raise exception 'GOREV_GECERSIZ';
end;
$$;
create trigger individual_task_require_clip_count
  before insert on odev_private.individual_tasks for each row
  when (new.kind = 'audio' and new.expected_clips is null)
  execute function odev_private.require_task_clip_count();

create table odev_private.individual_task_clips (
  task_id uuid not null,
  student_id uuid not null,
  clip_no smallint not null check (clip_no between 2 and 16),
  mime text not null check (mime in ('audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg', 'audio/aac')),
  content bytea not null check (octet_length(content) between 1 and 1048576),
  primary key (task_id, student_id, clip_no),
  foreign key (task_id, student_id)
    references odev_private.individual_task_media(task_id, student_id) on delete cascade
);
alter table odev_private.individual_task_clips enable row level security;
revoke all on table odev_private.individual_task_clips from public, anon, authenticated;

-- Yeni sesli görevde öğretmenin belirlediği adım sayısı korunur.
create function public.teacher_create_audio_task(
  p_class_id uuid, p_student_ids uuid[], p_title text, p_instruction text,
  p_closes_at timestamptz, p_expected_clips integer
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
     or p_closes_at is null or not isfinite(p_closes_at) or p_closes_at <= clock_timestamp()
     or p_expected_clips is null or p_expected_clips not between 1 and 16
  then
    raise exception 'GOREV_GECERSIZ';
  end if;

  select array(select id from public.students
    where class_id = p_class_id and id = any(p_student_ids) order by id for share)
    into v_student_ids;
  if cardinality(v_student_ids) <> cardinality(p_student_ids) then
    raise exception 'GOREV_GECERSIZ';
  end if;

  insert into odev_private.individual_tasks (class_id, title, instruction, kind, closes_at, expected_clips)
    values (p_class_id, v_title, v_instruction, 'audio', p_closes_at, p_expected_clips)
    returning id into v_task_id;
  insert into odev_private.individual_task_recipients (task_id, student_id)
    select v_task_id, unnest(v_student_ids);
end;
$$;

-- Eski tekil RPC de aynı tablonun ilk kaydını yazar. İşlem sonunda tüm
-- kayıtları sayarak eksik veya fazla adımla yapılmış teslimi geri al.
create function odev_private.check_task_clip_count()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_expected smallint;
begin
  select t.expected_clips into v_expected
  from odev_private.individual_task_media m
  join odev_private.individual_tasks t on t.id = m.task_id
  where m.task_id = new.task_id and m.student_id = new.student_id;
  if v_expected is not null and v_expected <> (
    select 1 + count(*) from odev_private.individual_task_clips c
    where c.task_id = new.task_id and c.student_id = new.student_id
  ) then
    raise exception 'MEDYA_GECERSIZ';
  end if;
  return null;
end;
$$;
create constraint trigger individual_task_clip_count
  after insert on odev_private.individual_task_media
  deferrable initially deferred for each row
  execute function odev_private.check_task_clip_count();

create function public.submit_task_clips(p_token text, p_task_id uuid, p_clips text[])
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students := odev_private.lock_student(p_token);
  v_audio_header constant text := '^data:audio/(webm|ogg|mp4|wav|mpeg|aac)(;codecs=[A-Za-z0-9.,_-]+)?;base64$';
  v_header text;
  v_encoded text;
  v_content bytea;
  v_contents bytea[] := array[]::bytea[];
  v_mimes text[] := array[]::text[];
begin
  if p_clips is null or array_ndims(p_clips) is distinct from 1
     or array_lower(p_clips, 1) <> 1 or cardinality(p_clips) not between 2 and 16 then
    raise exception 'MEDYA_GECERSIZ';
  end if;
  -- İlk kayıt ses olmak zorunda. Görev türünü ve tek teslimi 0027 işlevi denetler.
  if p_clips[1] is null or octet_length(p_clips[1]) > 1398359
     or split_part(p_clips[1], ',', 1) !~ v_audio_header then
    raise exception 'MEDYA_GECERSIZ';
  end if;

  -- Teslim tarihi yazılmadan önce sonraki kayıtları da doğrula.
  for i in 2..cardinality(p_clips) loop
    if p_clips[i] is null or octet_length(p_clips[i]) > 1398359 then
      raise exception 'MEDYA_GECERSIZ';
    end if;
    v_header := split_part(p_clips[i], ',', 1);
    v_encoded := substr(p_clips[i], length(v_header) + 2);
    if v_header !~ v_audio_header or length(v_encoded) > 1398104
       or v_encoded !~ '^[A-Za-z0-9+/]+={0,2}$' then
      raise exception 'MEDYA_GECERSIZ';
    end if;
    begin
      v_content := decode(v_encoded, 'base64');
    exception when invalid_parameter_value then
      raise exception 'MEDYA_GECERSIZ';
    end;
    if octet_length(v_content) not between 1 and 1048576 then
      raise exception 'MEDYA_GECERSIZ';
    end if;
    v_contents := array_append(v_contents, v_content);
    v_mimes := array_append(v_mimes, split_part(substr(v_header, 6), ';', 1));
  end loop;

  perform public.submit_task(p_token, p_task_id, p_clips[1]);
  insert into odev_private.individual_task_clips (task_id, student_id, clip_no, mime, content)
    select p_task_id, v_student.id, i + 1, v_mimes[i], v_contents[i]
    from generate_subscripts(v_contents, 1) i;
end;
$$;

create function public.teacher_task_clips(p_task_id uuid, p_student_id uuid)
returns text[] language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_first text := public.teacher_task_media(p_task_id, p_student_id);
begin
  -- İlk kaydın sınıf sahibi ve 168 saat denetimi tüm kayıtları kapsar.
  return array[v_first] || array(
    select 'data:' || c.mime || ';base64,' || replace(encode(c.content, 'base64'), E'\n', '')
    from odev_private.individual_task_clips c
    where c.task_id = p_task_id and c.student_id = p_student_id
    order by c.clip_no
  );
end;
$$;

revoke all on function public.submit_task_clips(text, uuid, text[]),
  public.teacher_task_clips(uuid, uuid),
  public.teacher_create_audio_task(uuid, uuid[], text, text, timestamptz, integer),
  odev_private.check_task_clip_count(), odev_private.require_task_clip_count() from public, anon, authenticated;
grant execute on function public.submit_task_clips(text, uuid, text[]) to anon;
grant execute on function public.teacher_task_clips(uuid, uuid),
  public.teacher_create_audio_task(uuid, uuid[], text, text, timestamptz, integer) to authenticated;

notify pgrst, 'reload schema';

commit;
