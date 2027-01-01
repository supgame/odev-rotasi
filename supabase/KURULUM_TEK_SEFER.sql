begin;

revoke create on schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;

-- Private implementation functions are never exposed as student RPCs.
create schema if not exists odev_private;
revoke all on schema odev_private from public, anon, authenticated;

create function odev_private.valid_questions(p_questions jsonb)
returns boolean language plpgsql immutable set search_path = pg_catalog
as $$
declare q jsonb; option_value jsonb; seen_ids text[] := array[]::text[]; question_id text;
begin
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then return false; end if;
  if jsonb_array_length(p_questions) = 0 then return false; end if;
  for q in select value from jsonb_array_elements(p_questions) loop
    if jsonb_typeof(q) <> 'object'
       or not (q ?& array['id','type','text','options','answer'])
       or jsonb_typeof(q->'id') <> 'string' or length(btrim(q->>'id')) = 0
       or jsonb_typeof(q->'type') <> 'string' or q->>'type' not in ('mc','tf')
       or jsonb_typeof(q->'text') <> 'string' or length(btrim(q->>'text')) = 0
       or (q ? 'explanation' and jsonb_typeof(q->'explanation') <> 'string')
       or jsonb_typeof(q->'options') <> 'array'
       or jsonb_typeof(q->'answer') <> 'number'
    then return false; end if;
    question_id := q->>'id';
    if question_id = any(seen_ids) then return false; end if;
    seen_ids := array_append(seen_ids, question_id);
    if jsonb_array_length(q->'options') < 2 then return false; end if;
    for option_value in select value from jsonb_array_elements(q->'options') loop
      if jsonb_typeof(option_value) <> 'string' or length(btrim(option_value #>> '{}')) = 0 then return false; end if;
    end loop;
    if q->>'type' = 'tf' and q->'options' <> '["Doğru","Yanlış"]'::jsonb then return false; end if;
    if (q->>'answer') !~ '^(0|[1-9][0-9]*)$' then return false; end if;
    if (q->>'answer')::numeric >= jsonb_array_length(q->'options') then return false; end if;
  end loop;
  return true;
end;
$$;

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  code text not null unique check (length(btrim(code)) > 0),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  goal_target integer not null default 300 check (goal_target > 0),
  goal_reward text
);
create table public.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) > 0),
  animal text not null check (length(btrim(animal)) > 0),
  grade integer not null check (grade in (3,4)),
  pin text check (pin ~ '^[0-9]{4}$'),
  stars_bonus integer not null default 0 check (stars_bonus >= 0),
  equipped jsonb not null default '{}'::jsonb check (jsonb_typeof(equipped) = 'object'),
  gender text constraint students_gender_check check (gender is null or gender in ('kiz', 'erkek')),
  created_at timestamptz not null default now()
);
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  grade integer not null check (grade in (3,4)),
  title text not null check (length(btrim(title)) > 0),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  questions jsonb not null check (odev_private.valid_questions(questions)),
  created_at timestamptz not null default now(),
  check (closes_at > opens_at)
);
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'object'),
  correct integer not null check (correct >= 0),
  total integer not null check (total > 0 and correct <= total),
  stars_earned integer not null check (stars_earned = 10 + correct),
  source text not null check (source in ('online','kagit')),
  result_items jsonb not null default '[]'::jsonb check (jsonb_typeof(result_items) = 'array'),
  created_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);
create table public.shop_items (
  id text primary key check (length(btrim(id)) > 0),
  slot text not null check (slot in ('skin', 'hair', 'hcolor', 'hat', 'glasses', 'clothes', 'ccolor', 'face', 'fshape', 'ears', 'eyes', 'cheek', 'mouth', 'nose', 'brow', 'eshape', 'pose', 'bg', 'pet', 'held')),
  name text not null check (length(btrim(name)) > 0),
  price integer not null check (price >= 0)
);
create table public.purchases (
  student_id uuid not null references public.students(id) on delete cascade,
  item_id text not null references public.shop_items(id),
  created_at timestamptz not null default now(),
  primary key (student_id,item_id)
);
create table public.student_sessions (
  token text primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '60 days'),
  check (expires_at > created_at)
);
create table public.login_attempts (
  student_id uuid not null references public.students(id) on delete cascade,
  at timestamptz not null default now()
);

create index classes_teacher_idx on public.classes(teacher_id);
create index students_class_idx on public.students(class_id,grade);
create index assignments_active_idx on public.assignments(class_id,grade,opens_at desc);
create index submissions_student_idx on public.submissions(student_id,created_at desc);
create index purchases_item_idx on public.purchases(item_id);
create index student_sessions_student_idx on public.student_sessions(student_id);
create index student_sessions_expiry_idx on public.student_sessions(expires_at);
create index login_attempts_student_at_idx on public.login_attempts(student_id,at desc);

-- Preserve ownership; allow class/grade corrections only before dependent history exists.
create function odev_private.preserve_ancestry()
returns trigger language plpgsql security definer set search_path = pg_catalog
as $$
begin
  if tg_table_name = 'classes' then
    if new.id is distinct from old.id or new.teacher_id is distinct from old.teacher_id then
      raise exception 'SAHIPLIK_DEGISTIRILEMEZ';
    end if;
  else
    if new.id is distinct from old.id then raise exception 'KIMLIK_DEGISTIRILEMEZ'; end if;
    if new.class_id is distinct from old.class_id or new.grade is distinct from old.grade then
      if tg_table_name = 'students' then
        if exists (select 1 from public.submissions where student_id = old.id)
           or exists (select 1 from public.student_sessions where student_id = old.id) then
          raise exception 'SINIF_DEGISTIRILEMEZ';
        end if;
      elsif exists (select 1 from public.submissions where assignment_id = old.id) then
        raise exception 'SINIF_DEGISTIRILEMEZ';
      end if;
    end if;
  end if;
  return new;
end;
$$;
create trigger classes_preserve_ancestry before update on public.classes
for each row execute function odev_private.preserve_ancestry();
create trigger students_preserve_ancestry before update on public.students
for each row execute function odev_private.preserve_ancestry();
create trigger assignments_preserve_ancestry before update on public.assignments
for each row execute function odev_private.preserve_ancestry();

-- Lock the referenced assignment so edits and first submissions serialize.
create function odev_private.check_submission()
returns trigger language plpgsql security definer set search_path = pg_catalog
as $$
declare assignment_row public.assignments%rowtype; student_row public.students%rowtype;
begin
  select * into student_row from public.students where id = new.student_id for share;
  select * into assignment_row from public.assignments where id = new.assignment_id for share;
  if assignment_row.id is null or student_row.id is null
     or assignment_row.class_id <> student_row.class_id or assignment_row.grade <> student_row.grade then
    raise exception 'SINIF_UYUSMAZLIGI';
  end if;
  if new.total <> jsonb_array_length(assignment_row.questions) then raise exception 'SONUC_GECERSIZ'; end if;
  return new;
end;
$$;
create trigger submissions_check before insert or update on public.submissions
for each row execute function odev_private.check_submission();

alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.shop_items enable row level security;
alter table public.purchases enable row level security;
alter table public.student_sessions enable row level security;
alter table public.login_attempts enable row level security;

revoke all on table public.classes, public.students, public.assignments, public.submissions,
  public.shop_items, public.purchases, public.student_sessions, public.login_attempts from public, anon, authenticated;
grant select, insert, update, delete on public.classes, public.students, public.assignments to authenticated;
grant select on public.submissions, public.shop_items to authenticated;

create policy teacher_classes on public.classes for all to authenticated
using (teacher_id = (select auth.uid())) with check (teacher_id = (select auth.uid()));
create policy teacher_students on public.students for all to authenticated
using (exists (select 1 from public.classes c where c.id = class_id and c.teacher_id = (select auth.uid())))
with check (exists (select 1 from public.classes c where c.id = class_id and c.teacher_id = (select auth.uid())));
create policy teacher_assignments on public.assignments for all to authenticated
using (exists (select 1 from public.classes c where c.id = class_id and c.teacher_id = (select auth.uid())))
with check (exists (select 1 from public.classes c where c.id = class_id and c.teacher_id = (select auth.uid())));
create policy teacher_submissions on public.submissions for select to authenticated
using (exists (select 1 from public.assignments a join public.classes c on c.id = a.class_id
               where a.id = assignment_id and c.teacher_id = (select auth.uid())));
create policy authenticated_shop on public.shop_items for select to authenticated using (true);

-- Dükkan kataloğu herkese açık (yalnız okuma): öğrenci sayfası anon anahtarla okur.
grant select on public.shop_items to anon;
create policy anon_shop on public.shop_items for select to anon using (true);

insert into public.shop_items (id, slot, name, price) values
  ('skin_light', 'skin', 'Açık', 0),
  ('skin_wheat', 'skin', 'Buğday', 0),
  ('skin_brown', 'skin', 'Esmer', 0),
  ('skin_tan', 'skin', 'Bronz', 0),
  ('skin_dark', 'skin', 'Koyu', 0),
  ('hair_short', 'hair', 'Kısa düz', 0),
  ('hair_ponytail', 'hair', 'At kuyruğu', 0),
  ('hair_curly', 'hair', 'Kısa kıvırcık', 0),
  ('hair_afro', 'hair', 'Afro', 0),
  ('hair_straight_long', 'hair', 'Uzun düz', 0),
  ('hair_bob', 'hair', 'Omuz boyu küt', 0),
  ('hair_bun', 'hair', 'Tepede topuz', 0),
  ('hair_braids', 'hair', 'İki örgü', 0),
  ('hair_space_buns', 'hair', 'İki yan topuz', 10),
  ('hair_wavy_long', 'hair', 'Uzun dalgalı', 10),
  ('hair_bangs_long', 'hair', 'Kahküllü uzun', 10),
  ('hair_spiky', 'hair', 'Dikenli kirpi saç', 15),
  ('hair_side_part', 'hair', 'Yandan ayrık düzgün', 0),
  ('hair_headscarf', 'hair', 'Başörtüsü', 0),
  ('hcolor_black', 'hcolor', 'Siyah', 0),
  ('hcolor_dark_brown', 'hcolor', 'Koyu kahve', 0),
  ('hcolor_brown', 'hcolor', 'Kahve', 0),
  ('hcolor_auburn', 'hcolor', 'Kızıl kahve', 0),
  ('hcolor_blonde', 'hcolor', 'Sarı', 0),
  ('hcolor_golden_blonde', 'hcolor', 'Altın sarısı', 0),
  ('hcolor_red', 'hcolor', 'Kızıl', 10),
  ('hcolor_platinum', 'hcolor', 'Platin', 10),
  ('hcolor_silver', 'hcolor', 'Gümüş', 15),
  ('hcolor_pink', 'hcolor', 'Pembe', 20),
  ('hcolor_blue', 'hcolor', 'Mavi', 20),
  ('hcolor_purple', 'hcolor', 'Mor', 20),
  ('hcolor_green', 'hcolor', 'Yeşil', 25),
  ('hcolor_crimson', 'hcolor', 'Kırmızı', 25),
  ('hcolor_turquoise', 'hcolor', 'Turkuaz', 25),
  ('hat_cap_red', 'hat', 'Kırmızı beyzbol şapkası', 15),
  ('hat_cap_blue', 'hat', 'Mavi beyzbol şapkası', 15),
  ('hat_cap_green', 'hat', 'Yeşil beyzbol şapkası', 15),
  ('hat_cap_black', 'hat', 'Siyah beyzbol şapkası', 15),
  ('hat_pom_red', 'hat', 'Kırmızı ponponlu bere', 15),
  ('hat_pom_purple', 'hat', 'Mor ponponlu bere', 15),
  ('hat_pom_navy', 'hat', 'Lacivert ponponlu bere', 15),
  ('hat_pom_cream', 'hat', 'Krem ponponlu bere', 15),
  ('hat_earflap_blue', 'hat', 'Mavi kulaklıklı kış beresi', 20),
  ('hat_earflap_green', 'hat', 'Yeşil kulaklıklı kış beresi', 20),
  ('hat_earflap_cream', 'hat', 'Krem kulaklıklı kış beresi', 20),
  ('hat_cat_black', 'hat', 'Siyah kedi kulaklı bere', 30),
  ('hat_cat_pink', 'hat', 'Pembe kedi kulaklı bere', 30),
  ('hat_cat_purple', 'hat', 'Mor kedi kulaklı bere', 30),
  ('hat_bucket_turquoise', 'hat', 'Turkuaz kova şapka', 20),
  ('hat_bucket_cream', 'hat', 'Krem kova şapka', 20),
  ('hat_bucket_pink', 'hat', 'Pembe kova şapka', 20),
  ('hat_bucket_navy', 'hat', 'Lacivert kova şapka', 20),
  ('hat_cowboy_brown', 'hat', 'Kahverengi kovboy şapkası', 35),
  ('hat_cowboy_cream', 'hat', 'Krem kovboy şapkası', 35),
  ('hat_cowboy_black', 'hat', 'Siyah kovboy şapkası', 35),
  ('hat_wizard_purple', 'hat', 'Mor yıldızlı sihirbaz şapkası', 40),
  ('hat_wizard_navy', 'hat', 'Lacivert yıldızlı sihirbaz şapkası', 40),
  ('hat_wizard_green', 'hat', 'Yeşil yıldızlı sihirbaz şapkası', 40),
  ('hat_pirate', 'hat', 'Korsan şapkası', 40),
  ('hat_crown', 'hat', 'Altın taç', 60),
  ('hat_pilot', 'hat', 'Gözlüklü pilot başlığı', 50),
  ('hat_bear_brown', 'hat', 'Kahverengi ayı kulaklı bere', 30),
  ('hat_bear_pink', 'hat', 'Pembe ayı kulaklı bere', 30),
  ('hat_bear_cream', 'hat', 'Krem ayı kulaklı bere', 30),
  ('glasses_round_plum', 'glasses', 'Mürdüm yuvarlak gözlük', 10),
  ('glasses_round_black', 'glasses', 'Siyah yuvarlak gözlük', 10),
  ('glasses_round_gold', 'glasses', 'Altın rengi yuvarlak gözlük', 10),
  ('glasses_square_navy', 'glasses', 'Lacivert kalın kare gözlük', 15),
  ('glasses_square_black', 'glasses', 'Siyah kalın kare gözlük', 15),
  ('glasses_square_turquoise', 'glasses', 'Turkuaz kalın kare gözlük', 15),
  ('glasses_aviator_gold', 'glasses', 'Altın rengi pilot gözlüğü', 25),
  ('glasses_aviator_black', 'glasses', 'Siyah pilot gözlüğü', 25),
  ('glasses_sunglasses_black', 'glasses', 'Siyah güneş gözlüğü', 20),
  ('glasses_sunglasses_turquoise', 'glasses', 'Turkuaz güneş gözlüğü', 20),
  ('glasses_sunglasses_red', 'glasses', 'Kırmızı güneş gözlüğü', 20),
  ('glasses_heart_pink', 'glasses', 'Pembe kalp gözlük', 25),
  ('glasses_heart_red', 'glasses', 'Kırmızı kalp gözlük', 25),
  ('glasses_star_gold', 'glasses', 'Altın rengi yıldız gözlük', 35),
  ('glasses_star_purple', 'glasses', 'Mor yıldız gözlük', 35),
  ('glasses_eyepatch', 'glasses', 'Korsan bandı', 25),
  ('clothes_tshirt', 'clothes', 'Düz tişört', 0),
  ('clothes_hoodie', 'clothes', 'Kapüşonlu', 0),
  ('clothes_tracksuit', 'clothes', 'Fermuarlı eşofman üstü', 15),
  ('clothes_collared_sweater', 'clothes', 'Yakalı kazak', 15),
  ('clothes_blazer', 'clothes', 'Ceket ve gömlek', 25),
  ('clothes_overalls', 'clothes', 'Salopet', 15),
  ('clothes_striped_tee', 'clothes', 'Çizgili tişört', 10),
  ('clothes_football', 'clothes', 'Futbol forması', 25),
  ('clothes_astronaut', 'clothes', 'Astronot giysisi', 60),
  ('clothes_knight', 'clothes', 'Şövalye zırhı', 55),
  ('clothes_superhero', 'clothes', 'Pelerinli süper kahraman', 50),
  ('clothes_doctor', 'clothes', 'Doktor önlüğü', 35),
  ('clothes_dinosaur', 'clothes', 'Dinozor kapüşonlu', 45),
  ('clothes_winter_coat', 'clothes', 'Kış montu', 20),
  ('ccolor_blue', 'ccolor', 'Mavi', 0),
  ('ccolor_red', 'ccolor', 'Kırmızı', 0),
  ('ccolor_gray', 'ccolor', 'Gri', 0),
  ('ccolor_navy', 'ccolor', 'Lacivert', 0),
  ('ccolor_white', 'ccolor', 'Beyaz', 0),
  ('ccolor_black', 'ccolor', 'Siyah', 0),
  ('ccolor_sky', 'ccolor', 'Açık mavi', 10),
  ('ccolor_mint', 'ccolor', 'Nane yeşili', 10),
  ('ccolor_pink', 'ccolor', 'Pembe', 10),
  ('ccolor_lemon', 'ccolor', 'Limon', 10),
  ('ccolor_ice', 'ccolor', 'Buz mavisi', 10),
  ('ccolor_smoke', 'ccolor', 'Duman', 10),
  ('ccolor_fuchsia', 'ccolor', 'Fuşya', 15),
  ('ccolor_green', 'ccolor', 'Yeşil', 15),
  ('ccolor_purple', 'ccolor', 'Mor', 15),
  ('ccolor_orange', 'ccolor', 'Turuncu', 15),
  ('ccolor_gold', 'ccolor', 'Altın', 30),
  ('face_smile', 'face', 'Gülümseme', 0),
  ('face_bigsmile', 'face', 'Kocaman gülüş', 10),
  ('face_wink', 'face', 'Göz kırpma', 10),
  ('face_tongue', 'face', 'Dil çıkarma', 15),
  ('face_surprised', 'face', 'Şaşkın', 15),
  ('face_hearts', 'face', 'Kalp gözler', 30),
  ('face_stars', 'face', 'Yıldız gözler', 35),
  ('face_smirk', 'face', 'Havalı yarım gülüş', 15),
  ('face_happy_closed', 'face', 'Mutlu kapalı gözler', 15),
  ('fshape_oval', 'fshape', 'Oval', 0),
  ('fshape_round', 'fshape', 'Tombul', 0),
  ('fshape_long', 'fshape', 'Uzun', 0),
  ('fshape_square', 'fshape', 'Köşeli', 0),
  ('fshape_heart', 'fshape', 'Sivri çene', 0),
  ('fshape_wide', 'fshape', 'Geniş', 0),
  ('ears_small', 'ears', 'Küçük', 0),
  ('ears_medium', 'ears', 'Orta', 0),
  ('ears_big', 'ears', 'Kepçe', 0),
  ('eyes_brown', 'eyes', 'Kahverengi', 0),
  ('eyes_dark', 'eyes', 'Koyu', 0),
  ('eyes_hazel', 'eyes', 'Ela', 0),
  ('eyes_green', 'eyes', 'Yeşil', 0),
  ('eyes_blue', 'eyes', 'Mavi', 0),
  ('eyes_gray', 'eyes', 'Gri', 0),
  ('eyes_purple', 'eyes', 'Mor', 10),
  ('eyes_gold', 'eyes', 'Altın', 15),
  ('eyes_red', 'eyes', 'Kırmızı', 15),
  ('cheek_none', 'cheek', 'Sade', 0),
  ('cheek_blush', 'cheek', 'Pembe yanak', 0),
  ('cheek_freckles', 'cheek', 'Çilli', 0),
  ('cheek_both', 'cheek', 'Çil ve allık', 0),
  ('mouth_expression', 'mouth', 'İfadeye göre', 0),
  ('mouth_smile', 'mouth', 'Kapalı gülümseme', 0),
  ('mouth_bigsmile', 'mouth', 'Dişli gülüş', 0),
  ('mouth_smirk', 'mouth', 'Yarım gülüş', 0),
  ('mouth_surprised', 'mouth', 'Yuvarlak ağız', 0),
  ('mouth_tongue', 'mouth', 'Dil çıkarma', 0),
  ('nose_original', 'nose', 'Klasik burun', 0),
  ('nose_button', 'nose', 'Yuvarlak burun', 0),
  ('nose_wide', 'nose', 'Geniş burun', 0),
  ('nose_straight', 'nose', 'Kısa düz burun', 0),
  ('brow_expression', 'brow', 'Klasik kaş', 0),
  ('brow_soft', 'brow', 'Yumuşak kavis', 0),
  ('brow_straight', 'brow', 'Düz kaş', 0),
  ('brow_bold', 'brow', 'Kalın kaş', 0),
  ('eshape_expression', 'eshape', 'Klasik göz', 0),
  ('eshape_round', 'eshape', 'Yuvarlak göz', 0),
  ('eshape_almond', 'eshape', 'Badem göz', 0),
  ('eshape_gentle', 'eshape', 'Yumuşak göz', 0),
  ('eshape_sparkle', 'eshape', 'İri parlak göz', 0),
  ('eshape_upturned', 'eshape', 'Uçları yukarı göz', 0),
  ('eshape_plain', 'eshape', 'Sade göz', 0),
  ('eshape_plain_almond', 'eshape', 'Sade badem göz', 0),
  ('held_football', 'held', 'Futbol topu', 15),
  ('held_book', 'held', 'Hikâye kitabı', 18),
  ('held_toycar', 'held', 'Tahta araba', 20),
  ('held_flower', 'held', 'Papatya demeti', 22),
  ('held_kite', 'held', 'Uçurtma', 25),
  ('pose_side', 'pose', 'Yanımda', 0),
  ('pose_shoulder', 'pose', 'Omzumda', 0),
  ('pose_hug', 'pose', 'Kucağımda', 0),
  ('pose_peek', 'pose', 'Arkamdan bakıyor', 0),
  ('pose_head', 'pose', 'Başımda', 10),
  ('bg_polka', 'bg', 'Puantiye', 10),
  ('bg_checker', 'bg', 'Damalı', 10),
  ('bg_sky', 'bg', 'Gökyüzü', 10),
  ('bg_grass', 'bg', 'Çimen', 15),
  ('bg_sunset', 'bg', 'Gün batımı', 15),
  ('bg_sea', 'bg', 'Deniz', 15),
  ('bg_board', 'bg', 'Kara tahta', 15),
  ('bg_forest', 'bg', 'Orman', 20),
  ('bg_snow', 'bg', 'Kar', 20),
  ('bg_desert', 'bg', 'Çöl', 20),
  ('bg_autumn', 'bg', 'Sonbahar', 20),
  ('bg_candy', 'bg', 'Şeker', 25),
  ('bg_mountain', 'bg', 'Dağlar', 25),
  ('bg_night', 'bg', 'Yıldızlı gece', 30),
  ('bg_bubbles', 'bg', 'Pembe baloncuk', 30),
  ('bg_under', 'bg', 'Su altı', 35),
  ('bg_space', 'bg', 'Uzay', 40),
  ('bg_lava', 'bg', 'Volkan', 45),
  ('bg_rainbow', 'bg', 'Gökkuşağı', 55),
  ('bg_gold', 'bg', 'Altın', 70),
  ('pet_fox', 'pet', 'Tilki', 0),
  ('pet_cat', 'pet', 'Kedi', 0),
  ('pet_dog', 'pet', 'Köpek', 0),
  ('pet_bear', 'pet', 'Ayı', 0),
  ('pet_rabbit', 'pet', 'Tavşan', 0),
  ('pet_panda', 'pet', 'Panda', 0),
  ('pet_frog', 'pet', 'Kurbağa', 0),
  ('pet_lion', 'pet', 'Aslan', 0),
  ('pet_chick', 'pet', 'Civciv', 0),
  ('pet_pig', 'pet', 'Domuz', 0),
  ('pet_tiger', 'pet', 'Kaplan', 15),
  ('pet_monkey', 'pet', 'Maymun', 15),
  ('pet_mouse', 'pet', 'Fare', 15),
  ('pet_hamster', 'pet', 'Hamster', 15),
  ('pet_cow', 'pet', 'İnek', 15),
  ('pet_owl', 'pet', 'Baykuş', 15),
  ('pet_penguin', 'pet', 'Penguen', 15),
  ('pet_chicken', 'pet', 'Tavuk', 15),
  ('pet_duck', 'pet', 'Ördek', 15),
  ('pet_koala', 'pet', 'Koala', 20),
  ('pet_wolf', 'pet', 'Kurt', 20),
  ('pet_raccoon', 'pet', 'Rakun', 20),
  ('pet_horse', 'pet', 'At', 20),
  ('pet_zebra', 'pet', 'Zebra', 20),
  ('pet_polar', 'pet', 'Kutup ayısı', 20),
  ('pet_boar', 'pet', 'Yaban domuzu', 20),
  ('pet_blackcat', 'pet', 'Kara kedi', 20),
  ('pet_poodle', 'pet', 'Kaniş', 20),
  ('pet_hedgehog', 'pet', 'Kirpi', 20),
  ('pet_chipmunk', 'pet', 'Sincap', 20),
  ('pet_turtle', 'pet', 'Kaplumbağa', 20),
  ('pet_snail', 'pet', 'Salyangoz', 20),
  ('pet_bee', 'pet', 'Arı', 20),
  ('pet_ladybug', 'pet', 'Uğur böceği', 20),
  ('pet_butterfly', 'pet', 'Kelebek', 20),
  ('pet_fish', 'pet', 'Tropik balık', 20),
  ('pet_blowfish', 'pet', 'Balon balığı', 20),
  ('pet_crab', 'pet', 'Yengeç', 20),
  ('pet_goat', 'pet', 'Keçi', 20),
  ('pet_ewe', 'pet', 'Kuzu', 20),
  ('pet_rooster', 'pet', 'Horoz', 20),
  ('pet_parrot', 'pet', 'Papağan', 25),
  ('pet_flamingo', 'pet', 'Flamingo', 25),
  ('pet_dove', 'pet', 'Güvercin', 25),
  ('pet_swan', 'pet', 'Kuğu', 25),
  ('pet_eagle', 'pet', 'Kartal', 25),
  ('pet_octopus', 'pet', 'Ahtapot', 25),
  ('pet_dolphin', 'pet', 'Yunus', 25),
  ('pet_whale', 'pet', 'Balina', 25),
  ('pet_seal', 'pet', 'Fok', 25),
  ('pet_otter', 'pet', 'Su samuru', 25),
  ('pet_beaver', 'pet', 'Kunduz', 25),
  ('pet_skunk', 'pet', 'Kokarca', 25),
  ('pet_badger', 'pet', 'Porsuk', 25),
  ('pet_sloth', 'pet', 'Tembel hayvan', 25),
  ('pet_kangaroo', 'pet', 'Kanguru', 25),
  ('pet_llama', 'pet', 'Lama', 25),
  ('pet_camel', 'pet', 'Deve', 25),
  ('pet_deer', 'pet', 'Geyik', 25),
  ('pet_moose', 'pet', 'Sığın', 30),
  ('pet_bat', 'pet', 'Yarasa', 30),
  ('pet_giraffe', 'pet', 'Zürafa', 30),
  ('pet_elephant', 'pet', 'Fil', 30),
  ('pet_hippo', 'pet', 'Su aygırı', 30),
  ('pet_rhino', 'pet', 'Gergedan', 30),
  ('pet_gorilla', 'pet', 'Goril', 30),
  ('pet_orangutan', 'pet', 'Orangutan', 30),
  ('pet_leopard', 'pet', 'Leopar', 30),
  ('pet_bison', 'pet', 'Bizon', 30),
  ('pet_croc', 'pet', 'Timsah', 30),
  ('pet_lizard', 'pet', 'Kertenkele', 30),
  ('pet_shark', 'pet', 'Köpekbalığı', 35),
  ('pet_peacock', 'pet', 'Tavus kuşu', 35),
  ('pet_jelly', 'pet', 'Denizanası', 35),
  ('pet_dodo', 'pet', 'Dodo', 40),
  ('pet_mammoth', 'pet', 'Mamut', 45),
  ('pet_trex', 'pet', 'T-Rex', 45),
  ('pet_sauropod', 'pet', 'Uzun boyunlu dinozor', 45),
  ('pet_unicorn', 'pet', 'Unicorn', 50),
  ('pet_dragon', 'pet', 'Ejderha', 55),
  ('pet_phoenix', 'pet', 'Anka kuşu', 60),
  ('pet_robot', 'pet', 'Robot', 40),
  ('pet_alien', 'pet', 'Uzaylı', 40),
  ('pet_invader', 'pet', 'Uzay canavarı', 40),
  ('pet_ghost', 'pet', 'Hayalet', 35),
  ('pet_pumpkin', 'pet', 'Balkabağı', 30),
  ('pet_snowman', 'pet', 'Kardan adam', 35),
  ('pet_sun', 'pet', 'Güneş', 45),
  ('pet_moon', 'pet', 'Dolunay', 45);

