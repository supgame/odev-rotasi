# Aslan · 23 Aralık 2026

İki ayrı ImageGen çizimi ve yeniden üretim betiği [kaynak klasöründe](../aralik15-sabah/aslan/). Kart ve yan görünüm aynı çizimi, kucak ve Elimde aynı gövdeyi kullanır. Kükremede yalnız ağız değişir.

| Denetim | Kapsam | Kanıt |
| --- | ---: | --- |
| Yanımda | 37 kıyafet × 23 saç × 61 şapka seçimi = 51.911 | yanimda.jpg ve forma.jpg |
| Gol | 4 poz × 37 kıyafet × 23 saç × 61 şapka seçimi = 207.644 | goal-*.jpg |
| Kucak | 28 × 23 × 61 = 39.284 | kucak.jpg ve on/ |
| Elimde | 28 × 10 eşya × 23 × 61 = 392.840 | esya/e0–e9.jpg ve on/ |
| Baş ve aslan çevresi | 9 sahne × 1.403 baş | bas/g0–g8.json ve aynı adlı paftalar |
| Tepki | Dinlenme ve kükreme | kart.jpg, dokunma.jpg, tepki.jpg |

Toplam 691.679 sahne kaydı. Şapkasız seçim dahil. Forma kucak ve eşyayı devre dışı bırakır. Renkler şekli değiştirmez. Tarayıcı paftası için pafta.jsx.txt dosyasını proje kökünde geçici bak.jsx adıyla kullanıp test kimlikli bir div ve /bak.jsx modülüyle Vite üzerinden açın. Sorgular a, h, y, j, e0–e9, gicardi, gyildiz, gyamal ve gtrossard.

`node scripts/aslan-pafta.mjs` sahne katmanlarını tarar. Bağımsız görsel inceleme farklı çizimlere göre ayrıldı. Baş denetiminde aslan bölgesinin RGBA verisi aynıysa aynı hücre kullanıldı. JSON kayıtları saç, şapka ve SHA-256 değerini içerir. İlk görülme sırasıyla kucak, yan, elde, uçurtma forma ve dört gol sahnesinde 307, 23, 13, 3, 9, 13, 12, 13 ve 13 farklı hücre oluştu. Eşyalar bu baş karşılaştırmasından ayrı olarak 280 tarayıcı hücresinin tamamında incelendi. Ön planda aslan ve önündeki el katmanları aynı olan birleşimler tek çizimde toplandı. 1.120 kucak ve iki Elimde yerleşimi incelendi. Her sahne için ayrı tam ekran görüntüsü alınmadı.

Aslanın yüzünü kapatan, onu kesen veya eldeki nesneyle birleştiren bir sorun görülmedi. Uzun bukleli saçın ucu bazı açılarda yeleye değiyor. Ön plandaki patiler, yüz ve kuyruk okunuyor. Yuvarlak kart köşesinde kuyruğu korumak için yatay konum sabit kaldı. Uçurtma ipinin önkol arkasında kalması bu değişikliğin kapsamı dışında.

Üretim derlemesi, ilgili lint ve 301 test geçti. İki panel testi tarihli dosya dizini verilerek ayrıca çalıştırıldı.
