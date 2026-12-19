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
