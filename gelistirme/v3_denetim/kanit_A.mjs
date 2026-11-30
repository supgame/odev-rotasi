// Akış A'nın sabit görsel kontrol örnekleri.
// Kullanım: node gelistirme/v3_denetim/kanit_A.mjs [out.json]
// Preview önceden çalışır olmalı. Olc.mjs yalnız başsız Chrome açar.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const port = process.env.PORT ?? '5213'
const out = resolve(process.argv[2] ?? '/tmp/akisA_kanit.json')
const fixtures = []
const add = (kind, scene, eq, label, evidence) => fixtures.push({ group: 'KANIT', expected: kind, scene, eq, label, evidence })
const clean = (scene, eq, label, evidence) => add('', scene, eq, label, evidence)

// Saç kesikleri, ten yamaları ve saçın dışına taşan çizgiler. Kaynak görsel adları
// bulgu notlarındaki telefon boyu temsilcileridir. Varyantlar aynı kusur ailesinin
// farklı saç/şapka/sahne birleşimleridir.
for (const [hair, hat, ref] of [
  ['hair_straight_long', 'hat_cowboy_brown', 'G1/BOZUK_kovboy_straight_long_portre.png'],
  ['hair_bob', 'hat_cowboy_cream', 'G1/BOZUK_kovboy_bob_kucakeski.png'],
  ['hair_bangs_long', 'hat_cowboy_black', 'G2G5G6G7/G2_uzun_sac_kovboy_kep_duz_kesik_basamak.jpg'],
  ['hair_headscarf', 'hat_cap_red', 'G1/BOZUK_basortusu_kep_kucakv2.png'],
  ['hair_wavy_long', 'hat_pirate', 'G2G5G6G7/G2_uzun_saclar_sapka_altinda_ozet.jpg'],
]) add('sac-kesik', 'portre', { hair, hat }, `${hair} + ${hat}`, ref)

for (const [hair, hat, ref] of [
  ['hair_bob', 'hat_cowboy_brown', 'G1/BOZUK_kovboy_bob_kucakeski.png'],
  ['hair_straight_long', 'hat_cowboy_cream', 'G1/BOZUK_kovboy_straight_long_portre.png'],
  ['hair_side_part', 'hat_crown', 'G1/BOZUK_tac_side_part_portre.png'],
  ['hair_wavy_long', 'hat_crown', 'G1/BOZUK_tac_wavy_avucv2.png'],
  ['hair_headscarf', 'hat_crown', 'G2G5G6G7/G2_basortusu_sapka_duz_kesik_acik_alin.jpg'],
]) add('ten-yama', 'portre', { hair, hat }, `${hair} + ${hat}`, ref)

for (const [hair, hat, ref] of [
  ['hair_wavy_long', 'hat_cat_black', 'G1/BOZUK_uzunsac_cizgi_wavy_cat_portre.png'],
  ['hair_wavy_long', 'hat_cap_red', 'G1/BOZUK_uzunsac_cizgi_kucakv2_wavy_cap.png'],
  ['hair_straight_long', 'hat_bear_brown', 'G2G5G6G7/G2_uzun_saclar_sapka_altinda_ozet.jpg'],
  ['hair_bob', 'hat_crown', 'G1/BOZUK_tac_wavy_avucv2.png'],
  ['hair_bangs_long', 'hat_pom_navy', 'G2G5G6G7/G2_uzun_sac_kovboy_kep_duz_kesik_basamak.jpg'],
]) add('ince-cizgi', 'portre', { hair, hat }, `${hair} + ${hat}`, ref)

