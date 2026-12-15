// node --test scripts/bas-oturus-test.mjs — bandı dar çizilmiş şapkalar gerçek başı sarıyor mu (python3 + PIL).
// Ölçü: şapkanın yerleşimi uygulanır; alın hizasında bant başın iki yanını örter, gözlere inmez, tepe kırpılmaz.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

const py = `import json
from PIL import Image
AV='public/av/'
M=json.load(open(AV+'manifest.json'))
def solid(p): return Image.open(AV+p).convert('RGBA').getchannel('A').point(lambda v:255 if v>128 else 0)
def moved(im,p):
    sx=p.get('scale',1); sy=p.get('scaleY',sx); ax=256*(1-sx)+p.get('dx',0); ay=256*(1-sy)+p.get('dy',0)
    return im.transform((512,512),Image.Transform.AFFINE,(1/sx,0,-ax/sx,0,1/sy,-ay/sy),Image.Resampling.NEAREST)
def span(im,y):
    b=im.crop((0,y,512,y+1)).getbbox()
    return [b[0],b[2]] if b else None
head=solid('base/base_oval.webp')
out={}
for h in M['slots']['hat']['items']:
    if not (h['id']=='hat_chef' or h['id'].startswith('hat_grad')): continue
    a=moved(solid(h['layer']),h['fit'].get('place',{}))
    bottom=a.crop((256,0,257,512)).getbbox()[3]
    out[h['id']]=dict(box=a.getbbox(),bottom=bottom,hat={y:span(a,y) for y in (150,160,167,170)},head={y:span(head,y) for y in (150,160,167,170)})
straw=solid('hat/straw.webp')
straw_cut=solid('hat/straw_cut.webp')
brim=dict(
    continuous=all(straw.crop((120,y,391,y+1)).getextrema()[0]==255 for y in (155,160,165,170)),
    bottom=[straw.crop((x,0,x+1,512)).getbbox()[3] for x in (120,255,390)],
    cut=[straw_cut.getpixel((255,y)) for y in (170,179)],
)
print(json.dumps(dict(hats=out,brim=brim)))`
const { hats, brim } = JSON.parse(execFileSync('python3', ['-I', '-c', py], { cwd: ROOT, encoding: 'utf8' }))

test('Aşçı ve mezuniyet şapkası başı sarar, göze inmez, tepeden kırpılmaz', () => {
  assert.equal(Object.keys(hats).length, 3)
  for (const [id, { box, bottom, hat, head }] of Object.entries(hats)) {
    assert.ok(box[0] >= 0 && box[1] >= 6 && box[2] <= 512, `${id}: tuvalden taşıyor ${box}`)
    // Ortada alt kenar kaşın (≈170) üstünde, ama alnı kavrayacak kadar aşağıda.
    assert.ok(bottom >= 150 && bottom <= 172, `${id}: orta alt kenar ${bottom}`)
    // Bant hizasında baş konturu şapkanın dışında en çok birkaç piksel kalır.
    const y = 160
    assert.ok(hat[y][0] <= head[y][0] + 4 && hat[y][1] >= head[y][1] - 4, `${id}: bant dar, şapka ${hat[y]} baş ${head[y]}`)
  }
})


test('Aşçı bandı alt kenarında iki şakağa da ulaşır', () => {
  const { hat, head } = hats.hat_chef
  for (const y of [167, 170]) {
    assert.ok(hat[y][0] <= head[y][0] && hat[y][1] >= head[y][1], `y=${y}: şapka ${hat[y]}, baş ${head[y]}`)
  }
})

test('Hasır siperlik iki yanı kesintisiz birleştirir ve gözlerin üstünde kalır', () => {
  assert.ok(brim.continuous)
  const [left, middle, right] = brim.bottom
  assert.ok(left < middle && right < middle && middle <= 180)
  assert.deepEqual(brim.cut, [255, 0])
})

test('Pervaneli şapka afro için özel şapka altı çizimini ve kesim maskesini seçer', async () => {
  const [bundle] = await build({
    configFile: false, envFile: false, mode: 'test', logLevel: 'error',
    plugins: [{
      name: 'bas-oturus-test',
      resolveId(id) { if (id.endsWith('bas-oturus-entry')) return 'bas-oturus-entry' },
      load(id) {
        if (id === 'bas-oturus-entry') return [
          "export { ITEMS } from '/src/avatar/catalog.ts'",
          "export { headParts, headTop } from '/src/avatar/head.ts'",
        ].join('\n')
      },
    }],
    build: { write: false, minify: false, lib: { entry: 'bas-oturus-entry', formats: ['es'] } },
  })
  const code = bundle.output.find((item) => item.type === 'chunk').code
  const { ITEMS, headParts, headTop } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
  const hair = ITEMS.find((item) => item.id === 'hair_afro')
  const hat = ITEMS.find((item) => item.id === 'hat_propeller').raw
  const inputs = { hair, hcol: '#e6c15a' }
  const { front } = headParts({ ...inputs, hat })
  const fitted = front.find((part) => part.src === hair.raw.layers.frontUnderHat)
  assert.ok(fitted?.cut?.some((cut) => cut.src === hat.fit.cut))
  assert.ok(headTop(fitted) >= 168)
  assert.equal(headParts(inputs).front[0].src, hair.raw.layers.front)
})
