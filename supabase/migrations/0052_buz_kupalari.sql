-- 0052: Buzda Gol. Yalnız yönetici tarafından seçilen iki haftalık ödev.
-- Kurulum kendi başına hiçbir ödevi yarışmaya kaydetmez.
begin;

-- Kurulumda tek satır. İlk kayıt bu satırı değiştirir. O sırada bekleyen
-- yazı, eski anlık görüntüde çalışıyorsa PostgreSQL 40001 ile durdurur.
create table if not exists odev_private.ice_registration (
  singleton boolean primary key default true check (singleton)
);
insert into odev_private.ice_registration default values on conflict do nothing;
alter table odev_private.ice_registration enable row level security;
revoke all on odev_private.ice_registration from public, anon, authenticated;

create table if not exists odev_private.ice_events (
  assignment_id uuid primary key,
  class_id uuid not null,
  grade integer not null check (grade in (3,4)),
  closes_at timestamptz not null,
  enabled boolean not null default true,
  unique (class_id, grade)
);
-- Kapanıştan sonra ödev/teslim silinmesi sıralamayı geriye dönük değiştiremez.
-- Ad, yanıt, teslim kimliği yok. Hesap silinince kalan anonim puan sırayı korur.
create table if not exists odev_private.ice_entries (
  entry_id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references odev_private.ice_events(assignment_id),
  student_id uuid,
  best_score smallint not null check (best_score between 0 and 6),
  unique (assignment_id, student_id)
);
alter table odev_private.ice_events enable row level security;
alter table odev_private.ice_entries enable row level security;
revoke all on odev_private.ice_events, odev_private.ice_entries from public, anon, authenticated;

-- Aynı kilit iki şube içindir. Nadir yazılar sırayla, kesin sonuç okumaları birlikte.
-- Yazı bekledikten sonraki zamanı kullanır. Okuma, kilitten SONRA ayrı bir sorgu
-- açar ki son saniyede kabul edilmiş ama henüz commit edilmemiş atışlar kaybolmasın.
create or replace function odev_private.ice_barrier(p_write boolean)
returns void language plpgsql volatile set search_path = pg_catalog as $$
begin
  if current_setting('transaction_isolation') not in ('read committed','read uncommitted') then
    raise exception 'BUZ_YENIDEN_DENE' using errcode = '40001';
  end if;
  if p_write then perform pg_advisory_xact_lock(261226, 52);
  else perform pg_advisory_xact_lock_shared(261226, 52);
  end if;
end;
$$;

-- Ödüle esas puanlar açıkken 0050 ile aynı kaynaktan ve aynı koşullarla alınır.
-- Kapanışta bu kopya kendiliğinden sabit kalır. Zamanlanmış iş veya istemci ödemesi yok.
create or replace function odev_private.ice_refresh(p_assignment_id uuid, p_score boolean)
returns void language plpgsql volatile security definer set search_path = pg_catalog as $$
declare
  ev odev_private.ice_events;
  q jsonb;
  eligible boolean;
begin
  perform odev_private.ice_barrier(true);
  select * into ev from odev_private.ice_events where assignment_id = p_assignment_id;
  if not found then return; end if;
  if clock_timestamp() >= ev.closes_at then
    if p_score then raise exception 'SET_KAPALI'; end if;
    return;
  end if;
  select a.questions into q from public.assignments a
    where a.id = ev.assignment_id and a.class_id = ev.class_id and a.grade = ev.grade
      and a.opens_at <= clock_timestamp() and odev_private.star_package(a.grade,a.questions);
  eligible := found;
  if ev.enabled <> eligible then
    update odev_private.ice_events set enabled = eligible where assignment_id = ev.assignment_id;
  end if;
  delete from odev_private.ice_entries where assignment_id = ev.assignment_id;
  if eligible then
    insert into odev_private.ice_entries(assignment_id, student_id, best_score)
      select b.assignment_id, s.id, r.best_score
        from public.submissions b
        join odev_private.star_scores r on r.submission_id = b.id
        join public.students s on s.id = b.student_id and s.class_id = ev.class_id and s.grade = ev.grade
       where b.assignment_id = ev.assignment_id and odev_private.star_complete(b,q);
  end if;
end;
$$;