// Gövde ve kol örnekleri, eski kucak / avuç çizimleri ve temas pozları.
for (const [scene, clothes, ref] of [
  ['kucak-tavsan', 'clothes_tracksuit', 'G3G4/bozuk_G3_kucak_tavsan_eski_cizim_kural.jpg'],
  ['kucak-tavsan', 'clothes_collared_sweater', 'G3G4/bozuk_G3_kucak_tavsan_eski_cizim_kural.jpg'],
  ['kucak-tavsan', 'clothes_blazer', 'G3G4/bozuk_G3_kucak_tavsan_eski_cizim_kural.jpg'],
  ['kucak-kedi', 'clothes_tshirt', 'G3G4/bozuk_G3_kucak_kedi_kopek_kapusonlu_ciplak_kol_govde_kesik.jpg'],
  ['kucak-kopek', 'clothes_dinosaur', 'G3G4/bozuk_G3_kucak_kopek_dinozor_dikey_kesik.jpg'],
]) add('govde-kesik', scene, { clothes }, `${scene} + ${clothes}`, ref)

for (const [scene, clothes, ref] of [
  ['temas-kedi', 'clothes_hoodie', 'G3G4/bozuk_G3_temas_kedi_uzun_kol_ciplak_kol_saci_kesiyor.jpg'],
  ['temas-kopek', 'clothes_tracksuit', 'G3G4/bozuk_G3_temas_kopek_yapistirma_kol_ciplak_onkol.jpg'],
  ['temas-tavsan', 'clothes_knight', 'G3G4/bozuk_G3_temas_tavsan_kural.jpg'],
  ['kucak-kedi', 'clothes_hoodie', 'G3G4/bozuk_G3_kucak_kedi_kopek_kapusonlu_ciplak_kol_govde_kesik.jpg'],
  ['kucak-kopek', 'clothes_astronaut', 'G3G4/bozuk_G3_kucak_kedi_kopek_kapusonlu_ciplak_kol_govde_kesik.jpg'],
]) add('ciplak-kol', scene, { clothes }, `${scene} + ${clothes}`, ref)

for (const [scene, clothes, ref] of [
  ['temas-kopek', 'clothes_knight', 'G3G4/bozuk_G3_temas_kopek_yapistirma_kol_ciplak_onkol.jpg'],
  ['temas-kedi', 'clothes_blazer', 'G3G4/bozuk_G3_temas_kedi_uzun_kol_ciplak_kol_saci_kesiyor.jpg'],
  ['temas-tavsan', 'clothes_dinosaur', 'G3G4/bozuk_G3_temas_tavsan_kural.jpg'],
  ['kucak-kedi', 'clothes_hoodie', 'G3G4/bozuk_G3_kucak_kedi_kopek_kapusonlu_ciplak_kol_govde_kesik.jpg'],
  ['kucak-kopek', 'clothes_astronaut', 'G3G4/bozuk_G3_kucak_kedi_kopek_kapusonlu_ciplak_kol_govde_kesik.jpg'],
]) add('kopuk-manset', scene, { clothes }, `${scene} + ${clothes}`, ref)

for (const [scene, held, ref] of [
  ['kucak-tavsan', 'held_toycar', 'G3G4/bozuk_G4_kucak_tavsan_hayalet_el_havada_esya.jpg'],
  ['kucak-kedi', 'held_toycar', 'G3G4/bozuk_G4_kucak_kedi_kopek_hayalet_el.jpg'],
  ['kucak-kopek', 'held_book', 'G3G4/bozuk_G4_kucak_kedi_kopek_hayalet_el.jpg'],
  ['kucak-civciv', 'held_flower', 'G3G4/bozuk_G4_kucak_civciv_hayalet_el_kite_ipi_kesik.jpg'],
  ['kucak-tavsan', 'held_football', 'G3G4/bozuk_G4_kucak_tavsan_hayalet_el_havada_esya.jpg'],
]) add('havada-esya', scene, { held }, `${scene} + ${held}`, ref)

