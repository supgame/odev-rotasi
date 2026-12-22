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
