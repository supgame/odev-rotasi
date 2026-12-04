# Kıyafet partisi 2

Hedef, brief’teki 12 kıyafetin seçilebilir dükkân kartı ve bütün poz katmanlarıyla eklenmesi. Bir pozu görsel kontrolden geçemeyen kıyafet yayımlanmayacak.

- [x] Mevcut katmanları, manifestleri ve tüketen kodu belirle. SHA-256 ve lint başlangıç durumunu al.
- [x] 12 ham ImageGen PNG’si üret. Ayakta gövde, boya/ten maskeleri ve kartları paketle.
- [x] Mevcut kucak, temas, uzanma ve Elimde betikleriyle yalnız yeni girdileri türet.
- [x] Kontakt kâğıdını üret ve her kıyafeti iki ten tonunda incele. Gerekli düzeltmeleri yap.
- [x] Katalog, öneriler ve migration’ı eşleştir. Eski girdileri ve dosyaları, build ve lint sonuçlarını doğrula.
- [x] İstemleri ve yeniden üretim sırasını NOTLAR’a ekle. Tamamlanma işaretini oluştur.

Sonuç: 11 kıyafet kabul edildi. Basketbol forması kucak ve Elimde kol dikişi nedeniyle katalog dışında bırakıldı. 12. çizimin kontrol örnekleri kontakt kâğıdında yer alıyor.

# Erkeksi yüz

Hedef, brief’teki 13 ücretsiz seçeneğin dükkânda ve ortak yüz katmanlarında çalışması. Kabul için 234 adet 128 px kombinasyon, göz kırpma ve iki yana bakış, poz kontrolleri, SHA-256 karşılaştırması, build ve lint doğrulanır.

- [x] Yüz ve dükkân sözleşmesini belirle. Grafik özetlerini ve lint başlangıç durumunu al.
- [x] On özgün çizimi yerleşik ImageGen ile üret ve hizala. Diğer üç gözü mevcut çizimden kirpikleri kırparak türet.
- [x] Katalog, erkek havuzları, migration ve poz katmanlarındaki seçimleri doğrula.
- [x] Önizlemeyi üret ve incele. Build, lint ve mevcut grafik özetlerini karşılaştır.
- [x] NOTLAR’a üretim adımlarını ve sonuçları kaydet, bitiş işaretini oluştur.

234 önizleme ve 18 hareket karesi görsel olarak incelendi. Uygulamanın katman seçimi 52.650 kombinasyonda doğrulandı. Build ve lint başarılı. Yüz değişikliğinin lint uyarı sayısı başlangıçla aynı. Çalışma ağacındaki eşzamanlı ürün kartı düzenlemesi `useProductFit` içinde bir ek uyarı üretiyor.

# Erkeksi hayvanlar

Hedef, aslan, at ve T‑Rex'i güncelleyip dükkân, Yanımda, birincil etkileşim ve Elimde görsellerini aynı ana çizimlere bağlamak.

- [x] Mevcut sahne bağlantılarını ve grafiklerin SHA‑256 başlangıç değerlerini al.
- [x] Ana çizimleri yerleşik ImageGen ile üret ve eski kaynakları arşivle.
- [x] Kartları ve tepki karelerini paketle, 160 pikselde tüm istenen kombinasyonları incele.
- [x] SHA‑256, build ve lint kontrollerini yap. NOTLAR'ı ve bitiş işaretini tamamla.