for (const [scene, held, ref] of [
  ['kucak-tavsan', 'held_toycar', 'G3G4/bozuk_G4_kucak_tavsan_hayalet_el_havada_esya.jpg'],
  ['kucak-kedi', 'held_football', 'G3G4/bozuk_G4_kucak_kedi_kopek_hayalet_el.jpg'],
  ['kucak-kopek', 'held_flower', 'G3G4/bozuk_G4_kucak_kedi_kopek_hayalet_el.jpg'],
  ['kucak-civciv', 'held_book', 'G3G4/bozuk_G4_kucak_civciv_hayalet_el_kite_ipi_kesik.jpg'],
  ['kucak-tavsan', 'held_flower', 'G3G4/bozuk_G4_kucak_tavsan_hayalet_el_havada_esya.jpg'],
]) add('hayalet-el', scene, { held }, `${scene} + ${held}`, ref)

for (const [scene, hair, ref] of [
  ['temas-kedi', 'hair_wavy_long', 'G3G4/bozuk_G3_temas_kedi_uzun_kol_ciplak_kol_saci_kesiyor.jpg'],
  ['temas-kopek', 'hair_straight_long', 'G3G4/bozuk_G3_temas_kopek_yapistirma_kol_ciplak_onkol.jpg'],
  ['temas-tavsan', 'hair_braids', 'G3G4/bozuk_G3_temas_tavsan_kural.jpg'],
  ['temas-kedi', 'hair_headscarf', 'G3G4/bozuk_G3_temas_kedi_uzun_kol_ciplak_kol_saci_kesiyor.jpg'],
  ['temas-kopek', 'hair_wavy_long', 'G3G4/bozuk_G3_temas_kopek_yapistirma_kol_ciplak_onkol.jpg'],
]) add('hayvan-katman', scene, { hair }, `${scene} + ${hair}`, ref)

// Kucak dışı tahta araba kolunun panelden çıkması ve kucağa alınan uçurtmanın
// ipinin havada kesilmesi ayrı kanıt sınıflarıdır.
for (const [scene, clothes, ref] of [
  ['yan-normal', 'clothes_tshirt', 'G3G4/bozuk_G4_toycar_kol_cerceve_disi_ve_kite_yama_yan.jpg'],
  ['yan-uzun', 'clothes_winter_coat', 'G3G4/bozuk_G4_toycar_kol_cerceve_disi_ve_kite_yama_yan.jpg'],
  ['yan-iri', 'clothes_dinosaur', 'G3G4/bozuk_G4_temas_kopek_toycar_kol_cerceve_disi_cizgi_kopek.jpg'],
  ['temas-kopek', 'clothes_striped_tee', 'G3G4/bozuk_G4_temas_kopek_toycar_kol_cerceve_disi_cizgi_kopek.jpg'],
  ['avuc-civciv', 'clothes_astronaut', 'G3G4/bozuk_G4_toycar_kol_cerceve_disi_ve_kite_yama_yan.jpg'],
]) add('cerceve-disi', scene, { held: 'held_toycar', clothes }, `${scene} + tahta araba`, ref)

for (const [scene, clothes, ref] of [
  ['kucak-tavsan', 'clothes_tshirt', 'G3G4/bozuk_G4_kucak_civciv_hayalet_el_kite_ipi_kesik.jpg'],
  ['kucak-kedi', 'clothes_hoodie', 'G3G4/bozuk_G4_kucak_tavsan_hayalet_el_havada_esya.jpg'],
  ['kucak-kopek', 'clothes_overalls', 'G3G4/bozuk_G4_kucak_kedi_kopek_hayalet_el.jpg'],
  ['kucak-civciv', 'clothes_tshirt', 'G3G4/bozuk_G4_kucak_civciv_hayalet_el_kite_ipi_kesik.jpg'],
  ['kucak-tavsan', 'clothes_knight', 'G3G4/bozuk_G4_kucak_civciv_hayalet_el_kite_ipi_kesik.jpg'],
]) add('havada-esya', scene, { held: 'held_kite', clothes }, `${scene} + uçurtma ipi`, ref)

