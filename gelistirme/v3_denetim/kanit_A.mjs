// Akış A'nın sabit görsel kontrol örnekleri.
// Kullanım: node gelistirme/v3_denetim/kanit_A.mjs [out.json]
// Preview önceden çalışır olmalı. Olc.mjs yalnız başsız Chrome açar.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
  ['hair_bob', 'hat_cowboy_cream', 'G2G5G6G7/G2_uzun_sac_kovboy_kep_duz_kesik_basamak.jpg'],
  ['hair_bangs_long', 'hat_cowboy_black', 'G2G5G6G7/G2_uzun_sac_kovboy_kep_duz_kesik_basamak.jpg'],
  ['hair_headscarf', 'hat_cap_red', 'G2G5G6G7/G2_basortusu_sapka_duz_kesik_acik_alin.jpg'],
  ['hair_wavy_long', 'hat_cowboy_brown', 'G2G5G6G7/G2_uzun_saclar_sapka_altinda_ozet.jpg'],
]) {
  add('sac-kesik', 'portre', { hair, hat }, `${hair} + ${hat}`, ref)
  fixtures.at(-1).edge = 'x'
}

for (const [scene, hair, hat, clothes, ref] of [
  ['portre', 'hair_side_part', 'hat_crown', 'clothes_tshirt', 'G1/BOZUK_tac_side_part_portre.png'],
  ['kucak-tavsan', 'hair_bob', 'hat_cowboy_brown', 'clothes_blazer', 'G1/BOZUK_kovboy_bob_kucakeski.png'],
  ['kucak-tavsan', 'hair_braids', 'hat_cowboy_brown', 'clothes_blazer', 'G1/BOZUK_kovboy_bob_kucakeski.png'],
  ['kucak-tavsan', 'hair_wavy_long', 'hat_cap_red', 'clothes_hoodie', 'G1/BOZUK_uzunsac_cizgi_kucakv2_wavy_cap.png'],
  ['portre', 'hair_wavy_long', 'hat_pilot', 'clothes_tshirt', 'G2G5G6G7/G2_uzun_saclar_sapka_altinda_ozet.jpg'],
]) {
  add('sac-kesik', scene, { hair, hat, clothes }, `${scene} + ${hair} + ${hat}`, ref)
  fixtures.at(-1).edge = 'y'
}

for (const [hair, hat, ref] of [
  ['hair_bob', 'hat_cowboy_brown', 'G2G5G6G7/G2_uzun_sac_kovboy_kep_duz_kesik_basamak.jpg'],
  ['hair_straight_long', 'hat_cowboy_cream', 'G1/BOZUK_kovboy_straight_long_portre.png'],
  ['hair_headscarf', 'hat_cap_red', 'G2G5G6G7/G2_basortusu_sapka_duz_kesik_acik_alin.jpg'],
  ['hair_headscarf', 'hat_pirate', 'G2G5G6G7/G2_basortusu_sapka_duz_kesik_acik_alin.jpg'],
  ['hair_headscarf', 'hat_wizard_purple', 'G2G5G6G7/G5_basortusu_genis_yuz_sapkalar.jpg'],
]) add('ten-yama', 'portre', { hair, hat }, `${hair} + ${hat}`, ref)

for (const [scene, hair, ref] of [
  ['portre', 'hair_side_part', 'G1/BOZUK_tac_side_part_portre.png'],
  ['avuc-civciv', 'hair_wavy_long', 'G1/BOZUK_tac_wavy_avucv2.png'],
  ['portre', 'hair_headscarf', 'G2G5G6G7/G2_basortusu_sapka_duz_kesik_acik_alin.jpg'],
  ['portre', 'hair_afro', 'G2G5G6G7/G2_afro_korsan_kep_dikis_tac.jpg'],
  ['portre', 'hair_braids', 'G2G5G6G7/G2_tac_kel_kafa_duz_kesik_sac.jpg'],
]) add('kel-kafa', scene, { hair, hat: 'hat_crown' }, `${scene} + ${hair}`, ref)