create function odev_private.session_student(p_token text) returns uuid
language plpgsql stable set search_path = public as $$
declare
  v_id uuid;
begin
  select student_id into v_id from public.student_sessions
  where token = p_token and expires_at > statement_timestamp();
  if not found then raise exception 'OTURUM_YOK'; end if;
  return v_id;
end;
$$;

-- Internal helpers are revoked from API roles by the migration footer.
create or replace function odev_private.balance(p_student_id uuid)
returns bigint
language sql stable security definer set search_path = public
as $$
  select coalesce((select sum(s.stars_earned)::bigint from public.submissions s where s.student_id = p_student_id), 0)
       + coalesce((select s.stars_bonus::bigint from public.students s where s.id = p_student_id), 0)
       - coalesce((select sum(i.price)::bigint from public.purchases p join public.shop_items i on i.id = p.item_id where p.student_id = p_student_id), 0);
$$;

create or replace function odev_private.owned(p_student_id uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(p.item_id order by p.item_id), '[]'::jsonb)
  from public.purchases p where p.student_id = p_student_id;
$$;

-- Store only student-facing feedback so later edits preserve the original grade.
create function odev_private.result(p_submission public.submissions)
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_build_object('correct', p_submission.correct, 'total', p_submission.total,
    'stars_earned', p_submission.stars_earned, 'items', p_submission.result_items);
$$;

create or replace function public.roster(p_class_code text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_class public.classes%rowtype;
begin
  select * into v_class from public.classes where code = p_class_code;
  if not found then
    raise exception 'SINIF_YOK';
  end if;
  return jsonb_build_object(
    'class', jsonb_build_object('name', v_class.name),
    'students', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'display_name', s.display_name, 'animal', s.animal,
      'grade', s.grade, 'equipped', s.equipped, 'has_pin', s.pin is not null,
      'gender', s.gender
    ) order by s.display_name, s.id), '[]'::jsonb)
    from public.students s where s.class_id = v_class.id)
  );
end;
$$;

create or replace function public.student_home(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_student_id uuid;
  v_student public.students%rowtype;
  v_assignment public.assignments%rowtype;
  v_submission public.submissions%rowtype;
  v_assignment_json jsonb := null;
  v_result jsonb := null;
begin
  v_student_id := odev_private.session_student(p_token);
  select * into v_student from public.students where id = v_student_id;
  if not found then
    raise exception 'OTURUM_YOK';
  end if;

  select * into v_assignment from public.assignments a
  where a.class_id = v_student.class_id and a.grade = v_student.grade
    and now() between a.opens_at and a.closes_at
  order by a.opens_at desc, a.created_at desc, a.id desc limit 1;
  if found then
    v_assignment_json := jsonb_build_object(
      'id', v_assignment.id, 'title', v_assignment.title, 'closes_at', v_assignment.closes_at,
      'questions', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.value ->> 'id', 'type', q.value ->> 'type',
        'text', q.value ->> 'text', 'options', q.value -> 'options'
      ) order by q.ordinality), '[]'::jsonb)
      from jsonb_array_elements(v_assignment.questions) with ordinality as q(value, ordinality))
    );
    select * into v_submission from public.submissions
    where assignment_id = v_assignment.id and student_id = v_student_id;
    if found then
      v_result := odev_private.result(v_submission);
    end if;
  end if;

  return jsonb_build_object(
    'me', jsonb_build_object(
      'id', v_student.id, 'display_name', v_student.display_name,
      'animal', v_student.animal, 'grade', v_student.grade,
      'stars', odev_private.balance(v_student_id), 'equipped', v_student.equipped,
      'gender', v_student.gender
    ),
    'owned', odev_private.owned(v_student_id),
    'assignment', v_assignment_json,
    'my_result', v_result,
    'past', (select coalesce(jsonb_agg(jsonb_build_object(
      'title', a.title, 'correct', s.correct, 'total', s.total,
      'stars_earned', s.stars_earned, 'created_at', s.created_at
    ) order by s.created_at desc, s.id desc), '[]'::jsonb)
    from public.submissions s join public.assignments a on a.id = s.assignment_id
    where s.student_id = v_student_id and a.id is distinct from v_assignment.id),
    'classmates', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'display_name', s.display_name, 'animal', s.animal, 'equipped', s.equipped,
      'gender', s.gender
    ) order by s.display_name, s.id), '[]'::jsonb)
    from public.students s where s.class_id = v_student.class_id and s.id <> v_student_id),
    'goal', (select jsonb_build_object(
      'target', c.goal_target, 'reward', c.goal_reward,
      'current', coalesce((select sum(s.stars_earned)::bigint from public.submissions s
        join public.students st on st.id = s.student_id where st.class_id = c.id), 0)
        + coalesce((select sum(st.stars_bonus)::bigint from public.students st where st.class_id = c.id), 0)
    ) from public.classes c where c.id = v_student.class_id)
  );
end;
$$;

-- Serialize mutations per student, including purchases, paper credit and PIN reset.
-- Check the token again after the lock in case a reset just revoked it.
create function odev_private.lock_student(p_token text) returns public.students
language plpgsql set search_path = public as $$
declare
  v_student public.students;
begin
  select * into strict v_student from public.students
  where id = odev_private.session_student(p_token) for update;
  perform odev_private.session_student(p_token);
  return v_student;
exception when no_data_found then
  raise exception 'OTURUM_YOK';
end;
$$;

create function public.student_login(p_class_code text, p_student_id uuid, p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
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

  -- Five failures within ten minutes lock the account until ten minutes after the fifth.
  select count(*), min(at), max(at) into v_count, v_first, v_last
  from (select at from public.login_attempts where student_id = p_student_id
        order by at desc limit 5) recent;
  if v_count = 5 and v_last - v_first <= interval '10 minutes'
     and v_now < v_last + interval '10 minutes' then
    raise exception using errcode = 'PT429', message = 'KILITLI';
  end if;
  delete from public.login_attempts where student_id = p_student_id
    and at <= v_now - interval '10 minutes';

  if p_pin is null or p_pin !~ '^[0-9]{4}$'
     or (v_student.pin is not null and v_student.pin <> p_pin) then
    insert into public.login_attempts(student_id, at) values (p_student_id, v_now);
    select count(*) into v_count from public.login_attempts where student_id = p_student_id;
    v_error := case when v_count >= 5 then 'KILITLI' else 'PIN_HATALI' end;
    -- RAISE would roll back the attempt. PostgREST forwards this as an HTTP error.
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
  return jsonb_build_object('token', v_token);
end;
$$;

create function public.submit_assignment(p_token text, p_assignment_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_student public.students;
  v_set public.assignments;
  v_submission public.submissions;
  v_total integer;
  v_correct integer;
  v_items jsonb;
begin
  v_student := odev_private.lock_student(p_token);
  select * into v_set from public.assignments where id = p_assignment_id
    and class_id = v_student.class_id and grade = v_student.grade for share;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  if exists (select from public.submissions where student_id = v_student.id
             and assignment_id = v_set.id) then raise exception 'ZATEN_GONDERILDI'; end if;

  v_total := jsonb_array_length(v_set.questions);
  if jsonb_typeof(p_answers) is distinct from 'object' then raise exception 'CEVAP_GECERSIZ'; end if;
  if (select count(*) from jsonb_object_keys(p_answers)) <> v_total or exists (
    select from jsonb_array_elements(v_set.questions) q
    where not exists (select from generate_series(0, jsonb_array_length(q->'options') - 1) idx
                      where p_answers->(q->>'id') = to_jsonb(idx))
  ) then raise exception 'CEVAP_GECERSIZ'; end if;

  -- Kullanıcı kararı: gönderimden sonra doğru şık ve açıklama çocuğa gösterilir (tek gönderim hakkı var).
  select count(*) filter (where ok), jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', id, 'given', given, 'answer', answer, 'ok', ok, 'explanation', explanation
  )) order by pos) into v_correct, v_items
  from (
    select q->>'id' as id, p_answers->(q->>'id') as given, q->'answer' as answer,
      nullif(q->>'explanation', '') as explanation,
      p_answers->(q->>'id') = q->'answer' as ok, pos
    from jsonb_array_elements(v_set.questions) with ordinality as questions(q, pos)
  ) graded;
  insert into public.submissions(assignment_id, student_id, answers, correct, total, stars_earned, source, result_items)
    values (v_set.id, v_student.id, p_answers, v_correct, v_total, 10 + v_correct, 'online', v_items)
    on conflict (assignment_id, student_id) do nothing returning * into v_submission;
  if not found then raise exception 'ZATEN_GONDERILDI'; end if;
  return odev_private.result(v_submission);
end;
$$;

