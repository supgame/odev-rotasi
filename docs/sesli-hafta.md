# Ödev Rotası • Haftalık sesli çalışma

“Önümüzdeki haftayı planla” dendiğinde kullanılacak iş akışı. Hazırlama ve öğrenciye atama ayrı kararlardır.

## Haftayı bul ve kapsamı kanıtla

- Türkiye saatini ve yerel proje kökündeki `docs/2026-2027-tam-tekrar-plani.md` tablosunu kullan. Yaklaşan planlı aralığı adı ve tarihleriyle belirt. Açık hafta, tatil ve 31 Aralık istisnasını kontrol et. Takvim dışındaysa tarih uydurma. Önceden atanmış sınıf ve tarih için ikinci paket açma.
- 25 Aralık’tan itibaren derslerin ilk konularından başlayan sıra korunur. İlk sırada her iki sınıfta doğal sayıları okuma ve yazma, 3’te bilimsel bilgiye ulaşma, 4’te kayaçlar ve madenler var. Her sınıfa iki ayrı ders, ders başına tek konu. Bireysel çalışmalar kapalı.
- Yerel `~/ChatGPT/OKUL PLANLI/` altında AGENTS.md, HAFIZA.md, public/plans, tarihli output içindeki Kaynaklar.txt ve güncel kitap sayfalarını ortak kasadaki `02_Okul/Ders_Takip_Kaynak_ve_Kazanim.md` ve öğretmen düzeltmeleriyle karşılaştır. Plan işlenme kanıtı değildir. Son teyitli alt beceride dur. Yeni bir uygulamaya girmen gerekmez.
- Dersi kolay, orta ve zor adımlara ayır. Her adım için kaynak sayfasını, olası yanılgıyı, çözümlü örneği ve farklı bir bağımsız görevi eşleştir. Aynı örneği veya önceki soruyu tekrar etme.

## Üretim sırası ve şablon

1. Önce tüm konuların sesli, adım adım çözümlü anlatımlarını bitir. Sonra aynı dilde soruları üret. Her iki aşamada da çocuklara hitap eden kısa cümleler, işe yarayan hareket ve yalnız o anda anlatılan parçanın vurgusu olsun. Kayıt örnektir. Ham kayıt, örnek sitenin sesi veya görseli ve kişisel bilgiler depoya girmez.
2. Canlı kodun temeli güncel origin/main. İlk örnek `src/motion/model.ts` içinde Frame ve StageProps. `lessons.json` konuları, `questions.json` sıra ile soruları taşır. Her adımda say ve gerekirse cevabı gizleyen caption kullan. clock ve focus ile ibreler, top/factor/carry/result ile dikey işlem, line içindeki yıldız çiftleriyle vurgular, art ve phase ile olaylar gösterilir. Görsel kaynaklar Boards.tsx ve Art*.tsx. Öğretmen anahtarını istemciye ekleme.
3. Yeni hafta için ayrı tarihli içerik ve ses dizini oluştur, geçmiş haftayı ezme. Haftayı başlık, tarih, sınıf, metin ve şıklarla eşleştir. IntegrationWeek.ts mevcut paket için örnektir. Mevcut olmayan paketi atamadan denemek için yerel sahte kayıt ve öğretmene özel anahtar kullan. Başka haftaya mevcut soruları bağlama. IntegrationPreview.tsx öğretmen denemesidir. Quiz.tsx gerçek gönderim ve taslak akışını korur.
4. Özgün, kişisel veri içermeyen metinleri seslendir. İlk hafta için sanal ortamda edge-tts ile `python scripts/motion-voice.py lessons`, sonra `python scripts/motion-voice.py questions`. Metinler ses hizmetine gider. Türkçe Ahmet Neural sesi, yüzde üç yavaş, +4 Hz. FFmpeg ile sözcükleri hızlandırmadan uzun sessizlikleri kısalt. Ses yenilenirse Stage.tsx içindeki sürümü de güncelle. `public/motion/<anahtar>-<sıfırdan adım>.mp3` gerçek ses dosyasıdır. Stage.tsx görüntüyü playing, geçişi ended ile yönetir. Duraklatma, tekrar, sessiz okuma ve son adımda öğrenci kararını bekleme korunur.
5. Interaction.tsx içindeki basamak seçimi, rakam kutuları, sözcükler ve iki taraflı eşleştirme örneklerini amaca göre seç. Geçerli her cevap gerçek seçenek indeksine dönmeli. Kayıtlı seçenek dışındaki sayıyı başka yanıta çevirmeden çocuğa açıkça yeniden seçtir. Tamamlanmadan doğru, yanlış veya çözüm gösterme. Deneme gerçek gönderim, yıldız ve etkinlik kaydı üretmez.

