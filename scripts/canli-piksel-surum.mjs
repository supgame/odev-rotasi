import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

// Aynı dışa aktarımlarla farklı kesim ve CSS sürümlerini birleştirme.
export async function rendererVersion(root, entry, canvasVersion) {
  const inputs = ['node', 'surum', 'sahne', 'raster', 'stil', 'daralt', 'matris', 'carpan', 'kanit']
    .map(name => 'scripts/canli-piksel-' + name + '.mjs')
  inputs.push('src/index.css')
  for (const path of await readdir(join(root, 'src/avatar'), { recursive: true })) {
    if (path.endsWith('.css')) inputs.push('src/avatar/' + path)
  }
  const hash = createHash('sha256').update(entry).update('\0').update(canvasVersion)
  for (const path of inputs.sort()) hash.update('\0' + path + '\0').update(await readFile(join(root, path)))
  return hash.digest('hex')
}