for (const [scene, hat, clothes, ref] of [
  ['portre', 'hat_cat_black', 'clothes_tshirt', 'G1/BOZUK_uzunsac_cizgi_wavy_cat_portre.png'],
  ['kucak-tavsan', 'hat_cap_red', 'clothes_hoodie', 'G1/BOZUK_uzunsac_cizgi_kucakv2_wavy_cap.png'],
  ['avuc-civciv', 'hat_crown', 'clothes_tshirt', 'G1/BOZUK_tac_wavy_avucv2.png'],
  ['portre', 'hat_bear_brown', 'clothes_tshirt', 'G2G5G6G7/G2_uzun_saclar_sapka_altinda_ozet.jpg'],
  ['portre', 'hat_pom_navy', 'clothes_tshirt', 'G1/BOZUK_uzunsac_cizgi_wavy_cat_portre.png'],
]) add('ince-cizgi', scene, { hair: 'hair_wavy_long', hat, clothes }, `${scene} + ${hat}`, ref)

for (const [scene, hat, clothes, ref] of [
  ['portre', '', 'clothes_tshirt', 'G2G5G6G7/G2G5_afro_arka_sac_duz_kesik_alt_kenar.jpg'],
  ['portre', 'hat_bear_brown', 'clothes_tshirt', 'G1/BOZUK_afro_bear_portre.png'],
  ['kucak-tavsan', 'hat_pom_red', 'clothes_hoodie', 'G1/BOZUK_afro_pom_kucakv2.png'],
  ['yan-normal', '', 'clothes_knight', 'G3G4/bozuk_G3_afro_sol_dikey_kesik_yan.jpg'],
  ['kucak-tavsan', '', 'clothes_blazer', 'G3G4/bozuk_G3_kucak_tavsan_eski_afro_kesik.jpg'],
]) add('sac-blok', scene, { hair: 'hair_afro', hat, clothes }, `${scene} + ${hat || clothes}`, ref)

for (const [hat, ref] of [
  ['hat_cap_red', 'G2G5G6G7/G2_afro_korsan_kep_dikis_tac.jpg'],
  ['hat_bucket_turquoise', 'G2G5G6G7/G2_afro_siperlik_dikis_ve_duz_alt_kenar.jpg'],
  ['hat_cowboy_brown', 'G2G5G6G7/G2_afro_siperlik_dikis_ve_duz_alt_kenar.jpg'],
  ['hat_pirate', 'G2G5G6G7/G2_afro_korsan_kep_dikis_tac.jpg'],
  ['hat_wizard_purple', 'G2G5G6G7/G2_afro_siperlik_dikis_ve_duz_alt_kenar.jpg'],
]) add('sac-dikis', 'portre', { hair: 'hair_afro', hat }, hat, ref)

for (const [scene, hat] of [
  ['portre', 'hat_wizard_purple'],
  ['portre', 'hat_bucket_turquoise'],
  ['portre', 'hat_bucket_pink'],
  ['avuc-civciv', 'hat_wizard_purple'],
  ['kucak-tavsan', 'hat_wizard_purple'],
]) {
  add('sac-kanat', scene, { hair: 'hair_spiky', hat }, `${scene} + ${hat}`, 'G1/SUPHE_spiky_buyucu_portre.png')
}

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
  ['temas-kedi', 'clothes_hoodie', 'G3G4/bozuk_G3_temas_kedi_uzun_kol_ciplak_kol_saci_kesiyor.jpg'],
  ['temas-kopek', 'clothes_tracksuit', 'G3G4/bozuk_G3_temas_kopek_yapistirma_kol_ciplak_onkol.jpg'],
]) add('kopuk-manset', scene, { clothes }, `${scene} + ${clothes}`, ref)