// G7 göz maskesi örnekleri; maskKey, checkMask'in katalog anahtarıdır.
for (const key of ['eshape_expression', 'eshape_almond', 'eshape_gentle', 'eshape_sparkle', 'eshape_upturned']) {
  add('maske-goz', 'portre', {}, key, 'G2G5G6G7/G7_goz_rengi_alt_kapak_ve_beyaza_tasma.jpg')
  fixtures.at(-1).group = 'G7'
  fixtures.at(-1).maskKey = key
}

// Temiz ekranlardan kontrol birleşimleri. Bunlar yanlış alarm paydasını oluşturur.
for (const [scene, eq, ref] of [
  ['portre', { hair: 'hair_short', hat: 'hat_pom_navy' }, 'G1/TEMIZ_short_pom_portre.png'],
  ['avuc-civciv', { hair: 'hair_braids', hat: 'hat_earflap_blue', clothes: 'clothes_tshirt' }, 'G1/TEMIZ_braids_earflap_avucv2.png'],
  ['yan-normal', { hair: 'hair_braids', clothes: 'clothes_winter_coat' }, 'G3G4/temiz_G3_yan_normal_orgu.jpg'],
  ['yan-iri', { hair: 'hair_curly', clothes: 'clothes_winter_coat' }, 'G3G4/temiz_G3_yan_iri_mont_14sac_1.jpg'],
  ['kucak-tavsan', { hair: 'hair_straight_long', clothes: 'clothes_hoodie' }, 'G3G4/temiz_G3_kucak_tavsan_v2_uzun_saclar.jpg'],
  ['yan-normal', { held: 'held_football', clothes: 'clothes_tshirt' }, 'G3G4/temiz_G4_yan_normal_top_kitap.jpg'],
  ['portre', { hair: 'hair_headscarf', glasses: 'glasses_square_navy' }, 'G2G5G6G7/temiz_G2_basortusu_gozlukler.jpg'],
  ['portre', { hair: 'hair_braids', ears: 'ears_big', hat: 'hat_earflap_blue' }, 'G2G5G6G7/temiz_G5_kepce_kulak_kulaklikli_bere.jpg'],
]) clean(scene, eq, `${scene} clean`, ref)

const testFixtures = fixtures.map(({ group, maskKey, label, scene, eq }) => ({ group, maskKey, label, scene, eq }))
const resultFile = join(mkdtempSync(join(tmpdir(), 'akisA-kanit-')), 'results.json')
const expression = `window.__denetim.probe(${JSON.stringify(testFixtures)})`
const cfg = {
  url: `http://localhost:${port}/#/denetim?g=G0&batch=1`, w: 1200, h: 900, flags: [],
  steps: [{ until: '!!window.__denetim?.probe', timeout: 120000 }, { js: expression, save: resultFile }],
}
const cmd = spawnSync('node', [join(root, 'gelistirme/v3_denetim/olc.mjs'), JSON.stringify(cfg)], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
if (cmd.status !== 0) throw new Error(`olc.mjs başarısız (${cmd.status}): ${cmd.stderr || cmd.stdout}`)
const results = JSON.parse(readFileSync(resultFile, 'utf8'))
const rows = fixtures.map((fixture, i) => {
  const result = results[i]
  const kinds = result?.findings?.map((finding) => finding.kind) ?? []
  return { ...fixture, findings: kinds, metrics: result?.m, caught: fixture.expected ? kinds.includes(fixture.expected) : kinds.length > 0 }
})
const summary = {}
for (const row of rows) {
  const key = row.expected || 'temiz'
  summary[key] ??= { total: 0, caught: 0, misses: [] }
  summary[key].total++
  if (row.caught) summary[key].caught++
  else summary[key].misses.push(row.label)
}
const falseAlerts = rows.filter((row) => !row.expected && row.caught).length
const cleanTotal = rows.filter((row) => !row.expected).length
const report = { port, count: rows.length, summary, falseAlerts: `${falseAlerts}/${cleanTotal}`, rows }
writeFileSync(out, JSON.stringify(report, null, 2))
console.log(JSON.stringify({ out, count: rows.length, summary, falseAlerts: report.falseAlerts }, null, 2))
