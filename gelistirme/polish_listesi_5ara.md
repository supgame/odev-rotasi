# Polish listesi (5 Ara 2026)

Kaynak: demo (localhost:5198), 13 aktif hayvan × duruş ve 5 eşya × hayvan ızgarası, 55 şapka, dükkân sekmeleri. Ana oturum (Opus) gözle baktı; çizim yapılmadı.

## Büyük olanlar (çocuğun hemen gördüğü)

1. ✅ **[5 Ara yapıldı]** Yanımda artık dokunma sahnesine bağlı (at/fil/unicorn/T-Rex/Kuromi uzanma; tavşan/kedi/köpek/civciv zaten temas). Aslan/panda/kapibara/papağanda yan dokunma çizimi yok: Yanımda yalnız elde eşya varken çıkıyor, yoksa kucak/omuz. Eski not: **Yanımda duruşu ölü.** Seçince hayvan yanda tek başına oturuyor, çocuk dokunmuyor bile. Aslan, papağan, fil, panda, at, unicorn, T-Rex, Kuromi böyle. Kötü olan: hiç poz seçmeyen çocukta at/unicorn/T-Rex/Kuromi/fil için "uzanıp dokunma" sahnesi çıkıyor (daha iyi), ama "Yanımda"ya bilerek basınca daha kötüsüne düşüyor. (Avatar.tsx `poseOf`: encounter 'reach' yalnız poz boşken.)
2. **Aslanın duruşu.** Yanımda: küçücük, kenarda heykel gibi oturuyor. Kucağımda: göğse yapıştırılmış gibi, eller altında ama tutmuyor; aslan kucaktaki öteki hayvanlardan (kedi, panda) belirgin büyük ve öne taşıyor.
3. **Hayvan boyları tutarsız.** Fil yanımda kediden küçük, T-Rex kediyle aynı boy; at minicik. Dükkân kartındaki boy ile sahnedeki boy farklı.
4. **Uçurtma duruşu.** Çocuk dimdik, kameraya bakıyor, göğsünde makara tutuyor; uçurtma köşede küçük, çerçeve kemerinde/dairede kesiliyor, ip kenardan dışarı çıkıyor. Ne yukarı bakıyor ne kol kalkık; "uçurtma uçuruyor" hissi yok.
5. **Araba.** Adı "Tahta araba" ama çizim kırmızı plastik/modern araba. Göğüs önünde kutu gibi duruyor, "avucunda sür" hareketi yok. Ya ad değişmeli ya tahta araba çizilmeli + sürme pozu.
6. **Elimde eşya tutunca kıyafet değişiyor.** Kapüşonlu giyen çocuk eşya tutunca kapüşon gidiyor, omuzlarda koyu zırh gibi kesik pedler çıkıyor (held/hoodie-body.webp). Normal pozla aynı kıyafet gibi durmuyor.
7. **Bonus kafa (Başımda, 10 yıldız).** Katalogda hâlâ ücretli poz olarak duruyor ama hiçbir hayvan için çizilmiyor; seçilse yan poza düşüyor. Ya düzgün çizilip açılmalı ya katalogdan/SQL'den kaldırılmalı. (Kastettiğin başka bir şeyse söyle.)
8. **Papağan uçuyor.** Yanımda'da havada asılı, altında gölge var ama hiçbir şeye konmamış.
9. **Kenar kesilmesi.** Yanımda'da tavşan, civciv, kedi sağ kenarda kemer çerçeveye kesiliyor; at/unicorn kuyruğu çerçeveden taşıyor.

## Orta

10. **Yüz şekilleri neredeyse aynı.** Oval/Tombul/Uzun/Köşeli/Sivri/Geniş kartları yan yana bakınca fark seçilmiyor; ya farkı büyüt ya kartta yakın plan göster.
11. **Poz kartları.** Arkadaşım › Poz'da önizleme kartın içinde minicik; boş bej alan çok.
12. **Küçük şapkalar.** Parti külahı kafada nokta gibi, çiçek taç kıvırcık sarı saçta kayboluyor, fiyonklu bant da öyle.
13. **Ana sayfa ayna.** Saç kemer çerçevenin üstünden taşıyor (bilerek olabilir ama dükkân aynasında da aynısı var, tutarlı bir "dışarı taşma" kuralı yok).

## Önerilen sıra

1-2-8 (Yanımda'yı hep dokunma/etkileşim sahnesine bağla) → 4-5 (uçurtma ve araba pozu, Sol ile az çizim) → 6 (eşya tutarken kapüşon) → 7 karar → 3 boy tablosu → geri kalan cila.

## 5 Ara ikinci tur (bc342de, canlıda)

- ✅ 2 Aslan: yandaki heykel hali gitti (Yanımda kuralı); kucak çizimi kedi/panda ile aynı hizada ölçüldü, dokunulmadı.
- ✅ 3 Boylar: yüzen küçük fil/at gitti; kalan fark: at yavru tay gibi biraz küçük, bilerek bırakıldı.
- ✅ 4 Uçurtma (Codex Sol): büyüdü, çerçeve içinde, ip makaraya kavisli, bakış yukarı.
- ✅ 5 Araba (Codex Sol): gerçekten ahşap çizildi, ad "Tahta araba" kaldı.
- ✅ 6 Kapüşon (Codex Sol): eşya tutarken zırh pedi gitti.
- ✅ 7/13 "Bonus kafa" = kafa/saç çerçeveden taşması: sahne panel içinde %90'a küçülüp panel biçiminde kırpılıyor (index.css .av-frame/.av-scene). Başımda pozu zaten hiçbir yerde gösterilmiyor.
- ✅ 8-9 Papağan havada / kenar kesilmesi: Yanımda kuralıyla gitti.
- ✅ 10-11 Yüz şekli/kulak kartı yakın plan + kısa saçla; poz ve Elimde kartları büyüdü.
- ⏸ 12 Küçük şapkalar (parti külahı, çiçek taç) kafada küçük: çizim gerektirir, açık.

## 5 Ara üçüncü tur
- ✅ 12 Küçük şapkalar: parti külahı 1.7×, çiçek taç ve fiyonklu bant 1.12× (manifest fit.place); kucakta çerçeve içinde.
- ✅ Dükkân "Büyüt" penceresi sayfayı en başa kaydırıyordu (dialog sabit değildi): ortada sabit + karartma.
- ✅ Damalı arka plan şeffaf görsel gibi duruyordu: yeşil piknik deseni.
- ✅ Takılı eşyada gereksiz "Dene" gizlendi (başka deneme varken görünür).
- ✅ Saç kartı önizlemesi 84 → 116 px.
