import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';

const source = new URL('../eski/', import.meta.url);
const local = new URL('./', import.meta.url);
const asset = (kind, directory) => new URL('palm-vest-' + kind + '.webp', directory).pathname;
const body = asset('body', source);
const candidate = asset('body', local);
const size = 512;
const cropSize = 241;
const cropX = 72;
const cropY = 271;
const region = { left: 182, right: 201, top: 433 };

function magick(args, input) {
  return execFileSync('magick', args, { input, maxBuffer: 4 * 1024 * 1024 });
}

function readRgba(image, ...operations) {
  return magick([image, ...operations, '-depth', '8', 'rgba:-']);
}

const original = readRgba(body);
const edited = readRgba(
  new URL('imagegen-cikti.png', local).pathname,
  '-filter', 'Lanczos', '-resize', cropSize + 'x' + cropSize
);

assert.equal(original.length, size * size * 4);
assert.equal(edited.length, cropSize * cropSize * 4);
const pixels = Buffer.from(original);

// Seam and silhouette come from the original. The boundary blends only the
// narrow strip of ImageGen's cloth and buttons into the fully opaque vest.
for (let y = region.top; y < size; y++) {
  for (let x = region.left; x <= region.right; x++) {
    const weight = Math.min(1, (x - region.left + 1) / 3, (region.right - x + 1) / 3, (y - region.top + 1) / 3);
    const at = 4 * (y * size + x);
    const patchAt = 4 * ((y - cropY) * cropSize + x - cropX);
    assert.equal(original[at + 3], 255);
    assert.equal(edited[patchAt + 3], 255);
    for (let channel = 0; channel < 3; channel++) {
      pixels[at + channel] = Math.round(original[at + channel] * (1 - weight) + edited[patchAt + channel] * weight);
    }
  }
}

magick([
  '-size', size + 'x' + size, '-depth', '8', 'rgba:-',
  '-define', 'webp:lossless=true', '-define', 'webp:exact=true', candidate
], pixels);

const decoded = readRgba(candidate);
assert.equal(decoded.length, original.length);
let changedVisible = 0;
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const at = 4 * (y * size + x);
    assert.equal(decoded[at + 3], original[at + 3]);
    if (decoded[at + 3] === 0 || decoded.subarray(at, at + 3).equals(original.subarray(at, at + 3))) continue;
    assert(x >= region.left && x <= region.right && y >= region.top, 'Change outside vest button strip');
    assert(decoded.subarray(at, at + 3).equals(pixels.subarray(at, at + 3)), 'Lossless patch differs after decoding');
    changedVisible++;
  }
}

assert(changedVisible > 0);
for (const kind of ['cloth-mask', 'front', 'skin-mask']) {
  copyFileSync(asset(kind, source), asset(kind, local));
}
console.log('512×512, alpha identical, ' + changedVisible + ' visible changed pixels within the button strip');
