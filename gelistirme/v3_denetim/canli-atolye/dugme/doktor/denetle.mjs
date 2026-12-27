import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const dir = fileURLToPath(new URL('.', import.meta.url));
const name = 'palm-doctor-body.webp';
const original = join(dir, '../eski', name);
const candidate = join(dir, name);
const size = 512;
const pixels = (path, space) => execFileSync('magick', [path, '-depth', '8', space],
  {maxBuffer: 2_000_000});
for (const path of [original, candidate]) {
  assert.equal(execFileSync('magick', ['identify', '-format', '%wx%h', path],
    {encoding: 'utf8'}), '512x512');
}
const before = pixels(original, 'rgba:-');
const after = pixels(candidate, 'rgba:-');
let changes = 0;
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    assert.equal(after[i + 3], before[i + 3], `Alfa değişimi ${x},${y}`);
    if (before.subarray(i, i + 3).equals(after.subarray(i, i + 3))) continue;
    assert(x >= 180 && x < 202 && y >= 433 && y < 512, `Şerit dışı değişim ${x},${y}`);
    changes++;
  }
}
assert(changes > 0);

const gray = execFileSync('magick', [candidate, '-colorspace', 'Gray', '-depth', '8', 'gray:-']);
const darkEdges = (x, top, bottom) => {
  const edges = [];
  for (let y = top; y < bottom; y++) {
    if (gray[y * size + x] < 220) edges.push(y);
  }
  assert(edges.length >= 2);
  const first = edges[0];
  const last = edges.at(-1);
  assert(last - first >= 10 && last - first <= 17);
  return (first + last) / 2;
};

const centers = [darkEdges(190, 405, 428), darkEdges(189, 440, 459), darkEdges(188, 472, 495)];
for (let i = 1; i < centers.length; i++) {
  assert(Math.abs(centers[i] - centers[i - 1] - 35) <= 2);
}
for (const y of [469, 500, 502]) assert(gray[y * size + 188] >= 220);
console.log(`512×512, alfa ve şerit dışı eşit. ${changes} değişen piksel. Düğme merkezleri y=${centers.join(', ')}.`);
