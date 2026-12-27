import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const dir = fileURLToPath(new URL('.', import.meta.url));
const source = join(dir, '../eski');
const size = 512;
const decode = (path) => {
  const dimension = execFileSync('magick', ['identify', '-format', '%wx%h', path], {encoding: 'utf8'});
  assert.equal(dimension, '512x512');
  return execFileSync('magick', [path, '-depth', '8', 'rgba:-'], {maxBuffer: 2_000_000});
};

for (const [kind, [left, top, right, bottom]] of Object.entries({
  body: [176, 408, 203, 512],
  'cloth-mask': [177, 413, 202, 500],
})) {
  const name = `palm-raincoat-${kind}.webp`;
  const original = decode(join(source, name));
  const candidate = decode(join(dir, name));
  let changes = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      assert.equal(candidate[i + 3], original[i + 3], `${kind} alfa ${x},${y}`);
      if (candidate.subarray(i, i + 3).equals(original.subarray(i, i + 3))) continue;
      assert(x >= left && x < right && y >= top && y < bottom,
        `${kind} değişim sınırı ${x},${y}`);
      changes++;
    }
  }
  assert(changes > 0);
  console.log(`${kind}: ${changes} piksel, değişim sınırı ve alfa doğrulandı.`);
}

const mask = join(dir, 'palm-raincoat-cloth-mask.webp');
const components = execFileSync('magick', [mask, '-crop', '42x190+172+322', '+repage',
  '-threshold', '50%', '-define', 'connected-components:verbose=true', '-connected-components',
  '8', 'null:'], {encoding: 'utf8'});
const holes = [...components.matchAll(/(\d+)x(\d+)\+\d+\+\d+\s+([\d.]+),([\d.]+)\s+\d+\s+srgb\(0,0,0\)/g)]
  .map((match) => ({ width: +match[1], height: +match[2], y: +match[4] }))
  .sort((first, second) => first.y - second.y);
assert.equal(holes.length, 4);
for (const [index, hole] of holes.entries()) {
  assert(hole.width >= 19 && hole.width <= 23 && hole.height >= 19 && hole.height <= 23);
  if (index === 0) continue;
  assert(Math.abs(hole.y - holes[index - 1].y - 44) <= 2);
}
console.log('Kumaş maskesinde 44±2 px aralıklı dört ayrı düğme doğrulandı.');
