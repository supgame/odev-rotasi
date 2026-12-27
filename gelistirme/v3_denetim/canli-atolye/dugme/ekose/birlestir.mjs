import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('.', import.meta.url));
const assetFolder = fileURLToPath(new URL('../eski/', import.meta.url));
const size = 512;
const raw = (...args) => execFileSync('magick', [...args, '-depth', '8', 'rgba:-'], { maxBuffer: 4 * 1024 * 1024 });
const filename = (asset) => `palm-plaid-shirt-${asset}.webp`;
const source = (asset) => join(assetFolder, filename(asset));
const target = (asset) => join(folder, filename(asset));
const input = join(folder, 'imagegen-girdi.png');
const edit = join(folder, 'imagegen-cikti.png');
const index = (x, y) => (y * size + x) * 4;

if (process.argv.includes('--girdi')) {
  execFileSync('magick', [
    source('body'), '-crop', '304x304+44+208', '+repage', '-background', '#d4c8ae',
    '-alpha', 'remove', '-alpha', 'off', '-filter', 'Lanczos', '-resize', '1024x1024', input,
  ]);
  process.exit(0);
}

const original = raw(source('body'));
const originalMask = raw(source('cloth-mask'));
const skin = raw(source('skin-mask'));
const edited = raw(edit, '-filter', 'Lanczos', '-resize', '304x304', '-background', 'black',
  '-gravity', 'northwest', '-extent', '512x512-44-208');
const candidate = Buffer.from(original);
const clothMask = Buffer.from(originalMask);

function transition(t) {
  const value = Math.max(0, Math.min(1, t));
  return value * value * (3 - 2 * value);
}

function coverage(x, y, pixel) {
  if (original[pixel + 3] !== 255 || skin[pixel] !== 0) return 0;
  return transition((y - 396) / 9) * transition((x - 114) / 9) * transition((279 - x) / 9);
}

function encode(asset, pixels, mask = false) {
  const alpha = mask ? ['-alpha', 'off'] : [];
  execFileSync('magick', [
    '-size', '512x512', '-depth', '8', 'rgba:-', ...alpha,
    '-define', 'webp:lossless=true', '-define', 'webp:exact=true', target(asset),
  ], { input: pixels });
}

if (!process.argv.includes('--sina')) {
  for (let y = 397; y < size; y++) {
    for (let x = 115; x < 279; x++) {
      const pixel = index(x, y);
      const blend = coverage(x, y, pixel);
      if (!blend) continue;
      for (let channel = 0; channel < 3; channel++) {
        const i = pixel + channel;
        candidate[i] = Math.round(original[i] + blend * (edited[i] - original[i]));
      }
      // Sample the cream button chroma from the generated sprite for the dye cutout.
      if (x >= 190 && x <= 205 && y >= 405) {
        const warmth = edited[pixel] - edited[pixel + 2];
        const dye = Math.round(255 * (1 - transition((warmth - 4) / 32)));
        clothMask.fill(dye, pixel, pixel + 3);
      }
    }
  }
  encode('body', candidate);
  encode('cloth-mask', clothMask, true);
  for (const asset of ['skin-mask', 'front']) copyFileSync(source(asset), target(asset));
}

const actual = raw(target('body'));
const actualMask = raw(target('cloth-mask'));
for (const asset of ['skin-mask', 'front']) {
  assert.deepEqual(readFileSync(source(asset)), readFileSync(target(asset)), asset);
}
let editedPixels = 0;
let editedMaskPixels = 0;
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const p = index(x, y);
    assert.equal(actual[p + 3], original[p + 3], `alpha ${x},${y}`);
    const changed = actual[p] !== original[p] || actual[p + 1] !== original[p + 1] || actual[p + 2] !== original[p + 2];
    if (changed && original[p + 3] !== 0) {
      assert.ok(coverage(x, y, p) > 0, `gömlek dışı piksel ${x},${y}`);
      editedPixels++;
    }
    if (actualMask[p] !== originalMask[p]) {
      assert.ok(x >= 190 && x <= 205 && y >= 405, `düğme dışı maske ${x},${y}`);
      editedMaskPixels++;
    }
  }
}
assert.ok(editedPixels > 10_000);
assert.ok(editedMaskPixels > 250);
const buttons = [];
let button;
for (let y = 329; y < size; y++) {
  const warm = [];
  for (let x = 189; x <= 207; x++) {
    const p = index(x, y);
    if (actual[p] - actual[p + 2] > 25 && actualMask[p] < 96) warm.push(x);
  }
  if (warm.length) {
    button ??= { top: y, bottom: y, left: size, right: 0 };
    button.bottom = y;
    button.left = Math.min(button.left, ...warm);
    button.right = Math.max(button.right, ...warm);
  } else if (button) {
    buttons.push(button);
    button = undefined;
  }
}
assert.equal(button, undefined, 'Son düğme alt kenarda kesildi');
assert.equal(buttons.length, 5);
const measurement = buttons.map(({ top, bottom, left, right }) => ({
  y: (top + bottom) / 2, height: bottom - top + 1, width: right - left + 1,
}));
for (const { height, width } of measurement.slice(2)) {
  assert.ok(Math.abs(height - width) <= 2 && width >= 10 && width <= 14, 'Alt düğme oranı');
}
const buttonIntervals = measurement.slice(1).map(({ y }, n) => y - measurement[n].y);
assert.ok(buttonIntervals.every(gap => gap >= 34 && gap <= 43), 'Düğme aralığı');
assert.ok(size - measurement[4].y >= 14, 'Son düğme kenar boşluğu');

const boundaries = [406, 426, 447, 467, 488, 508].map(expected => {
  const energy = (y) => [148, 174, 232, 245].reduce((sum, x) =>
    sum + Math.abs(actual[index(x, y)] - actual[index(x, y - 2)]), 0);
  const rows = Array.from({ length: 7 }, (_, offset) => expected - 3 + offset);
  const edge = rows.reduce((best, y) => energy(y) > energy(best) ? y : best);
  assert.ok(energy(edge) > 125, `Ekose sınırı ${expected}`);
  return edge;
});
const plaidIntervals = boundaries.slice(1).map((y, n) => y - boundaries[n]);
assert.ok(plaidIntervals.every(gap => gap >= 17 && gap <= 24), 'Ekose satır aralığı');
console.log(JSON.stringify({ editedPixels, editedMaskPixels, buttons: measurement, buttonIntervals, plaidIntervals }, null, 2));
