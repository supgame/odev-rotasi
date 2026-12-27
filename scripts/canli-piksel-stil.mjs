// React sunucu çıktısında, Canvas'ın yüklemediği şapka CSS'ini durağan SVG'ye uygula.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/avatar/motion/hats.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
const cssSource = css
const motion = new Map()
let depth = 0
for (const match of css.matchAll(/([^{}]+)\{|(})/g)) {
  const [opening, header, close] = match
  if (close) {
    depth--
    continue
  }
  const selector = header.trim()
  if (selector.includes('.hat-art')) {
    const variant = depth === 0 && /^\.hat-art\s+\[data-hat-motion=(['"])([\w-]+)\1\]$/.exec(selector)?.[2]
    const bodyStart = match.index + opening.length
    const body = css.slice(bodyStart, css.indexOf('}', bodyStart))
    const properties = new Map()
    for (const item of body.split(';').map(item => item.trim()).filter(Boolean)) {
      const [, key, value] = /^([\w-]+)\s*:\s*(.+)$/.exec(item) ?? []
      if (variant && ['opacity', 'stroke-dasharray'].includes(key)) {
        assert(!value.includes('!important'), 'Desteklenmeyen şapka CSS bildirimi: ' + item)
        properties.set(key, value)
        continue
      }
      // CSS değişirse SVG'de atlanan özelliklerin durağan pikselleri etkilemediğini denetle.
      const inert = ['pointer-events', 'transform-origin', 'transform-box'].includes(key) ||
        (key === 'display' && value === 'block' && selector === '.hat-art') ||
        (key === 'animation' && (variant || value === 'none'))
      assert(inert, 'Desteklenmeyen şapka CSS bildirimi: ' + item + ' (' + selector + ')')
    }
    if (variant) {
      assert(!motion.has(variant), 'Yinelenen şapka CSS seçicisi: ' + selector)
      motion.set(variant, properties)
    }
  }
  depth++
}

const arity = { M: 2, L: 2, H: 1, V: 1, Q: 4 }
const numeric = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi

function quadraticLength(ax, ay, bx, by, cx, cy) {
  const chord = Math.hypot(cx - ax, cy - ay)
  const polygon = Math.hypot(bx - ax, by - ay) + Math.hypot(cx - bx, cy - by)
  if (polygon - chord <= 1e-6) return (chord + polygon) / 2
  const dx = (ax + bx) / 2, dy = (ay + by) / 2
  const ex = (bx + cx) / 2, ey = (by + cy) / 2
  const mx = (dx + ex) / 2, my = (dy + ey) / 2
  return quadraticLength(ax, ay, dx, dy, mx, my) + quadraticLength(mx, my, ex, ey, cx, cy)
}

function stitchLength(d) {
  // Stitch üretim verisinin mutlak komut kümesi. Yeni komutları sessizce atlama.
  const pieces = d.matchAll(/([MLHVQ])([+\-.,\deE\s]*)/g)
  let x = 0, y = 0, length = 0, used = 0
  for (const [piece, command, args] of pieces) {
    const numbers = [...args.matchAll(numeric)].map(([value]) => Number(value))
    assert(numbers.length === arity[command] && numbers.every(Number.isFinite) &&
      /^[,\s]*$/.test(args.replace(numeric, '')), 'Desteklenmeyen şapka dikişi: ' + d)
    used += piece.length
    const nextX = command === 'V' ? x : numbers[command === 'Q' ? 2 : 0]
    const nextY = command === 'H' ? y : numbers.at(-1)
    if (command === 'Q') length += quadraticLength(x, y, numbers[0], numbers[1], nextX, nextY)
    else if (command !== 'M') length += Math.hypot(nextX - x, nextY - y)
    x = nextX
    y = nextY
  }
  assert(d.startsWith('M') && used === d.length && Number.isFinite(length) && length > 0,
    'Geçersiz şapka dikişi: ' + d)
  return length
}

const findAttr = name => new RegExp(`\\s${name}=(["'])(.*?)\\1`)
const motionAttr = findAttr('data-hat-motion')
const classAttr = findAttr('class')
const lengthAttr = findAttr('pathLength')
const dAttr = findAttr('d')
const styleAttr = findAttr('style')

export function stillArt(svg, tapped = false) {
  const root = /^<svg\b(?:[^<>"']|"[^"]*"|'[^']*')*>/.exec(svg)?.[0]
  if (!root || !classAttr.exec(root)?.[2].split(/\s+/).includes('hat-art')) return svg
  return svg.replace(/<[a-z][\w:-]*(?:[^<>"']|"[^"]*"|'[^']*')*>/g, tag => {
    const name = motionAttr.exec(tag)?.[2]
    if (name === undefined) return tag
    const css = motion.get(name)
    assert(css, 'Şapka hareketinin CSS kuralı bulunamadı: ' + name)
    const attributes = styleAttr.exec(tag)
    const style = new Map((attributes?.[2] ?? '').split(';').filter(Boolean).map(item => {
      const colon = item.indexOf(':')
      return [item.slice(0, colon).trim(), item.slice(colon + 1).trim()]
    }))
    for (const [key, value] of css) {
      if (!style.has(key)) style.set(key, value)
    }
    if (name === 'tap' && tapped) {
      // Ortası (0,0) olan simetrik yıldızın 23% anahtar karesi.
      assert(/23%\s*\{\s*opacity:\s*1;\s*transform:\s*scale\(1\.18\)/.test(cssSource))
      style.set('opacity', '1')
      tag = tag.replace('<path ', '<path transform="scale(1.18)" ')
    }
    const dash = style.get('stroke-dasharray')
    const length = lengthAttr.exec(tag)
    if (dash && length && dash !== 'none') {
      // Skia SVG yükleyicisi pathLength'i uygulamaz. Sayısal CSS dizisini SVG birimlerine çevir.
      const d = dAttr.exec(tag)?.[2]
      const reference = Number(length[2])
      const values = dash.trim().split(/[\s,]+/).map(Number)
      assert(d && Number.isFinite(reference) && reference > 0 &&
        values.every(value => Number.isFinite(value) && value >= 0), 'Ölçeklenemeyen şapka dikişi: ' + tag)
      const scale = stitchLength(d) / reference
      style.set('stroke-dasharray', values.map(value => (value * scale).toFixed(6)).join(' '))
      tag = tag.replace(lengthAttr, '')
    }
    style.set('animation', 'none')
    const inline = ' style="' + [...style].map(([key, value]) => key + ':' + value).join(';') + '"'
    return attributes ? tag.replace(styleAttr, () => inline) : tag.replace(/\/?>$/, end => inline + end)
  })
}
