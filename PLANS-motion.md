# 18–21 Aralık 2026 • Sesli haftalık tekrar

Hedef iki mevcut sınıf paketinde dört sesli anlatım, toplam yirmi etkileşimli soru ve öğretmen denemesi. Yazılım yayını ile öğrenciye atama ayrı tutuldu. Başlangıç fc2817f.

- Kayıt 191,97 saniye. Maskeli kopyanın sesinin tamamı ve dört bölümün sahneleri incelendi. Ham kayıt ve dış görseller kullanılmadı.
- Yerel plan, kaynak ve öğretmen teyidi karşılaştırıldı. Ayrıntı ve tekrar edilebilir iş akışı [sesli hafta](docs/sesli-hafta.md).
- Anlatımlar 45, soru yönlendirmeleri 58 klip. Bağımsız kontrolde ders örneği ile aynı saati kullanan soru bulundu. Ders 11.00–11.45 dizisine taşındı. Büyük harf cevaplarını belli eden altyazılar ayrıldı.
- Öğretmen denemesi gerçek panelin salt okunur kaydını kullanır. 375 ve 1440 piksel genişliklerinde yerel test verisiyle oynatma, duraklatma, tekrar, cevap bekleme, sözcük ve basamak seçimi, rakam kutuları, bağlama, çıkıp sürdürme, iki konuyu değerlendirme denendi. Her sınıfta tam doğru ve tam yanlış denemeleri 10/10 ve 0/10 verdi.
- Bağımsız içerik incelemesi, 103 klibin ses ve görüntü adımları, FFmpeg çözme, 4 içerik ve eşleme testi, 42 ilgili regresyon testi. Öğrenci hesabı ve gerçek teslim yok.

## İkinci değerlendirme • 15 Aralık akşamı

Hedef, mevcut 18–21 Aralık derslerinde canlı ve büyük bir anlatım tahtası. Örnek ses ve resimler kayıttan alınmayacak. Soru metinleri, puanlama ve atamalar korunacak.

- [x] İki kaydın ses ve görüntüsü incelendi. Son kaydın 00.08–00.20 arası rakama yönelen oklar ve yeni anlatıcı, 00.22–00.46 arası geniş sahne ve etkileşim, 00.47 sonrası üst yazının kaldırılması istendi.
- [x] Dört anlatıma kısa uygulamalar, alt alta çarpmaya zamanlı oklar, sesli oynatımda isteğe bağlı altyazı ve tam ekran.
- [x] Anlatımlardan sonra soru sesleri. Her klibin duyulması, her sahnenin görüntülenmesi, bağımsız içerik ve görsel kontrol.
- [x] 375 ve 1440 pikselde iki sınıfın öğretmen denemeleri, regresyon ve derleme. Canlı doğrulama yalnız yazılım için.

### İkinci sürümün kontrolleri

- Dört derste 11 puansız alıştırma, 59 anlatım ve 58 soru adımı. Yeni Türkçe anlatıcıyla 117 klip dinlendi, FFmpeg ile çözüldü. Cümle başındaki yutulan heceler yeniden kaydedildi.
- Görsel inceleme sonrası yazı ve oklar düzeltildi. 13 × 2 yerleştirme sorusunda işlem yalnız kartta. 32 × 3 sorusunda iki ayrı adaydan sonra boş seçim var. Saksı alıştırmasının sözlü cevabı çıkarıldı, onluk eşitliklerinde birim başlığa alındı.
- Gerçek panel metinlerini kullanan yerel denemede 375 × 812 ve 1440 × 900 boyutlarında, her sınıf ve boyut için 10/10 ve 0/10. Oynat, duraklat, sürdür, baştan dinle, tam ekran, altyazı, sessiz ilerleme, ipucu, sil, geri, çıkıp sürdür ve iki konuyu değerlendir akışları sınandı. Gerçek öğrenciye gönderim yok.
- 6 içerik testi ve 36 regresyon testi geçti. Hedefli oxlint ve üretim derlemesi geçti. Vite ana paketin 500 kB eşiğini aştığını bildirdi. Ekran kanıtları yalnız yerelde .check/rev/ss altında tutuluyor.