## Teslim kontrolü

- Bağımsız çözüm, çeldirici gerekçesi, yanlış yazım içeren sorularda altyazı, anlatım ve sorularda birebir cevap tekrarı. Panel TXT dosyasını parseQuestions ile kontrol et. Anahtar yalnız öğretmende kalsın.
- `node scripts/motion-test.mjs /home/Edrow/ChatGPT/odev-rotasi/output/pdf/2026-12-18/ogretmen` ilk örneği denetler. Yeni hafta için tarih ve örnekleri güncelle. homework, topics, planli-odev, onizleme ve individual-tasks testlerini, hedefli lint ve npm run build çalıştır.
- Tüm sesleri dinle, tüm sahneleri sırasıyla gör. 375 ve 1440 genişlikte gerçek tarayıcıda duraklat, devam et, tekrarla, boş bırak, değiştir, geri dön, çıkıp sürdür ve iki konuyu birlikte değerlendir. Tam doğru ve tam yanlış denemelerinde puanı, açıklamayı ve gerçek yazma olmadığını doğrula. Öğretmen denemesi aynı panel oturumunda bellekte, öğrenci cevapları mevcut cihaz taslağında kalır.
- Yetkili yazılım yayınından sonra canlı öğretmen bağlantılarını gerçek planlı paketlerle kontrol et. Yeni atama veya kayıt değişikliği ayrı, açık yetki ister. Kapsamı, kontrolleri ve kalan sınırlamaları not et.

## 18–21 Aralık 2026 kaynak izi

| Ders | Kaynak ve sınır | Basamaklar ve yanılgı |
|---|---|---|
| 3 Matematik | MEB 1. kitap s. 108, 110. 10 Aralık teyidi. 112–113 kapsam dışı. | Tam saati oku, buçukta kısa kolun arasını bul, çeyrek geçe ile kalayı ayır. Dijitalde geçen saati, kalada yaklaşan saati kullan. |
| 3 Türkçe | MEB 1. kitap s. 26, 31. 13 Aralık pekiştirme notu. | Noktadan sonraki harfi düzelt, kişi ve yer adı ile tür adını ayır, çok sözcüklü yayın adının sınırını bul. |
| 4 Matematik | Beşgen s. 78, ilk iki işlem. 10 Aralık anlatımı. 79–81 kapsam dışı. | Birlikleri hizala, eldesiz çarp, birlikleri onluğa dönüştür, eldeyi çarpımdan sonra ekle ve yüzlüğü kontrol et. |
| 4 Türkçe | Ada s. 93–94, 96. 14 Aralık ilk anlatım. | Olay ve sonucu bul, mecazdan öğüde geç, aynı öğüdü veren yeni olayı veya öykü sonunu seç. |

Yerel kaynak dizinleri `work/sources/2026-12-14-c/kitap` ve `work/sources/14kitap`. MEB PDF dosya sırası basılı sayfadan bir fazla. Beşgen için -b son ekli sayfa görsellerini kullan. İlk hafta iki planlı paketteki beşer soruluk iki bölümü korur. Öğretmen rotaları `#/ogretmen/deneme/3` ve `#/ogretmen/deneme/4`.


## Anlatım tahtası • 15 Aralık değerlendirmesi

- Konuşurken üstte yazı bandı kullanma. Kısa etiketi ve hareketli oku o sırada anlatılan nesneye veya rakama bağla. Altyazıyı isteyen alttan açar. Sessiz okumada ve ses hatasında güvenli metin kendiliğinden görünür.
- Bir basamağın tanıtımı, öğrenciye sorulan yer ve çözüm ayrı adımlardır. Yeri sorarken yönlendiren ok ve vurguyu kaldır. Çarpanı, alt satıra yazılan rakamı ve ayrıştırmayı sırasıyla `factor`, `write`, `split` ile işaretle. Onluk adedini gösteren eşitlikte birimi başlığa al.
- Dersin içinde `practice` ile kısa bir soru sor. `prompt`, `choices`, sıfırdan sayılan `correct` ve `hint` sadece puansız alıştırmaya aittir. Yanlışta açıklayıcı ipucu, doğru seçimden sonra çözümlü adım gelir. Bağımsız sorulara doğru cevap veya ipucu ekleme.
- Tam ekranı aynı adımın normal görünümüyle karşılaştır. Telefon ve masaüstünde gerçek boyutta rakamı, ok ucunu, seçimi, ilk heceyi, cümle aralarını, tekrar ve durdurmayı ayrı ayrı kontrol et.
