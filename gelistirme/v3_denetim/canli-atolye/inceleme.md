# Görsel birleşimlerin bağımsız denetimi

Kör tanıma turu ayrı yapıldı. Bu tur, çocukların 2D avatarında kendi kendine hareket eden şapka ve giysilerin gerçek yakın planlarını inceler. Görsellerde öğrenci verisi yoktur.

- Çalışma ağacının kökünden `.check/kesit/son/pafta-000001.webp` biçiminde altı haneli dosyaları verilen aralıkta, her iki uç dahil aç. Her çağrıda tek görseli tam boy `tools.view_image` ile oku. Sonraki çağrıya geçerken önceki görsele ilişkin kısa, somut bir gözlem kaydet. Tüm hücreleri gör. Örnekleme yapma.
- Şapka ve saç, parıltı ve aksesuar, kumaş ve yaka, el ve kol, hayvan ve eşya birleşimlerinde yapay kesik, taşma, kopma veya ters katman ara. Her hücre motifin etrafındaki gerçek piksellerden oluşur. Kadrajın kenarında görüntünün doğal bitişi olağandır. En alttaki hücrenin numarası en büyük numara olmayabilir.
- Şüpheli hücreyi kesin numarasıyla bildir. Ana ajan gerekirse tam kareyi ve hareket uygulanmamış ürünü hazırlar. Eksik görüntü veya belirsiz katmanı onaylama. Kod, veri, internet, tarayıcı, dosya yazımı ve alt devir yok.
- Sonucu 80 sözcükle sınırla. Pafta aralığını, en küçük ve en büyük hücre numarasını, bir somut görsel gözlemi ve GEÇER, GEÇMEZ veya EKSİK kararını yaz. Bulguda hücre, yer, önem ve etkiyi belirt.
