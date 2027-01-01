-- 0058: Sınıfın son kupası ve geçmiş Çarpma derecelerinin tek seferlik ödemesi.
-- Bu dosya ödev açmaz ve ödeme yapmaz. Aktif tur varsa aynı geçişi tur bitince çalıştır.
begin;
set local lock_timeout = '4s';

-- 0054'te kayıt önce öğrenciyi, sonra turu kilitler. Devam eden yazıları bekle.
-- 0054 süreyi öğrenci kilidinden önce ölçer. Bu geçişin BAŞINDA devam eden
-- bir tur varsa kilit beklerken süresi dolsa bile geçişi iptal et. Böylece
-- arkamızda bekleyen, zamanında ulaşmış son cevabı 0054 kaydedebilir.
-- Daha önce yürütme izni almış eski çağrılar kapanan arşive yazamaz.
lock table public.students in exclusive mode;
lock table odev_private.multiplication_runs in access exclusive mode;
do $$ begin
  if exists (select from odev_private.multiplication_runs
      where seconds is null and started_at + interval '300 seconds' > transaction_timestamp()) then
    raise exception 'CARPMA_TURU_AKTIF';
  end if;
end $$;
create or replace function odev_private.multiplication_closed()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  raise exception 'OYUN_YOK';
end;
$$;
revoke all on function odev_private.multiplication_closed() from public, anon, authenticated;
create or replace trigger multiplication_closed before insert or update on odev_private.multiplication_runs
  for each statement execute function odev_private.multiplication_closed();

-- Eski istemciler sıralamayı da tur kaydetme yoluyla alamaz. 0052'deki kesinleşmiş
-- buz puanlarına, ice_credit hesabına, ödevlere ve diğer oyunlara dokunulmaz.
revoke all on function public.multiplication_race(text,text,jsonb),
  public.teacher_multiplication_ranks(text), public.student_ice_prizes(text),
  public.save_star_round(text,uuid,jsonb) from public, anon, authenticated;

