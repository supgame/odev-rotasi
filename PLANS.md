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