for (const clothes of ['clothes_tshirt', 'clothes_hoodie', 'clothes_knight', 'clothes_astronaut', 'clothes_striped_tee']) {
  add('kopuk-manset', 'portre', { held: 'held_kite', clothes }, `uçurtma + ${clothes}`, 'G3G4/bozuk_G4_kite_yama_kol_portre.jpg')
}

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
add('hayvan-katman', 'kucak-civciv', {}, 'civciv çeneyi örtüyor', 'G3G4/bozuk_G3_kucak_civciv_kisa_kol_uzun_giyside.jpg')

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
  ['kucak-tavsan', 'clothes_tshirt', 'G3G4/bozuk_G4_kucak_tavsan_hayalet_el_havada_esya.jpg'],
  ['kucak-kedi', 'clothes_hoodie', 'G3G4/bozuk_G4_kucak_tavsan_hayalet_el_havada_esya.jpg'],
  ['kucak-kopek', 'clothes_overalls', 'G3G4/bozuk_G4_kucak_kedi_kopek_hayalet_el.jpg'],
  ['kucak-civciv', 'clothes_tshirt', 'G3G4/bozuk_G4_kucak_civciv_hayalet_el_kite_ipi_kesik.jpg'],
  ['kucak-tavsan', 'clothes_knight', 'G3G4/bozuk_G4_kucak_civciv_hayalet_el_kite_ipi_kesik.jpg'],
]) {
  add('havada-esya', scene, { held: 'held_kite', clothes }, `${scene} + uçurtma`, ref)
  add('esya-ip-kesik', scene, { held: 'held_kite', clothes }, `${scene} + uçurtma ipi`, ref)
}

// G7 göz maskesi örnekleri; maskKey, checkMask'in katalog anahtarıdır.
for (const key of ['eshape_expression', 'eshape_almond', 'eshape_gentle', 'eshape_sparkle', 'eshape_upturned']) {
  add('maske-goz', 'portre', {}, key, 'G2G5G6G7/G7_goz_rengi_alt_kapak_ve_beyaza_tasma.jpg')
  fixtures.at(-1).group = 'G7'
  fixtures.at(-1).maskKey = key
}

// Temiz ekranlardan kontrol birleşimleri. Bunlar yanlış alarm paydasını oluşturur.
for (const [scene, eq, ref] of [
  ['portre', { hair: 'hair_short', hat: 'hat_pom_red' }, 'G1/TEMIZ_short_pom_portre.png'],
  ['avuc-civciv', { hair: 'hair_braids', hat: 'hat_earflap_blue', clothes: 'clothes_tshirt' }, 'G1/TEMIZ_braids_earflap_avucv2.png'],
  ['yan-normal', { hair: 'hair_braids', clothes: 'clothes_winter_coat' }, 'G3G4/temiz_G3_yan_normal_orgu.jpg'],
  ['yan-iri', { hair: 'hair_curly', clothes: 'clothes_winter_coat' }, 'G3G4/temiz_G3_yan_iri_mont_14sac_1.jpg'],
  ['kucak-tavsan', { hair: 'hair_straight_long', clothes: 'clothes_hoodie' }, 'G3G4/temiz_G3_kucak_tavsan_v2_uzun_saclar.jpg'],
  ['yan-normal', { held: 'held_football', clothes: 'clothes_tshirt' }, 'G3G4/temiz_G4_yan_normal_top_kitap.jpg'],
  ['portre', { hair: 'hair_headscarf', glasses: 'glasses_square_navy' }, 'G2G5G6G7/temiz_G2_basortusu_gozlukler.jpg'],
  ['portre', { hair: 'hair_braids', ears: 'ears_big', hat: 'hat_earflap_blue' }, 'G2G5G6G7/temiz_G5_kepce_kulak_kulaklikli_bere.jpg'],
  ['yan-normal', { held: 'held_book', clothes: 'clothes_tshirt' }, 'G3G4/temiz_G4_yan_normal_top_kitap.jpg'],
  ['avuc-civciv', { hair: 'hair_bun', clothes: 'clothes_tshirt' }, 'G3G4/temiz_G3_avuc_v2_tshirt_hoodie_sac_tepe.jpg'],
  ['portre', { face: 'face_surprised', eshape: 'eshape_almond' }, 'G2G5G6G7/temiz_G6_saskin.jpg'],
  ['portre', { face: 'face_hearts', eshape: 'eshape_upturned' }, 'G2G5G6G7/temiz_G6_kalp_goz.jpg'],
]) clean(scene, eq, [scene, ...Object.values(eq)].join(' + '), ref)
for (const [maskKey, evidence] of [
  ['hat/pom.webp', 'G2G5G6G7/temiz_G7_sapka_uc_renkler.jpg'],
  ['hat/bucket.webp', 'G2G5G6G7/temiz_G7_sapka_uc_renkler.jpg'],
  ['clothes_hoodie', 'G2G5G6G7/temiz_G7_kiyafet_ten_uc_renkler.jpg'],
  ['base_oval', 'G2G5G6G7/temiz_G7_kiyafet_ten_uc_renkler.jpg'],
]) fixtures.push({ group: 'G7', expected: '', label: maskKey, maskKey, evidence })