create or replace function odev_private.register_ice_event(p_assignment_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  a public.assignments;
begin
  -- save_star_round aynı ödevi paylaşım kilidiyle okur.
  select * into a from public.assignments where id = p_assignment_id for update;
  -- İlk kayıt görünür olmadan silme veya uygunluk değişikliği atlanmasın.
  update odev_private.ice_registration set singleton = true where singleton;
  perform odev_private.ice_barrier(true);
  if exists (select from odev_private.ice_events where assignment_id = p_assignment_id) then return; end if;
  if a.id is null or clock_timestamp() < a.opens_at or clock_timestamp() >= a.closes_at
     or odev_private.star_package(a.grade,a.questions) is not true then raise exception 'OYUN_YOK'; end if;
  if exists (select from odev_private.ice_events where class_id = a.class_id and grade = a.grade) then
    raise exception 'OYUN_KAYITLI';
  end if;
  insert into odev_private.ice_events(assignment_id, class_id, grade, closes_at)
    values (a.id, a.class_id, a.grade, a.closes_at);
  perform odev_private.ice_refresh(a.id,true);
end;
$$;

-- 0050 ile aynı imza ve izinler. Tek ek, son oturum kontrolünden önceki yarışma kilidi.
create or replace function public.save_star_round(p_token text, p_assignment_id uuid, p_picks jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students := odev_private.lock_student(p_token);
  v_set public.assignments;
  v_submission uuid;
  v_sizes integer[];
  v_key integer[];
  v_score integer;
begin
  select * into v_set from public.assignments where id = p_assignment_id
    and class_id = v_student.class_id and grade = v_student.grade for share;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  if odev_private.star_package(v_set.grade, v_set.questions) is not true then
    raise exception 'OYUN_YOK';
  end if;
  if v_set.grade = 3 then
    v_sizes := array[3,3,3,3,3,4];
    v_key := array[2,1,0,2,1,0];
  elsif v_set.grade = 4 then
    v_sizes := array[3,4,4,3,4,4];
    v_key := array[1,0,2,1,2,0];
  end if;
  select s.id into v_submission from public.submissions s
    where s.student_id = v_student.id and s.assignment_id = v_set.id
      and odev_private.star_complete(s, v_set.questions) for share;
  if not found then raise exception 'TESLIM_YOK'; end if;

  if jsonb_typeof(p_picks) is distinct from 'array' then raise exception 'CEVAP_GECERSIZ'; end if;
  if jsonb_array_length(p_picks) <> 6 or exists (
    select from jsonb_array_elements(p_picks) with ordinality x(e, o)
    where not exists (select from generate_series(0, v_sizes[o] - 1) i where e = to_jsonb(i))
  ) then raise exception 'CEVAP_GECERSIZ'; end if;
  select count(*) into v_score from jsonb_array_elements(p_picks) with ordinality x(e, o)
    where e = to_jsonb(v_key[o]);

  -- İstemcinin gönderdiği puanı veya sırayı kabul etme. Yarışma kilidini
  -- son oturum ve zaman kontrollerinden ÖNCE al. En iyi puan değişmese de uygula.
  perform from odev_private.ice_registration where singleton for share;
  if exists (select from odev_private.ice_events where assignment_id = v_set.id) then
    perform odev_private.ice_barrier(true);
    if exists (select from odev_private.ice_events where assignment_id = v_set.id
        and closes_at <= clock_timestamp()) then raise exception 'SET_KAPALI'; end if;
  end if;
  -- Kilit beklerken çıkış yapılmışsa veya süre dolmuşsa puan yazma.
  perform from public.student_sessions where token = p_token and student_id = v_student.id
    and expires_at > clock_timestamp() for share;
  if not found then raise exception 'OTURUM_YOK'; end if;
  if clock_timestamp() not between v_set.opens_at and v_set.closes_at then raise exception 'SET_KAPALI'; end if;
  insert into odev_private.star_scores as r (submission_id, best_score) values (v_submission, v_score)
    on conflict (submission_id) do update set best_score = excluded.best_score
    where r.best_score < excluded.best_score;

  -- Avatar tohumu yalnız bu teslime özgüdür. Öğrenci ve teslim kimlikleri dönmez.
  return (select jsonb_agg(jsonb_build_object(
      'rank', x.rk, 'score', x.best_score, 'mine', x.id = v_student.id,
      'display_name', x.display_name, 'animal', x.animal,
      'equipped', coalesce((select jsonb_object_agg(i.slot, i.id)
        from jsonb_each(x.equipped) e(slot, item)
        join public.shop_items i on i.slot = e.slot and to_jsonb(i.id) = e.item), '{}'::jsonb),
      'seed', encode(sha256(uuid_send(x.submission_id)), 'hex')
    ) order by x.rk, x.display_name, x.id)
    from (select s.id, s.display_name, s.animal, s.equipped, r.submission_id, r.best_score,
            rank() over (order by r.best_score desc) as rk
          from public.submissions b
          join odev_private.star_scores r on r.submission_id = b.id
          join public.students s on s.id = b.student_id and s.class_id = v_set.class_id and s.grade = v_set.grade
          where b.assignment_id = v_set.id and odev_private.star_complete(b, v_set.questions)) x);
end;
$$;
revoke all on function public.save_star_round(text,uuid,jsonb) from public, authenticated;
do $maintenance$
begin
  if not has_function_privilege('anon','public.student_home(text)','execute') then
    revoke all on function public.save_star_round(text,uuid,jsonb) from anon;
  end if;
end;
$maintenance$;

create or replace function odev_private.ice_changed()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare
  target uuid;
  scoring boolean := tg_table_name = 'star_scores' and tg_op <> 'DELETE';
begin
  -- Puan ekleme zaten ödeve paylaşım kilidi alır. Diğer değişiklikler yalnız
  -- ilk kayıtla çakışır, kendi aralarında ve bakiye okumalarında beklemez.
  perform from odev_private.ice_registration where singleton for share;
  if not exists (select from odev_private.ice_events) then return null; end if;
  if scoring then
    select b.assignment_id into target from public.submissions b where b.id = new.submission_id;
  elsif tg_table_name = 'assignments' then
    target := old.id;
  elsif tg_table_name = 'students' then
    if not exists (select from odev_private.ice_events e
                     where e.class_id = old.class_id and e.grade = old.grade)
       and not exists (select from odev_private.ice_entries where student_id = old.id) then
      if tg_op = 'DELETE' then return null; end if;
      if not exists (select from odev_private.ice_events e
                       where e.class_id = new.class_id and e.grade = new.grade) then return null; end if;
    end if;
  elsif tg_table_name = 'submissions' then
    target := old.assignment_id;
    if tg_op = 'UPDATE' and new.assignment_id is distinct from target then target := null; end if;
  end if;
  -- Cascade sırasında ilgili teslim veya öğrenci kalkmış olabilir. Bu durumda
  -- iki küçük sınıfı da güncelle. Donmuş puanlara dokunma.
  for target in select e.assignment_id from odev_private.ice_events e
      where (e.assignment_id = target or target is null) and (scoring or e.closes_at > clock_timestamp())
      order by e.assignment_id loop
    perform odev_private.ice_refresh(target,scoring);
  end loop;
  if tg_table_name = 'students' and tg_op = 'DELETE' then
    perform odev_private.ice_barrier(true);
    update odev_private.ice_entries set student_id = null where student_id = old.id;
  end if;
  return null;
end;
$$;

create or replace trigger ice_scores after insert or update or delete on odev_private.star_scores
  for each row execute function odev_private.ice_changed();
create or replace trigger ice_assignment after update of questions, grade, class_id, opens_at or delete on public.assignments
  for each row execute function odev_private.ice_changed();
create or replace trigger ice_submission after update of student_id, assignment_id, source, total, answers, result_items or delete on public.submissions
  for each row execute function odev_private.ice_changed();
create or replace trigger ice_student after update of class_id, grade or delete on public.students
  for each row execute function odev_private.ice_changed();

-- Eşitlikte aynı ödül. Önce anonim puanlar dahil sınıfın tamamını sırala.
create or replace function odev_private.ice_stars(p_rank bigint)
returns integer language sql immutable set search_path = pg_catalog as $$
  select case p_rank when 1 then 6 when 2 then 4 when 3 then 2 else 0 end;
$$;
create or replace function odev_private.ice_ranks(p_assignment_id uuid)
returns table(student_id uuid, place bigint) language sql stable set search_path = pg_catalog as $$
  select i.student_id, rank() over (order by i.best_score desc)
    from odev_private.ice_entries i where i.assignment_id = p_assignment_id;
$$;
create or replace function odev_private.ice_credit(p_student_id uuid, p_at timestamptz)
returns bigint language plpgsql volatile security definer set search_path = pg_catalog as $$
begin
  -- Diğer sınıflar ortak kilide girmez. Öğrenci sınıf değiştirmişse hak ettiği
  -- ödül hesabında kalır. Sınıf üyeliği de kontrol edilir, son puanı henüz
  -- görünmeyen ilk oyuncu yanlışlıkla atlanmaz.
  if not exists (select from odev_private.ice_events e where e.closes_at <= p_at
     and (exists (select from public.students s where s.id = p_student_id
                   and s.class_id = e.class_id and s.grade = e.grade)
       or exists (select from odev_private.ice_entries i where i.assignment_id = e.assignment_id
                   and i.student_id = p_student_id))) then return 0; end if;
  perform odev_private.ice_barrier(false);
  return (select coalesce(sum(odev_private.ice_stars(r.place)),0)
            from odev_private.ice_events e cross join lateral odev_private.ice_ranks(e.assignment_id) r
           where e.enabled and e.closes_at <= p_at and r.student_id = p_student_id);
end;
$$;

-- 0051'in tüm hareketleri korunur. Ödül, kapalı etkinlik ve hesap başına tek
-- kalem olarak hesaplanır. Tekrar giriş veya tekrar okuma yıldız basamaz.
create or replace function odev_private.mangala_funds_at(p_student_id uuid, p_at timestamptz)
returns bigint language sql volatile security definer set search_path = pg_catalog as $$
  select coalesce((select sum(s.stars_earned) from public.submissions s where s.student_id = p_student_id), 0)
       + coalesce((select s.stars_bonus::bigint from public.students s where s.id = p_student_id), 0)
       + coalesce((select sum(r.earned) from odev_private.mangala_rewards r where r.student_id = p_student_id), 0)
       - coalesce((select sum(p.price_paid) from public.purchases p where p.student_id = p_student_id), 0)
       - coalesce((select sum(f.paid) from odev_private.mangala_fees f where f.student_id = p_student_id), 0)
       + coalesce((select sum(t.delta) from odev_private.mangala_transfers t where t.student_id = p_student_id), 0)
       + odev_private.ice_credit(p_student_id, p_at);
$$;

create or replace function odev_private.mangala_funds(p_student_id uuid)
returns bigint language sql volatile security definer set search_path = pg_catalog as $$
  select odev_private.mangala_funds_at(p_student_id,clock_timestamp());
$$;

-- Yalnız süresi dolmamış, oynanan maçta yıldız ayır. Kaynak sonradan
-- azalırsa gerçek hesabı koru, harcanabilecek tutarı sıfırın altına düşürme.
create or replace function odev_private.mangala_balance_at(p_student_id uuid, p_at timestamptz)
returns bigint language sql volatile security definer set search_path = pg_catalog as $$
  select greatest(0, odev_private.mangala_funds_at(p_student_id, p_at)
       - coalesce((select sum(m.stake) from odev_private.mangala_games m
                     where p_student_id in (m.host,m.guest) and m.status = 'playing' and m.expires_at > p_at), 0));
$$;

revoke all on function odev_private.ice_barrier(boolean), odev_private.ice_refresh(uuid,boolean),
  odev_private.register_ice_event(uuid), odev_private.ice_changed(),
  odev_private.ice_stars(bigint), odev_private.ice_ranks(uuid), odev_private.ice_credit(uuid,timestamptz),
  odev_private.mangala_funds_at(uuid,timestamptz), odev_private.mangala_funds(uuid),
  odev_private.mangala_balance_at(uuid,timestamptz) from public, anon, authenticated;

-- Öğrenci yalnız kendi sınıfının sonucunu okur. Kimlik ve puan gönderilmez.
-- Önceden kapatılmış erişim, tekrar kurulumda da kapalı kalır.
do $install$
declare
  old_rpc regprocedure := to_regprocedure('public.student_ice_prizes(text)');
  allow_rpc boolean := old_rpc is null or has_function_privilege('anon',old_rpc,'execute');
begin
create or replace function public.student_ice_prizes(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog as $$
declare
  me uuid := odev_private.session_student(p_token);
  at_time timestamptz := clock_timestamp();
  result jsonb;
begin
  if exists (select from odev_private.ice_events e join public.students s
                 on s.class_id = e.class_id and s.grade = e.grade
               where s.id = me and e.closes_at <= at_time) then
    perform odev_private.ice_barrier(false);
  end if;
  select jsonb_build_object(
    'closes_at',e.closes_at, 'server_now',at_time, 'final',e.closes_at <= at_time,
    'winners',case when e.closes_at > at_time then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('rank',r.place,'stars',odev_private.ice_stars(r.place),
          'display_name',s.display_name,'mine',s.id = me) order by r.place,s.display_name,s.id)
        from odev_private.ice_ranks(e.assignment_id) r
        join public.students s on s.id = r.student_id and s.class_id = e.class_id and s.grade = e.grade
       where r.place <= 3), '[]'::jsonb) end)
    into result from public.students viewer
    join odev_private.ice_events e on e.class_id = viewer.class_id and e.grade = viewer.grade
    where viewer.id = me and e.enabled;
  if not exists (select from public.student_sessions where token = p_token
      and student_id = me and expires_at > clock_timestamp()) then raise exception 'OTURUM_YOK'; end if;
  return result;
end;
$$;
revoke all on function public.student_ice_prizes(text) from public, anon, authenticated;
  if allow_rpc and has_function_privilege('anon','public.student_home(text)','execute')
     and has_function_privilege('anon','public.save_star_round(text,uuid,jsonb)','execute') then
    grant execute on function public.student_ice_prizes(text) to anon;
  end if;
end;
$install$;
notify pgrst, 'reload schema';
commit;