-- 0056'daki öğretmen, sınıf, profil, PIN ve önizleme kontrolleri aynı kalır.
create or replace function public.teacher_test_login(p_class_code text,p_student_id uuid,p_pin text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  result jsonb;
  cid uuid;
begin
  select c.id into cid from public.classes c join public.students s on s.class_id=c.id
    join odev_private.test_profiles t on t.student_id=s.id
    where c.code=p_class_code and c.teacher_id=auth.uid() and t.student_id=p_student_id for share of c;
  if not found then raise exception 'YETKISIZ'; end if;
  result := odev_private.profile_login(p_class_code,p_student_id,p_pin,true);
  if not result ? 'test_profile' then return result; end if;
  return result || jsonb_build_object('snapshot',odev_private.preview_for_teacher(cid,p_student_id));
end;
$$;

-- Sınıfın tamamı tek işlemde kesinleşir. Sonradan bir hesap taşınır veya silinirse
-- yeniden sıralama yapıp başka birine ikinci kez ödül verme.
create table if not exists odev_private.multiplication_settlements (
  class_id uuid primary key references public.classes(id) on delete cascade,
  settled_at timestamptz not null
);
create table if not exists odev_private.multiplication_awards (
  student_id uuid primary key references public.students(id) on delete cascade,
  class_id uuid not null references odev_private.multiplication_settlements(class_id) on delete cascade,
  place smallint not null check (place between 1 and 3),
  stars smallint not null check (stars = odev_private.ice_stars(place))
);
alter table odev_private.multiplication_settlements enable row level security;
alter table odev_private.multiplication_awards enable row level security;
revoke all on odev_private.multiplication_settlements, odev_private.multiplication_awards
  from public, anon, authenticated;

-- Yalnız veritabanı yöneticisi doğrulanmış TEK şubenin UUID'si ile çağırır.
-- Dönen sayı bu çağrıda ödeme alan kişi sayısıdır. Tekrarında sıfır döner.
create or replace function odev_private.settle_multiplication(p_class_id uuid)
returns integer language plpgsql security invoker set search_path = pg_catalog as $$
declare
  paid integer;
  ts timestamptz;
begin
  if current_setting('transaction_isolation') not in ('read committed','read uncommitted') then
    raise exception 'CARPMA_YENIDEN_DENE' using errcode = '40001';
  end if;
  perform from public.classes where id=p_class_id for update;
  if not found then raise exception 'SINIF_YOK'; end if;
  if exists (select from odev_private.multiplication_settlements where class_id=p_class_id) then
    return 0;
  end if;
  perform s.id from public.students s join odev_private.multiplication_runs r on r.student_id=s.id
    where r.class_id=p_class_id order by s.id for update of s,r;
  ts := clock_timestamp();
  if exists (select from odev_private.multiplication_runs where class_id=p_class_id
     and seconds is null and started_at + interval '300 seconds' > ts) then
    raise exception 'CARPMA_TURU_AKTIF';
  end if;
  insert into odev_private.multiplication_settlements values (p_class_id,ts);
  with ranked as (
    select s.id, rank() over (order by r.correct desc, coalesce(r.seconds,300)) as place
    from odev_private.multiplication_runs r
    join odev_private.players s on s.id=r.student_id and s.class_id=r.class_id and s.grade=4
    where r.class_id=p_class_id
  ), credited as (
    insert into odev_private.multiplication_awards(student_id,class_id,place,stars)
      select id,p_class_id,place,odev_private.ice_stars(place) from ranked where place<=3
      returning student_id,stars
  )
  update public.students s set stars_bonus=s.stars_bonus+c.stars
    from credited c where s.id=c.student_id;
  get diagnostics paid = row_count;
  return paid;
end;
$$;
revoke all on function odev_private.settle_multiplication(uuid) from public, anon, authenticated;

-- 0057 ile aynı biçimdeki yeni altı soruluk kupalar için, ilk teslimden önce burada
-- bir kayıt açılır. Ödevin kimliği ve imzası birlikte gerekir. Takvim ve şube
-- ödevden gelir. Kupa kaydı yalnız başına ödev oluşturmaz veya öğrenciyi atamaz.
create or replace function odev_private.valid_cup_key(sizes integer[], answers integer[])
returns boolean language sql immutable set search_path = pg_catalog as $$
  select array_dims(sizes) = '[1:6]' and array_dims(answers) = '[1:6]'
     and not exists (select from generate_series(1,6) i
        where (sizes[i] >= 2 and answers[i] between 0 and sizes[i]-1) is not true);
$$;
create table if not exists odev_private.cup_events (
  assignment_id uuid primary key,
  grade integer not null check (grade in (3,4)),
  title text not null check (btrim(title) <> ''),
  signature text not null check (signature ~ '^[0-9a-f]{64}$'),
  sizes integer[] not null,
  answers integer[] not null,
  check (odev_private.valid_cup_key(sizes, answers) is true)
);
alter table odev_private.cup_events enable row level security;
revoke all on odev_private.cup_events from public, anon, authenticated;
insert into odev_private.cup_events(assignment_id,grade,title,signature,sizes,answers) values
  ('0de60031-2026-4dec-a003-000000000040',3,'Bilgi Kupası','b1588c1366b24e445c41dd392efdc52586a9ef61df763e189ebe3c5edc519d17',array[3,4,3,4,4,4],array[1,2,2,0,2,1]),
  ('0de60031-2026-4dec-a004-000000000050',4,'Bilgi Kupası','088c34d695966b1870df1779aa792c929145e903e329f760d92c0db417701d08',array[4,3,3,4,4,4],array[1,0,2,0,2,1])
on conflict (assignment_id) do nothing;

create or replace function odev_private.winter_package(a public.assignments)
returns boolean language sql stable set search_path = pg_catalog as $$
  select a.previous_questions is null and exists (
    select from odev_private.cup_events e where e.assignment_id=a.id and e.grade=a.grade
      and e.signature=(select encode(sha256(convert_to(jsonb_agg(jsonb_build_array(
          q->'id',q->'type',q->'text',q->'options') order by pos)::text, 'UTF8')), 'hex')
        from jsonb_array_elements(a.questions) with ordinality t(q,pos)));
$$;
-- Diğer ödevler için kupa doğrulayıcısını çağırma. Kayıtlı paketlerde 0057
-- ile aynı denetimleri teslim anında uygula, yalnız puansız katılım satırı aç.
create or replace function odev_private.winter_entry()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  if not exists (select from odev_private.cup_events where assignment_id=new.assignment_id) then
    return null;
  end if;
  insert into odev_private.winter_scores(submission_id)
    select new.id from public.assignments a
    where a.id=new.assignment_id and odev_private.winter_package(a)
      and odev_private.winter_complete(new,a.questions)
      and exists (select from odev_private.players s where s.id=new.student_id
                  and s.class_id=a.class_id and s.grade=a.grade);
  return null;
end;
$$;
create or replace trigger winter_entry after insert on public.submissions
  for each row when (new.source='online') execute function odev_private.winter_entry();

create or replace function odev_private.current_cup_id(p_class uuid, p_grade integer, p_at timestamptz)
returns uuid language sql stable set search_path = pg_catalog as $$
  select a.id from public.assignments a join odev_private.cup_events e on e.assignment_id=a.id
    where a.class_id=p_class and a.grade=p_grade and a.opens_at<=p_at
      and odev_private.winter_package(a)
    order by a.opens_at desc,a.created_at desc,a.id desc limit 1;
$$;

-- Tur sonu, öğrenci ekranı ve öğretmen için aynı geçerlilik, eşitlik ve sıra.
create or replace function odev_private.cup_ranks(a public.assignments)
returns table (student_id uuid, display_name text, score smallint, place bigint,
               submission_id uuid, animal text, equipped jsonb)
language sql stable set search_path = pg_catalog as $$
  select s.id,s.display_name,r.best_score,rank() over (order by r.best_score desc),
         r.submission_id,s.animal,s.equipped
    from public.submissions b
    join odev_private.winter_scores r on r.submission_id=b.id and r.best_score is not null
    join odev_private.players s on s.id=b.student_id and s.class_id=a.class_id and s.grade=a.grade
    where b.assignment_id=a.id and odev_private.winter_complete(b,a.questions);
$$;

create or replace function odev_private.current_cup(p_class uuid, p_grade integer, p_me uuid, p_at timestamptz)
returns jsonb language sql stable set search_path = pg_catalog as $$
  select jsonb_build_object('id',a.id,'grade',a.grade,'title',e.title,
      'opensAt',a.opens_at,'closesAt',a.closes_at,'open',p_at<=a.closes_at,'maxScore',cardinality(e.answers),
      'rows',coalesce((select jsonb_agg(jsonb_build_object(
        'rank',x.place,'display_name',x.display_name,'score',x.score,'mine',x.student_id is not distinct from p_me)
        order by x.place,x.display_name,x.student_id) from odev_private.cup_ranks(a) x),'[]'::jsonb))
    from public.assignments a join odev_private.cup_events e on e.assignment_id=a.id
    where a.id=odev_private.current_cup_id(p_class,p_grade,p_at);
$$;
revoke all on function odev_private.valid_cup_key(integer[],integer[]),
  odev_private.winter_package(public.assignments), odev_private.current_cup_id(uuid,integer,timestamptz),
  odev_private.cup_ranks(public.assignments), odev_private.current_cup(uuid,integer,uuid,timestamptz)
  from public, anon, authenticated;

-- 0057'nin oturum, zaman, tam teslim ve en iyi puan kurallarını koru.
-- Yalnız güncel kupanın anahtarını özel tablodan al. Eski istemci de önceki
-- kupanın puanlarını alamaz. CREATE OR REPLACE bakımda kapalı izinleri korur.
create or replace function public.save_winter_round(p_token text, p_assignment_id uuid, p_picks jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students := odev_private.lock_student(p_token);
  v_set public.assignments;
  v_submission uuid;
  v_sizes integer[];
  v_key integer[];
  v_score integer;
begin
  if not exists (select from odev_private.players where id = v_student.id) then
    raise exception 'OTURUM_YOK';
  end if;
  select * into v_set from public.assignments where id = p_assignment_id
    and class_id = v_student.class_id and grade = v_student.grade for share;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  select sizes,answers into v_sizes,v_key from odev_private.cup_events
    where assignment_id=v_set.id and grade=v_set.grade for share;
  if not found or odev_private.winter_package(v_set) is not true then raise exception 'OYUN_YOK'; end if;
  select s.id into v_submission from public.submissions s
    join odev_private.winter_scores r on r.submission_id = s.id
    where s.student_id = v_student.id and s.assignment_id = v_set.id
      and odev_private.winter_complete(s, v_set.questions) for share of s for update of r;
  if not found then raise exception 'TESLIM_YOK'; end if;

  if jsonb_typeof(p_picks) is distinct from 'array' then raise exception 'CEVAP_GECERSIZ'; end if;
  if jsonb_array_length(p_picks) <> 6 or exists (
    select from jsonb_array_elements(p_picks) with ordinality x(e, pos)
    where not exists (select from generate_series(0, v_sizes[pos] - 1) i where e = to_jsonb(i))
  ) then raise exception 'CEVAP_GECERSIZ'; end if;
  select count(*) into v_score from jsonb_array_elements(p_picks) with ordinality x(e, pos)
    where e = to_jsonb(v_key[pos]);

  -- Kilit beklerken oturum sona ermiş veya tarih geçmiş olabilir.
  perform from public.student_sessions where token = p_token and student_id = v_student.id
    and expires_at > clock_timestamp() for share;
  if not found then raise exception 'OTURUM_YOK'; end if;
  if clock_timestamp() not between v_set.opens_at and v_set.closes_at then raise exception 'SET_KAPALI'; end if;
  if v_set.id is distinct from odev_private.current_cup_id(v_set.class_id,v_set.grade,clock_timestamp()) then
    raise exception 'OYUN_YOK';
  end if;
  update odev_private.winter_scores set best_score = v_score
    where submission_id = v_submission and (best_score is null or best_score < v_score);

  return (select jsonb_agg(jsonb_build_object(
      'rank', x.place, 'score', x.score, 'mine', x.student_id = v_student.id,
      'display_name', x.display_name, 'animal', x.animal,
      'equipped', coalesce((select jsonb_object_agg(i.slot, i.id)
        from jsonb_each(x.equipped) e(slot, item)
        join public.shop_items i on i.slot = e.slot and to_jsonb(i.id) = e.item), '{}'::jsonb),
      'seed', encode(sha256(uuid_send(x.submission_id)), 'hex')
    ) order by x.place, x.display_name, x.student_id)
    from odev_private.cup_ranks(v_set) x);
end;
$$;

do $install$
declare
  student_rpc regprocedure := to_regprocedure('public.student_current_cup(text)');
  teacher_rpc regprocedure := to_regprocedure('public.teacher_current_cups(text)');
  student_enabled boolean := student_rpc is null or has_function_privilege('anon',student_rpc,'execute');
  teacher_enabled boolean := teacher_rpc is null or has_function_privilege('authenticated',teacher_rpc,'execute');
begin
create or replace function public.student_current_cup(p_token text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  me public.students;
  result jsonb;
  sess public.student_sessions;
begin
  select * into me from odev_private.players where id=odev_private.session_student(p_token) for share;
  if not found then raise exception 'OTURUM_YOK'; end if;
  result := odev_private.current_cup(me.class_id,me.grade,me.id,clock_timestamp());
  -- Giriş hakkı ana sayfada tesadüfen açık olan ödeve değil, bu kupaya aittir.
  -- Aynı oyun başka hafta da kullanılabilir. Farklı bir oyun kendi paketini bekler.
  if result is not null then
    select result || jsonb_build_object('entry',case
      when not (result->>'open')::boolean then 'closed'
      when not exists (
        select from public.submissions b
          join odev_private.winter_scores w on w.submission_id=b.id
          where b.assignment_id=a.id and b.student_id=me.id
            and odev_private.winter_complete(b,a.questions)
      ) then 'homework'
      when exists (
        select from odev_private.cup_events base where base.grade=e.grade
          and base.assignment_id in ('0de60031-2026-4dec-a003-000000000040','0de60031-2026-4dec-a004-000000000050')
          and (base.signature,base.sizes,base.answers)=(e.signature,e.sizes,e.answers)
      ) then 'winter'
      else 'unavailable' end)
      into result from public.assignments a join odev_private.cup_events e on e.assignment_id=a.id
      where a.id=(result->>'id')::uuid and a.class_id=me.class_id and a.grade=me.grade;
  end if;
  select * into sess from public.student_sessions where token=p_token and student_id=me.id for share;
  if not found or clock_timestamp()<sess.created_at or clock_timestamp()>=sess.expires_at then
    raise exception 'OTURUM_YOK';
  end if;
  return result;
end;
$$;
create or replace function public.teacher_current_cups(p_class_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  cid uuid;
  ts timestamptz;
begin
  select id into cid from public.classes where code=p_class_code and teacher_id=auth.uid() for share;
  if not found then raise exception 'YETKISIZ'; end if;
  ts := clock_timestamp();
  return (select coalesce(jsonb_agg(cup order by g) filter (where cup is not null),'[]'::jsonb)
    from (select g,odev_private.current_cup(cid,g,null,ts) as cup from (values (3),(4)) x(g)) y);
end;
$$;
revoke all on function public.student_current_cup(text), public.teacher_current_cups(text)
  from public, anon, authenticated;
if student_enabled and has_function_privilege('anon','public.student_home(text)','execute')
   and has_function_privilege('anon','public.save_winter_round(text,uuid,jsonb)','execute') then
  grant execute on function public.student_current_cup(text) to anon;
end if;
if teacher_enabled and has_function_privilege('authenticated','public.teacher_student_preview(uuid,uuid)','execute') then
  grant execute on function public.teacher_current_cups(text) to authenticated;
end if;
end;
$install$;
notify pgrst, 'reload schema';
commit;