create function public.buy_item(p_token text, p_item_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_student public.students;
  v_price integer;
  v_stars bigint;
begin
  v_student := odev_private.lock_student(p_token);
  select price into v_price from public.shop_items where id = p_item_id for share;
  if not found then raise exception 'ESYA_YOK'; end if;
  v_stars := odev_private.balance(v_student.id);
  if not exists (select from public.purchases where student_id = v_student.id and item_id = p_item_id) then
    if v_stars < v_price then raise exception 'YETERSIZ_YILDIZ'; end if;
    insert into public.purchases(student_id, item_id) values (v_student.id, p_item_id);
    v_stars := v_stars - v_price;
  end if;
  return jsonb_build_object('stars', v_stars, 'owned', odev_private.owned(v_student.id));
end;
$$;

create function public.equip_item(p_token text, p_slot text, p_item_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_student public.students;
  v_equipped jsonb;
begin
  v_student := odev_private.lock_student(p_token);
  if p_slot is null or p_slot not in ('skin', 'hair', 'hcolor', 'hat', 'glasses', 'clothes', 'ccolor', 'face', 'fshape', 'ears', 'eyes', 'cheek', 'mouth', 'nose', 'brow', 'eshape', 'pose', 'bg', 'pet', 'held') then
    raise exception 'YUVA_GECERSIZ';
  end if;
  if p_item_id is null then
    v_equipped := v_student.equipped - p_slot;
  else
    if not exists (select from public.purchases p join public.shop_items i on i.id = p.item_id
                   where p.student_id = v_student.id and i.id = p_item_id and i.slot = p_slot) then
      raise exception 'ESYA_TAKILAMAZ';
    end if;
    v_equipped := v_student.equipped || jsonb_build_object(p_slot, p_item_id);
  end if;
  update public.students set equipped = v_equipped where id = v_student.id;
  return jsonb_build_object('equipped', v_equipped);
end;
$$;

create function public.teacher_add_paper(p_assignment_id uuid, p_student_id uuid, p_correct int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_student public.students;
  v_total integer;
begin
  select s.* into v_student from public.students s join public.classes c on c.id = s.class_id
  where s.id = p_student_id and c.teacher_id = auth.uid() for update of s for share of c;
  if not found then raise exception 'YETKISIZ'; end if;
  select jsonb_array_length(questions) into v_total from public.assignments where id = p_assignment_id
    and class_id = v_student.class_id and grade = v_student.grade for share;
  if not found then raise exception 'SET_BULUNAMADI'; end if;
  if p_correct is null or p_correct not between 0 and v_total then raise exception 'PUAN_GECERSIZ'; end if;
  insert into public.submissions(assignment_id, student_id, answers, correct, total, stars_earned, source)
    values (p_assignment_id, p_student_id, '{}'::jsonb, p_correct, v_total, 10 + p_correct, 'kagit')
    on conflict (assignment_id, student_id) do nothing;
  if not found then raise exception 'ZATEN_GONDERILDI'; end if;
  return jsonb_build_object('correct', p_correct, 'total', v_total, 'stars_earned', 10 + p_correct);
end;
$$;

create function public.teacher_reset_pin(p_student_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.students s join public.classes c on c.id = s.class_id
    where s.id = p_student_id and c.teacher_id = auth.uid() for update of s for share of c;
  if not found then raise exception 'YETKISIZ'; end if;
  update public.students set pin = null where id = p_student_id;
  delete from public.student_sessions where student_id = p_student_id;
  delete from public.login_attempts where student_id = p_student_id;
end;
$$;

create function public.teacher_star_balances(p_class_id uuid)
returns table(student_id uuid, stars bigint) language sql stable security definer set search_path = public as $$
  select s.id, odev_private.balance(s.id) from public.students s
  join public.classes c on c.id = s.class_id
  where s.class_id = p_class_id and c.teacher_id = auth.uid();
$$;

-- Öğrenci kendi cinsiyetini kaydeder (ilk girişte iki kart). Eşyalara dokunmaz.
create or replace function public.set_my_gender(p_token text, p_gender text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_student public.students;
begin
  if p_gender is null or p_gender not in ('kiz', 'erkek') then
    raise exception 'CINSIYET_GECERSIZ';
  end if;
  v_student := odev_private.lock_student(p_token);
  update public.students set gender = p_gender where id = v_student.id;
  return jsonb_build_object('gender', p_gender);
end;
$$;

-- PostgreSQL grants EXECUTE to PUBLIC by default. Supabase can also grant it
-- directly to API roles. Clear both forms before granting individual RPCs.
revoke all on all functions in schema odev_private from public, anon, authenticated;
grant usage on schema odev_private to authenticated;
grant execute on function odev_private.valid_questions(jsonb) to authenticated;

revoke all on function public.roster(text), public.student_login(text, uuid, text),
  public.student_home(text), public.submit_assignment(text, uuid, jsonb),
  public.buy_item(text, text), public.equip_item(text, text, text), public.set_my_gender(text, text),
  public.teacher_add_paper(uuid, uuid, integer), public.teacher_reset_pin(uuid),
  public.teacher_star_balances(uuid) from public, anon, authenticated;
grant execute on function public.teacher_star_balances(uuid) to authenticated;
grant execute on function public.roster(text), public.student_login(text, uuid, text),
  public.student_home(text), public.submit_assignment(text, uuid, jsonb),
  public.buy_item(text, text), public.equip_item(text, text, text), public.set_my_gender(text, text) to anon;
grant execute on function public.teacher_add_paper(uuid, uuid, integer), public.teacher_reset_pin(uuid) to authenticated;

-- 0016_kapibara.sql
-- scripts/shop-sql.ts çıktısından yalnız yeni Kapibara satırı.
insert into public.shop_items (id, slot, name, price) values
  ('pet_capybara', 'pet', 'Kapibara', 80)
on conflict (id) do nothing;

-- 0017_kuromi.sql
-- scripts/shop-sql.ts çıktısından yalnız Kuromi satırı.
insert into public.shop_items (id, slot, name, price) values
  ('pet_kuromi', 'pet', 'Kuromi', 80)
on conflict (id) do nothing;

-- 0018_sac_partisi_2.sql
insert into public.shop_items (id, slot, name, price) values
  ('hair_buzz', 'hair', 'Asker tıraşı', 0),
  ('hair_fringe', 'hair', 'Kâküllü kısa', 0),
  ('hair_quiff', 'hair', 'Kabarık perçem', 10),
  ('hair_mohawk', 'hair', 'İbik', 15),
  ('hair_messy', 'hair', 'Dağınık kısa', 10),
  ('hair_wavy_medium', 'hair', 'Dalgalı orta boy', 10),
  ('hair_pigtails', 'hair', 'İki yandan kuyruk', 10),
  ('hair_half_up', 'hair', 'Yarım topuz', 10),
  ('hair_curly_long', 'hair', 'Uzun kıvırcık', 10)
on conflict (id) do nothing;

-- 0019_sapka_partisi_2.sql
insert into public.shop_items (id, slot, name, price) values
  ('hat_beret_red', 'hat', 'Fransız beresi (kırmızı)', 15),
  ('hat_beret_navy', 'hat', 'Fransız beresi (lacivert)', 15),
  ('hat_beret_black', 'hat', 'Fransız beresi (siyah)', 15),
  ('hat_straw_cream', 'hat', 'Hasır güneş şapkası (krem kurdeleli)', 20),
  ('hat_straw_pink', 'hat', 'Hasır güneş şapkası (pembe kurdeleli)', 20),
  ('hat_bow_band_pink', 'hat', 'Fiyonklu saç bandı (pembe)', 10),
  ('hat_bow_band_red', 'hat', 'Fiyonklu saç bandı (kırmızı)', 10),
  ('hat_bow_band_purple', 'hat', 'Fiyonklu saç bandı (mor)', 10),
  ('hat_bow_band_turquoise', 'hat', 'Fiyonklu saç bandı (turkuaz)', 10),
  ('hat_flower_crown', 'hat', 'Çiçek taç', 30),
  ('hat_party_blue', 'hat', 'Parti külahı (mavi)', 20),
  ('hat_party_pink', 'hat', 'Parti külahı (pembe)', 20),
  ('hat_party_yellow', 'hat', 'Parti külahı (sarı)', 20),
  ('hat_chef', 'hat', 'Aşçı şapkası', 35),
  ('hat_fire', 'hat', 'İtfaiyeci kaskı', 45),
  ('hat_grad_black', 'hat', 'Mezuniyet kepi (siyah)', 40),
  ('hat_grad_navy', 'hat', 'Mezuniyet kepi (lacivert)', 40),
  ('hat_viking', 'hat', 'Boynuzlu miğfer', 50),
  ('hat_bunny_white', 'hat', 'Tavşan kulaklı bere (beyaz)', 30),
  ('hat_bunny_pink', 'hat', 'Tavşan kulaklı bere (pembe)', 30),
  ('hat_bunny_gray', 'hat', 'Tavşan kulaklı bere (gri)', 30),
  ('hat_bike_red', 'hat', 'Bisiklet kaskı (kırmızı)', 25),
  ('hat_bike_blue', 'hat', 'Bisiklet kaskı (mavi)', 25),
  ('hat_bike_green', 'hat', 'Bisiklet kaskı (yeşil)', 25),
  ('hat_sailor', 'hat', 'Denizci şapkası', 30)
on conflict (id) do nothing;

-- 0020_kiyafet_partisi_2.sql
insert into public.shop_items (id, slot, name, price) values
  ('clothes_knit_sweater', 'clothes', 'Örgü kazak', 20),
  ('clothes_denim_jacket', 'clothes', 'Kot ceket', 30),
  ('clothes_plaid_shirt', 'clothes', 'Kareli gömlek', 20),
  ('clothes_pajama', 'clothes', 'Yıldızlı pijama', 15),
  ('clothes_raincoat', 'clothes', 'Yağmurluk', 25),
  ('clothes_dress', 'clothes', 'Fırfır yakalı elbise', 25),
  ('clothes_vest', 'clothes', 'Yelek ve gömlek', 25),
  ('clothes_firefighter', 'clothes', 'İtfaiyeci ceketi', 50),
  ('clothes_chef', 'clothes', 'Aşçı ceketi', 40),
  ('clothes_pirate', 'clothes', 'Korsan kıyafeti', 45),
  ('clothes_princess', 'clothes', 'Prenses elbisesi', 55)
on conflict (id) do nothing;

-- 0021_erkeksi_yuz.sql
-- Erkeksi yüz seçeneklerini kataloğa ekle. Mevcut alımlar ve seçimler korunur.
insert into public.shop_items (id, slot, name, price) values
  ('eshape_sharp', 'eshape', 'Keskin göz', 0),
  ('eshape_bold', 'eshape', 'Cesur göz', 0),
  ('eshape_small', 'eshape', 'Küçük gülen göz', 0),
  ('eshape_plain_gentle', 'eshape', 'Sade yumuşak göz', 0),
  ('eshape_plain_sparkle', 'eshape', 'Sade iri göz', 0),
  ('eshape_plain_upturned', 'eshape', 'Sade çekik göz', 0),
  ('brow_angled', 'brow', 'Kararlı kaş', 0),
  ('brow_thick_flat', 'brow', 'Gür düz kaş', 0),
  ('brow_scar', 'brow', 'Çizikli kaş', 0),
  ('mouth_grin', 'mouth', 'Yan sırıtış', 0),
  ('mouth_confident', 'mouth', 'Kendinden emin', 0),
  ('cheek_bandaid', 'cheek', 'Yara bandı', 0),
  ('cheek_dirt', 'cheek', 'Toz lekesi', 0)
on conflict (id) do nothing;

-- 0023: Takım formaları (Kıyafet) ve gol sevinci pozları (Poz). Tekrar çalıştırılabilir.
-- Kaynak: src/avatar/goal.ts (ad ve fiyat gelistirme/gol-sevinci/formalar/uret.py F ile aynı; scripts/futbol-test.mjs denetler).
-- Yalnız ekler/günceller: başka eşyaya, alımlara ve takılı eşyalara dokunmaz. Yuvalar (clothes, pose) zaten geçerli.
insert into public.shop_items (id, slot, name, price) values
  ('clothes_jersey_icardi', 'clothes', 'ICARDI 9 · Galatasaray 23/24', 35),
  ('clothes_jersey_yildiz', 'clothes', 'YILDIZ 10 · Juventus 24/25', 35),
  ('clothes_jersey_yamal', 'clothes', 'LAMINE YAMAL 19 · Barcelona 24/25', 40),
  ('clothes_jersey_trossard', 'clothes', 'TROSSARD 19 · Arsenal 23/24', 30),
  ('clothes_jersey_messi', 'clothes', 'MESSI 10 · Barcelona 11/12', 45),
  ('clothes_jersey_ronaldo', 'clothes', 'RONALDO 7 · Real Madrid 16/17', 45),
  ('clothes_jersey_neymar', 'clothes', 'NEYMAR JR 11 · Barcelona 14/15', 40),
  ('clothes_jersey_mbappe', 'clothes', 'MBAPPÉ 7 · Paris Saint-Germain 20/21', 40),
  ('pose_goal_icardi', 'pose', 'Icardi gol sevinci', 10),
  ('pose_goal_yildiz', 'pose', 'Kenan Yıldız gol sevinci', 15),
  ('pose_goal_yamal', 'pose', 'Lamine Yamal gol sevinci', 15),
  ('pose_goal_trossard', 'pose', 'Trossard gol sevinci', 10)
on conflict (id) do update set slot = excluded.slot, name = excluded.name, price = excluded.price;

commit;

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

-- Gerçek sınıf kaydı. Öğrenciler ve ödevler öğretmen panelinden eklenir.
-- Öğretmen: Authentication > Users'taki TEK kullanıcı. Kullanıcı yoksa ya da birden fazlaysa durur.
do $$
declare v_teacher uuid; v_count int;
begin
  select count(*), min(id::text)::uuid into v_count, v_teacher from auth.users;
  if v_count <> 1 then
    raise exception 'Önce Authentication > Users bölümünde tek bir öğretmen kullanıcısı olmalı (şu an: %).', v_count;
  end if;
  insert into public.classes (name, code, teacher_id, goal_target, goal_reward)
  values ('3-4. Sınıf', 'DOGANLI', v_teacher, 300, '')
  on conflict (code) do nothing;
end $$;

-- 0027: Bireysel ödevler ve fotoğraf/ses teslimi.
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

-- 0028: Yeni vitrin ürünleri. Kayıtlı fiyatları ve alımları korur.
insert into public.shop_items (id, slot, name, price) values
  ('held_camera', 'held', 'Fotoğraf makinesi', 25),
  ('held_basketball', 'held', 'Basketbol topu', 15),
  ('held_plant', 'held', 'Minik filiz', 18),
  ('held_gift', 'held', 'Sürpriz kutu', 20),
  ('held_boat', 'held', 'Yelkenli', 22),
  ('hat_frog', 'hat', 'Kurbağa şapkası', 30),
  ('hat_tophat', 'hat', 'Sihirbaz silindiri', 35),
  ('hat_dino', 'hat', 'Dinozor şapkası', 35),
  ('hat_propeller', 'hat', 'Pervaneli şapka', 30),
  ('hat_unicorn', 'hat', 'Tek boynuzlu at tacı', 35),
  ('glasses_amber_hex', 'glasses', 'Bal rengi altıgen gözlük', 20),
  ('glasses_reef_sport', 'glasses', 'Turkuaz spor gözlüğü', 25),
  ('glasses_berry_wing', 'glasses', 'Böğürtlen kanat gözlük', 25),
  ('clothes_rally', 'clothes', 'Ralli ceketi', 15),
  ('clothes_daisy', 'clothes', 'Papatyalı elbise', 15),
  ('clothes_cosmos', 'clothes', 'Gezegen kapüşonlusu', 20)
on conflict (id) do nothing;

-- 0029: Çakışan parçaları çıkarma ve yeni ürünü takma tek işlemde yazılır.
begin;

create or replace function public.equip_together(
  p_token text, p_slot text, p_item_id text, p_clear text[], p_expected jsonb
) returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_jerseys constant text[] := array[
    'clothes_jersey_icardi', 'clothes_jersey_yildiz', 'clothes_jersey_yamal', 'clothes_jersey_trossard',
    'clothes_jersey_messi', 'clothes_jersey_ronaldo', 'clothes_jersey_neymar', 'clothes_jersey_mbappe'
  ];
  v_goals constant text[] := array['pose_goal_icardi', 'pose_goal_yildiz', 'pose_goal_yamal', 'pose_goal_trossard'];
  v_held_items constant text[] := array[
    'held_football', 'held_book', 'held_toycar', 'held_flower', 'held_kite',
    'held_camera', 'held_basketball', 'held_plant', 'held_gift', 'held_boat'
  ];
  v_jersey boolean;
  v_goal boolean;
  v_held boolean;
  v_pet text;
  v_pose text;
  v_busy_hands boolean := false;
  v_clear text[] := '{}';
  v_slot text;
begin
  v_student := odev_private.lock_student(p_token);
  if p_slot is null or p_slot not in ('clothes', 'pose', 'held') then
    raise exception 'YUVA_GECERSIZ';
  end if;
  if p_expected is distinct from v_student.equipped then
    raise exception 'GORUNUM_DEGISTI';
  end if;
  if p_item_id is null or p_item_id = '' then raise exception 'ESYA_TAKILAMAZ'; end if;
  if array_ndims(p_clear) is distinct from 1 or cardinality(p_clear) not between 1 and 2 then
    raise exception 'BIRLIKTE_GECERSIZ';
  end if;

  -- shopTrial.ts: denenen ürünü ekle, gizlenen parçaların çıkarılacak olanlarını bul.
  v_jersey := coalesce((case when p_slot = 'clothes' then p_item_id else v_student.equipped->>'clothes' end) = any(v_jerseys), false);
  v_pose := case when p_slot = 'pose' then p_item_id else v_student.equipped->>'pose' end;
  v_goal := coalesce(v_pose = any(v_goals), false);
  v_held := coalesce((case when p_slot = 'held' then p_item_id else v_student.equipped->>'held' end) = any(v_held_items), false);
  if p_slot in ('held', 'pose') and v_pose in ('pose_hug', 'pose_shoulder') then
    v_pet := regexp_replace(v_student.equipped->>'pet', '^pet_', '');
    if not exists (select from public.shop_items where slot = 'pet' and id = 'pet_' || v_pet) then
      -- companionOf/availablePoses: atanan kedi kendiliğinden gelmez. 🦫 Kunduz olarak eşleşir.
      v_pet := case v_student.animal
        when '🐶' then 'dog' when '🐰' then 'rabbit' when '🐼' then 'panda'
        when '🦁' then 'lion' when '🐥' then 'chick' when '🦜' then 'parrot'
        when 'cat' then null else v_student.animal end;
    end if;
    v_busy_hands := coalesce(
      (v_pose = 'pose_hug' and v_pet in ('cat', 'dog', 'rabbit', 'panda', 'lion', 'chick', 'capybara'))
      or (v_pose = 'pose_shoulder' and v_pet = 'parrot'), false);
  end if;

  if p_slot = 'held' and v_held then
    if v_jersey then v_clear := array_append(v_clear, 'clothes'); end if;
    if v_goal or v_busy_hands then v_clear := array_append(v_clear, 'pose'); end if;
  elsif p_slot = 'clothes' then
    if v_jersey and v_held then v_clear := array_append(v_clear, 'held'); end if;
    if not v_jersey and v_goal then v_clear := array_append(v_clear, 'pose'); end if;
  elsif p_slot = 'pose' then
    if v_busy_hands and v_jersey then v_clear := array_append(v_clear, 'clothes'); end if;
    if (v_goal or v_busy_hands) and v_held then v_clear := array_append(v_clear, 'held'); end if;
  end if;
  if v_clear <> array(select part from unnest(p_clear) as requested(part) order by part) then
    raise exception 'BIRLIKTE_GECERSIZ';
  end if;

  foreach v_slot in array v_clear loop
    perform public.equip_item(p_token, v_slot, null);
  end loop;
  perform public.equip_item(p_token, p_slot, p_item_id);
end;
$$;

revoke all on function public.equip_together(text, text, text, text[], jsonb) from public, anon, authenticated;
grant execute on function public.equip_together(text, text, text, text[], jsonb) to anon;

commit;

-- 0030: Sıradaki ortak ödevin yalnız açılış saati. Başlık, kimlik ve sorular açılana kadar gizli kalır.
begin;

create or replace function public.next_assignment_open(p_token text)
returns timestamptz language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_student_id uuid := odev_private.session_student(p_token);
begin
  return (
    select min(a.opens_at)
    from public.assignments a
    join public.students s on s.class_id = a.class_id and s.grade = a.grade
    where s.id = v_student_id and a.opens_at > statement_timestamp()
  );
end;
$$;

revoke all on function public.next_assignment_open(text) from public, anon, authenticated;
grant execute on function public.next_assignment_open(text) to anon;

commit;

-- 0032: Gol sevinci normal kıyafeti (renk, şapka, gözlük dahil) düşürmez, kıyafet de sevinci düşürmez.
-- Yalnız elle tutulan eşya ve gerçek hayvan çakışmaları birlikte çıkarılır. src/student/shopTrial.ts ile aynı kural.
begin;

create or replace function public.equip_together(
  p_token text, p_slot text, p_item_id text, p_clear text[], p_expected jsonb
) returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_jerseys constant text[] := array[
    'clothes_jersey_icardi', 'clothes_jersey_yildiz', 'clothes_jersey_yamal', 'clothes_jersey_trossard',
    'clothes_jersey_messi', 'clothes_jersey_ronaldo', 'clothes_jersey_neymar', 'clothes_jersey_mbappe'
  ];
  v_goals constant text[] := array['pose_goal_icardi', 'pose_goal_yildiz', 'pose_goal_yamal', 'pose_goal_trossard'];
  v_held_items constant text[] := array[
    'held_football', 'held_book', 'held_toycar', 'held_flower', 'held_kite',
    'held_camera', 'held_basketball', 'held_plant', 'held_gift', 'held_boat'
  ];
  v_jersey boolean;
  v_goal boolean;
  v_held boolean;
  v_pet text;
  v_pose text;
  v_busy_hands boolean := false;
  v_clear text[] := '{}';
  v_slot text;
begin
  v_student := odev_private.lock_student(p_token);
  if p_slot is null or p_slot not in ('clothes', 'pose', 'held') then
    raise exception 'YUVA_GECERSIZ';
  end if;
  if p_expected is distinct from v_student.equipped then
    raise exception 'GORUNUM_DEGISTI';
  end if;
  if p_item_id is null or p_item_id = '' then raise exception 'ESYA_TAKILAMAZ'; end if;
  if array_ndims(p_clear) is distinct from 1 or cardinality(p_clear) not between 1 and 2 then
    raise exception 'BIRLIKTE_GECERSIZ';
  end if;

  -- shopTrial.ts: denenen ürünü ekle, gizlenen parçaların çıkarılacak olanlarını bul.
  v_jersey := coalesce((case when p_slot = 'clothes' then p_item_id else v_student.equipped->>'clothes' end) = any(v_jerseys), false);
  v_pose := case when p_slot = 'pose' then p_item_id else v_student.equipped->>'pose' end;
  v_goal := coalesce(v_pose = any(v_goals), false);
  v_held := coalesce((case when p_slot = 'held' then p_item_id else v_student.equipped->>'held' end) = any(v_held_items), false);
  if p_slot in ('held', 'pose') and v_pose in ('pose_hug', 'pose_shoulder') then
    v_pet := regexp_replace(v_student.equipped->>'pet', '^pet_', '');
    if not exists (select from public.shop_items where slot = 'pet' and id = 'pet_' || v_pet) then
      -- companionOf/availablePoses: atanan kedi kendiliğinden gelmez. 🦫 Kunduz olarak eşleşir.
      v_pet := case v_student.animal
        when '🐶' then 'dog' when '🐰' then 'rabbit' when '🐼' then 'panda'
        when '🦁' then 'lion' when '🐥' then 'chick' when '🦜' then 'parrot'
        when 'cat' then null else v_student.animal end;
    end if;
    v_busy_hands := coalesce(
      (v_pose = 'pose_hug' and v_pet in ('cat', 'dog', 'rabbit', 'panda', 'lion', 'chick', 'capybara'))
      or (v_pose = 'pose_shoulder' and v_pet = 'parrot'), false);
  end if;

  if p_slot = 'held' and v_held then
    if v_jersey then v_clear := array_append(v_clear, 'clothes'); end if;
    if v_goal or v_busy_hands then v_clear := array_append(v_clear, 'pose'); end if;
  elsif p_slot = 'clothes' then
    if v_jersey and v_held then v_clear := array_append(v_clear, 'held'); end if;
  elsif p_slot = 'pose' then
    if v_busy_hands and v_jersey then v_clear := array_append(v_clear, 'clothes'); end if;
    if (v_goal or v_busy_hands) and v_held then v_clear := array_append(v_clear, 'held'); end if;
  end if;
  if v_clear <> array(select part from unnest(p_clear) as requested(part) order by part) then
    raise exception 'BIRLIKTE_GECERSIZ';
  end if;

  foreach v_slot in array v_clear loop
    perform public.equip_item(p_token, v_slot, null);
  end loop;
  perform public.equip_item(p_token, p_slot, p_item_id);
end;
$$;

revoke all on function public.equip_together(text, text, text, text[], jsonb) from public, anon, authenticated;
grant execute on function public.equip_together(text, text, text, text[], jsonb) to anon;

commit;

-- 0033: Öğrenci ekranı ve sıradaki ortak ödev aynı veritabanı görünümünden okunur.
begin;

create or replace function public.student_home_with_schedule(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_home jsonb := public.student_home(p_token);
  v_opens_at timestamptz;
  v_title text;
  v_topics text[];
begin
  if v_home->'assignment' <> 'null'::jsonb then return v_home; end if;

  -- student_home içindeki now() ile aynı zaman sınırını kullan.
  select a.opens_at, a.title into v_opens_at, v_title
  from public.assignments a
  join public.students s on s.class_id = a.class_id and s.grade = a.grade
  where s.id = (v_home->'me'->>'id')::uuid
    and a.opens_at > transaction_timestamp() and isfinite(a.opens_at)
  order by a.opens_at, a.created_at desc, a.id desc
  limit 1;

  if not found then return v_home || jsonb_build_object('next_opens_at', null); end if;

  -- Serbest başlıklarda yalnız saat döner. Haftalık başlıkta dersleri ve tarihleri çıkar.
  v_topics := regexp_match(v_title,
    '^[A-Za-zÇĞİÖŞÜçğıöşü]+(?: [A-Za-zÇĞİÖŞÜçğıöşü]+)* ve [A-Za-zÇĞİÖŞÜçğıöşü]+(?: [A-Za-zÇĞİÖŞÜçğıöşü]+)* [0-9]{2}\.[0-9]{2}\.[0-9]{2}–[0-9]{2}\.[0-9]{2}\.[0-9]{2} ([^\s/](?:[^/\r\n]*[^\s/])?) / ([^\s/](?:[^/\r\n]*[^\s/])?)$');

  v_home := v_home || jsonb_build_object('next_opens_at', v_opens_at);
  if v_topics is not null then v_home := v_home || jsonb_build_object('next_topics', v_topics); end if;
  return v_home;
end;
$$;

revoke all on function public.student_home_with_schedule(text) from public, anon, authenticated;
grant execute on function public.student_home_with_schedule(text) to anon;

commit;

-- 0034: Çıkış, öğrencinin yalnız verilen oturum anahtarını iptal eder.
begin;

create or replace function public.student_logout(p_token text)
returns void language sql security definer set search_path = pg_catalog as $$
  delete from public.student_sessions where token = p_token;
$$;

revoke all on function public.student_logout(text) from public, anon, authenticated;
grant execute on function public.student_logout(text) to anon;

commit;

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

-- 0036: Vlahović forması ve forma takma kuralları.
begin;

insert into public.shop_items (id, slot, name, price) values
  ('clothes_jersey_vlahovic', 'clothes', 'VLAHOVIĆ 9 · Juventus 24/25', 35)
on conflict (id) do update set slot = excluded.slot, name = excluded.name, price = excluded.price;

create or replace function public.equip_together(
  p_token text, p_slot text, p_item_id text, p_clear text[], p_expected jsonb
) returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_jerseys constant text[] := array[
    'clothes_jersey_icardi', 'clothes_jersey_yildiz', 'clothes_jersey_yamal', 'clothes_jersey_trossard',
    'clothes_jersey_messi', 'clothes_jersey_ronaldo', 'clothes_jersey_neymar', 'clothes_jersey_mbappe',
    'clothes_jersey_vlahovic'
  ];
  v_goals constant text[] := array['pose_goal_icardi', 'pose_goal_yildiz', 'pose_goal_yamal', 'pose_goal_trossard'];
  v_held_items constant text[] := array[
    'held_football', 'held_book', 'held_toycar', 'held_flower', 'held_kite',
    'held_camera', 'held_basketball', 'held_plant', 'held_gift', 'held_boat'
  ];
  v_jersey boolean;
  v_goal boolean;
  v_held boolean;
  v_pet text;
  v_pose text;
  v_busy_hands boolean := false;
  v_clear text[] := '{}';
  v_slot text;
begin
  v_student := odev_private.lock_student(p_token);
  if p_slot is null or p_slot not in ('clothes', 'pose', 'held') then
    raise exception 'YUVA_GECERSIZ';
  end if;
  if p_expected is distinct from v_student.equipped then
    raise exception 'GORUNUM_DEGISTI';
  end if;
  if p_item_id is null or p_item_id = '' then raise exception 'ESYA_TAKILAMAZ'; end if;
  if array_ndims(p_clear) is distinct from 1 or cardinality(p_clear) not between 1 and 2 then
    raise exception 'BIRLIKTE_GECERSIZ';
  end if;

  -- shopTrial.ts: denenen ürünü ekle, gizlenen parçaların çıkarılacak olanlarını bul.
  v_jersey := coalesce((case when p_slot = 'clothes' then p_item_id else v_student.equipped->>'clothes' end) = any(v_jerseys), false);
  v_pose := case when p_slot = 'pose' then p_item_id else v_student.equipped->>'pose' end;
  v_goal := coalesce(v_pose = any(v_goals), false);
  v_held := coalesce((case when p_slot = 'held' then p_item_id else v_student.equipped->>'held' end) = any(v_held_items), false);
  if p_slot in ('held', 'pose') and v_pose in ('pose_hug', 'pose_shoulder') then
    v_pet := regexp_replace(v_student.equipped->>'pet', '^pet_', '');
    if not exists (select from public.shop_items where slot = 'pet' and id = 'pet_' || v_pet) then
      -- companionOf/availablePoses: atanan kedi kendiliğinden gelmez. 🦫 Kunduz olarak eşleşir.
      v_pet := case v_student.animal
        when '🐶' then 'dog' when '🐰' then 'rabbit' when '🐼' then 'panda'
        when '🦁' then 'lion' when '🐥' then 'chick' when '🦜' then 'parrot'
        when 'cat' then null else v_student.animal end;
    end if;
    v_busy_hands := coalesce(
      (v_pose = 'pose_hug' and v_pet in ('cat', 'dog', 'rabbit', 'panda', 'lion', 'chick', 'capybara'))
      or (v_pose = 'pose_shoulder' and v_pet = 'parrot'), false);
  end if;

  if p_slot = 'held' and v_held then
    if v_jersey then v_clear := array_append(v_clear, 'clothes'); end if;
    if v_goal or v_busy_hands then v_clear := array_append(v_clear, 'pose'); end if;
  elsif p_slot = 'clothes' then
    if v_jersey and v_held then v_clear := array_append(v_clear, 'held'); end if;
  elsif p_slot = 'pose' then
    if v_busy_hands and v_jersey then v_clear := array_append(v_clear, 'clothes'); end if;
    if (v_goal or v_busy_hands) and v_held then v_clear := array_append(v_clear, 'held'); end if;
  end if;
  if v_clear <> array(select part from unnest(p_clear) as requested(part) order by part) then
    raise exception 'BIRLIKTE_GECERSIZ';
  end if;

  foreach v_slot in array v_clear loop
    perform public.equip_item(p_token, v_slot, null);
  end loop;
  perform public.equip_item(p_token, p_slot, p_item_id);
end;
$$;

revoke all on function public.equip_together(text, text, text, text[], jsonb) from public, anon, authenticated;
grant execute on function public.equip_together(text, text, text, text[], jsonb) to anon;

commit;

-- 0037: Dükkân fiyatları, alışverişte onaylanan fiyat ve geçmiş yıldız kesintileri.
begin;

-- Alışveriş RPC'si önce öğrenci satırını kilitler. Geçiş boyunca yeni yazmaları beklet.
lock table public.students in exclusive mode;

alter table public.purchases add column price_paid integer check (price_paid >= 0);
alter table public.shop_items add column legacy_price integer check (legacy_price >= 0);

-- Eski bakiyenin hesabında kullanılan fiyatı katalog değişmeden önce sabitle.
update public.purchases p set price_paid = i.price
from public.shop_items i where p.item_id = i.id;
update public.shop_items set legacy_price = price;

-- Ücretsizken kaydedilmiş, ancak sahiplik satırı bulunmayan takılı eşyaları koru.
-- Bu kayıtlar alışveriş geçmişine yeni bir hareket olarak girmez.
alter table public.purchases disable trigger purchases_activity;
with repriced as (
  update public.shop_items i set price = new_price.price
  from (values
    ('hair_short', 5),
    ('hair_ponytail', 8),
    ('hair_curly', 8),
    ('hair_afro', 8),
    ('hair_straight_long', 8),
    ('hair_bob', 8),
    ('hair_bun', 8),
    ('hair_braids', 8),
    ('hair_side_part', 8),
    ('hair_headscarf', 5),
    ('hair_buzz', 5),
    ('hair_fringe', 8),
    ('hcolor_black', 5),
    ('hcolor_brown', 5),
    ('hcolor_auburn', 5),
    ('hcolor_blonde', 5),
    ('hcolor_golden_blonde', 5),
    ('clothes_hoodie', 10),
    ('ccolor_red', 5),
    ('ccolor_gray', 5),
    ('ccolor_navy', 5),
    ('ccolor_white', 5),
    ('ccolor_black', 5),
    ('fshape_round', 5),
    ('fshape_long', 5),
    ('fshape_square', 5),
    ('fshape_heart', 5),
    ('fshape_wide', 5),
    ('ears_medium', 5),
    ('ears_big', 5),
    ('eyes_dark', 5),
    ('eyes_hazel', 5),
    ('eyes_green', 5),
    ('eyes_blue', 5),
    ('eyes_gray', 5),
    ('cheek_blush', 5),
    ('cheek_freckles', 5),
    ('cheek_both', 5),
    ('cheek_bandaid', 5),
    ('cheek_dirt', 5),
    ('mouth_smile', 5),
    ('mouth_bigsmile', 5),
    ('mouth_smirk', 5),
    ('mouth_surprised', 5),
    ('mouth_tongue', 5),
    ('mouth_grin', 5),
    ('mouth_confident', 5),
    ('nose_button', 5),
    ('nose_wide', 5),
    ('nose_straight', 5),
    ('brow_soft', 5),
    ('brow_straight', 5),
    ('brow_bold', 5),
    ('brow_angled', 5),
    ('brow_thick_flat', 5),
    ('brow_scar', 5),
    ('eshape_round', 5),
    ('eshape_almond', 5),
    ('eshape_gentle', 5),
    ('eshape_sparkle', 5),
    ('eshape_upturned', 5),
    ('eshape_plain', 5),
    ('eshape_plain_almond', 5),
    ('eshape_sharp', 5),
    ('eshape_bold', 5),
    ('eshape_small', 5),
    ('eshape_plain_gentle', 5),
    ('eshape_plain_sparkle', 5),
    ('eshape_plain_upturned', 5),
    ('pose_shoulder', 10),
    ('pose_hug', 10),
    ('pose_peek', 10),
    ('pet_fox', 10),
    ('pet_cat', 10),
    ('pet_dog', 10),
    ('pet_bear', 10),
    ('pet_rabbit', 10),
    ('pet_panda', 10),
    ('pet_frog', 10),
    ('pet_lion', 10),
    ('pet_chick', 10),
    ('pet_pig', 10)
  ) as new_price(item_id, price)
  where i.id = new_price.item_id
  returning i.id, i.slot, i.legacy_price
)
insert into public.purchases (student_id, item_id, price_paid)
select s.id, i.id, 0
from repriced i
join public.students s on s.equipped->>i.slot = i.id
where i.legacy_price = 0
on conflict (student_id, item_id) do nothing;
alter table public.purchases enable trigger purchases_activity;

alter table public.purchases alter column price_paid set not null;

create function odev_private.snapshot_purchase_price()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_legacy integer;
  v_price integer;
begin
  -- SQL ile eklenen kayıtlar da alışveriş RPC'sinin öğrenci kilidiyle çakışmadan sıralanır.
  perform from public.students s where s.id = new.student_id for key share;
  select i.price, i.legacy_price into v_price, v_legacy from public.shop_items i where i.id = new.item_id for share;
  -- Geçiş kilidini bekleyen eski RPC gövdesi fiyat iletmeden çalışmaya devam edebilir.
  -- Değişen üründe kilit açıldıktan sonra da bu alımı reddet.
  if new.price_paid is null and v_legacy is distinct from v_price then
    raise exception 'FIYAT_DEGISTI';
  end if;
  new.price_paid := v_price;
  return new;
end;
$$;
create trigger purchases_price before insert on public.purchases
for each row execute function odev_private.snapshot_purchase_price();

create or replace function odev_private.balance(p_student_id uuid)
returns bigint language sql stable security definer set search_path = pg_catalog as $$
  select coalesce((select sum(s.stars_earned) from public.submissions s where s.student_id = p_student_id), 0)
       + coalesce((select s.stars_bonus::bigint from public.students s where s.id = p_student_id), 0)
       - coalesce((select sum(p.price_paid) from public.purchases p where p.student_id = p_student_id), 0);
$$;

create function public.buy_item(p_token text, p_item_id text, p_expected_price integer)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_price integer;
  v_stars bigint;
begin
  v_student := odev_private.lock_student(p_token);
  select i.price into v_price from public.shop_items i where i.id = p_item_id for share;
  if not found then raise exception 'ESYA_YOK'; end if;
  v_stars := odev_private.balance(v_student.id);
  if not exists (select from public.purchases p where p.student_id = v_student.id and p.item_id = p_item_id) then
    if p_expected_price is distinct from v_price then raise exception 'FIYAT_DEGISTI'; end if;
    if v_stars < v_price then raise exception 'YETERSIZ_YILDIZ'; end if;
    insert into public.purchases (student_id, item_id, price_paid) values (v_student.id, p_item_id, v_price);
    v_stars := v_stars - v_price;
  end if;
  return jsonb_build_object('stars', v_stars, 'owned', odev_private.owned(v_student.id));
end;
$$;

-- Eski istemciler eski fiyatla çalışır. Eskiden ücretsiz görünen bir ürünü otomatik alırken yıldız harcayamazlar.
create or replace function public.buy_item(p_token text, p_item_id text)
returns jsonb language sql security definer set search_path = pg_catalog as $$
  select public.buy_item(p_token, p_item_id, (select i.legacy_price from public.shop_items i where i.id = p_item_id));
$$;

revoke all on function odev_private.snapshot_purchase_price(), public.buy_item(text, text, integer),
  public.buy_item(text, text) from public, anon, authenticated;
grant execute on function public.buy_item(text, text, integer), public.buy_item(text, text) to anon;

notify pgrst, 'reload schema';

commit;

-- 0038: Eski hesap simgesi elleri meşgul etmez. Yalnız takılmış hayvanın pozu sayılır.
begin;

create or replace function public.equip_together(
  p_token text, p_slot text, p_item_id text, p_clear text[], p_expected jsonb
) returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_jerseys constant text[] := array[
    'clothes_jersey_icardi', 'clothes_jersey_yildiz', 'clothes_jersey_yamal', 'clothes_jersey_trossard',
    'clothes_jersey_messi', 'clothes_jersey_ronaldo', 'clothes_jersey_neymar', 'clothes_jersey_mbappe',
    'clothes_jersey_vlahovic'
  ];
  v_goals constant text[] := array['pose_goal_icardi', 'pose_goal_yildiz', 'pose_goal_yamal', 'pose_goal_trossard'];
  v_held_items constant text[] := array[
    'held_football', 'held_book', 'held_toycar', 'held_flower', 'held_kite',
    'held_camera', 'held_basketball', 'held_plant', 'held_gift', 'held_boat'
  ];
  v_jersey boolean;
  v_goal boolean;
  v_held boolean;
  v_pet text;
  v_pose text;
  v_busy_hands boolean := false;
  v_clear text[] := '{}';
  v_slot text;
begin
  v_student := odev_private.lock_student(p_token);
  if p_slot is null or p_slot not in ('clothes', 'pose', 'held') then
    raise exception 'YUVA_GECERSIZ';
  end if;
  if p_expected is distinct from v_student.equipped then
    raise exception 'GORUNUM_DEGISTI';
  end if;
  if p_item_id is null or p_item_id = '' then raise exception 'ESYA_TAKILAMAZ'; end if;
  if array_ndims(p_clear) is distinct from 1 or cardinality(p_clear) not between 1 and 2 then
    raise exception 'BIRLIKTE_GECERSIZ';
  end if;

  -- shopTrial.ts: denenen ürünü ekle, gizlenen parçaların çıkarılacak olanlarını bul.
  v_jersey := coalesce((case when p_slot = 'clothes' then p_item_id else v_student.equipped->>'clothes' end) = any(v_jerseys), false);
  v_pose := case when p_slot = 'pose' then p_item_id else v_student.equipped->>'pose' end;
  v_goal := coalesce(v_pose = any(v_goals), false);
  v_held := coalesce((case when p_slot = 'held' then p_item_id else v_student.equipped->>'held' end) = any(v_held_items), false);
  if p_slot in ('held', 'pose') and v_pose in ('pose_hug', 'pose_shoulder') then
    select substring(i.id from 5) into v_pet
      from public.shop_items i where i.slot = 'pet' and i.id = v_student.equipped->>'pet';
    v_busy_hands := coalesce(
      (v_pose = 'pose_hug' and v_pet in ('cat', 'dog', 'rabbit', 'panda', 'lion', 'chick', 'capybara'))
      or (v_pose = 'pose_shoulder' and v_pet = 'parrot'), false);
  end if;

  if p_slot = 'held' and v_held then
    if v_jersey then v_clear := array_append(v_clear, 'clothes'); end if;
    if v_goal or v_busy_hands then v_clear := array_append(v_clear, 'pose'); end if;
  elsif p_slot = 'clothes' then
    if v_jersey and v_held then v_clear := array_append(v_clear, 'held'); end if;
  elsif p_slot = 'pose' then
    if v_busy_hands and v_jersey then v_clear := array_append(v_clear, 'clothes'); end if;
    if (v_goal or v_busy_hands) and v_held then v_clear := array_append(v_clear, 'held'); end if;
  end if;
  if v_clear <> array(select part from unnest(p_clear) as requested(part) order by part) then
    raise exception 'BIRLIKTE_GECERSIZ';
  end if;

  foreach v_slot in array v_clear loop
    perform public.equip_item(p_token, v_slot, null);
  end loop;
  perform public.equip_item(p_token, p_slot, p_item_id);
end;
$$;

revoke all on function public.equip_together(text, text, text, text[], jsonb) from public, anon, authenticated;
grant execute on function public.equip_together(text, text, text, text[], jsonb) to anon;

commit;

-- 0039: Öğretmen aynı sınıftaki öğrencinin önizlemesini kendi oturumuyla okur.
begin;

create function public.teacher_student_preview(p_class_id uuid, p_student_id uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_student record;
  v_assignment public.assignments%rowtype;
  v_open_assignment jsonb;
  v_result jsonb;
  v_home jsonb;
  v_topics text[];
  v_practice jsonb;
  v_tasks jsonb;
begin
  select s.display_name, s.animal, s.grade, s.equipped, s.gender, c.goal_target, c.goal_reward
    into v_student
  from public.students s
  join public.classes c on c.id = s.class_id
  where s.id = p_student_id and c.id = p_class_id and c.teacher_id = auth.uid();
  if not found then raise exception 'YETKISIZ'; end if;

  -- Sıralama ve zaman sınırı student_home ile aynı.
  select a.* into v_assignment from public.assignments a
  where a.class_id = p_class_id and a.grade = v_student.grade
    and transaction_timestamp() between a.opens_at and a.closes_at
  order by a.opens_at desc, a.created_at desc, a.id desc limit 1;
  if found then
    v_open_assignment := jsonb_build_object(
      'id', v_assignment.id, 'title', v_assignment.title, 'closes_at', v_assignment.closes_at,
      'questions', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.value->>'id', 'type', q.value->>'type',
        'text', q.value->>'text', 'options', q.value->'options'
      ) order by q.ordinality), '[]'::jsonb)
      from jsonb_array_elements(v_assignment.questions) with ordinality as q(value, ordinality))
    );
    select odev_private.result(s) into v_result from public.submissions s
    where s.assignment_id = v_assignment.id and s.student_id = p_student_id;
  end if;

  v_home := jsonb_build_object(
    'me', jsonb_build_object(
      'id', p_student_id, 'display_name', v_student.display_name,
      'animal', v_student.animal, 'grade', v_student.grade,
      'stars', odev_private.balance(p_student_id), 'equipped', v_student.equipped,
      'gender', v_student.gender
    ),
    'owned', odev_private.owned(p_student_id),
    'assignment', v_open_assignment,
    'my_result', v_result,
    'past', (select coalesce(jsonb_agg(jsonb_build_object(
      'title', a.title, 'correct', s.correct, 'total', s.total,
      'stars_earned', s.stars_earned, 'created_at', s.created_at
    ) order by s.created_at desc, s.id desc), '[]'::jsonb)
    from public.submissions s join public.assignments a on a.id = s.assignment_id
    -- Önizlemenin geçmişi de seçilen sınıfla sınırlıdır.
    where s.student_id = p_student_id and a.class_id = p_class_id and a.id is distinct from v_assignment.id),
    'classmates', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'display_name', s.display_name, 'animal', s.animal, 'equipped', s.equipped,
      'gender', s.gender
    ) order by s.display_name, s.id), '[]'::jsonb)
    from public.students s where s.class_id = p_class_id and s.id <> p_student_id),
    'goal', jsonb_build_object(
      'target', v_student.goal_target, 'reward', v_student.goal_reward,
      'current', coalesce((select sum(s.stars_earned)::bigint from public.submissions s
        join public.students st on st.id = s.student_id where st.class_id = p_class_id), 0)
      + coalesce((select sum(st.stars_bonus)::bigint from public.students st where st.class_id = p_class_id), 0)
    )
  );

  if v_assignment.id is null then
    -- Takvim kuralları student_home_with_schedule ile aynı.
    select a.* into v_assignment from public.assignments a
    where a.class_id = p_class_id and a.grade = v_student.grade
      and a.opens_at > transaction_timestamp() and isfinite(a.opens_at)
    order by a.opens_at, a.created_at desc, a.id desc limit 1;

    v_home := v_home || jsonb_build_object('next_opens_at', v_assignment.opens_at);
    v_topics := regexp_match(v_assignment.title,
      '^[A-Za-zÇĞİÖŞÜçğıöşü]+(?: [A-Za-zÇĞİÖŞÜçğıöşü]+)* ve [A-Za-zÇĞİÖŞÜçğıöşü]+(?: [A-Za-zÇĞİÖŞÜçğıöşü]+)* [0-9]{2}\.[0-9]{2}\.[0-9]{2}–[0-9]{2}\.[0-9]{2}\.[0-9]{2} ([^\s/](?:[^/\r\n]*[^\s/])?) / ([^\s/](?:[^/\r\n]*[^\s/])?)$');
    if v_topics is not null then v_home := v_home || jsonb_build_object('next_topics', v_topics); end if;
  end if;

  if v_assignment.id is not null then
    v_practice := jsonb_build_object(
      'id', v_assignment.id, 'grade', v_assignment.grade, 'title', v_assignment.title,
      'opens_at', v_assignment.opens_at, 'closes_at', v_assignment.closes_at,
      'questions', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', q.value->>'id', 'type', q.value->>'type', 'text', q.value->>'text',
        'options', q.value->'options', 'answer', q.value->'answer', 'explanation', q.value->>'explanation'
      )) order by q.ordinality), '[]'::jsonb)
      from jsonb_array_elements(v_assignment.questions) with ordinality as q(value, ordinality))
    );
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'title', t.title, 'instruction', t.instruction, 'kind', t.kind,
    'closes_at', t.closes_at, 'submitted_at', r.submitted_at
  ) order by (r.submitted_at is null) desc, t.created_at desc, t.id), '[]'::jsonb)
    into v_tasks
  from odev_private.individual_task_recipients r
  join odev_private.individual_tasks t on t.id = r.task_id
  where r.student_id = p_student_id and t.class_id = p_class_id and t.closes_at > statement_timestamp();

  return jsonb_build_object('home', v_home, 'tasks', v_tasks, 'practice', v_practice);