const testFixtures = fixtures.map(({ group, maskKey, label, scene, eq }) => ({ group, maskKey, label, scene, eq }))
for (const { evidence } of fixtures) {
  if (!existsSync(join(root, 'gelistirme/v3_denetim/telefon', evidence))) throw new Error(`Kanıt görseli bulunamadı: ${evidence}`)
}
const directory = mkdtempSync(join(tmpdir(), 'akisA-kanit-'))
const resultFile = join(directory, 'results.json')
const expression = `window.__denetim.probe(${JSON.stringify(testFixtures)})`
const cfg = {
  url: `http://localhost:${port}/#/denetim?g=G0&batch=1`, w: 1200, h: 900, flags: ['--disable-gpu'],
  steps: [{ until: '!!window.__denetim?.probe', timeout: 120000 }, { js: expression, save: resultFile }],
}
let results
try {
  const cmd = spawnSync(process.execPath, [join(root, 'gelistirme/v3_denetim/olc.mjs'), JSON.stringify(cfg)], { encoding: 'utf8' })
  if (cmd.error || cmd.status !== 0) throw cmd.error ?? new Error(`olc.mjs başarısız (${cmd.status}): ${cmd.stderr || cmd.stdout}`)
  results = JSON.parse(readFileSync(resultFile, 'utf8'))
} finally {
  rmSync(directory, { recursive: true, force: true })
}
if (results.length !== fixtures.length) throw new Error(`Eksik ölçüm: ${results.length}/${fixtures.length}`)
for (const [i, result] of results.entries()) {
  const error = result.findings.find(({ kind }) => kind === 'hata')
  if (error) throw new Error(`${fixtures[i].label}: ${error.note}`)
}
const rows = fixtures.map((fixture, i) => {
  const { findings: details, m: metrics } = results[i]
  const findings = details.map(({ kind }) => kind)
  const caught = fixture.expected
    ? details.some(({ kind, note }) => kind === fixture.expected && (!fixture.edge || note.startsWith(`saç ${fixture.edge}`)))
    : findings.length > 0
  return { ...fixture, findings, details, metrics, caught }
})
const summary = {}
for (const row of rows) {
  const key = row.expected || 'temiz'
  summary[key] ??= { total: 0, caught: 0, [key === 'temiz' ? 'falseAlerts' : 'misses']: [] }
  summary[key].total++
  if (row.caught) summary[key].caught++
  if (row.expected && !row.caught) summary[key].misses.push(row.label)
  if (!row.expected && row.caught) summary[key].falseAlerts.push(row.label)
}
const falseAlerts = rows.filter((row) => !row.expected && row.caught).length
const cleanTotal = rows.filter((row) => !row.expected).length
const report = { port, count: rows.length, summary, falseAlerts: `${falseAlerts}/${cleanTotal}`, rows }
writeFileSync(out, JSON.stringify(report, null, 2))
console.log(JSON.stringify({ out, count: rows.length, summary, falseAlerts: report.falseAlerts }, null, 2))
