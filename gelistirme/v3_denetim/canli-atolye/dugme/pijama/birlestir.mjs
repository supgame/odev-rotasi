import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../eski/', import.meta.url));
const folder = fileURLToPath(new URL('./', import.meta.url));
const stem = 'palm-pajama';
const crop = { size: 260, x: 44, y: 252 };
const sections = [
  { left: 63, right: 84, top: 465, bottom: 495, detail: 'star' },
  { left: 117, right: 140, top: 462, bottom: 494, detail: 'star' },
  { left: 158, right: 179, top: 433, bottom: 464, detail: 'star' },
  { left: 207, right: 227, top: 442, bottom: 475, detail: 'star' },
  { left: 236, right: 258, top: 463, bottom: 499, detail: 'star' },
  { left: 280, right: 298, top: 447, bottom: 476, offset: 7, offsetX: 3, minAlpha: 252, detail: 'star' },
  { left: 184, right: 201, top: 451, bottom: 511, offset: 7, detail: 'button' },
];

function dyeCoverage(section, original, at, pixel) {
  const warmth = pixel[0] - pixel[2];
  const fullCutout = section.detail === 'star' ? 75 : 35;
  return Math.round(255 * (1 - unit((warmth - 8) / fullCutout)));
}

const size = 512;
const file = (path, layer) => join(path, stem + '-' + layer + '.webp');
const read = (input, ...operations) => execFileSync(
  'magick', [input, ...operations, '-depth', '8', 'rgba:-'], { maxBuffer: 4 * 1024 * 1024 }
);
const write = (layer, input) => execFileSync('magick', [
  '-size', '512x512', '-depth', '8', 'rgba:-',
  '-define', 'webp:lossless=true', '-define', 'webp:exact=true', file(folder, layer)
], { input });
const unit = (value) => Math.min(1, Math.max(0, value));
const mix = (a, b, amount) => Math.round(a + amount * (b - a));
const body = read(file(root, 'body'));
const mask = read(file(root, 'cloth-mask'));
const edited = read(join(folder, 'imagegen-cikti.png'), '-filter', 'Lanczos', '-resize', crop.size + 'x' + crop.size);
const result = Buffer.from(body);
const adjustedMask = Buffer.from(mask);
const supported = new Uint8Array(size * size);

assert.equal(body.length, size * size * 4);
assert.equal(mask.length, body.length);
assert.equal(edited.length, crop.size * crop.size * 4);

for (const section of sections) {
  const { left, right, top, bottom, offset = 0, offsetX = 0, minAlpha = 255 } = section;
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const at = 4 * (y * size + x);
      if (body[at + 3] < minAlpha) continue;
      const row = Math.min(crop.size - 1, y - crop.y + offset);
      const sample = 4 * (row * crop.size + x - crop.x + offsetX);
      const distance = Math.min(x - left + 1, right - x + 1, y - top + 1, bottom === size - 1 ? Infinity : bottom - y + 1);
      const amount = unit(distance / 4);
      supported[at / 4] = 1;
      for (let channel = 0; channel < 3; channel++) {
        result[at + channel] = mix(body[at + channel], edited[sample + channel], amount);
      }
      const coverage = dyeCoverage(section, mask, at, edited.subarray(sample, sample + 3));
      adjustedMask.fill(mix(mask[at], coverage, amount), at, at + 3);
    }
  }
}

write('body', result);
write('cloth-mask', adjustedMask);

const decoded = read(file(folder, 'body'));
const decodedMask = read(file(folder, 'cloth-mask'));
let bodyChanges = 0;
let maskChanges = 0;
for (let at = 0; at < body.length; at += 4) {
  assert.equal(decoded[at + 3], body[at + 3]);
  if (body[at + 3] > 0) {
    assert.deepEqual(decoded.subarray(at, at + 4), result.subarray(at, at + 4));
    if (!decoded.subarray(at, at + 3).equals(body.subarray(at, at + 3))) {
      assert(supported[at / 4], 'Body change outside the approved areas');
      bodyChanges++;
    }
  }
  assert.deepEqual(decodedMask.subarray(at, at + 4), adjustedMask.subarray(at, at + 4));
  if (!decodedMask.subarray(at, at + 4).equals(mask.subarray(at, at + 4))) {
    assert(supported[at / 4], 'Mask change outside the approved areas');
    maskChanges++;
  }
}
assert(bodyChanges > 0 && maskChanges > 0);
console.log(stem + ' 512×512, alpha identical, ' + bodyChanges + ' visible body changes and ' + maskChanges + ' local mask changes');
