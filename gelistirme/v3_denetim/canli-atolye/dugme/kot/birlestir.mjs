import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
const size = 512;
const source = path('../eski/palm-denim-jacket-body.webp');
const target = path('dugme-adayi.webp');
const clothMask = path('../eski/palm-denim-jacket-cloth-mask.webp');
const raw = (...args) => execFileSync('magick', [...args, '-depth', '8', 'rgba:-']);
const index = (x, y) => (y * size + x) * 4;
const patch = { left: 182, right: 197, top: 454, bottom: 500 };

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
  for (let y = patch.top; y <= patch.bottom; y++) {
    for (let x = patch.left; x <= patch.right; x++) {
      const p = index(x, y);
      if (original[p + 3] !== 255) continue;
      const blend = Math.min(1, (y - patch.top + 1) / 6, (patch.bottom - y + 1) / 6,
        (x - patch.left + 1) / 2, (patch.right - x + 1) / 2);
      for (let channel = 0; channel < 3; channel++) {
        const i = p + channel;
        candidate[i] = Math.round(original[i] + blend * (edited[i] - original[i]));
      }
    }
  }
  execFileSync('magick', ['-size', '512x512', '-depth', '8', 'rgba:-',
    '-define', 'webp:lossless=true', '-define', 'webp:exact=true', target], { input: candidate });
}

const actual = raw(target);
assert.equal(actual.length, size * size * 4);
assert.equal(execFileSync('magick', ['identify', '-format', '%[max]', clothMask], { encoding: 'utf8' }), '0');
const button = { left: size, right: 0, top: size, bottom: 0, area: 0 };
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const p = index(x, y);
    assert.equal(original[p + 3], actual[p + 3], `alfa ${x},${y}`);
    const inside = x >= patch.left && x <= patch.right && y >= patch.top && y <= patch.bottom;
    if (actual[p + 3] && (!inside || actual[p + 3] < 255)) {
      assert.ok(original.subarray(p, p + 3).equals(actual.subarray(p, p + 3)), `düğme çevresi dışı ${x},${y}`);
    }
    if (!inside || actual[p] - actual[p + 2] <= 27) continue;
    button.left = Math.min(button.left, x);
    button.right = Math.max(button.right, x);
    button.top = Math.min(button.top, y);
    button.bottom = Math.max(button.bottom, y);
    button.area++;
  }
}
const width = button.right - button.left + 1;
const height = button.bottom - button.top + 1;
assert.ok(width >= 10 && width <= 14 && Math.abs(width - height) <= 2 && button.area > 90, 'Alt düğme ölçüsü');
assert.ok(button.top >= 470 && button.bottom <= 484, 'Alt düğme merkezi');
console.log(JSON.stringify(button));