end;
$$;

revoke all on function public.teacher_student_preview(uuid, uuid) from public, anon, authenticated;
grant execute on function public.teacher_student_preview(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

commit;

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

-- 0042: Etkileşimli defter (aralik18-v1). Eski soru setleri aynen geçerli kalır;
-- en az bir 'open' soru içeren set yalnız defter kurallarıyla doğrulanır.
begin;

create or replace function odev_private.valid_questions(p_questions jsonb)
returns boolean language plpgsql immutable set search_path = pg_catalog
as $$
declare q jsonb; option_value jsonb; seen_ids text[] := array[]::text[]; question_id text; pos bigint;
begin
  -- Eski kurallar 'open' türünü hiç kabul etmediğinden bu dal eski setlerin sonucunu değiştirmez.
  if jsonb_typeof(p_questions) = 'array' and exists (
    select from jsonb_array_elements(p_questions) e
    where jsonb_typeof(e) = 'object' and e->'type' = '"open"'
  ) then
    if jsonb_array_length(p_questions) not in (70, 77) then return false; end if;
    for q, pos in select value, ordinality from jsonb_array_elements(p_questions) with ordinality loop
      if jsonb_typeof(q) <> 'object'
         or jsonb_typeof(q->'id') is distinct from 'string' or length(btrim(q->>'id')) = 0
         or jsonb_typeof(q->'text') is distinct from 'string' or length(btrim(q->>'text')) = 0
         or (q ? 'explanation' and jsonb_typeof(q->'explanation') <> 'string')
         or jsonb_typeof(q->'options') is distinct from 'array'
         or (q->>'id') = any(seen_ids)
      then return false; end if;
      seen_ids := array_append(seen_ids, q->>'id');
      if pos = 1 then
        if jsonb_typeof(q->'defterHtml') is distinct from 'string'
           or length(q->>'defterHtml') not between 70000 and 400000
           or q->'defterSurum' is distinct from '"aralik18-v1"'::jsonb
        then return false; end if;
      elsif q ?| array['defterHtml', 'defterSurum'] then return false;
      end if;
      if q->'type' = '"open"' then
        if q->'options' <> '[]'::jsonb or q ? 'answer' then return false; end if;
      elsif q->'type' = '"mc"' then
        if jsonb_array_length(q->'options') < 2 or jsonb_typeof(q->'answer') is distinct from 'number'
           or (q->>'answer') !~ '^(0|[1-9][0-9]*)$'
           or (q->>'answer')::numeric >= jsonb_array_length(q->'options')
        then return false; end if;
        for option_value in select value from jsonb_array_elements(q->'options') loop
          if jsonb_typeof(option_value) <> 'string' or length(btrim(option_value #>> '{}')) = 0 then return false; end if;
        end loop;
      else return false;
      end if;
    end loop;
    return true;
  end if;

  -- Aşağısı 0001'deki gövdenin aynısıdır.
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then return false; end if;
  if jsonb_array_length(p_questions) = 0 then return false; end if;
  for q in select value from jsonb_array_elements(p_questions) loop
    if jsonb_typeof(q) <> 'object'
       or not (q ?& array['id','type','text','options','answer'])
       or jsonb_typeof(q->'id') <> 'string' or length(btrim(q->>'id')) = 0
       or jsonb_typeof(q->'type') <> 'string' or q->>'type' not in ('mc','tf')
       or jsonb_typeof(q->'text') <> 'string' or length(btrim(q->>'text')) = 0
       or (q ? 'explanation' and jsonb_typeof(q->'explanation') <> 'string')
       or jsonb_typeof(q->'options') <> 'array'
       or jsonb_typeof(q->'answer') <> 'number'
    then return false; end if;
    question_id := q->>'id';
    if question_id = any(seen_ids) then return false; end if;
    seen_ids := array_append(seen_ids, question_id);
    if jsonb_array_length(q->'options') < 2 then return false; end if;
    for option_value in select value from jsonb_array_elements(q->'options') loop
      if jsonb_typeof(option_value) <> 'string' or length(btrim(option_value #>> '{}')) = 0 then return false; end if;
    end loop;
    if q->>'type' = 'tf' and q->'options' <> '["Doğru","Yanlış"]'::jsonb then return false; end if;
    if (q->>'answer') !~ '^(0|[1-9][0-9]*)$' then return false; end if;
    if (q->>'answer')::numeric >= jsonb_array_length(q->'options') then return false; end if;
  end loop;
  return true;
end;
$$;

-- Tabloda yalnız geçerli setler bulunur; 'open' soru varsa set defter kurallarından geçmiştir.
create function public.read_workbook(p_token text, p_assignment_id uuid)
returns text language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_student_id uuid := odev_private.session_student(p_token);
  v_set public.assignments;
begin
  select a.* into v_set from public.assignments a
  join public.students s on s.class_id = a.class_id and s.grade = a.grade
  where a.id = p_assignment_id and s.id = v_student_id;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  if v_set.questions->0->'defterSurum' is distinct from '"aralik18-v1"'::jsonb
     or not exists (select from jsonb_array_elements(v_set.questions) q where q->'type' = '"open"') then
    raise exception 'DEFTER_YOK';
  end if;
  return v_set.questions->0->>'defterHtml';
end;
$$;

create function public.submit_workbook(p_token text, p_assignment_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_set public.assignments;
  v_submission public.submissions;
  v_answers jsonb;
  v_correct integer;
  v_items jsonb;
begin
  v_student := odev_private.lock_student(p_token);
  select * into v_set from public.assignments where id = p_assignment_id
    and class_id = v_student.class_id and grade = v_student.grade for share;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  if v_set.questions->0->'defterSurum' is distinct from '"aralik18-v1"'::jsonb
     or not exists (select from jsonb_array_elements(v_set.questions) q where q->'type' = '"open"') then
    raise exception 'DEFTER_YOK';
  end if;
  if exists (select from public.submissions where student_id = v_student.id
             and assignment_id = v_set.id) then raise exception 'ZATEN_GONDERILDI'; end if;
  if jsonb_typeof(p_answers) is distinct from 'object' then raise exception 'CEVAP_GECERSIZ'; end if;

  -- Her soru tam bir kez: şık 0-based tam sayı, açık uç kırpılmış 1..1200 harf/rakam içeren metin.
  select jsonb_object_agg(q->>'id', case when q->'type' = '"mc"'
      then to_jsonb((p_answers->>(q->>'id'))::numeric::integer)
      else to_jsonb(regexp_replace(p_answers->>(q->>'id'), '^[[:space:]]+|[[:space:]]+$', '', 'g')) end)
    into v_answers
  from jsonb_array_elements(v_set.questions) q
  where case when q->'type' = '"mc"' then exists (
      select from generate_series(0, jsonb_array_length(q->'options') - 1) idx
      where p_answers->(q->>'id') = to_jsonb(idx))
    else jsonb_typeof(p_answers->(q->>'id')) = 'string'
      and length(regexp_replace(p_answers->>(q->>'id'), '^[[:space:]]+|[[:space:]]+$', '', 'g')) between 1 and 1200
      and p_answers->>(q->>'id') ~ '[0-9A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]' end;
  if v_answers is null or (select count(*) from jsonb_object_keys(p_answers)) <> jsonb_array_length(v_set.questions)
     or (select count(*) from jsonb_object_keys(v_answers)) <> jsonb_array_length(v_set.questions) then
    raise exception 'CEVAP_GECERSIZ';
  end if;

  -- Yalnız şıklı sorular puanlanır; açık uçlar yanlış sayılmaz, istemci ayrıca sayar.
  select count(*) filter (where ok), coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', id, 'given', given, 'answer', answer, 'ok', ok, 'explanation', explanation
  )) order by pos), '[]'::jsonb) into v_correct, v_items
  from (
    select q->>'id' as id, v_answers->(q->>'id') as given, q->'answer' as answer,
      nullif(q->>'explanation', '') as explanation, v_answers->(q->>'id') = q->'answer' as ok, pos
    from jsonb_array_elements(v_set.questions) with ordinality as questions(q, pos)
    where q->'type' = '"mc"'
  ) graded;
  insert into public.submissions(assignment_id, student_id, answers, correct, total, stars_earned, source, result_items)
    values (v_set.id, v_student.id, v_answers, v_correct, jsonb_array_length(v_set.questions), 10 + v_correct, 'online', v_items)
    on conflict (assignment_id, student_id) do nothing returning * into v_submission;
  if not found then raise exception 'ZATEN_GONDERILDI'; end if;
  return odev_private.result(v_submission);
end;
$$;

revoke all on function public.read_workbook(text, uuid), public.submit_workbook(text, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.read_workbook(text, uuid), public.submit_workbook(text, uuid, jsonb) to anon;

notify pgrst, 'reload schema';

commit;

-- 0043: Ödev ilerlemesi (taslak cevaplar). Yalnız ekleme yapar; eski tablo, fonksiyon ve yetkiler değişmez.
-- Taslak puan taşımaz, gönderilen cevaba dokunmaz. Öğrenci taslağı sunucudan okuyamaz; yalnız kendi
-- sınıfının öğretmeni görür. Gönderim (çevrim içi, defter, kâğıt) taslağı siler.
begin;

create table odev_private.homework_drafts (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and answers <> '{}'::jsonb),
  updated_at timestamptz not null default now(),
  primary key (assignment_id, student_id)
);
create index homework_drafts_student_idx on odev_private.homework_drafts(student_id);
alter table odev_private.homework_drafts enable row level security;
revoke all on table odev_private.homework_drafts from public, anon, authenticated;

-- Soru başına birleştirme: yalnız gelen anahtarlar değişir, null anahtarı siler, öteki cihazın cevapları kalır.
-- Şık/D-Y: 0-tabanlı tam sayı. Açık uç: gönderimle aynı kuralla bitmiş metin (kırpılarak saklanır)
-- ya da yalnız {"partial": "..."} biçiminde yarım metin.
create function public.save_homework_progress(p_token text, p_assignment_id uuid, p_changes jsonb)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_set public.assignments;
  v_count integer;
  v_valid integer;
  v_put jsonb;
  v_clear text[];
begin
  -- Öğrenci satırı kilidi gönderim fonksiyonları ve kâğıt notuyla aynı sırayı kurar:
  -- gönderim önce biterse aşağıdaki kontrol onu görür, taslak önce biterse gönderim tetikleyicisi siler.
  v_student := odev_private.lock_student(p_token);
  select * into v_set from public.assignments where id = p_assignment_id
    and class_id = v_student.class_id and grade = v_student.grade for share;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  if exists (select from public.submissions where student_id = v_student.id
             and assignment_id = v_set.id) then raise exception 'ZATEN_GONDERILDI'; end if;
  if jsonb_typeof(p_changes) is distinct from 'object' or octet_length(p_changes::text) > 400000 then
    raise exception 'CEVAP_GECERSIZ';
  end if;
  select count(*) into v_count from jsonb_object_keys(p_changes);
  if v_count = 0 then return; end if;

  select count(*),
    coalesce(jsonb_object_agg(c.key, case
        when q->>'type' in ('mc', 'tf') then to_jsonb((c.value #>> '{}')::numeric::integer)
        when jsonb_typeof(c.value) = 'string'
          then to_jsonb(regexp_replace(c.value #>> '{}', '^[[:space:]]+|[[:space:]]+$', '', 'g'))
        else jsonb_build_object('partial', c.value->>'partial') end)
      filter (where c.value <> 'null'::jsonb), '{}'::jsonb),
    coalesce(array_agg(c.key) filter (where c.value = 'null'::jsonb), array[]::text[])
    into v_valid, v_put, v_clear
  from jsonb_each(p_changes) c
  join jsonb_array_elements(v_set.questions) q on q->>'id' = c.key
  where c.value = 'null'::jsonb
    or (q->>'type' in ('mc', 'tf') and exists (
      select from generate_series(0, jsonb_array_length(q->'options') - 1) idx where c.value = to_jsonb(idx)))
    or (q->>'type' = 'open' and jsonb_typeof(c.value) = 'string'
      and length(regexp_replace(c.value #>> '{}', '^[[:space:]]+|[[:space:]]+$', '', 'g')) between 1 and 1200
      and (c.value #>> '{}') ~ '[0-9A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]')
    or (q->>'type' = 'open' and jsonb_typeof(c.value) = 'object' and c.value - 'partial' = '{}'::jsonb
      and jsonb_typeof(c.value->'partial') = 'string' and length(c.value->>'partial') between 1 and 1200);
  -- Tek bir geçersiz anahtar ya da değer bütün isteği reddeder.
  if v_valid <> v_count then raise exception 'CEVAP_GECERSIZ'; end if;

  if v_put = '{}'::jsonb then
    update odev_private.homework_drafts d set answers = d.answers - v_clear, updated_at = clock_timestamp()
      where d.assignment_id = v_set.id and d.student_id = v_student.id and d.answers ?| v_clear
        and d.answers - v_clear <> '{}'::jsonb;
    delete from odev_private.homework_drafts d
      where d.assignment_id = v_set.id and d.student_id = v_student.id and d.answers - v_clear = '{}'::jsonb;
  else
    insert into odev_private.homework_drafts as d (assignment_id, student_id, answers, updated_at)
      values (v_set.id, v_student.id, v_put, clock_timestamp())
      on conflict (assignment_id, student_id)
      do update set answers = (d.answers - v_clear) || excluded.answers, updated_at = excluded.updated_at;
  end if;
end;
$$;

-- Öğretmen yalnız kendi sınıfındaki ödevin, o sınıf ve seviyedeki henüz göndermemiş öğrencilerinin taslağını görür.
create function public.teacher_homework_progress(p_assignment_id uuid)
returns table(student_id uuid, answers jsonb, updated_at timestamptz)
language plpgsql stable security definer set search_path = pg_catalog as $$
#variable_conflict use_column
declare
  v_set public.assignments;
begin
  select a.* into v_set from public.assignments a join public.classes c on c.id = a.class_id
  where a.id = p_assignment_id and c.teacher_id = auth.uid();
  if not found then raise exception 'YETKISIZ'; end if;
  return query
    select d.student_id, d.answers, d.updated_at from odev_private.homework_drafts d
    join public.students s on s.id = d.student_id and s.class_id = v_set.class_id and s.grade = v_set.grade
    where d.assignment_id = v_set.id
      and not exists (select from public.submissions x where x.assignment_id = d.assignment_id and x.student_id = d.student_id)
    order by s.display_name, s.id;
end;
$$;

-- Her gönderim yolu (submit_assignment, submit_workbook, teacher_add_paper) satır ekler.
create function odev_private.drop_drafts_on_submission()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  delete from odev_private.homework_drafts where assignment_id = new.assignment_id and student_id = new.student_id;
  return null;
end;
$$;
create trigger submissions_drop_drafts after insert on public.submissions
for each row execute function odev_private.drop_drafts_on_submission();

-- Soru değişince yalnız türü, metni ya da şıkları aynı kalan soruların taslağı korunur.
-- Sınıf/seviye değişirse ödevin bütün taslakları silinir.
create function odev_private.prune_drafts_on_assignment()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare v_keep text[];
begin
  if new.class_id is distinct from old.class_id or new.grade is distinct from old.grade then
    delete from odev_private.homework_drafts where assignment_id = new.id;
    return null;
  end if;
  v_keep := array(
    select n->>'id' from jsonb_array_elements(new.questions) n
    join jsonb_array_elements(old.questions) o on o->>'id' = n->>'id'
    where o->'type' = n->'type' and o->'text' = n->'text' and o->'options' = n->'options');
  delete from odev_private.homework_drafts d where d.assignment_id = new.id
    and not exists (select from jsonb_object_keys(d.answers) k where k = any(v_keep));
  update odev_private.homework_drafts d
    set answers = (select jsonb_object_agg(e.key, e.value) from jsonb_each(d.answers) e where e.key = any(v_keep))
    where d.assignment_id = new.id
      and exists (select from jsonb_object_keys(d.answers) k where k <> all(v_keep));
  return null;
end;
$$;
create trigger assignments_prune_drafts after update of questions, class_id, grade on public.assignments
for each row when (old.questions is distinct from new.questions or old.class_id is distinct from new.class_id
  or old.grade is distinct from new.grade)
execute function odev_private.prune_drafts_on_assignment();

create function odev_private.drop_drafts_on_student_move()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  delete from odev_private.homework_drafts where student_id = new.id;
  return null;
end;
$$;
create trigger students_drop_drafts after update of class_id, grade on public.students
for each row when (old.class_id is distinct from new.class_id or old.grade is distinct from new.grade)
execute function odev_private.drop_drafts_on_student_move();

revoke all on function public.save_homework_progress(text, uuid, jsonb), public.teacher_homework_progress(uuid),
  odev_private.drop_drafts_on_submission(), odev_private.prune_drafts_on_assignment(),
  odev_private.drop_drafts_on_student_move() from public, anon, authenticated;
grant execute on function public.save_homework_progress(text, uuid, jsonb) to anon;
grant execute on function public.teacher_homework_progress(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;

-- 0044: Tekrar oyunu (sunu1) en iyi puanı ve sınıf sıralaması; Kapibara 180, Kuromi 250 yıldız.
-- Eski ödevler, gönderimler, alımlar, ödenmiş fiyatlar ve yıldızlar değişmez. Yeni tablo kapalıdır;
-- öğrenci yalnız kendi oturumuyla, teslim ettiği açık sunu1 ödevine puan yazar ve sıralamayı okur.
begin;

-- Yeni fiyat. legacy_price eski 80'de kalır: fiyat iletmeyen eski istemci FIYAT_DEGISTI alır, 80'e alamaz.
-- Var olan alımların price_paid değeri ve bakiyeler aynen korunur.
update public.shop_items i set price = v.price
from (values ('pet_capybara', 180), ('pet_kuromi', 250)) as v(id, price)
where i.id = v.id;

-- Yalnız oyun puanı (0-6) ve en iyisi. Seçimler, cevaplar ve deneme sayısı saklanmaz.
create table odev_private.review_scores (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  best_score smallint not null check (best_score between 0 and 6),
  primary key (assignment_id, student_id)
);
create index review_scores_student_idx on odev_private.review_scores(student_id);
alter table odev_private.review_scores enable row level security;
revoke all on table odev_private.review_scores from public, anon, authenticated;

-- p_picks: 6 turun her biri için orijinal seçenek indeksi (0/1/2). Puanı sunucu çözümden hesaplar.
-- Dönüş: aynı sınıf ve seviyede bu ödevi teslim edip oynamış öğrencilerin sırası (eşit puan eşit sıra).
create function public.save_review_round(p_token text, p_assignment_id uuid, p_picks jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_key constant integer[] := array[1, 2, 0, 2, 1, 0];
  -- src/review/bank.json ile birebir eşleşen, sıralı soru alanları (cevap anahtarı içermez).
  v_bank constant jsonb := $bank${
    "3": [
      {"id":"sunu1-3-01","type":"mc","text":"Cümlenin başına hangi sözcük gelmeli?","options":["bahçede","Bahçede"]},
      {"id":"sunu1-3-02","type":"mc","text":"Kişi adını doğru yazan kartı boşluğa taşı.","options":["Zeynep","zeynep"]},
      {"id":"sunu1-3-03","type":"mc","text":"Hangi cümlede büyük harfler doğru kullanılmış?","options":["yarın Berk gelecek.","Yarın berk gelecek.","Yarın Berk gelecek.","Yarın Berk Gelecek."]},
      {"id":"sunu1-3-04","type":"mc","text":"Büyük harf nerede unutulmuş?","options":["dün ece geldi. → Yalnız kişi adında / Bugün arda güldü. → Yalnız cümle başında / dün kar yağdı. → İkisinde de","dün ece geldi. → Yalnız kişi adında / Bugün arda güldü. → İkisinde de / dün kar yağdı. → Yalnız cümle başında","dün ece geldi. → Yalnız cümle başında / Bugün arda güldü. → Yalnız kişi adında / dün kar yağdı. → İkisinde de","dün ece geldi. → Yalnız cümle başında / Bugün arda güldü. → İkisinde de / dün kar yağdı. → Yalnız kişi adında","dün ece geldi. → İkisinde de / Bugün arda güldü. → Yalnız kişi adında / dün kar yağdı. → Yalnız cümle başında","dün ece geldi. → İkisinde de / Bugün arda güldü. → Yalnız cümle başında / dün kar yağdı. → Yalnız kişi adında"]},
      {"id":"sunu1-3-05","type":"mc","text":"Cümlenin sonuna hangi işaret gelmeli?","options":["?","."]},
      {"id":"sunu1-3-06","type":"mc","text":"Cümlenin sonuna hangi işaret gelir?","options":["?","."]},
      {"id":"sunu1-3-07","type":"mc","text":"Hangi cümlenin sonuna nokta koymalıyız?","options":["Sütü kim içti","Sütü kardeşim içti","Sütü sen mi içtin"]},
      {"id":"sunu1-3-08","type":"mc","text":"Cümlenin sonuna hangi işaret gelmeli?","options":[".","?"]},
      {"id":"sunu1-3-09","type":"mc","text":"Cümlelerin sonuna sırasıyla hangi işaretler gelmeli?","options":["Kim aldı□ Ben aldım□ → . ve . / Geldim□ Evde misin□ → ? ve . / Gün bitti□ Ay doğdu□ → . ve ?","Kim aldı□ Ben aldım□ → . ve . / Geldim□ Evde misin□ → . ve ? / Gün bitti□ Ay doğdu□ → ? ve .","Kim aldı□ Ben aldım□ → ? ve . / Geldim□ Evde misin□ → . ve . / Gün bitti□ Ay doğdu□ → . ve ?","Kim aldı□ Ben aldım□ → ? ve . / Geldim□ Evde misin□ → . ve ? / Gün bitti□ Ay doğdu□ → . ve .","Kim aldı□ Ben aldım□ → . ve ? / Geldim□ Evde misin□ → . ve . / Gün bitti□ Ay doğdu□ → ? ve .","Kim aldı□ Ben aldım□ → . ve ? / Geldim□ Evde misin□ → ? ve . / Gün bitti□ Ay doğdu□ → . ve ."]},
      {"id":"sunu1-3-10","type":"mc","text":"Hangi satırda noktalama işaretleri doğru kullanılmıştır?","options":["Ben evdeyim. Sen neredesin?","Ben evdeyim? Sen neredesin.","Ben evdeyim? Sen neredesin?","Ben evdeyim. Sen neredesin."]},
      {"id":"sunu1-3-11","type":"mc","text":"Hangi cevap doğru yazılmıştır?","options":["Kapıya aslı geldi.","Kapıya Aslı geldi?","Kapıya Aslı geldi.","kapıya Aslı geldi."]},
      {"id":"sunu1-3-12","type":"mc","text":"“bugün mert ne çizdi” cümlesi nasıl yazılmalı?","options":["Bugün mert ne çizdi?","Bugün Mert ne çizdi?","Bugün Mert ne çizdi.","bugün Mert ne çizdi?"]}
    ],
    "4": [
      {"id":"sunu1-4-01","type":"mc","text":"Aşağıdaki işlemlerden hangisinin sonucu en büyüktür?","options":["4 × 5 × 6","3 × 7 × 6","5 × 6 × 4"]},
      {"id":"sunu1-4-02","type":"mc","text":"Eşitliğin sağlanması için kutuya hangi işlem yazılmalıdır?","options":["7 × 8","9 × 8","4 × 16","6 × 10"]},
      {"id":"sunu1-4-03","type":"mc","text":"Sonuçları eşit olan işlemleri eşleştir.","options":["(4 × 3) × 6 → 6 × (5 × 3) / (8 × 2) × 5 → 4 × (3 × 6) / (6 × 5) × 3 → 8 × (2 × 5)","(4 × 3) × 6 → 6 × (5 × 3) / (8 × 2) × 5 → 8 × (2 × 5) / (6 × 5) × 3 → 4 × (3 × 6)","(4 × 3) × 6 → 4 × (3 × 6) / (8 × 2) × 5 → 6 × (5 × 3) / (6 × 5) × 3 → 8 × (2 × 5)","(4 × 3) × 6 → 4 × (3 × 6) / (8 × 2) × 5 → 8 × (2 × 5) / (6 × 5) × 3 → 6 × (5 × 3)","(4 × 3) × 6 → 8 × (2 × 5) / (8 × 2) × 5 → 6 × (5 × 3) / (6 × 5) × 3 → 4 × (3 × 6)","(4 × 3) × 6 → 8 × (2 × 5) / (8 × 2) × 5 → 4 × (3 × 6) / (6 × 5) × 3 → 6 × (5 × 3)"]},
      {"id":"sunu1-4-04","type":"mc","text":"Ece, 6 × 2 × 5 işleminin sonucunu 60 buldu.\nAli, 5 × 2 × 6 işleminin sonucunu 50 buldu.\nHangisinin cevabı doğrudur?","options":["Yalnız Ece’nin","Yalnız Ali’nin","İkisinin de"]},
      {"id":"sunu1-4-05","type":"mc","text":"Aşağıdaki işlemde önce hangi iki sayıyı çarpmalıyız?","options":["3 × 7","3 × 4","7 × 4"]},
      {"id":"sunu1-4-06","type":"mc","text":"Hangi işlemin sonucu yanlış bulunmuştur?","options":["(8 × 5) × 3 = 120","(9 × 5) × 2 = 80","(4 × 9) × 3 = 108"]},
      {"id":"sunu1-4-07","type":"mc","text":"Kutunun yerine hangi sayı gelmelidir?","options":["24","20","30","35"]},
      {"id":"sunu1-4-08","type":"mc","text":"Eşitliği tamamlayan sayı hangisidir?","options":["24","16","18","32"]},
      {"id":"sunu1-4-09","type":"mc","text":"Her işlemi sonucuyla eşleştir.","options":["(7 × 3) × 5 → 98 / 2 × (7 × 7) → 96 / 3 × (8 × 4) → 105","(7 × 3) × 5 → 98 / 2 × (7 × 7) → 105 / 3 × (8 × 4) → 96","(7 × 3) × 5 → 96 / 2 × (7 × 7) → 98 / 3 × (8 × 4) → 105","(7 × 3) × 5 → 96 / 2 × (7 × 7) → 105 / 3 × (8 × 4) → 98","(7 × 3) × 5 → 105 / 2 × (7 × 7) → 98 / 3 × (8 × 4) → 96","(7 × 3) × 5 → 105 / 2 × (7 × 7) → 96 / 3 × (8 × 4) → 98"]},
      {"id":"sunu1-4-10","type":"mc","text":"Bir manav, her birinde 6 kg elma bulunan 3 kasa elma aldı. Elmanın kilosu 6 TL olduğuna göre manav toplam kaç lira ödedi?","options":["96 TL","108 TL","114 TL","126 TL"]},
      {"id":"sunu1-4-11","type":"mc","text":"İşlemin sonucu kaçtır?","options":["72","86","84","96"]},
      {"id":"sunu1-4-12","type":"mc","text":"Bir mağazaya 4 koli bardak geldi. Her kolide 5 kutu, her kutuda 7 bardak var. Mağazaya toplam kaç bardak geldi?","options":["140","120","135","150"]}
    ]
  }$bank$::jsonb;
  v_student public.students;
  v_set public.assignments;
  v_score integer;
begin
  -- Gönderim, kâğıt notu ve PIN sıfırlamayla aynı öğrenci kilidi.
  v_student := odev_private.lock_student(p_token);
  select * into v_set from public.assignments where id = p_assignment_id
    and class_id = v_student.class_id and grade = v_student.grade for share;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  -- İstemcideki reviewItems ile aynı: kimlik, tür, metin ve şıklar tam sırayla eşleşmeli.
  if (select jsonb_agg(jsonb_build_object('id', q->'id', 'type', q->'type', 'text', q->'text', 'options', q->'options') order by o)
      from jsonb_array_elements(v_set.questions) with ordinality x(q, o))
      is distinct from v_bank->(v_set.grade::text) then
    raise exception 'OYUN_YOK';
  end if;
  if not exists (select from public.submissions where student_id = v_student.id and assignment_id = v_set.id) then
    raise exception 'TESLIM_YOK';
  end if;
  if jsonb_typeof(p_picks) is distinct from 'array' then raise exception 'CEVAP_GECERSIZ'; end if;
  if jsonb_array_length(p_picks) <> 6
     or exists (select from jsonb_array_elements(p_picks) e where e not in ('0'::jsonb, '1'::jsonb, '2'::jsonb)) then
    raise exception 'CEVAP_GECERSIZ';
  end if;

  select count(*) into v_score from jsonb_array_elements(p_picks) with ordinality x(e, o)
  where e = to_jsonb(v_key[o::integer]);

  -- Atomik: yalnız daha yüksek puan eskisinin yerine geçer.
  insert into odev_private.review_scores as r (assignment_id, student_id, best_score)
    values (v_set.id, v_student.id, v_score)
    on conflict (assignment_id, student_id)
    do update set best_score = excluded.best_score where r.best_score < excluded.best_score;

  -- Arkadaşın yalnız profil alanları; cevap, anahtar, PIN, oturum ve yıldız dönmez.
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'rank', x.rk, 'score', x.best_score, 'mine', x.id = v_student.id,
      'display_name', x.display_name, 'animal', x.animal, 'equipped', x.equipped,
      'gender', x.gender, 'seed', x.id::text
    ) order by x.rk, x.display_name, x.id), '[]'::jsonb)
    from (select s.id, s.display_name, s.animal, s.equipped, s.gender, r.best_score,
            rank() over (order by r.best_score desc) as rk
          from odev_private.review_scores r
          join public.students s on s.id = r.student_id and s.class_id = v_set.class_id and s.grade = v_set.grade
          where r.assignment_id = v_set.id
            and exists (select from public.submissions x where x.assignment_id = v_set.id and x.student_id = s.id)) x);
end;
$$;

revoke all on function public.save_review_round(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_review_round(text, uuid, jsonb) to anon;

notify pgrst, 'reload schema';

commit;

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

-- 0047 · 22 Aralık tekrarı. Eski paketi, tüm izinleri ve puanları korur.
begin;
create or replace function public.save_review_round(p_token text, p_assignment_id uuid, p_picks jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_key constant integer[] := array[1, 2, 0, 2, 1, 0];
  -- src/review/bank.json ile birebir eşleşen, sıralı soru alanları (cevap anahtarı içermez).
  v_bank constant jsonb := $bank${
    "3": [
      {"id":"sunu1-3-01","type":"mc","text":"Cümlenin başına hangi sözcük gelmeli?","options":["bahçede","Bahçede"]},
      {"id":"sunu1-3-02","type":"mc","text":"Kişi adını doğru yazan kartı boşluğa taşı.","options":["Zeynep","zeynep"]},
      {"id":"sunu1-3-03","type":"mc","text":"Hangi cümlede büyük harfler doğru kullanılmış?","options":["yarın Berk gelecek.","Yarın berk gelecek.","Yarın Berk gelecek.","Yarın Berk Gelecek."]},
      {"id":"sunu1-3-04","type":"mc","text":"Büyük harf nerede unutulmuş?","options":["dün ece geldi. → Yalnız kişi adında / Bugün arda güldü. → Yalnız cümle başında / dün kar yağdı. → İkisinde de","dün ece geldi. → Yalnız kişi adında / Bugün arda güldü. → İkisinde de / dün kar yağdı. → Yalnız cümle başında","dün ece geldi. → Yalnız cümle başında / Bugün arda güldü. → Yalnız kişi adında / dün kar yağdı. → İkisinde de","dün ece geldi. → Yalnız cümle başında / Bugün arda güldü. → İkisinde de / dün kar yağdı. → Yalnız kişi adında","dün ece geldi. → İkisinde de / Bugün arda güldü. → Yalnız kişi adında / dün kar yağdı. → Yalnız cümle başında","dün ece geldi. → İkisinde de / Bugün arda güldü. → Yalnız cümle başında / dün kar yağdı. → Yalnız kişi adında"]},
      {"id":"sunu1-3-05","type":"mc","text":"Cümlenin sonuna hangi işaret gelmeli?","options":["?","."]},
      {"id":"sunu1-3-06","type":"mc","text":"Cümlenin sonuna hangi işaret gelir?","options":["?","."]},
      {"id":"sunu1-3-07","type":"mc","text":"Hangi cümlenin sonuna nokta koymalıyız?","options":["Sütü kim içti","Sütü kardeşim içti","Sütü sen mi içtin"]},
      {"id":"sunu1-3-08","type":"mc","text":"Cümlenin sonuna hangi işaret gelmeli?","options":[".","?"]},
      {"id":"sunu1-3-09","type":"mc","text":"Cümlelerin sonuna sırasıyla hangi işaretler gelmeli?","options":["Kim aldı□ Ben aldım□ → . ve . / Geldim□ Evde misin□ → ? ve . / Gün bitti□ Ay doğdu□ → . ve ?","Kim aldı□ Ben aldım□ → . ve . / Geldim□ Evde misin□ → . ve ? / Gün bitti□ Ay doğdu□ → ? ve .","Kim aldı□ Ben aldım□ → ? ve . / Geldim□ Evde misin□ → . ve . / Gün bitti□ Ay doğdu□ → . ve ?","Kim aldı□ Ben aldım□ → ? ve . / Geldim□ Evde misin□ → . ve ? / Gün bitti□ Ay doğdu□ → . ve .","Kim aldı□ Ben aldım□ → . ve ? / Geldim□ Evde misin□ → . ve . / Gün bitti□ Ay doğdu□ → ? ve .","Kim aldı□ Ben aldım□ → . ve ? / Geldim□ Evde misin□ → ? ve . / Gün bitti□ Ay doğdu□ → . ve ."]},
      {"id":"sunu1-3-10","type":"mc","text":"Hangi satırda noktalama işaretleri doğru kullanılmıştır?","options":["Ben evdeyim. Sen neredesin?","Ben evdeyim? Sen neredesin.","Ben evdeyim? Sen neredesin?","Ben evdeyim. Sen neredesin."]},
      {"id":"sunu1-3-11","type":"mc","text":"Hangi cevap doğru yazılmıştır?","options":["Kapıya aslı geldi.","Kapıya Aslı geldi?","Kapıya Aslı geldi.","kapıya Aslı geldi."]},
      {"id":"sunu1-3-12","type":"mc","text":"“bugün mert ne çizdi” cümlesi nasıl yazılmalı?","options":["Bugün mert ne çizdi?","Bugün Mert ne çizdi?","Bugün Mert ne çizdi.","bugün Mert ne çizdi?"]}
    ],
    "4": [
      {"id":"sunu1-4-01","type":"mc","text":"Aşağıdaki işlemlerden hangisinin sonucu en büyüktür?","options":["4 × 5 × 6","3 × 7 × 6","5 × 6 × 4"]},
      {"id":"sunu1-4-02","type":"mc","text":"Eşitliğin sağlanması için kutuya hangi işlem yazılmalıdır?","options":["7 × 8","9 × 8","4 × 16","6 × 10"]},
      {"id":"sunu1-4-03","type":"mc","text":"Sonuçları eşit olan işlemleri eşleştir.","options":["(4 × 3) × 6 → 6 × (5 × 3) / (8 × 2) × 5 → 4 × (3 × 6) / (6 × 5) × 3 → 8 × (2 × 5)","(4 × 3) × 6 → 6 × (5 × 3) / (8 × 2) × 5 → 8 × (2 × 5) / (6 × 5) × 3 → 4 × (3 × 6)","(4 × 3) × 6 → 4 × (3 × 6) / (8 × 2) × 5 → 6 × (5 × 3) / (6 × 5) × 3 → 8 × (2 × 5)","(4 × 3) × 6 → 4 × (3 × 6) / (8 × 2) × 5 → 8 × (2 × 5) / (6 × 5) × 3 → 6 × (5 × 3)","(4 × 3) × 6 → 8 × (2 × 5) / (8 × 2) × 5 → 6 × (5 × 3) / (6 × 5) × 3 → 4 × (3 × 6)","(4 × 3) × 6 → 8 × (2 × 5) / (8 × 2) × 5 → 4 × (3 × 6) / (6 × 5) × 3 → 6 × (5 × 3)"]},
      {"id":"sunu1-4-04","type":"mc","text":"Ece, 6 × 2 × 5 işleminin sonucunu 60 buldu.\nAli, 5 × 2 × 6 işleminin sonucunu 50 buldu.\nHangisinin cevabı doğrudur?","options":["Yalnız Ece’nin","Yalnız Ali’nin","İkisinin de"]},
      {"id":"sunu1-4-05","type":"mc","text":"Aşağıdaki işlemde önce hangi iki sayıyı çarpmalıyız?","options":["3 × 7","3 × 4","7 × 4"]},
      {"id":"sunu1-4-06","type":"mc","text":"Hangi işlemin sonucu yanlış bulunmuştur?","options":["(8 × 5) × 3 = 120","(9 × 5) × 2 = 80","(4 × 9) × 3 = 108"]},
      {"id":"sunu1-4-07","type":"mc","text":"Kutunun yerine hangi sayı gelmelidir?","options":["24","20","30","35"]},
      {"id":"sunu1-4-08","type":"mc","text":"Eşitliği tamamlayan sayı hangisidir?","options":["24","16","18","32"]},
      {"id":"sunu1-4-09","type":"mc","text":"Her işlemi sonucuyla eşleştir.","options":["(7 × 3) × 5 → 98 / 2 × (7 × 7) → 96 / 3 × (8 × 4) → 105","(7 × 3) × 5 → 98 / 2 × (7 × 7) → 105 / 3 × (8 × 4) → 96","(7 × 3) × 5 → 96 / 2 × (7 × 7) → 98 / 3 × (8 × 4) → 105","(7 × 3) × 5 → 96 / 2 × (7 × 7) → 105 / 3 × (8 × 4) → 98","(7 × 3) × 5 → 105 / 2 × (7 × 7) → 98 / 3 × (8 × 4) → 96","(7 × 3) × 5 → 105 / 2 × (7 × 7) → 96 / 3 × (8 × 4) → 98"]},
      {"id":"sunu1-4-10","type":"mc","text":"Bir manav, her birinde 6 kg elma bulunan 3 kasa elma aldı. Elmanın kilosu 6 TL olduğuna göre manav toplam kaç lira ödedi?","options":["96 TL","108 TL","114 TL","126 TL"]},
      {"id":"sunu1-4-11","type":"mc","text":"İşlemin sonucu kaçtır?","options":["72","86","84","96"]},
      {"id":"sunu1-4-12","type":"mc","text":"Bir mağazaya 4 koli bardak geldi. Her kolide 5 kutu, her kutuda 7 bardak var. Mağazaya toplam kaç bardak geldi?","options":["140","120","135","150"]}
    ]
  }$bank$::jsonb;
  v_week constant jsonb := $week${"3":[{"id":"sunu2-3-01","type":"mc","text":"Matematik · Kadrandaki saati sesli oku. Hangi okunuş doğru?","options":["Saat on iki.","Saat sekiz.","Saat sekiz buçuk."]},{"id":"sunu2-3-02","type":"mc","text":"Matematik · Bu saati nasıl okursun?","options":["Dört buçuk.","Beş buçuk.","Dördü çeyrek geçiyor.","Beşi çeyrek geçiyor."]},{"id":"sunu2-3-03","type":"mc","text":"Matematik · Bu saatin doğru okunuşunu seç.","options":["On biri çeyrek geçiyor.","Ona çeyrek var.","Onu çeyrek geçiyor.","On bire çeyrek var."]},{"id":"sunu2-3-04","type":"mc","text":"Matematik · Kadrandaki saati “geçiyor” sözüyle nasıl okursun?","options":["Üçü kırk beş geçiyor.","İkiyi kırk beş geçiyor.","İkiyi on beş geçiyor.","Üçü on beş geçiyor."]},{"id":"sunu2-3-05","type":"mc","text":"Matematik · Saati dikkatlice incele. Doğru okunuşu seç.","options":["On biri elli geçiyor.","On ikiyi elli beş geçiyor.","On biri elli beş geçiyor.","On ikiyi elli geçiyor."]},{"id":"sunu2-3-06","type":"mc","text":"Hayat Bilgisi · Kaldırımı olan bir caddede güvenle yürümek için Eylül hangi yolu seçmeli?","options":["Arabaları görerek yolun sol kenarından yürümeli.","Kaldırımdan yürüyüp dikkatini yola vermeli.","Yoldaki araçların arasından yürümeli."]},{"id":"sunu2-3-07","type":"mc","text":"Hayat Bilgisi · Arda arabaya bindi. Cümleyi güvenli bir davranışla tamamla.","options":["kemerini takar","öne eğilir","kemerini çözer"]},{"id":"sunu2-3-08","type":"mc","text":"Hayat Bilgisi · Sürücünün karşılaştığı durumları güvenli davranışlarla eşleştir.","options":["Bisikletli geçecek → Sınırı aşmamak / Cep telefonu çalıyor → Öncelik vermek / En yüksek hız 30 → Yola odaklanmak","Bisikletli geçecek → Sınırı aşmamak / Cep telefonu çalıyor → Yola odaklanmak / En yüksek hız 30 → Öncelik vermek","Bisikletli geçecek → Öncelik vermek / Cep telefonu çalıyor → Sınırı aşmamak / En yüksek hız 30 → Yola odaklanmak","Bisikletli geçecek → Öncelik vermek / Cep telefonu çalıyor → Yola odaklanmak / En yüksek hız 30 → Sınırı aşmamak","Bisikletli geçecek → Yola odaklanmak / Cep telefonu çalıyor → Sınırı aşmamak / En yüksek hız 30 → Öncelik vermek","Bisikletli geçecek → Yola odaklanmak / Cep telefonu çalıyor → Öncelik vermek / En yüksek hız 30 → Sınırı aşmamak"]},{"id":"sunu2-3-09","type":"mc","text":"Hayat Bilgisi · Benzer iki araç aynı yolda gidiyor. Biri hız sınırına uyuyor, diğeri çok hızlı gidiyor. Aniden önlerinde engel beliriyor. Bu durumda hangi düşünce doğru?","options":["Hızlı sürücü engeli daha çabuk geçip tehlikeden uzaklaşır.","Yol aynı olduğu için ikisi de aynı mesafede durur.","Hız sınırına uyan sürücü daha kısa mesafede durabilir."]},{"id":"sunu2-3-10","type":"mc","text":"Türkçe · Hangi cümlede büyük harfler doğru kullanılmış?","options":["Sabah yağız ile Duru koştu.","dün Yağız ile Duru Yürüdü.","Bugün Yağız ile Duru oynadı.","Yağız ile Duru Parka gitti."]},{"id":"sunu2-3-11","type":"mc","text":"Türkçe · Buse soru mu soruyor, yoksa bildiği bir şeyi mi söylüyor? Cümlesinin sonuna uygun işareti koy.","options":[".","?"]},{"id":"sunu2-3-12","type":"mc","text":"Türkçe · Öğretmen resmi kimin bitirdiğini soruyor. Bir öğrenci de cevap veriyor. Hangi konuşma doğru yazılmış?","options":["Resmi kim bitirdi? Beril bitirdi.","Resmi kim bitirdi. Beril bitirdi?","Resmi kim bitirdi? beril bitirdi.","Resmi Kim bitirdi? Beril bitirdi."]}],"4":[{"id":"sunu2-4-01","type":"mc","text":"Türkçe · Deniz boya kalemlerini masaya dizdi. Ucu kırık kalemini açtı. Sonra resmini boyadı. Deniz, kalemleri dizdikten sonra ama boyamaya başlamadan önce ne yaptı?","options":["Resmi boyadı.","Bir kalemin ucunu açtı.","Kalemleri masaya dizdi."]},{"id":"sunu2-4-02","type":"mc","text":"Türkçe · Efe, okulda unutulan bir atkıyı bulup sahibine götürdü. Aşağıdaki cümle ne bildiriyor?","options":["Olay","Görüş","Kanıt"]},{"id":"sunu2-4-03","type":"mc","text":"Türkçe · Her davranışı, o davranışın desteklediği görüşle eşleştir.","options":["Hatasını kabul etti. → Sabırlı / Sırasını bekledi. → Paylaşımcı / Kalemini ödünç verdi → Dürüst","Hatasını kabul etti. → Sabırlı / Sırasını bekledi. → Dürüst / Kalemini ödünç verdi → Paylaşımcı","Hatasını kabul etti. → Paylaşımcı / Sırasını bekledi. → Sabırlı / Kalemini ödünç verdi → Dürüst","Hatasını kabul etti. → Paylaşımcı / Sırasını bekledi. → Dürüst / Kalemini ödünç verdi → Sabırlı","Hatasını kabul etti. → Dürüst / Sırasını bekledi. → Sabırlı / Kalemini ödünç verdi → Paylaşımcı","Hatasını kabul etti. → Dürüst / Sırasını bekledi. → Paylaşımcı / Kalemini ödünç verdi → Sabırlı"]},{"id":"sunu2-4-04","type":"mc","text":"Türkçe · Nehir geziye gidecekti. Biletini ve suyunu akşamdan çantasına koydu. Sabah otobüse bindi ve yol boyunca manzarayı izledi. Nehir’in hazırlıklı olduğunu hangi davranışı gösterir?","options":["Yolda çevreyi seyretti.","Sabah otobüse bindi.","Çantasını geceden topladı."]},{"id":"sunu2-4-05","type":"mc","text":"Türkçe · Kaan, teneffüste herkesin kullanması için satranç taşlarını dizdi. Bir taş eksik çıkınca öğretmeninden yedek taş istedi. Eda, Kaan’ın oyunun hazır olmasını istediğini söylüyor. Yiğit ise Kaan’ın satranç şampiyonu olduğunu düşünüyor. Metne göre hangi değerlendirme doğru?","options":["Eda’nın görüşünü Kaan’ın yaptıkları destekliyor.","Yiğit’in görüşünü eksik taş destekliyor.","Her iki görüş de metindeki bilgilerle destekleniyor."]},{"id":"sunu2-4-06","type":"mc","text":"Fen Bilimleri · Aşağıdaki üç kişinin alkolle ilgili davranışını oku. Hangisinin davranışı madde bağımlılığına örnektir?","options":["Bir kişi kendisine ikram edilen alkollü içeceği geri çevirdi.","Bir kişi midesi ağrıyınca alkol kullanmayı bıraktı.","Bir kişi zarar gördüğü hâlde alkolü bırakamadı."]},{"id":"sunu2-4-07","type":"mc","text":"Fen Bilimleri · Alkol kullanan bir sürücü önündeki işareti geç görüyor ve hangi yöne gideceğine karar vermekte zorlanıyor. Bu durumun trafik güvenliğine etkisini tamamla.","options":["azalabilir","artabilir","yok olur"]},{"id":"sunu2-4-08","type":"mc","text":"Fen Bilimleri · Sigaranın hem dişlere hem solunum sistemine verdiği zararı anlatan ikili hangisidir?","options":["Dişlerde sararma ve akciğer hastalığı","Dişlerde sararma ve kalp hastalığı","Damar hastalığı ve akciğer hastalığı","Damar hastalığı ve kalp hastalığı"]},{"id":"sunu2-4-09","type":"mc","text":"Fen Bilimleri · Bir öğrenci sigarayla ilgili neden ve sonuç kartları hazırlıyor. Sigara içmenin sağlık sorunlarına yol açmasının nedenini kutuya taşı.","options":["Dişlerin sararması","Akciğer hastalığı","Zararlı maddeler"]},{"id":"sunu2-4-10","type":"mc","text":"Matematik · Eşitliği doğru tamamlayan sayıyı seç.","options":["9","7","3"]},{"id":"sunu2-4-11","type":"mc","text":"Matematik · Bora ilk adımda 4 ile 8’i çarpıp kutuya 32 yazmış. Paranteze göre önce hangi iki sayı çarpılmalı? Doğru sonucu kutuya taşı.","options":["32","48","24"]},{"id":"sunu2-4-12","type":"mc","text":"Matematik · Bir sınıf şenlik için 6 kutu hazırlıyor. Her kutuda 4 paket, her pakette 15 davetiye var. Bütün kutularda toplam kaç davetiye vardır?","options":["450","60","360"]}]}$week$::jsonb;
  v_student public.students;
  v_set public.assignments;
  v_score integer;
begin
  -- Gönderim, kâğıt notu ve PIN sıfırlamayla aynı öğrenci kilidi.
  v_student := odev_private.lock_student(p_token);
  select * into v_set from public.assignments where id = p_assignment_id
    and class_id = v_student.class_id and grade = v_student.grade for share;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  -- İstemcideki reviewItems ile aynı: kimlik, tür, metin ve şıklar tam sırayla eşleşmeli.
  if (select jsonb_agg(jsonb_build_object('id', q->'id', 'type', q->'type', 'text', q->'text', 'options', q->'options') order by o)
      from jsonb_array_elements(v_set.questions) with ordinality x(q, o))
      is distinct from (case when v_set.questions->0->>'id' = 'sunu2-' || v_set.grade || '-01'
        then v_week else v_bank end)->(v_set.grade::text) then
    raise exception 'OYUN_YOK';
  end if;
  if not exists (select from public.submissions where student_id = v_student.id and assignment_id = v_set.id) then
    raise exception 'TESLIM_YOK';
  end if;
  if jsonb_typeof(p_picks) is distinct from 'array' then raise exception 'CEVAP_GECERSIZ'; end if;
  if jsonb_array_length(p_picks) <> 6
     or exists (select from jsonb_array_elements(p_picks) e where e not in ('0'::jsonb, '1'::jsonb, '2'::jsonb)) then
    raise exception 'CEVAP_GECERSIZ';
  end if;

  select count(*) into v_score from jsonb_array_elements(p_picks) with ordinality x(e, o)
  where e = to_jsonb(v_key[o::integer]);

  -- Atomik: yalnız daha yüksek puan eskisinin yerine geçer.
  insert into odev_private.review_scores as r (assignment_id, student_id, best_score)
    values (v_set.id, v_student.id, v_score)
    on conflict (assignment_id, student_id)
    do update set best_score = excluded.best_score where r.best_score < excluded.best_score;

  -- Arkadaşın yalnız profil alanları; cevap, anahtar, PIN, oturum ve yıldız dönmez.
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'rank', x.rk, 'score', x.best_score, 'mine', x.id = v_student.id,
      'display_name', x.display_name, 'animal', x.animal, 'equipped', x.equipped,
      'gender', x.gender, 'seed', x.id::text
    ) order by x.rk, x.display_name, x.id), '[]'::jsonb)
    from (select s.id, s.display_name, s.animal, s.equipped, s.gender, r.best_score,
            rank() over (order by r.best_score desc) as rk
          from odev_private.review_scores r
          join public.students s on s.id = r.student_id and s.class_id = v_set.class_id and s.grade = v_set.grade
          where r.assignment_id = v_set.id
            and exists (select from public.submissions x where x.assignment_id = v_set.id and x.student_id = s.id)) x);
end;
$$;

revoke all on function public.save_review_round(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_review_round(text, uuid, jsonb) to anon;

notify pgrst, 'reload schema';

commit;

-- 0048: Sınıf arkadaşları, yaklaşık etkinlik ve iki kişilik Türk Mangala.
begin;

-- Geçmiş hareket listesi tutma. Saati istemci belirleyemez veya okuyamaz.
create table if not exists odev_private.student_presence (
  student_id uuid primary key references public.students(id) on delete cascade,
  last_seen timestamptz not null
);

create table if not exists odev_private.mangala_games (
  id uuid primary key default gen_random_uuid(),
  host uuid not null references public.students(id) on delete cascade,
  guest uuid not null references public.students(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','playing','finished','closed')),
  board integer[] not null default '{4,4,4,4,4,4,0,4,4,4,4,4,4,0}',
  turn uuid not null,
  version integer not null default 0,
  winner uuid,
  reason text check (reason in ('resign','complete')),
  expires_at timestamptz not null,
  check (host <> guest and turn in (host,guest) and (winner is null or winner in (host,guest))),
  check (array_dims(board) = '[1:14]' and array_position(board,null) is null and 0 <= all(board))
);
create index if not exists mangala_host_idx on odev_private.mangala_games(host, expires_at);
create index if not exists mangala_guest_idx on odev_private.mangala_games(guest, expires_at);

-- Oyun veya rakip silinse de harcama korunur. Aynı maç için en fazla bir kesinti.
create table if not exists odev_private.mangala_fees (
  game_id uuid primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  paid integer not null check (paid = 2)
);
create index if not exists mangala_fees_student_idx on odev_private.mangala_fees(student_id);

alter table odev_private.student_presence enable row level security;
alter table odev_private.mangala_games enable row level security;
alter table odev_private.mangala_fees enable row level security;
revoke all on table odev_private.student_presence, odev_private.mangala_games,
  odev_private.mangala_fees from public, anon, authenticated;

create or replace function odev_private.balance(p_student_id uuid)
returns bigint language sql stable security definer set search_path = pg_catalog as $$
  select coalesce((select sum(s.stars_earned) from public.submissions s where s.student_id = p_student_id), 0)
       + coalesce((select s.stars_bonus::bigint from public.students s where s.id = p_student_id), 0)
       - coalesce((select sum(p.price_paid) from public.purchases p where p.student_id = p_student_id), 0)
       - coalesce((select sum(f.paid) from odev_private.mangala_fees f where f.student_id = p_student_id), 0);
$$;

-- Öğretmen öğrenciyi başka sınıfa taşıdığında önceki sınıfın oyununu ve etkinliğini taşıma.
create or replace function odev_private.clear_social_on_transfer()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  delete from odev_private.mangala_games where old.id in (host,guest);
  delete from odev_private.student_presence where student_id = old.id;
  return new;
end;
$$;
create or replace trigger students_clear_social after update of class_id on public.students
  for each row when (old.class_id is distinct from new.class_id)
  execute function odev_private.clear_social_on_transfer();

-- RPC kuyuları 0..13 olarak alır. PostgreSQL dizisinde karşılıklı kuyuların indis toplamı 14.
create or replace function odev_private.mangala_move(p_board integer[], p_host boolean, p_pit integer)
returns table(board integer[], again boolean, done boolean)
language plpgsql immutable set search_path = pg_catalog as $$
declare
  home integer := case when p_host then 7 else 14 end;
  pos integer;
  stones integer;
  left_host integer;
  left_guest integer;
begin
  if p_pit is null or p_pit not between home - 7 and home - 2 then
    raise exception 'HAMLE_GECERSIZ';
  end if;
  board := p_board;
  pos := p_pit + 1;
  stones := board[pos];
  if stones <= 0 then raise exception 'HAMLE_GECERSIZ'; end if;
  board[pos] := case when stones = 1 then 0 else 1 end;
  stones := stones - board[pos];
  while stones > 0 loop
    pos := pos % 14 + 1;
    if pos = 21 - home then continue; end if;
    board[pos] := board[pos] + 1;
    stones := stones - 1;
  end loop;

  again := pos = home;
  if not again then
    if pos between home - 6 and home - 1 then
      if board[pos] = 1 and board[14-pos] > 0 then
        board[home] := board[home] + 1 + board[14-pos];
        board[pos] := 0;
        board[14-pos] := 0;
      end if;
    elsif board[pos] % 2 = 0 then
      board[home] := board[home] + board[pos];
      board[pos] := 0;
    end if;
  end if;

  select sum(v) into left_host from unnest(board[1:6]) v;
  select sum(v) into left_guest from unnest(board[8:13]) v;
  done := left_host = 0 or left_guest = 0;
  if done then
    board[7] := board[7] + left_guest;
    board[14] := board[14] + left_host;
    board[1:6] := array_fill(0, array[6]);
    board[8:13] := array_fill(0, array[6]);
  end if;
  return next;
end;
$$;

create or replace function public.student_social(
  p_token text, p_action text default 'state', p_target uuid default null,
  p_game uuid default null, p_pit integer default null, p_version integer default null
) returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  me uuid := odev_private.session_student(p_token);
  my_class uuid;
  peer uuid;
  g odev_private.mangala_games;
  step record;
  ts timestamptz;
  today date;
  result jsonb;
begin
  select class_id into my_class from public.students where id = me;
  if p_action = 'state' then
    null;
  elsif p_action = 'touch' then
    perform odev_private.lock_student(p_token);
    insert into odev_private.student_presence(student_id, last_seen) values (me, clock_timestamp())
      on conflict (student_id) do update set last_seen = excluded.last_seen;
  else
    if p_action = 'invite' then
      select id into peer from public.students where id = p_target and id <> me and class_id = my_class;
      if not found then raise exception 'ARKADAS_YOK'; end if;
    elsif p_action in ('cancel','decline','accept','resign','move') then
      select case when host = me then guest else host end into peer
        from odev_private.mangala_games where id = p_game and me in (host,guest);
      if not found then raise exception 'OYUN_YOK'; end if;
    else
      raise exception 'ISLEM_GECERSIZ';
    end if;

    -- Davetler, maç işlemleri ve mağaza aynı öğrenci kilitlerini kullanır.
    -- İki öğrenciyi daima aynı sırada kilitle, sonra oturumu ve durumu yeniden oku.
    perform 1 from public.students where id in (me,peer) and class_id = my_class order by id for update;
    ts := clock_timestamp();
    if not exists (select from public.student_sessions where token = p_token
      and student_id = me and expires_at > ts) then raise exception 'OTURUM_YOK'; end if;
    if not exists (select from public.students where id = peer and class_id = my_class) then
      raise exception 'ARKADAS_YOK';
    end if;

    if p_action = 'invite' then
      if exists (select from odev_private.mangala_games m where m.expires_at > ts
          and m.status in ('pending','playing') and (m.host in (me,peer) or m.guest in (me,peer))) then
        raise exception 'OYUN_MESGUL';
      end if;
      if exists (select from odev_private.mangala_games m where m.host = me and m.status = 'closed'
          and m.expires_at > ts and (m.guest = peer or m.expires_at > ts + interval '90 seconds')) then
        raise exception 'DAVET_BEKLE';
      end if;
      if odev_private.balance(me) < 2 then raise exception 'YETERSIZ_YILDIZ'; end if;
      -- Zaman aşımı okuma sırasında da geçerlidir. Eski tahtalar ilk yeni davette temizlenir.
      delete from odev_private.mangala_games m where m.expires_at <= ts
        and (m.host in (me,peer) or m.guest in (me,peer));
      insert into odev_private.mangala_games(host, guest, turn, expires_at)
        values (me, peer, me, ts + interval '5 minutes');
    else
      select * into g from odev_private.mangala_games where id = p_game and expires_at > ts
        and me in (host,guest) and peer in (host,guest) for update;
      if not found then raise exception 'OYUN_YOK'; end if;
      if g.status = 'pending' and ((p_action = 'cancel' and me = g.host)
         or (p_action = 'decline' and me = g.guest)) then
        g.status := 'closed';
        g.expires_at := ts + interval '2 minutes';
      elsif g.status = 'pending' and p_action = 'accept' and me = g.guest then
        if odev_private.balance(g.host) < 2 then raise exception 'YETERSIZ_YILDIZ'; end if;
        insert into odev_private.mangala_fees(game_id, student_id, paid) values (g.id,g.host,2);
        g.turn := case when random() < 0.5 then g.host else g.guest end;
        g.status := 'playing';
        g.expires_at := ts + interval '24 hours';
      elsif g.status = 'playing' and p_action = 'resign' then
        g.status := 'finished';
        g.reason := 'resign';
        g.winner := peer;
        g.expires_at := ts + interval '5 minutes';
      elsif g.status = 'playing' and p_action = 'move' then
        if p_version is distinct from g.version then raise exception 'OYUN_GUNCELLENDI'; end if;
        if g.turn <> me then raise exception 'SIRA_SENDE_DEGIL'; end if;
        select * into strict step from odev_private.mangala_move(g.board, g.host = me, p_pit);
        g.board := step.board;
        if step.done then
          g.status := 'finished';
          g.reason := 'complete';
          g.winner := case when g.board[7] > g.board[14] then g.host
                           when g.board[14] > g.board[7] then g.guest end;
          g.expires_at := ts + interval '5 minutes';
        else
          if not step.again then g.turn := peer; end if;
          g.expires_at := ts + interval '24 hours';
        end if;
      else
        raise exception 'OYUN_YOK';
      end if;
      update odev_private.mangala_games set status = g.status, board = g.board, turn = g.turn,
        version = g.version + 1, winner = g.winner, reason = g.reason, expires_at = g.expires_at
        where id = g.id;
    end if;
  end if;

  ts := clock_timestamp();
  today := (ts at time zone 'Europe/Istanbul')::date;
  -- Tek anlık görüntü: kabul ile kesinti birlikte görünür. Yalnız iki katılımcı tahtayı görebilir.
  select jsonb_build_object(
    'seen', coalesce((select jsonb_object_agg(s.id, case
        when p.last_seen >= ts - interval '5 minutes' then 'recent'
        when (p.last_seen at time zone 'Europe/Istanbul')::date = today then 'today'
        when (p.last_seen at time zone 'Europe/Istanbul')::date = today - 1 then 'yesterday'
        else 'older' end)
      from public.students s join odev_private.student_presence p on p.student_id = s.id
      where s.class_id = my_class and s.id <> me), '{}'::jsonb),
    'stars', odev_private.balance(me),
    'game', (select jsonb_build_object('id', m.id, 'host', m.host, 'guest', m.guest,
        'status', m.status, 'board', m.board, 'turn', m.turn, 'version', m.version,
        'winner', m.winner, 'reason', m.reason, 'expires_at', m.expires_at)
      from odev_private.mangala_games m where me in (m.host,m.guest)
        and m.status <> 'closed' and m.expires_at > ts
      order by (m.status = 'finished'), m.expires_at desc limit 1)
  ) into result from public.student_sessions ss
    where ss.token = p_token and ss.student_id = me and ss.expires_at > ts;
  if not found then raise exception 'OTURUM_YOK'; end if;
  return result;
end;
$$;

revoke all on function odev_private.clear_social_on_transfer(),
  odev_private.mangala_move(integer[],boolean,integer),
  public.student_social(text,text,uuid,uuid,integer,integer) from public, anon, authenticated;
-- Bakımda öğrenci girişleri kapalıysa bu RPC de kapalı kalır.
do $$
begin
  if has_function_privilege('anon','public.student_home(text)','execute') then
    grant execute on function public.student_social(text,text,uuid,uuid,integer,integer) to anon;
  end if;
end;
$$;
notify pgrst, 'reload schema';
commit;

-- 0049: Ücretsiz Mangala, İstanbul haftasına göre sınıf sıralaması ve galibiyet ödülü.
begin;

-- Öğrencinin yalnız son oynadığı haftanın en iyi hazine sayısı gerekir.
create table if not exists odev_private.mangala_scores (
  student_id uuid primary key references public.students(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  best integer not null check (best between 0 and 48)
);

-- Tahta silinse veya öğrenci sınıf değiştirse de ödül ve haftalık sınır korunur.
-- Bu nedenle game_id, geçici maç tablosuna yabancı anahtarla bağlı değildir.
create table if not exists odev_private.mangala_rewards (
  student_id uuid not null references public.students(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  game_id uuid not null unique,
  earned integer not null default 2 check (earned = 2),
  primary key (student_id, week_start)
);

alter table odev_private.mangala_scores enable row level security;
alter table odev_private.mangala_rewards enable row level security;
revoke all on table odev_private.mangala_scores, odev_private.mangala_rewards
  from public, anon, authenticated;

-- Eski ücretler bakiyede kalır. Yeni davet ve kabuller ücret kaydı oluşturmaz.
create or replace function odev_private.balance(p_student_id uuid)
returns bigint language sql stable security definer set search_path = pg_catalog as $$
  select coalesce((select sum(s.stars_earned) from public.submissions s where s.student_id = p_student_id), 0)
       + coalesce((select s.stars_bonus::bigint from public.students s where s.id = p_student_id), 0)
       + coalesce((select sum(r.earned) from odev_private.mangala_rewards r where r.student_id = p_student_id), 0)
       - coalesce((select sum(p.price_paid) from public.purchases p where p.student_id = p_student_id), 0)
       - coalesce((select sum(f.paid) from odev_private.mangala_fees f where f.student_id = p_student_id), 0);
$$;

-- Öğretmen öğrenciyi başka sınıfa taşıdığında önceki sınıfın oyununu ve etkinliğini taşıma.
create or replace function odev_private.clear_social_on_transfer()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  delete from odev_private.mangala_games where old.id in (host,guest);
  delete from odev_private.mangala_scores where student_id = old.id;
  delete from odev_private.student_presence where student_id = old.id;
  return new;
end;
$$;

-- Çevrimiçi, kâğıt ve defter teslimlerinde aynı koşul aranır.
create or replace function odev_private.mangala_homework(
  p_student uuid, p_class uuid, p_week date, p_at timestamptz
) returns boolean language sql stable set search_path = pg_catalog as $$
  select exists (
    select from public.submissions sub
    join public.assignments a on a.id = sub.assignment_id
    where sub.student_id = p_student and a.class_id = p_class
      and sub.created_at >= (p_week::timestamp at time zone 'Europe/Istanbul')
      and sub.created_at < p_at
  );
$$;

create or replace function public.student_social(
  p_token text, p_action text default 'state', p_target uuid default null,
  p_game uuid default null, p_pit integer default null, p_version integer default null
) returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  me uuid := odev_private.session_student(p_token);
  my_class uuid;
  peer uuid;
  g odev_private.mangala_games;
  step record;
  ts timestamptz;
  today date;
  monday date;
  locked_students integer;
  result jsonb;
begin
  if p_action = 'state' then
    null;
  elsif p_action = 'touch' then
    perform odev_private.lock_student(p_token);
    insert into odev_private.student_presence(student_id, last_seen) values (me, clock_timestamp())
      on conflict (student_id) do update set last_seen = excluded.last_seen;
  else
    select class_id into my_class from public.students where id = me;
    if p_action = 'invite' then
      select id into peer from public.students where id = p_target and id <> me and class_id = my_class;
      if not found then raise exception 'ARKADAS_YOK'; end if;
    elsif p_action in ('cancel','decline','accept','resign','move') then
      select case when host = me then guest else host end into peer
        from odev_private.mangala_games where id = p_game and me in (host,guest);
      if not found then raise exception 'OYUN_YOK'; end if;
    else
      raise exception 'ISLEM_GECERSIZ';
    end if;

    -- Davetler, maç işlemleri ve mağaza aynı öğrenci kilitlerini kullanır.
    -- İki öğrenciyi daima aynı sırada kilitle, sonra oturumu ve durumu yeniden oku.
    perform 1 from public.students where id in (me,peer) and class_id = my_class order by id for update;
    get diagnostics locked_students = row_count;
    ts := clock_timestamp();
    if not exists (select from public.student_sessions where token = p_token
      and student_id = me and expires_at > ts) then raise exception 'OTURUM_YOK'; end if;
    -- Beklerken iki öğrenciden herhangi biri sınıf değiştirmiş olabilir.
    if locked_students <> 2 then
      raise exception 'ARKADAS_YOK';
    end if;

    if p_action = 'invite' then
      if exists (select from odev_private.mangala_games m where m.expires_at > ts
          and m.status in ('pending','playing') and (m.host in (me,peer) or m.guest in (me,peer))) then
        raise exception 'OYUN_MESGUL';
      end if;
      if exists (select from odev_private.mangala_games m where m.host = me and m.status = 'closed'
          and m.expires_at > ts and (m.guest = peer or m.expires_at > ts + interval '90 seconds')) then
        raise exception 'DAVET_BEKLE';
      end if;
      -- Zaman aşımı okuma sırasında da geçerlidir. Eski tahtalar ilk yeni davette temizlenir.
      delete from odev_private.mangala_games m where m.expires_at <= ts
        and (m.host in (me,peer) or m.guest in (me,peer));
      insert into odev_private.mangala_games(host, guest, turn, expires_at)
        values (me, peer, me, ts + interval '5 minutes');
    else
      select * into g from odev_private.mangala_games where id = p_game and expires_at > ts
        and me in (host,guest) and peer in (host,guest) for update;
      if not found then raise exception 'OYUN_YOK'; end if;
      if g.status = 'pending' and ((p_action = 'cancel' and me = g.host)
         or (p_action = 'decline' and me = g.guest)) then
        g.status := 'closed';
        g.expires_at := ts + interval '2 minutes';
      elsif g.status = 'pending' and p_action = 'accept' and me = g.guest then
        g.turn := case when random() < 0.5 then g.host else g.guest end;
        g.status := 'playing';
        g.expires_at := ts + interval '24 hours';
      elsif g.status = 'playing' and p_action = 'resign' then
        g.status := 'finished';
        g.reason := 'resign';
        g.winner := peer;
        g.expires_at := ts + interval '5 minutes';
      elsif g.status = 'playing' and p_action = 'move' then
        if p_version is distinct from g.version then raise exception 'OYUN_GUNCELLENDI'; end if;
        if g.turn <> me then raise exception 'SIRA_SENDE_DEGIL'; end if;
        select * into strict step from odev_private.mangala_move(g.board, g.host = me, p_pit);
        g.board := step.board;
        if step.done then
          g.status := 'finished';
          g.reason := 'complete';
          g.winner := case when g.board[7] > g.board[14] then g.host
                           when g.board[14] > g.board[7] then g.guest end;
          g.expires_at := ts + interval '5 minutes';

          -- Yalnız normal bitiş. Beraberlikte de iki skor kaydedilir.
          monday := date_trunc('week', ts at time zone 'Europe/Istanbul')::date;
          insert into odev_private.mangala_scores as prev (student_id, week_start, best)
            values (g.host, monday, g.board[7]), (g.guest, monday, g.board[14])
            on conflict (student_id) do update set
              week_start = excluded.week_start,
              best = case when prev.week_start = excluded.week_start
                          then greatest(prev.best, excluded.best) else excluded.best end;

          -- Son hamleyi kaybeden de yapabilir. Teslim, galibiyetten önce olmalı.
          if g.winner is not null
             and odev_private.mangala_homework(g.winner, my_class, monday, ts) then
            insert into odev_private.mangala_rewards(student_id, week_start, game_id)
              values (g.winner, monday, g.id)
              on conflict (student_id, week_start) do nothing;
          end if;
        else
          if not step.again then g.turn := peer; end if;
          g.expires_at := ts + interval '24 hours';
        end if;
      else
        raise exception 'OYUN_YOK';
      end if;
      update odev_private.mangala_games set status = g.status, board = g.board, turn = g.turn,
        version = g.version + 1, winner = g.winner, reason = g.reason, expires_at = g.expires_at
        where id = g.id;
    end if;
  end if;

  ts := clock_timestamp();
  today := (ts at time zone 'Europe/Istanbul')::date;
  monday := date_trunc('week', ts at time zone 'Europe/Istanbul')::date;
  -- Oturum, güncel sınıf ve sonuç tek anlık görüntüden okunur.
  -- Sınıfa yalnız kimlik ve skor görünür. Teslim ve ödül bilgisi kişiseldir.
  select jsonb_build_object(
    'seen', coalesce((select jsonb_object_agg(s.id, case
        when p.last_seen >= ts - interval '5 minutes' then 'recent'
        when (p.last_seen at time zone 'Europe/Istanbul')::date = today then 'today'
        when (p.last_seen at time zone 'Europe/Istanbul')::date = today - 1 then 'yesterday'
        else 'older' end)
      from public.students s join odev_private.student_presence p on p.student_id = s.id
      where s.class_id = viewer.class_id and s.id <> me), '{}'::jsonb),
    'stars', odev_private.balance(me),
    'league', jsonb_build_object(
      'week', to_char(monday, 'YYYY-MM-DD'),
      'reward', case
        when exists (select from odev_private.mangala_rewards r
                     where r.student_id = me and r.week_start = monday) then 'earned'
        when odev_private.mangala_homework(me, viewer.class_id, monday, ts) then 'ready'
        else 'homework' end,
      'scores', coalesce((select jsonb_agg(jsonb_build_object('id', sc.student_id, 'best', sc.best)
                                            order by sc.best desc, sc.student_id)
        from odev_private.mangala_scores sc join public.students s on s.id = sc.student_id
        where s.class_id = viewer.class_id and sc.week_start = monday), '[]'::jsonb)
    ),
    'game', (select jsonb_build_object('id', m.id, 'host', m.host, 'guest', m.guest,
        'status', m.status, 'board', m.board, 'turn', m.turn, 'version', m.version,
        'winner', m.winner, 'reason', m.reason, 'expires_at', m.expires_at,
        'rewarded', exists (select from odev_private.mangala_rewards r
                            where r.game_id = m.id and r.student_id = me))
      from odev_private.mangala_games m where me in (m.host,m.guest)
        and m.status <> 'closed' and m.expires_at > ts
      order by (m.status = 'finished'), m.expires_at desc limit 1)
  ) into result from public.student_sessions ss
    join public.students viewer on viewer.id = ss.student_id
    where ss.token = p_token and ss.student_id = me and ss.expires_at > ts;
  if not found then raise exception 'OTURUM_YOK'; end if;
  return result;
end;
$$;

revoke all on function odev_private.balance(uuid), odev_private.clear_social_on_transfer(),
  odev_private.mangala_homework(uuid,uuid,date,timestamptz) from public, anon, authenticated;

-- CREATE OR REPLACE mevcut anon iznini korur. Bakımda kapatılmış RPC'yi açma.
revoke all on function public.student_social(text,text,uuid,uuid,integer,integer) from public, authenticated;
do $$
begin
  if not has_function_privilege('anon','public.student_home(text)','execute') then
    revoke all on function public.student_social(text,text,uuid,uuid,integer,integer) from anon;
  end if;
end;
$$;
notify pgrst, 'reload schema';
commit;

-- 0050: 26 Aralık haftalık oyunları. Yalnız teslimin en iyi oyun puanı saklanır.
begin;

create table if not exists odev_private.star_scores (
  submission_id uuid primary key references public.submissions(id) on delete cascade,
  best_score smallint not null check (best_score between 0 and 6)
);
alter table odev_private.star_scores enable row level security;
revoke all on table odev_private.star_scores from public, anon, authenticated;

-- Soru metinleri ve seçeneklerin sırası da eşleşmeli. Özel cevap ve açıklama alanlarını katma.
create or replace function odev_private.star_package(g integer, questions jsonb)
returns boolean language sql stable set search_path = pg_catalog as $$
  select case g
    when 3 then 'e553a1acb7544a8c3501c9a2f226296c1a8fe9d801c9d36af061a7df3e01d14a'
    when 4 then '686face5543a866fabc380cc23dbac65361dc47a4475a51b3dab076eb09b9594'
  end = encode(sha256(convert_to(jsonb_agg(jsonb_build_object(
    'id', q->'id', 'type', q->'type', 'text', q->'text', 'options', q->'options') order by o)::text, 'UTF8')), 'hex')
    from jsonb_array_elements(questions) with ordinality x(q, o);
$$;

-- Yalnız hedef pakete geçişte veya paketten çıkışta önceki teslimin hangi sürüme ait
-- olduğunu kaydet. Ödev değiştiğinde teslimleri güncelleme veya kilitleme.
create table if not exists odev_private.star_origins (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  submission_hash bytea not null,
  matched boolean not null,
  primary key (assignment_id, submission_hash)
);
alter table odev_private.star_origins enable row level security;
revoke all on table odev_private.star_origins from public, anon, authenticated;
create or replace function odev_private.star_record_origins()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare
  was_target boolean := odev_private.star_package(old.grade, old.questions);
begin
  if was_target is distinct from odev_private.star_package(new.grade, new.questions) then
    insert into odev_private.star_origins(assignment_id, submission_hash, matched)
      select old.id, sha256(uuid_send(s.id)), was_target from public.submissions s
      where s.assignment_id = old.id and s.source = 'online' and s.total = 40
      on conflict do nothing;
  end if;
  return null;
end;
$$;
revoke all on function odev_private.star_package(integer,jsonb), odev_private.star_record_origins()
  from public, anon, authenticated;
create or replace trigger assignments_star_origins after update of questions on public.assignments
  for each row when (old.questions is distinct from new.questions
    and (jsonb_array_length(old.questions) = 40 or jsonb_array_length(new.questions) = 40))
  execute function odev_private.star_record_origins();

-- Hem oyuncu hem de sıralamadaki her arkadaş için submit_assignment ile aynı yanıt sınırları.
create or replace function odev_private.star_complete(s public.submissions, questions jsonb)
returns boolean language sql stable set search_path = pg_catalog as $$
  select s.source = 'online' and s.total = 40 and (select count(*) from jsonb_object_keys(s.answers)) = 40
    and jsonb_array_length(s.result_items) = 40
    and not exists (select from odev_private.star_origins o where o.assignment_id = s.assignment_id
                    and o.submission_hash = sha256(uuid_send(s.id)) and not o.matched)
    and not exists (
      select from jsonb_array_elements(questions) with ordinality x(q, o)
      where s.result_items->(o::int - 1)->'id' is distinct from q->'id'
         or s.result_items->(o::int - 1)->'given' is distinct from s.answers->(q->>'id')
         or not exists (select from generate_series(0, jsonb_array_length(q->'options') - 1) i
                        where s.answers->(q->>'id') = to_jsonb(i))
    );
$$;
revoke all on function odev_private.star_complete(public.submissions, jsonb) from public, anon, authenticated;

-- Tekrar kurulum, bakım için ayrıca kapatılmış bir oyun erişimini açmaz.
do $install$
declare
  v_rpc regprocedure := to_regprocedure('public.save_star_round(text,uuid,jsonb)');
  v_enabled boolean := v_rpc is null or has_function_privilege('anon', v_rpc, 'execute');
begin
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

revoke all on function public.save_star_round(text, uuid, jsonb) from public, anon, authenticated;
  if v_enabled and has_function_privilege('anon', 'public.student_home(text)', 'execute') then
    grant execute on function public.save_star_round(text, uuid, jsonb) to anon;
  end if;
end;
$install$;
notify pgrst, 'reload schema';
commit;

-- 0051: Karşılıklı iki yıldızlı Mangala. Önceki maç ve bakiyeleri koru.
begin;

-- Varsayılan 0, eski davetlerin ve devam eden maçların koşullarını değiştirmez.
-- Yeni davetler açıkça 2 yazar. Göç tekrarlanırsa mevcut maçlara dokunulmaz.
alter table odev_private.mangala_games
  add column if not exists stake integer not null default 0 check (stake in (0,2));

-- Bir kazanç ve bir kayıp tek INSERT ile yazılır. Geçici tahtanın silinmesi
-- ya da karşı oyuncunun ayrılması öğrencinin kendi hareketini silmez.
create table if not exists odev_private.mangala_transfers (
  game_id uuid not null,
  student_id uuid not null references public.students(id) on delete cascade,
  delta integer not null check (delta in (-2,2)),
  primary key (game_id, student_id),
  unique (game_id, delta)
);
create index if not exists mangala_transfers_student_idx on odev_private.mangala_transfers(student_id);
alter table odev_private.mangala_transfers enable row level security;
revoke all on table odev_private.mangala_transfers from public, anon, authenticated;

-- Önceki ücretleri, ödülleri ve biten maçları gerçek bakiyeye kat.
create or replace function odev_private.mangala_funds(p_student_id uuid)
returns bigint language sql stable security definer set search_path = pg_catalog as $$
  select coalesce((select sum(s.stars_earned) from public.submissions s where s.student_id = p_student_id), 0)
       + coalesce((select s.stars_bonus::bigint from public.students s where s.id = p_student_id), 0)
       + coalesce((select sum(r.earned) from odev_private.mangala_rewards r where r.student_id = p_student_id), 0)
       - coalesce((select sum(p.price_paid) from public.purchases p where p.student_id = p_student_id), 0)
       - coalesce((select sum(f.paid) from odev_private.mangala_fees f where f.student_id = p_student_id), 0)
       + coalesce((select sum(t.delta) from odev_private.mangala_transfers t where t.student_id = p_student_id), 0);
$$;

-- Yalnız süresi dolmamış, oynanan maçta yıldız ayır. Kaynak sonradan
-- azalırsa gerçek hesabı koru, harcanabilecek tutarı sıfırın altına düşürme.
create or replace function odev_private.mangala_balance_at(p_student_id uuid, p_at timestamptz)
returns bigint language sql stable security definer set search_path = pg_catalog as $$
  select greatest(0, odev_private.mangala_funds(p_student_id)
       - coalesce((select sum(m.stake) from odev_private.mangala_games m
                     where p_student_id in (m.host,m.guest) and m.status = 'playing' and m.expires_at > p_at), 0));
$$;

-- Mağaza, öğrenci kilidinde bekleyebilir. İşlem başlangıcı yerine kilitten
-- sonra bakiyenin okunduğu anı kullan.
create or replace function odev_private.balance(p_student_id uuid)
returns bigint language sql volatile security definer set search_path = pg_catalog as $$
  select odev_private.mangala_balance_at(p_student_id, clock_timestamp());
$$;

create or replace function public.student_social(
  p_token text, p_action text default 'state', p_target uuid default null,
  p_game uuid default null, p_pit integer default null, p_version integer default null
) returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  me uuid := odev_private.session_student(p_token);
  my_class uuid;
  peer uuid;
  g odev_private.mangala_games;
  step record;
  ts timestamptz;
  locked_students integer;
  result jsonb;
begin
  if p_action in ('state','state2') then
    null;
  elsif p_action in ('touch','touch2') then
    perform odev_private.lock_student(p_token);
    insert into odev_private.student_presence(student_id, last_seen) values (me, clock_timestamp())
      on conflict (student_id) do update set last_seen = excluded.last_seen;
  else
    -- Eski istemciler ücretsiz davet gösterir. Onların başlatmasına izin verme.
    if p_action in ('invite','accept') then raise exception 'GUNCELLE'; end if;
    select class_id into my_class from public.students where id = me;
    if p_action = 'invite2' then
      select id into peer from public.students where id = p_target and id <> me and class_id = my_class;
      if not found then raise exception 'ARKADAS_YOK'; end if;
    elsif p_action in ('cancel','cancel2','decline','decline2','accept2','resign','resign2','move','move2') then
      select case when host = me then guest else host end into peer
        from odev_private.mangala_games where id = p_game and me in (host,guest);
      if not found then raise exception 'OYUN_YOK'; end if;
    else
      raise exception 'ISLEM_GECERSIZ';
    end if;

    -- Davetler, maç işlemleri ve mağaza aynı öğrenci kilitlerini kullanır.
    -- İki öğrenciyi daima aynı sırada kilitle, sonra oturumu ve durumu yeniden oku.
    perform 1 from public.students where id in (me,peer) and class_id = my_class order by id for update;
    get diagnostics locked_students = row_count;
    ts := clock_timestamp();
    if not exists (select from public.student_sessions where token = p_token
      and student_id = me and expires_at > ts) then raise exception 'OTURUM_YOK'; end if;
    -- Beklerken iki öğrenciden herhangi biri sınıf değiştirmiş olabilir.
    if locked_students <> 2 then
      raise exception 'ARKADAS_YOK';
    end if;

    if p_action = 'invite2' then
      if exists (select from odev_private.mangala_games m where m.expires_at > ts
          and m.status in ('pending','playing') and (m.host in (me,peer) or m.guest in (me,peer))) then
        raise exception 'OYUN_MESGUL';
      end if;
      if exists (select from odev_private.mangala_games m where m.host = me and m.status = 'closed'
          and m.expires_at > ts and (m.guest = peer or m.expires_at > ts + interval '90 seconds')) then
        raise exception 'DAVET_BEKLE';
      end if;
      if odev_private.mangala_balance_at(me, ts) < 2 then raise exception 'YILDIZ_YETERSIZ'; end if;
      -- Zaman aşımı okuma sırasında da geçerlidir. Eski tahtalar ilk yeni davette temizlenir.
      delete from odev_private.mangala_games m where m.expires_at <= ts
        and (m.host in (me,peer) or m.guest in (me,peer));
      insert into odev_private.mangala_games(host, guest, turn, stake, expires_at)
        values (me, peer, me, 2, ts + interval '5 minutes');
    else
      select * into g from odev_private.mangala_games where id = p_game and expires_at > ts
        and me in (host,guest) and peer in (host,guest) for update;
      if not found then raise exception 'OYUN_YOK'; end if;
      if g.stake = 2 and p_action in ('cancel','decline','move','resign') then
        raise exception 'GUNCELLE';
      end if;
      if g.status = 'pending' and ((p_action in ('cancel','cancel2') and me = g.host)
         or (p_action in ('decline','decline2') and me = g.guest)) then
        g.status := 'closed';
      elsif g.status = 'pending' and p_action = 'accept2' and me = g.guest then
        if g.stake <> 2 then raise exception 'GUNCELLE'; end if;
        g.turn := case when random() < 0.5 then g.host else g.guest end;
        g.status := 'playing';
      elsif g.status = 'playing' and p_action in ('resign','resign2') then
        g.status := 'finished';
        g.reason := 'resign';
        g.winner := peer;
      elsif g.status = 'playing' and p_action in ('move','move2') then
        if p_version is distinct from g.version then raise exception 'OYUN_GUNCELLENDI'; end if;
        if g.turn <> me then raise exception 'SIRA_SENDE_DEGIL'; end if;
        select * into strict step from odev_private.mangala_move(g.board, g.host = me, p_pit);
        g.board := step.board;
        if step.done then
          g.status := 'finished';
          g.reason := 'complete';
          g.winner := case when g.board[7] > g.board[14] then g.host
                           when g.board[14] > g.board[7] then g.guest end;
        elsif not step.again then
          g.turn := peer;
        end if;
      else
        raise exception 'OYUN_YOK';
      end if;

      if g.stake = 2 and (p_action = 'accept2' or g.status = 'finished') then
        -- Öğretmen bir ödevi silince ona bağlı teslimler de silinir. Yalnız
        -- kabulde ve bitişte ilgili ödevleri silmeye karşı kilitle. Normal
        -- hamlelerde bu kilit alınmaz. Bonus ve alışveriş öğrenci kilidindedir.
        perform 1 from public.assignments a where a.id in (
          select s.assignment_id from public.submissions s where s.student_id in (me,peer)
        ) order by a.id for key share;
        -- Önceden başlayan bir silme işlemini beklediysek yeni görüntüden oku.
        ts := clock_timestamp();
        if g.expires_at <= ts then raise exception 'OYUN_YOK'; end if;
        if p_action = 'accept2' then
          if odev_private.mangala_balance_at(me, ts) < g.stake then raise exception 'YILDIZ_YETERSIZ'; end if;
          if odev_private.mangala_balance_at(peer, ts) < g.stake then raise exception 'OYUN_BASLAYAMADI'; end if;
        elsif (g.winner is distinct from me and odev_private.mangala_funds(me) < g.stake)
           or (g.winner is distinct from peer and odev_private.mangala_funds(peer) < g.stake) then
          -- Kaybedenin yıldızı geri alınmışsa borç yazma. Kazananın kendi geliri ödemeyi etkilemez.
          g.stake := 0;
        end if;
      end if;

      g.expires_at := ts + case g.status when 'closed' then interval '2 minutes'
        when 'finished' then interval '5 minutes' else interval '24 hours' end;
      -- Yalnız bu çağrıda biten, kazananı olan yıldızlı maçta aktarım yap.
      -- Durum ve iki hareket aynı işlemde kesinleşir. Tekrarda oyun artık playing değildir.
      if g.status = 'finished' and g.stake = 2 and g.winner is not null then
        insert into odev_private.mangala_transfers(game_id, student_id, delta)
          values (g.id, g.winner, g.stake),
                 (g.id, case when g.winner = g.host then g.guest else g.host end, -g.stake);
      end if;
      update odev_private.mangala_games set status = g.status, board = g.board, turn = g.turn, stake = g.stake,
        version = g.version + 1, winner = g.winner, reason = g.reason, expires_at = g.expires_at
        where id = g.id;
    end if;
  end if;

  -- Maç görünürlüğü, yıldızlar ve oturum için aynı anı ve veri görüntüsünü kullan.
  with instant as materialized (select clock_timestamp() as at_time)
  select jsonb_build_object(
    'seen', coalesce((select jsonb_object_agg(s.id, case
        when p.last_seen >= i.at_time - interval '5 minutes' then 'recent'
        when (p.last_seen at time zone 'Europe/Istanbul')::date = (i.at_time at time zone 'Europe/Istanbul')::date then 'today'
        when (p.last_seen at time zone 'Europe/Istanbul')::date = (i.at_time at time zone 'Europe/Istanbul')::date - 1 then 'yesterday'
        else 'older' end)
      from public.students s join odev_private.student_presence p on p.student_id = s.id
      where s.class_id = viewer.class_id and s.id <> me), '{}'::jsonb),
    'stars', odev_private.mangala_balance_at(me, i.at_time),
    -- Yalnız ilgili öğrencinin süresi dolan tahtası. Gizli sekme eski bir sonucu kaçırmış olabilir.
    'expired_game', (select m.id from odev_private.mangala_games m
      where p_action = 'state2' and me in (m.host,m.guest) and m.stake = 2
        and m.status = 'playing' and m.expires_at <= i.at_time
      order by m.expires_at desc limit 1),
    'game', (select jsonb_build_object('id', m.id, 'host', m.host, 'guest', m.guest,
        'status', m.status, 'board', m.board, 'turn', m.turn, 'version', m.version,
        'winner', m.winner, 'reason', m.reason, 'expires_at', m.expires_at,
        'stake', m.stake)
      from odev_private.mangala_games m where me in (m.host,m.guest)
        and m.status <> 'closed' and m.expires_at > i.at_time
        and (m.stake = 0 or p_action in ('state2','touch2','invite2','accept2','cancel2','decline2','move2','resign2'))
      order by (m.status = 'finished'), m.expires_at desc limit 1)
  ) into result from public.student_sessions ss
    join public.students viewer on viewer.id = ss.student_id
    cross join instant i
    where ss.token = p_token and ss.student_id = me and ss.expires_at > i.at_time;
  if not found then raise exception 'OTURUM_YOK'; end if;
  return result;
end;
$$;

revoke all on function odev_private.balance(uuid), odev_private.mangala_funds(uuid),
  odev_private.mangala_balance_at(uuid,timestamptz)
  from public, anon, authenticated;

-- CREATE OR REPLACE mevcut anon iznini korur. Bakımda kapatılmış RPC'yi açma.
revoke all on function public.student_social(text,text,uuid,uuid,integer,integer) from public, authenticated;
do $$
begin
  if not has_function_privilege('anon','public.student_home(text)','execute') then
    revoke all on function public.student_social(text,text,uuid,uuid,integer,integer) from anon;
  end if;
end;
$$;
notify pgrst, 'reload schema';
commit;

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

-- 0053: Aynı atamada ilk sürümle çalışanların soru ve seçeneklerini koru.
-- Kurulum tek başına hiçbir ödevi değiştirmez. Cevap anahtarları yalnız öğretmen ve sunucuda.
begin;
set local lock_timeout = '4s';

alter table public.assignments add column if not exists previous_questions jsonb;
create table if not exists odev_private.original_readers (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  primary key(assignment_id, student_id)
);
alter table odev_private.original_readers enable row level security;
revoke all on odev_private.original_readers from public, anon, authenticated;

-- Öğretmenin tarih/başlık düzenlemesi geçerli. Arşiv yalnız yönetici geçişinde,
-- var olan soruların birebir kopyası olarak oluşturulur. Eski bir açık sekme
-- tarihi kaydederken yeni paketi geri alamaz.
create or replace function odev_private.keep_editions()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  if tg_op = 'INSERT' then
    if new.previous_questions is null then return new; end if;
  elsif new.previous_questions is not distinct from old.previous_questions then
    if old.previous_questions is null or
       (new.questions = old.questions and new.grade = old.grade and new.class_id = old.class_id)
    then return new; end if;
  elsif old.previous_questions is null and new.previous_questions = old.questions
        and old.class_id = new.class_id and old.grade = new.grade
        and pg_has_role(current_user, (select relowner from pg_class where oid = tg_relid), 'USAGE') then
    return new;
  end if;
  raise exception 'ODEV_SURUMU_KORUNUYOR';
end;
$$;
revoke all on function odev_private.keep_editions() from public, anon, authenticated;
create or replace trigger assignments_keep_editions before insert or update of previous_questions,questions,grade,class_id
on public.assignments for each row execute function odev_private.keep_editions();

create or replace function odev_private.reader_questions(aid uuid, sid uuid, current_questions jsonb)
returns jsonb language sql stable set search_path = pg_catalog as $$
  select coalesce((select a.previous_questions
    from odev_private.original_readers r join public.assignments a on a.id = r.assignment_id
    where r.assignment_id = aid and r.student_id = sid), current_questions);
$$;
revoke all on function odev_private.reader_questions(uuid,uuid,jsonb) from public, anon, authenticated;

-- Çevrimdışıyken veya açık eski sekmede ilk işaret, geçişten sonra gelebilir.
-- RPC önce öğrenciyi ve atamayı kilitler. Yeni taslak veya teslim varsa eski
-- sekme sürümü değiştiremez. Geçersiz bir yanıt tüm işlemi geri alır.
create or replace function odev_private.write_questions(a public.assignments, sid uuid, changes jsonb)
returns jsonb language plpgsql volatile set search_path = pg_catalog as $$
begin
  if a.previous_questions is null then return a.questions; end if;
  if exists(select from odev_private.original_readers where assignment_id=a.id and student_id=sid)
    then return a.previous_questions; end if;
  if jsonb_typeof(changes)='object' and not exists(
      select from odev_private.homework_drafts where assignment_id=a.id and student_id=sid)
    and not exists(select from public.submissions where assignment_id=a.id and student_id=sid)
  then
    if exists(select from jsonb_array_elements(a.previous_questions) q
              where jsonb_typeof(changes->(q->>'id'))='number') then
      insert into odev_private.original_readers values(a.id,sid);
      return a.previous_questions;
    end if;
  end if;
  -- Eski açık sekme yeni istemcinin hata kodunu henüz tanımıyor.
  -- Güncel taslak varken eski paketin kaydını anlaşılır bir mesajla reddet.
  if exists(select from jsonb_array_elements(a.previous_questions) q where changes ? (q->>'id')) and
      exists(select from odev_private.homework_drafts where assignment_id=a.id and student_id=sid) then
    raise exception 'Ödevin diğer sürümünde kayıtlı cevapların var. Devam etmek için sayfayı yenile.';
  end if;
  return a.questions;
end;
$$;
revoke all on function odev_private.write_questions(public.assignments,uuid,jsonb) from public,anon,authenticated;

-- Mevcut oturum, erişim, süre ve not kurallarını ve fonksiyon izinlerini koru.
-- Tam olarak bir ekleme noktası beklenir. Farklı bir kurulum varsa işlem iptal olur.
do $migration$
declare
  spec record;
  definition text;
begin
  for spec in select * from (values
    ('public.student_home(text)',
      'v_assignment_json := jsonb_build_object(',
      'v_assignment.questions := odev_private.reader_questions(v_assignment.id, v_student_id, v_assignment.questions);
    v_assignment_json := jsonb_build_object('),
    -- Sadece cihazda kalan yanıt varsa eski metni göstermek için. Her iki
    -- sürümde de öğrenciye yalnız açık alanlar döner. Mevcut taslak önceliklidir.
    ('public.student_home(text)',
      'v_result := odev_private.result(v_submission);',
      'v_result := odev_private.result(v_submission);
    elsif v_assignment.previous_questions is not null
       and v_assignment.questions <> v_assignment.previous_questions
       and not exists(select from odev_private.homework_drafts d where d.assignment_id=v_assignment.id and d.student_id=v_student_id)
    then
      v_assignment_json := v_assignment_json || jsonb_build_object(''resume_questions'', (
        select jsonb_agg(jsonb_build_object(''id'', q->''id'', ''type'', q->''type'',
          ''text'', q->''text'', ''options'', q->''options'') order by n)
        from jsonb_array_elements(v_assignment.previous_questions) with ordinality x(q,n)));'),
    ('public.teacher_student_preview(uuid,uuid)',
      'v_open_assignment := jsonb_build_object(',
      'v_assignment.questions := odev_private.reader_questions(v_assignment.id, p_student_id, v_assignment.questions);
    v_open_assignment := jsonb_build_object('),
    ('public.submit_assignment(text,uuid,jsonb)',
      'v_total := jsonb_array_length(v_set.questions);',
      'v_set.questions := odev_private.write_questions(v_set, v_student.id, p_answers);
  v_total := jsonb_array_length(v_set.questions);'),
    ('public.save_homework_progress(text,uuid,jsonb)',
      'select count(*) into v_count from jsonb_object_keys(p_changes);',
      'v_set.questions := odev_private.write_questions(v_set, v_student.id, p_changes);
  select count(*) into v_count from jsonb_object_keys(p_changes);'),
    ('odev_private.star_complete(public.submissions,jsonb)',
      'from jsonb_array_elements(questions) with ordinality',
      'from jsonb_array_elements(odev_private.reader_questions(s.assignment_id, s.student_id, questions)) with ordinality'),
    ('odev_private.prune_drafts_on_assignment()',
      'v_keep := array(',
      'if old.previous_questions is null and new.previous_questions = old.questions then return null; end if;
  v_keep := array('),
    ('odev_private.ice_changed()',
      'target := old.id;',
      'if tg_op = ''UPDATE'' then
      if old.previous_questions is null and new.previous_questions = old.questions
         and old.opens_at = new.opens_at and odev_private.star_package(new.grade, new.questions)
         and odev_private.star_package(old.grade, old.questions) then return null; end if;
    end if;
    target := old.id;')
  ) t(signature, anchor, patched)
  loop
    definition := pg_get_functiondef(spec.signature::regprocedure);
    if strpos(definition, spec.patched) > 0 then continue; end if;
    if cardinality(string_to_array(definition, spec.anchor)) <> 2 then
      raise exception 'BEKLENMEYEN_ISLEV %', spec.signature;
    end if;
    execute replace(definition, spec.anchor, spec.patched);
  end loop;
end;
$migration$;

-- İki sınıfın ilk ve düzeltilmiş tam paketleri. Kısmi eşleşme oyunu açmaz.
create or replace function odev_private.star_package(g integer, questions jsonb)
returns boolean language sql stable set search_path = pg_catalog as $$
  select encode(sha256(convert_to(jsonb_agg(jsonb_build_object(
    'id', q->'id', 'type', q->'type', 'text', q->'text', 'options', q->'options') order by o)::text, 'UTF8')), 'hex')
    = any(case g
       when 3 then array['e553a1acb7544a8c3501c9a2f226296c1a8fe9d801c9d36af061a7df3e01d14a',
                         '476ad77a53c2fdabee8dc8db09fc697253eea1a5cfce08d1664f8cd15b8daf2e']
       when 4 then array['686face5543a866fabc380cc23dbac65361dc47a4475a51b3dab076eb09b9594',
                         '59badfa95070f1814108a557c1d0e9f920ad92749e6317bb59a1cd437261baa4']
      end)
  from jsonb_array_elements(questions) with ordinality x(q, o);
$$;

-- 0052 ile aynı anahtar ve kayıt. 4. sınıfın 4. turu artık dört grafik içeriyor.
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
    v_sizes := array[3,4,4,4,4,4];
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

notify pgrst, 'reload schema';
commit;

-- 0054: 4. sınıf çarpma yarışı. Öğrenci başına tek deneme, 20 işlem, 5 dakika.
begin;
set local lock_timeout = '4s';

create table if not exists odev_private.multiplication_runs (
  student_id uuid primary key references public.students(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  started_at timestamptz not null,
  questions jsonb not null check (jsonb_array_length(questions) = 20),
  answers jsonb not null default '[]' check (jsonb_array_length(answers) <= 20),
  correct smallint not null default 0 check (correct between 0 and jsonb_array_length(answers)),
  seconds smallint check (seconds between 0 and 300),
  check ((seconds is not null) = (jsonb_array_length(answers) = 20))
);
alter table odev_private.multiplication_runs enable row level security;
revoke all on odev_private.multiplication_runs from public, anon, authenticated;

-- Yarım kalan deneme, öğrenci geri dönmese de tam 300. saniyede sıralamaya girer.
create or replace function odev_private.multiplication_ranks(p_class uuid, p_me uuid, p_now timestamptz)
returns jsonb language sql stable set search_path = pg_catalog as $$
  with results as (
    select s.id, s.display_name, r.correct, coalesce(r.seconds, 300) as seconds
    from odev_private.multiplication_runs r
    join public.students s on s.id = r.student_id and s.class_id = r.class_id and s.grade = 4
    where r.class_id = p_class and (r.seconds is not null or r.started_at + interval '300 seconds' <= p_now)
  ), ranked as (
    select *, rank() over (order by correct desc, seconds) as place from results
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'rank', place, 'name', display_name, 'mine', id is not distinct from p_me,
    'correct', correct, 'seconds', seconds, 'points', correct * 1000 + 300 - seconds
  ) order by place, display_name, id), '[]'::jsonb) from ranked;
$$;
revoke all on function odev_private.multiplication_ranks(uuid,uuid,timestamptz) from public, anon, authenticated;

-- Süresi yeni dolan bir turda, vaktinde gelip öğrenci kilidinde bekleyen
-- son kayıt tamamlanmadan eksik puan gösterme. Aktif tura kilit konmaz.
create or replace function odev_private.multiplication_settle(p_class uuid, p_now timestamptz)
returns void language plpgsql set search_path = pg_catalog as $$
begin
  perform s.id from public.students s join odev_private.multiplication_runs r
    on r.student_id = s.id and s.class_id = r.class_id
    where r.class_id = p_class and r.seconds is null and r.started_at + interval '300 seconds' <= p_now
    order by s.id for share of s;
end;
$$;
revoke all on function odev_private.multiplication_settle(uuid,timestamptz) from public, anon, authenticated;

-- Yeniden kurulumda bakım amacıyla kapatılmış erişimleri açma.
do $install$
declare
  student_rpc regprocedure := to_regprocedure('public.multiplication_race(text,text,jsonb)');
  teacher_rpc regprocedure := to_regprocedure('public.teacher_multiplication_ranks(text)');
  student_enabled boolean := student_rpc is null or has_function_privilege('anon',student_rpc,'execute');
  teacher_enabled boolean := teacher_rpc is null or has_function_privilege('authenticated',teacher_rpc,'execute');
begin
create or replace function public.multiplication_race(p_token text, p_action text, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  received_at timestamptz := clock_timestamp();
  me public.students;
  run odev_private.multiplication_runs;
  session_row public.student_sessions;
  ts timestamptz;
  elapsed numeric;
  state text := 'ready';
  remaining int := 300000;
begin
  if p_action = 'read' then
    select * into me from public.students where id = odev_private.session_student(p_token);
    if not found then raise exception 'OTURUM_YOK'; end if;
  else
    me := odev_private.lock_student(p_token);
  end if;
  if me.grade <> 4 then raise exception 'OYUN_YOK'; end if;
  if p_action is null or p_action not in ('read','start','save') then raise exception 'ISLEM_GECERSIZ'; end if;
  if jsonb_typeof(p_answers) is distinct from 'array' then raise exception 'CEVAP_GECERSIZ'; end if;
  if (p_action <> 'save' and p_answers <> '[]') or jsonb_array_length(p_answers) > 20 or exists (
    select from jsonb_array_elements(p_answers) a where jsonb_typeof(a) <> 'number' or a::text !~ '^[0-9]{1,4}$'
  ) then raise exception 'CEVAP_GECERSIZ'; end if;

  -- Yazmalar öğrenci kilidini alır. Oturum kilitten sonra da geçerli olmalı.
  -- Puan ve süre sınırında sunucuya giriş zamanı esas alınır.
  if p_action = 'read' then
    perform odev_private.multiplication_settle(me.class_id, received_at);
  end if;
  select * into run from odev_private.multiplication_runs where student_id = me.id;
  if run.class_id <> me.class_id then raise exception 'OYUN_YOK'; end if;
  select * into session_row from public.student_sessions where token = p_token and student_id = me.id for share;
  ts := clock_timestamp();
  if session_row.token is null or ts < session_row.created_at or ts >= session_row.expires_at then
    raise exception 'OTURUM_YOK';
  end if;

  if p_action = 'read' then
    if not exists (select from public.students s where s.id = me.id and s.grade = 4 and s.class_id = me.class_id)
      then raise exception 'OYUN_YOK'; end if;
    ts := received_at;
  end if;

  if run.student_id is null and p_action = 'start' then
    insert into odev_private.multiplication_runs(student_id, class_id, started_at, questions)
    select me.id, me.class_id, ts, jsonb_agg(q order by random())
    from jsonb_array_elements('[
      [89,10],[64,100],[12,25],[14,50],[37,10],[23,100],[24,25],[26,50],[56,10],[47,100],
      [36,25],[38,50],[72,10],[81,100],[48,25],[54,50],[94,10],[95,100],[76,25],[86,50]
    ]') q returning * into run;
  end if;

  if run.student_id is not null then
    elapsed := greatest(0, extract(epoch from ts - run.started_at));
    -- Eski veya çakışan sekme yalnız geçerli durumu alır. Kayıtlı yanıtlar değişmez.
    if p_action = 'save' and received_at >= run.started_at
      and received_at < run.started_at + interval '300 seconds' and jsonb_array_length(p_answers) > jsonb_array_length(run.answers)
      and not exists (select from jsonb_array_elements(run.answers) with ordinality x(a,n)
                      where a <> p_answers->(n::int - 1)) then
      update odev_private.multiplication_runs set
        answers = p_answers,
        correct = (select count(*) from jsonb_array_elements(run.questions) with ordinality x(q,n)
                   where p_answers->(n::int - 1) = to_jsonb((q->>0)::int * (q->>1)::int)),
        seconds = case when jsonb_array_length(p_answers) = 20 then ceil(extract(epoch from received_at - run.started_at))::int end
      where student_id = me.id returning * into run;
    end if;
    if run.seconds is not null or elapsed >= 300 then
      state := 'finished';
      remaining := 0;
    else
      state := 'playing';
      remaining := ceil((300 - elapsed) * 1000)::int;
    end if;
  end if;

  -- Kalan süre ve sunucu saati aynı ölçüme aittir.
  return (case when state = 'finished' then '{}'::jsonb
    else jsonb_build_object('serverMs',floor(extract(epoch from ts)*1000)::bigint) end) || jsonb_build_object(
    'state', state, 'remainingMs', remaining,
    'questions', case when state = 'playing' then run.questions else '[]'::jsonb end,
    'answers', case when state = 'playing' then run.answers else '[]'::jsonb end,
    'rows', odev_private.multiplication_ranks(me.class_id, me.id, ts)
  );
end;
$$;

create or replace function public.teacher_multiplication_ranks(p_class_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  my_class uuid;
  ts timestamptz := clock_timestamp();
begin
  select id into my_class from public.classes where code = p_class_code and teacher_id = auth.uid() for share;
  if not found then raise exception 'YETKISIZ'; end if;
  perform odev_private.multiplication_settle(my_class, ts);
  return odev_private.multiplication_ranks(my_class, null, ts);
end;
$$;

revoke all on function public.multiplication_race(text,text,jsonb), public.teacher_multiplication_ranks(text)
  from public, anon, authenticated;
if student_enabled and has_function_privilege('anon','public.student_home(text)','execute') then
  grant execute on function public.multiplication_race(text,text,jsonb) to anon;
end if;
if teacher_enabled and has_function_privilege('authenticated','public.teacher_student_preview(uuid,uuid)','execute') then
  grant execute on function public.teacher_multiplication_ranks(text) to authenticated;
end if;
end;
$install$;
notify pgrst, 'reload schema';
commit;

-- 0055: İki sınıf düzeyinde izole deneme profilleri. Hesaplar ve şifreler bu dosyaya yazılmaz.
begin;
set local lock_timeout = '4s';

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
do $$ begin
  if to_regprocedure('extensions.crypt(text,text)') is null then
    raise exception 'pgcrypto için extensions şeması gerekli';
  end if;
end $$;
create table if not exists odev_private.test_profiles (
  student_id uuid primary key references public.students(id) on delete cascade,
  pin_hash text not null check (length(pin_hash) = 60 and left(pin_hash,4) = '$2a$')
);
alter table odev_private.test_profiles enable row level security;
revoke all on odev_private.test_profiles from public, anon, authenticated;

-- Dönüşüm girişle aynı satır üzerinde sıralanır. Eski oturumlar ve
-- bir önceki şifreye ait kilit kaldırılır, sonuç ve hareket geçmişi kalır.
create or replace function odev_private.isolate_test_profile()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform from public.students where id = new.student_id for update;
  delete from public.student_sessions where student_id = new.student_id;
  delete from public.login_attempts where student_id = new.student_id;
  return new;
end;
$$;
revoke all on function odev_private.isolate_test_profile() from public, anon, authenticated;
create or replace trigger isolate_test_profile before insert or update on odev_private.test_profiles
for each row execute function odev_private.isolate_test_profile();

-- Gerçek oturum yolu başka bir giriş yöntemi eklense de kapalı kalır.
create or replace function odev_private.guard_student_session()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform from public.students where id = new.student_id for key share;
  if exists (select from odev_private.test_profiles where student_id = new.student_id) then
    raise exception 'TEST_PROFILE';
  end if;
  return new;
end;
$$;
revoke all on function odev_private.guard_student_session() from public, anon, authenticated;
create or replace trigger guard_student_session before insert or update of student_id on public.student_sessions
for each row execute function odev_private.guard_student_session();

create or replace function public.roster(p_class_code text)
returns jsonb
language plpgsql stable security definer set search_path = pg_catalog
as $$
declare
  v_class public.classes%rowtype;
begin
  select * into v_class from public.classes where code = p_class_code;
  if not found then
    raise exception 'SINIF_YOK';
  end if;
  return jsonb_build_object(
    'class', jsonb_build_object('name', v_class.name),
    'students', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'display_name', s.display_name, 'animal', s.animal,
      'grade', s.grade, 'equipped', s.equipped, 'has_pin', s.pin is not null,
      'gender', s.gender, 'is_test', t.student_id is not null
    ) order by s.display_name, s.id), '[]'::jsonb)
    from public.students s left join odev_private.test_profiles t on t.student_id = s.id
    where s.class_id = v_class.id)
  );
end;
$$;

-- 0046 ile aynı kilit, hata ve kayıt akışı. Deneme girişinde beş haneli
-- alan geçersizdir. Yalnız bu profile ait sınırlı bir kopya döner.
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
  v_hash text;
  v_valid boolean;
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

  select pin_hash into v_hash from odev_private.test_profiles where student_id = p_student_id;
  v_valid := case
    when v_hash is null then v_student.pin = p_pin
    when p_pin ~ '^[0-9]{4}$' then extensions.crypt(p_pin, v_hash) = v_hash
    else false end;
  if v_valid is not true then
    insert into public.login_attempts(student_id, at) values (p_student_id, v_now);
    select count(*) into v_count from public.login_attempts where student_id = p_student_id;
    v_error := case when v_count >= 5 then 'KILITLI' else 'PIN_HATALI' end;
    perform odev_private.record_activity(v_student, 'login_failed', v_error, v_now);
    perform set_config('response.status', case when v_count >= 5 then '429' else '403' end, true);
    return jsonb_build_object('code', v_error, 'message', v_error);
  end if;

  if v_hash is not null then
    perform odev_private.record_activity(v_student, 'login_ok', null, v_now);
    return jsonb_build_object('test_profile', jsonb_build_object(
      'me', jsonb_build_object('id', v_student.id, 'display_name', v_student.display_name,
        'grade', v_student.grade, 'animal', v_student.animal, 'gender', v_student.gender,
        'stars', odev_private.balance(p_student_id), 'equipped', v_student.equipped),
      'owned', odev_private.owned(p_student_id)
    ));
  end if;
  delete from public.student_sessions where student_id = p_student_id and expires_at <= v_now;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.student_sessions(token, student_id, expires_at)
    values (v_token, p_student_id, v_now + interval '60 days');
  perform odev_private.record_activity(v_student, 'login_ok', null, v_now);
  return jsonb_build_object('token', v_token);
end;
$$;

create or replace function public.teacher_reset_pin(p_student_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
begin
  select s.* into v_student from public.students s join public.classes c on c.id = s.class_id
    where s.id = p_student_id and c.teacher_id = auth.uid() for update of s for share of c;
  if not found then raise exception 'YETKISIZ'; end if;
  if exists (select from odev_private.test_profiles where student_id = p_student_id) then
    raise exception 'TEST_PROFILE';
  end if;
  -- Öğrencinin eski şifresi hâlâ satırda olduğundan yenisi ondan da farklıdır.
  update public.students set pin = odev_private.new_pin(v_student.class_id) where id = p_student_id;
  delete from public.student_sessions where student_id = p_student_id;
  delete from public.login_attempts where student_id = p_student_id;
  perform odev_private.record_activity(v_student, 'pin_reset');
end;
$$;

-- Deneme profiline dönüştürülen bir hesabın daha önceki turu da
-- gerçek yarışmacıların sırasını veya yıldız sayısını değiştiremez.
create or replace function odev_private.multiplication_ranks(p_class uuid, p_me uuid, p_now timestamptz)
returns jsonb language sql stable set search_path = pg_catalog as $$
  with results as (
    select s.id, s.display_name, r.correct, coalesce(r.seconds, 300) as seconds
    from odev_private.multiplication_runs r
    join public.students s on s.id = r.student_id and s.class_id = r.class_id and s.grade = 4
    where r.class_id = p_class and not exists (select from odev_private.test_profiles t where t.student_id = s.id)
      and (r.seconds is not null or r.started_at + interval '300 seconds' <= p_now)
  ), ranked as (
    select *, rank() over (order by correct desc, seconds) as place from results
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'rank', place, 'name', display_name, 'mine', id is not distinct from p_me,
    'correct', correct, 'seconds', seconds, 'points', correct * 1000 + 300 - seconds
  ) order by place, display_name, id), '[]'::jsonb) from ranked;
$$;

revoke all on function odev_private.multiplication_ranks(uuid,uuid,timestamptz) from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;

-- 0056: Deneme profilleri yalnız sınıf sahibi öğretmenin oyuncu görünümündedir.
begin;
set local lock_timeout = '4s';

-- Öğrenci görünürlüğü kimlik üzerinden belirlenir. Satırlar ve eski kayıtlar korunur.
create or replace view odev_private.players as
  select s.* from public.students s where not exists (
    select from odev_private.test_profiles t where t.student_id = s.id);
create or replace view odev_private.player_games as
  select m.* from odev_private.mangala_games m where not exists (
    select from odev_private.test_profiles t where t.student_id in (m.host, m.guest));
revoke all on odev_private.players, odev_private.player_games from public, anon, authenticated;

-- Herkese açık ad seçiminde, öğretmen oturumu açık olsa bile yalnız öğrenciler bulunur.
create or replace function public.roster(p_class_code text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  c public.classes;
begin
  select * into c from public.classes where code=p_class_code;
  if not found then raise exception 'SINIF_YOK'; end if;
  return jsonb_build_object(
    'class',jsonb_build_object('name',c.name),
    'students',(select coalesce(jsonb_agg(jsonb_build_object(
      'id',s.id,'display_name',s.display_name,'animal',s.animal,'grade',s.grade,
      'equipped',s.equipped,'gender',s.gender,'has_pin',s.pin is not null
    ) order by s.display_name,s.id),'[]'::jsonb)
    from odev_private.players s where s.class_id=c.id)
  );
end;
$$;

-- Şifre kilidi ve hareket kaydı iki girişte de aynıdır. Öğrenci uç noktası
-- bilinen deneme kimliğini de tanımaz ve öğretmenin kilit sayacını etkilemez.
create or replace function odev_private.profile_login(p_class_code text, p_student_id uuid, p_pin text, p_test boolean)
returns jsonb language plpgsql security invoker set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_now timestamptz;
  v_count integer;
  v_first timestamptz;
  v_last timestamptz;
  v_error text;
  v_token text;
  v_hash text;
  v_valid boolean;
begin
  select s.* into v_student from public.students s
  join public.classes c on c.id = s.class_id
  where c.code = p_class_code and s.id = p_student_id
    and (not p_test or c.teacher_id = auth.uid())
    and p_test = exists (select from odev_private.test_profiles t where t.student_id = s.id)
    for update of s;
  if not found then
    if p_test then raise exception 'YETKISIZ'; end if;
    raise exception 'PIN_HATALI';
  end if;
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

  select pin_hash into v_hash from odev_private.test_profiles where student_id = p_student_id;
  if p_test is distinct from (v_hash is not null) then raise exception 'PIN_HATALI'; end if;
  v_valid := case
    when v_hash is null then v_student.pin = p_pin
    when p_pin ~ '^[0-9]{4}$' then extensions.crypt(p_pin, v_hash) = v_hash
    else false end;
  if v_valid is not true then
    insert into public.login_attempts(student_id, at) values (p_student_id, v_now);
    select count(*) into v_count from public.login_attempts where student_id = p_student_id;
    v_error := case when v_count >= 5 then 'KILITLI' else 'PIN_HATALI' end;
    perform odev_private.record_activity(v_student, 'login_failed', v_error, v_now);
    perform set_config('response.status', case when v_count >= 5 then '429' else '403' end, true);
    return jsonb_build_object('code', v_error, 'message', v_error);
  end if;

  if v_hash is not null then
    perform odev_private.record_activity(v_student, 'login_ok', null, v_now);
    return jsonb_build_object('test_profile', jsonb_build_object(
      'me', jsonb_build_object('id', v_student.id, 'display_name', v_student.display_name,
        'grade', v_student.grade, 'animal', v_student.animal, 'gender', v_student.gender,
        'stars', odev_private.balance(p_student_id), 'equipped', v_student.equipped),
      'owned', odev_private.owned(p_student_id)
    ));
  end if;
  delete from public.student_sessions where student_id = p_student_id and expires_at <= v_now;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.student_sessions(token, student_id, expires_at)
    values (v_token, p_student_id, v_now + interval '60 days');
  perform odev_private.record_activity(v_student, 'login_ok', null, v_now);
  return jsonb_build_object('token', v_token);
end;
$$;

revoke all on function odev_private.profile_login(text,uuid,text,boolean) from public, anon, authenticated;

create or replace function public.student_login(p_class_code text, p_student_id uuid, p_pin text)
returns jsonb language sql security definer set search_path = pg_catalog as $$
  select odev_private.profile_login(p_class_code,p_student_id,p_pin,false);
$$;

-- 0053 sürüm seçimi korunur. Yalnız özel girişin çağırdığı kopya,
-- öğretmen ve sınıf doğrulamasını yine kendi içinde yapar.
do $copy$
declare
  body text := pg_get_functiondef('public.teacher_student_preview(uuid,uuid)'::regprocedure);
begin
  if strpos(body,'odev_private.preview_for_teacher(')=0 then
    if strpos(body,'FUNCTION public.teacher_student_preview(')=0 or strpos(body,'c.teacher_id = auth.uid()')=0
      then raise exception 'Önizleme sözleşmesi değişti'; end if;
    execute replace(body,'FUNCTION public.teacher_student_preview(','FUNCTION odev_private.preview_for_teacher(');
  end if;
end;
$copy$;
revoke all on function odev_private.preview_for_teacher(uuid,uuid) from public,anon,authenticated;
create or replace function public.teacher_student_preview(p_class_id uuid,p_student_id uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
begin
  if exists(select from odev_private.test_profiles t where t.student_id=p_student_id) then
    raise exception 'YETKISIZ';
  end if;
  return odev_private.preview_for_teacher(p_class_id,p_student_id);
end;
$$;

do $install$
declare
  list_rpc regprocedure := to_regprocedure('public.teacher_test_profiles(text)');
  login_rpc regprocedure := to_regprocedure('public.teacher_test_login(text,uuid,text)');
  enable_list boolean := list_rpc is null or has_function_privilege('authenticated',list_rpc,'execute');
  enable_login boolean := login_rpc is null or has_function_privilege('authenticated',login_rpc,'execute');
begin
create or replace function public.teacher_test_profiles(p_class_code text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  cid uuid;
begin
  select id into cid from public.classes where code=p_class_code and teacher_id=auth.uid();
  if not found then raise exception 'YETKISIZ'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',s.id,'display_name',s.display_name,'animal',s.animal,'grade',s.grade,
    'equipped',s.equipped,'gender',s.gender,'has_pin',true,'is_test',true
  ) order by s.grade,s.display_name,s.id),'[]'::jsonb)
  from public.students s join odev_private.test_profiles t on t.student_id=s.id
  where s.class_id=cid);
end;
$$;

create or replace function public.teacher_test_login(p_class_code text,p_student_id uuid,p_pin text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  result jsonb;
  cid uuid;
  snapshot jsonb;
  prizes jsonb;
  ts timestamptz := clock_timestamp();
begin
  select c.id into cid from public.classes c join public.students s on s.class_id=c.id
    join odev_private.test_profiles t on t.student_id=s.id
    where c.code=p_class_code and c.teacher_id=auth.uid() and t.student_id=p_student_id for share of c;
  if not found then raise exception 'YETKISIZ'; end if;
  result := odev_private.profile_login(p_class_code,p_student_id,p_pin,true);
  if not result ? 'test_profile' then return result; end if;
  snapshot := odev_private.preview_for_teacher(cid,p_student_id);
  -- Öğretmen kopyası da yalnız bu sınıfın sonuçlanmış ödüllerini görür.
  select jsonb_build_object(
    'closes_at',e.closes_at,'server_now',ts,'final',e.closes_at<=ts,
    'winners',case when e.closes_at>ts then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('rank',r.place,'stars',odev_private.ice_stars(r.place),
        'display_name',s.display_name,'mine',false) order by r.place,s.display_name,s.id)
      from odev_private.ice_ranks(e.assignment_id) r join odev_private.players s
        on s.id=r.student_id and s.class_id=e.class_id and s.grade=e.grade
      where r.place<=3),'[]'::jsonb) end)
    into prizes from odev_private.ice_events e
    where e.class_id=cid and e.grade=(snapshot#>>'{home,me,grade}')::int and e.enabled;
  return result || jsonb_build_object('snapshot',snapshot, 'prizes',prizes);
end;
$$;
revoke all on function public.teacher_test_profiles(text), public.teacher_test_login(text,uuid,text)
  from public, anon, authenticated;
if has_function_privilege('authenticated','public.teacher_student_preview(uuid,uuid)','execute') then
  if enable_list then grant execute on function public.teacher_test_profiles(text) to authenticated; end if;
  if enable_login then grant execute on function public.teacher_test_login(text,uuid,text) to authenticated; end if;
end if;
end;
$install$;

-- 0053'teki gibi kurulu sürümün soru, defter ve ödül kurallarını değiştirmeden
-- ilgili okumaların kaynağını değiştir. Beklenmedik bir tanımda tüm geçiş geri alınır.
do $filter$
declare
  spec record;
  definition text;
begin
  for spec in select * from (values
    ('public.student_home(text)', 'from public.students ', 'from odev_private.players '),
    ('public.student_home(text)', 'join public.students ', 'join odev_private.players '),
    -- Öğretmen denemeyi açabilsin. Arkadaşlar ve sınıf sandığı gerçek sınıfla eşleşsin.
    ('odev_private.preview_for_teacher(uuid,uuid)', 'from public.students s where', 'from odev_private.players s where'),
    ('odev_private.preview_for_teacher(uuid,uuid)', 'from public.students st where', 'from odev_private.players st where'),
    ('odev_private.preview_for_teacher(uuid,uuid)', 'join public.students st on', 'join odev_private.players st on'),
    ('public.student_activity(text,text,text,uuid,uuid)', 'from public.students s', 'from odev_private.players s'),
    ('public.student_social(text,text,uuid,uuid,integer,integer)', 'from public.students ', 'from odev_private.players '),
    ('public.student_social(text,text,uuid,uuid,integer,integer)', 'from odev_private.mangala_games ', 'from odev_private.player_games '),
    ('odev_private.mangala_balance_at(uuid,timestamptz)', 'from odev_private.mangala_games ', 'from odev_private.player_games '),
    ('public.save_review_round(text,uuid,jsonb)', 'join public.students s on', 'join odev_private.players s on'),
    ('public.save_star_round(text,uuid,jsonb)', 'join public.students s on', 'join odev_private.players s on'),
    ('odev_private.ice_refresh(uuid,boolean)', 'join public.students s on', 'join odev_private.players s on'),
    ('public.student_ice_prizes(text)', 'join public.students s on', 'join odev_private.players s on')
  ) x(signature, original, filtered)
  loop
    definition := pg_get_functiondef(spec.signature::regprocedure);
    if strpos(definition,spec.original)>0 then
      execute replace(definition,spec.original,spec.filtered);
    elsif strpos(definition,spec.filtered)=0 then
      raise exception 'Beklenmeyen işlev tanımı: %', spec.signature;
    end if;
  end loop;
end;
$filter$;

-- Puanların sırası hesaplanmadan önce denemeler atlanır. Silinen gerçek
-- hesapların daha önce kesinleşmiş sıralarıyla ilgili kurallar değişmez.
create or replace function odev_private.ice_ranks(p_assignment_id uuid)
returns table(student_id uuid, place bigint) language sql stable set search_path = pg_catalog as $$
  select i.student_id,rank() over (order by i.best_score desc)
  from odev_private.ice_entries i where i.assignment_id=p_assignment_id
    and not exists(select from odev_private.test_profiles t where t.student_id=i.student_id);
$$;
revoke all on function odev_private.ice_ranks(uuid) from public,anon,authenticated;
notify pgrst, 'reload schema';
commit;

-- 0057: Kış Rotası Bilgi Kupası. İki ödev açılmadan önce kurulur.
-- Yeniden üretim ve yerel kontrol: scripts/pg-kis-kupasi-test.sh --sync
begin;
set local lock_timeout = '4s';

-- Yalnız bu haftanın geçerli teslimleri. İlk turdan önce puan yoktur.
-- Yıldız, mağaza ve önceki yarışmaların kayıtlarına dokunulmaz.
create table if not exists odev_private.winter_scores (
  submission_id uuid primary key references public.submissions(id) on delete cascade,
  best_score smallint check (best_score between 0 and 6)
);
alter table odev_private.winter_scores enable row level security;
revoke all on odev_private.winter_scores from public, anon, authenticated;

-- Başlık ve tarihler değişebilir. Öğrencinin gördüğü tüm sorular ve seçenek
-- sıraları aynı olmalı. Başka bir ödevin aynı içeriği kullanması yeterli olmaz.
create or replace function odev_private.winter_package(a public.assignments)
returns boolean language sql stable set search_path = pg_catalog as $$
  select a.previous_questions is null and
    encode(sha256(convert_to(jsonb_agg(jsonb_build_array(q->'id', q->'type', q->'text', q->'options')
      order by pos)::text, 'UTF8')), 'hex') =
    case
      when a.grade = 3 and a.id = '0de60031-2026-4dec-a003-000000000040' and jsonb_array_length(a.questions) = 40
        then 'b1588c1366b24e445c41dd392efdc52586a9ef61df763e189ebe3c5edc519d17'
      when a.grade = 4 and a.id = '0de60031-2026-4dec-a004-000000000050' and jsonb_array_length(a.questions) = 50
        then '088c34d695966b1870df1779aa792c929145e903e329f760d92c0db417701d08'
    end
  from jsonb_array_elements(a.questions) with ordinality t(q,pos);
$$;

-- Aynı denetim hem turu kaydeden öğrenciye hem sıralamadaki her teslime uygulanır.
create or replace function odev_private.winter_complete(s public.submissions, questions jsonb)
returns boolean language sql stable set search_path = pg_catalog as $$
  select s.source = 'online' and s.total = jsonb_array_length(questions)
    and s.total = (select count(*) from jsonb_object_keys(s.answers))
    and s.total = jsonb_array_length(s.result_items)
    and s.correct = count(*) filter (where given = q->'answer')
    and bool_and((item->'id' = q->'id' and item->'given' = given
      and item->'answer' = q->'answer' and item->'ok' = to_jsonb(given = q->'answer')
      and exists (select from generate_series(0, jsonb_array_length(q->'options') - 1) i
                  where given = to_jsonb(i))) is true)
  from jsonb_array_elements(questions) with ordinality t(q,pos)
  cross join lateral (select s.answers->(q->>'id') given, s.result_items->(pos::int-1) item) r;
$$;

-- Teslimdeki asıl soru metni sonuçlarda saklanmaz. Yalnız bu iki kimlikte,
-- ödev satırı teslim tarafından kilitliyken paketi doğrula. Sonradan değişen
-- bir metin, başka sorularla tamamlanmış bir teslimi yarışmaya sokamaz.
create or replace function odev_private.winter_entry()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  insert into odev_private.winter_scores(submission_id)
    select new.id from public.assignments a
    where a.id = new.assignment_id and odev_private.winter_package(a)
      and odev_private.winter_complete(new, a.questions)
      and exists (select from odev_private.players s where s.id = new.student_id
                  and s.class_id = a.class_id and s.grade = a.grade);
  return null;
end;
$$;
revoke all on function odev_private.winter_package(public.assignments),
  odev_private.winter_complete(public.submissions,jsonb), odev_private.winter_entry()
  from public, anon, authenticated;
create or replace trigger winter_entry after insert on public.submissions
  for each row when (new.source = 'online' and new.assignment_id in
    ('0de60031-2026-4dec-a003-000000000040','0de60031-2026-4dec-a004-000000000050'))
  execute function odev_private.winter_entry();

-- Bakımda kapatılan erişimi tekrar kurulum açmaz.
do $install$
declare
  rpc regprocedure := to_regprocedure('public.save_winter_round(text,uuid,jsonb)');
  enabled boolean := rpc is null or has_function_privilege('anon',rpc,'execute');
begin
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
  if odev_private.winter_package(v_set) is not true then raise exception 'OYUN_YOK'; end if;
  if v_set.grade = 3 then
    v_sizes := array[3,4,3,4,4,4];
    v_key := array[1,2,2,0,2,1];
  elsif v_set.grade = 4 then
    v_sizes := array[4,3,3,4,4,4];
    v_key := array[1,0,2,0,2,1];
  end if;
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
  update odev_private.winter_scores set best_score = v_score
    where submission_id = v_submission and (best_score is null or best_score < v_score);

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
          join odev_private.winter_scores r on r.submission_id = b.id and r.best_score is not null
          join odev_private.players s on s.id = b.student_id and s.class_id = v_set.class_id and s.grade = v_set.grade
          where b.assignment_id = v_set.id and odev_private.winter_complete(b, v_set.questions)) x);
end;
$$;
revoke all on function public.save_winter_round(text,uuid,jsonb) from public, anon, authenticated;
if enabled and has_function_privilege('anon','public.student_home(text)','execute') then
  grant execute on function public.save_winter_round(text,uuid,jsonb) to anon;
end if;
end;
$install$;
notify pgrst, 'reload schema';
commit;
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
