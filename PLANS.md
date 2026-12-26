# Arkadaşlar ve Mangala · 23 Aralık 2026

- Yaklaşık son etkinlik yalnız oturum açmış sınıf arkadaşlarına görünür. Öğretmen denemesi ve arka plan açık kalması etkinlik yazmaz.
- Her iki kişi de aynı sınıftaysa bir davet açılır. Yalnız kabul sırasında davet edenden tam iki yıldız alınır. Sohbet, ödev ve yıldız ödülü eklenmez.
- Veritabanı, arayüz ve çevrimdışı örnek aynı kuralları izler. Önce yerel kurulum, eşzamanlılık, yetki, bakiye, hamle ve öğrenci akışları sınanır. Bağımsız inceleme ve üretim derlemesinden sonra yalnız bu değişiklikler yayımlanır.
- Başlangıç 9e8e3e9. Projenin önceki yerel düzenlemeleri bu çalışmanın dışındadır.

## Doğrulama

- Yerel PostgreSQL 15 kurulum, tekrar geçiş, oturum, önizleme ve sınıf sınırı geçti. İki bağlantı ile çift kabul ve alışveriş yarışında aynı iki yıldız yalnız bir kez harcandı.
- İki kurmaca öğrenciyle davet, kabul, ek hamle, sıra, kapatıp dönme ve onaylı vazgeçme denendi. Gönderenin 8 yıldızı 6 oldu, diğer oyuncu 8'de kaldı.
- Son görülme için önceki öğretmen günlüğü kullanılmıyor. Süresi bitmiş oturumda açılan tahta temizleniyor. Ret ve süre dolumunda son açıklama görünür kalıyor.
- Mobil ve masaüstü arayüz, eski panel örnekleri, oyun mantığı, ödev ve mağaza testleri, lint ve üretim derlemesi doğrulandı. Gerçek öğrenci adına maç veya yıldız işlemi yapılmadı.

## Mangala Ligi · 26 Aralık 2026

- Güncel c515a85 sürümünden ayrı çalışma ağacı. Yeni davetleri ücretsiz yap. Önceki kesintileri koru. İstanbul haftasında ortak ödev tesliminden sonraki ilk tamamlanmış galibiyette kazanana 2 yıldız ver. Vazgeçme, süre ve tekrar istekleri ödeme üretmesin.
- İki tarafın en iyi hazine skorunu sınıf içinde göster. Çocuğun ödev ve ödül durumunu başkasına gösterme. Tek başına taş sayma ve hamle alıştırması da yapılabilsin.
- Yerel demo, izole PostgreSQL, yarış, regresyon, telefon ve masaüstü, bağımsız incelemeler ve üretim derlemesi geçince 0049 ve yazılımı doğrula. Ödev ve atamalar değişmeyecek.

### Sonuç ve doğrulama

- Ücretsiz davet, haftalık 2 yıldız, iki oyuncunun kişisel taş rekorları ve sınıf sıralaması eklendi. Yerel 3 ve 4. sınıf örneğinde karar hamlesiyle 33–15 biten oyunda kazananın 13 yıldızı 15 oldu. Sınıf sandığı 13’te kaldı. Gerçek öğrencilerle test yapılmadı.
- 375, 768 ve 1440 pikselde puansız ısınma, üç görev, hata açıklaması, yeniden deneme ve sonuç kontrol edildi. Çift sayı hesabı ve hazineye geçen toplam ayrı gösteriliyor.
- Sıfır yıldızlı davet, ilk kez katılan arkadaş, eşit sıra, kaybedenin son hamlesi, ödülsüz galibiyet açıklaması ve pazar gecesi biten maç test edildi. Planlı ödev kontrolü yalnız ilgili bölümün düğmelerine bakıyor.
- İzole PostgreSQL’de 0048’den geçiş, temiz kurulum, tekrar geçiş, rol ve oturumlar, sınıf değişimi, alışveriş, yarışan iki kabul ve son hamle denendi. Öğrenci verilerine dokunmadan yayımlanacak kapsam 0049 ve web uygulamasıdır.
