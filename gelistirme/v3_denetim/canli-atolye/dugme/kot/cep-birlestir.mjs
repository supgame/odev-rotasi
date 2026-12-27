import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
const raw = (...args) => execFileSync('magick', [...args, '-depth', '8', 'rgba:-']);
const size = 512;
const source = path('dugme-adayi.webp');
const target = path('palm-denim-jacket-body.webp');
const index = (x, y) => (y * size + x) * 4;
const sides = [
  { left: 108, right: 175, flapX: 140, flapY: 410, pouchX: 142, oldX: 142, capRow: 369 },
  { left: 210, right: 279, flapX: 242, flapY: 410, pouchX: 243, oldX: 233, capRow: 369 },
];
const joinEnd = 490;

if (process.argv.includes('--girdi')) {
  execFileSync('magick', [source, '-crop', '304x304+44+208', '+repage', '-background', '#d4c8ae',
    '-alpha', 'remove', '-alpha', 'off', '-filter', 'Lanczos', '-resize', '1024x1024', path('cep-imagegen-girdi.png')]);
  execFileSync('magick', [path('../../../../../public/av/clothes/denim_jacket.webp'),
    '-crop', '304x208+104+304', '+repage', '-background', '#d4c8ae', '-alpha', 'remove', '-alpha', 'off',
    '-filter', 'Lanczos', '-resize', '1024x', path('cep-referans.png')]);
  process.exit(0);
}

const buttonBody = raw(source);
function coverage(x, y, { left, right, flapX, flapY }) {
  const preservedFlap = Math.round(flapY - 0.43 * Math.min(25, Math.abs(x - flapX)));
  const alpha = buttonBody[index(x, y) + 3];
  if (alpha !== 255) return 0;
  return Math.max(0, Math.min(1, (x - left) / 6, (right - x) / 6,
    (y - preservedFlap) / 3, (joinEnd - y) / 12));
}

if (!process.argv.includes('--sina')) {
  const edit = raw(path('cep-imagegen-cikti.png'), '-filter', 'Lanczos', '-resize', '304x304',
    '-background', 'black', '-gravity', 'northwest', '-extent', '512x512-44-208');
  const candidate = Buffer.from(buttonBody);
  for (const side of sides) {
    for (let y = 398; y < joinEnd; y++) {
      for (let x = side.left; x <= side.right; x++) {
        const p = index(x, y);
        const blend = coverage(x, y, side);
        for (let channel = 0; channel < 3; channel++) {
          const i = p + channel;
          candidate[i] = Math.round(buttonBody[i] + blend * (edit[i] - buttonBody[i]));
        }
      }
    }
  }
  execFileSync('magick', ['-size', '512x512', '-depth', '8', 'rgba:-',
    '-define', 'webp:lossless=true', '-define', 'webp:exact=true', target], { input: candidate });
}

const actual = raw(target);
assert.equal(actual.length, size * size * 4);
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const p = index(x, y);
    assert.equal(buttonBody[p + 3], actual[p + 3], `alfa ${x},${y}`);
    if (actual[p + 3] && !sides.some(side => coverage(x, y, side))) {
      assert.ok(buttonBody.subarray(p, p + 3).equals(actual.subarray(p, p + 3)), `cep altı dışı ${x},${y}`);
    }
  }
}
function edgeRow(image, x, start, end) {
  const strength = (y) => [x - 1, x, x + 1].reduce((sum, col) => sum + image[index(col, y) + 2], 0);
  let darkest = start;
  for (let y = start + 1; y <= end; y++) if (strength(y) < strength(darkest)) darkest = y;
  return darkest;
}

for (const { pouchX, oldX, capRow } of sides) {
  const bottom = edgeRow(actual, pouchX, 432, 447);
  const outerLeft = edgeRow(actual, pouchX - 17, 423, 441);
  const outerRight = edgeRow(actual, pouchX + 17, 423, 441);
  const oldBottom = edgeRow(buttonBody, oldX, 461, 478);
  assert.ok(bottom >= 434 && bottom <= 446, 'Yeni alt kontur');
  assert.ok(bottom - capRow >= 65 && bottom - capRow <= 78, 'Kapak dahil cep yüksekliği');
  assert.ok(bottom - outerLeft >= 3 && bottom - outerLeft <= 12, 'Yatık sol kenar');
  assert.ok(bottom - outerRight >= 3 && bottom - outerRight <= 12, 'Yatık sağ kenar');
  assert.ok(oldBottom - bottom >= 24, 'Cep kısalması');
  assert.ok(actual[index(oldX, oldBottom) + 2] - buttonBody[index(oldX, oldBottom) + 2] >= 25, 'Eski sivri uç silindi');
  console.log({ x: pouchX, capRow, bottom, outerLeft, outerRight, oldBottom });
}
