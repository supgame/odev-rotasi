import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
const size = 512;
const source = path('../eski/palm-chef-body.webp');
const target = path('palm-chef-body.webp');
const clothMask = path('../eski/palm-chef-cloth-mask.webp');
const raw = (...args) => execFileSync('magick', [...args, '-depth', '8', 'rgba:-']);
const index = (x, y) => (y * size + x) * 4;
const bounds = [[132, 170], [205, 242]];

if (process.argv.includes('--girdi')) {
  execFileSync('magick', [source, '-crop', '304x304+44+208', '+repage', '-background', '#d4c8ae',
    '-alpha', 'remove', '-alpha', 'off', '-filter', 'Lanczos', '-resize', '1024x1024', path('imagegen-girdi.png')]);
  process.exit(0);
}

const original = raw(source);
if (!process.argv.includes('--sina')) {
  const edited = raw(path('imagegen-cikti.png'), '-filter', 'Lanczos', '-resize', '304x304',
    '-background', 'black', '-gravity', 'northwest', '-extent', '512x512-44-208');
  const candidate = Buffer.from(original);
  for (const [left, right] of bounds) {
    for (let y = 461; y < size; y++) {
      for (let x = left; x <= right; x++) {
        const targetPixel = index(x, y);
        if (original[targetPixel + 3] !== 255) continue;
        const sourcePixel = index(x, y - 3);
        const blend = Math.min(1, (y - 460) / 5, (x - left + 1) / 9, (right - x + 1) / 9);
        for (let channel = 0; channel < 3; channel++) {
          const i = targetPixel + channel;
          candidate[i] = Math.round(original[i] + blend * (edited[sourcePixel + channel] - original[i]));
        }
      }
    }
  }
  execFileSync('magick', ['-size', '512x512', '-depth', '8', 'rgba:-',
    '-define', 'webp:lossless=true', '-define', 'webp:exact=true', target], { input: candidate });
}

const actual = raw(target);
assert.equal(actual.length, size * size * 4);
assert.equal(execFileSync('magick', ['identify', '-format', '%[max]', clothMask], { encoding: 'utf8' }), '0');
const buttons = bounds.map(() => ({ left: size, right: 0, top: size, bottom: 0, area: 0 }));
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const p = index(x, y);
    assert.equal(original[p + 3], actual[p + 3], `alfa ${x},${y}`);
    const patch = bounds.findIndex(([left, right]) => x >= left && x <= right && y >= 461);
    if (actual[p + 3] && (patch < 0 || actual[p + 3] < 255)) {
      assert.ok(original.subarray(p, p + 3).equals(actual.subarray(p, p + 3)), `düğme çevresi dışı ${x},${y}`);
    }
    if (patch < 0 || actual[p + 3] !== 255 || actual[p] > 118) continue;
    const button = buttons[patch];
    button.left = Math.min(button.left, x);
    button.right = Math.max(button.right, x);
    button.top = Math.min(button.top, y);
    button.bottom = Math.max(button.bottom, y);
    button.area++;
  }
}
for (const { left, right, top, bottom, area } of buttons) {
  const width = right - left + 1;
  const height = bottom - top + 1;
  assert.ok(width >= 14 && width <= 19 && Math.abs(width - height) <= 2 && area > 155, 'Düğme ölçüsü');
  assert.ok(top >= 477 && bottom <= 499, 'Düğme merkezi');
}
assert.ok(Math.abs(buttons[0].top - buttons[1].top) <= 1, 'Çift sıra aynı seviyede');
console.log(JSON.stringify(buttons));
