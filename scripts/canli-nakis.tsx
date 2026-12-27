// Geliştirme paftası. CSS dönüşümleri tarayıcıya aittir. SVG sınırında
// kesilecek pikselleri görebilmek için gerçek vektörleri daha geniş bir
// tuvalde, getScreenCTM ile okunan aynı matrislerle yeniden çizer.
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { FABRICS } from '../src/avatar/motion/fabrics'
import { FabricMotif } from '../src/avatar/motion/FabricMotif'
import '../src/avatar/motion/fabric.css'

const factor = 4
const margin = 10
const side = (80 + margin * 2) * factor
const tap = new URLSearchParams(location.search).get('tap') === 'even' ? 'fa-tap-even' : 'fa-tap-odd'
const all = Object.keys(FABRICS).filter(id => !['clothes_raincoat', 'clothes_tracksuit'].includes(id))
const anchor = { x: 90, y: 90, w: 80, h: 80 }

export function EmbroiderySheet() {
  return <>
    <h1>Nakış kenarları · <output>Hazırlanıyor</output></h1>
    <p>Her motifin sınıra en çok yaklaştığı an. Mavi karenin dışına taşan boyayı kırmızı zeminde ara.</p>
    <section>
      {all.map(id => <figure key={id}>
        <figcaption>{FABRICS[id]}</figcaption>
        <svg className="fabric-art source" width="180" height="180" viewBox="0 0 180 180" aria-hidden="true">
          <FabricMotif id={id} tap={tap} anchor={anchor} />
        </svg>
        <canvas width={side} height={side} />
        <small>Ölçülüyor…</small>
      </figure>)}
    </section>
  </>
}

function phases(animation: Animation) {
  const effect = animation.effect as KeyframeEffect
  const target = effect.target
  if (!target) throw Error('Animasyon hedefi yok.')
  const steps = target.classList.contains(tap) ? [] : Array.from({ length: 20 }, (_, i) => i / 20)
  const times = [...steps, ...effect.getKeyframes().map(k => k.computedOffset)]
  return [...new Set(times)].map(x => x * Number(effect.getTiming().duration))
}

function* combinations(t: number[][], i = 0, values: number[] = []): Generator<number[]> {
  if (i === t.length) { yield values; return }
  for (const n of t[i]) yield* combinations(t, i + 1, [...values, n])
}

function readShape(element: SVGGraphicsElement) {
  const style = getComputedStyle(element)
  let path: Path2D
  if (element instanceof SVGPathElement) path = new Path2D(element.getAttribute('d')!)
  else if (element instanceof SVGCircleElement) {
    path = new Path2D()
    path.arc(element.cx.baseVal.value, element.cy.baseVal.value, element.r.baseVal.value, 0, 2 * Math.PI)
  } else throw Error('Denetime eklenmemiş geometri ' + element.tagName)
  if (style.strokeDasharray !== 'none' || style.vectorEffect !== 'none') throw Error('Yeni bir çizgi türü var.')
  const { fill, stroke, strokeWidth, strokeLinecap, strokeLinejoin, strokeMiterlimit } = style
  return (ctx: CanvasRenderingContext2D, local: DOMMatrix) => {
    ctx.setTransform(local.multiply(element.getScreenCTM()!))
    if (fill !== 'none') { ctx.fillStyle = fill; ctx.fill(path) }
    if (stroke !== 'none') {
      ctx.strokeStyle = stroke
      ctx.lineWidth = parseFloat(strokeWidth)
      ctx.lineCap = strokeLinecap as CanvasLineCap
      ctx.lineJoin = strokeLinejoin as CanvasLineJoin
      ctx.miterLimit = parseFloat(strokeMiterlimit)
      ctx.stroke(path)
    }
  }
}

function measure(data: Uint8ClampedArray) {
  let closest = side, overflow = 0
  for (let y = 0; y < side; y++) {
    const v = Math.min(y, side - 1 - y) - margin * factor
    for (let x = 0; x < side; x++) {
      const alpha = data[(y * side + x) * 4 + 3]
      if (alpha < 64) continue
      const distance = Math.min(v, Math.min(x, side - 1 - x) - margin * factor)
      if (distance < 0) overflow++
      closest = Math.min(distance, closest)
    }
  }
  if (closest === side) throw Error('Nakış çizilemedi.')
  return { gap: closest / factor, overflow }
}

async function inspect(fig: HTMLElement) {
  const source = fig.querySelector<SVGSVGElement>('.fabric-motif')!
  const display = fig.querySelector('canvas')!.getContext('2d')!
  const actions = source.getAnimations({ subtree: true })
  if (actions.length < 2) throw Error('İç hareket veya dokunma yok.')
  for (const action of actions) action.pause()
  const shapes = Array.from(source.querySelectorAll<SVGGraphicsElement>('*:not(g)')).map(readShape)
  const layer = document.createElement('canvas')
  layer.width = layer.height = side
  const ctx = layer.getContext('2d', { willReadFrequently: true })!
  const local = new DOMMatrix().scale(factor).translate(margin, margin).multiply(source.getScreenCTM()!.inverse())
  let worst = { gap: side, overflow: 0 }, frames = 0
  for (const moment of combinations(actions.map(phases))) {
    for (const [idx, animation] of actions.entries()) animation.currentTime = moment[idx]
    ctx.resetTransform()
    ctx.clearRect(0, 0, side, side)
    for (const draw of shapes) draw(ctx, local)
    const sample = measure(ctx.getImageData(0, 0, side, side).data)
    if (sample.gap < worst.gap || (sample.gap === worst.gap && sample.overflow > worst.overflow)) {
      worst = sample
      const m = margin * factor
      display.fillStyle = worst.overflow ? '#ffc8b8' : '#edf4eb'
      display.fillRect(0, 0, side, side)
      display.fillStyle = '#fffcf7'
      display.fillRect(m, m, 80 * factor, 80 * factor)
      display.strokeStyle = '#679bb5'
      display.lineWidth = 2
      display.strokeRect(m - 1, m - 1, 80 * factor + 2, 80 * factor + 2)
      display.drawImage(layer, 0, 0)
      fig.title = actions.map((a, i) => (a as CSSAnimation).animationName + ' ' + moment[i].toFixed(1) + ' ms').join(' + ')
    }
    if (++frames % 90 === 0) await new Promise(requestAnimationFrame)
  }
  fig.className = worst.overflow ? 'fail' : 'pass'
  fig.querySelector('small')!.textContent = frames + ' an · ' + worst.gap + ' birim pay · ' + worst.overflow + ' taşan piksel'
  return frames
}

flushSync(() => createRoot(document.getElementById('root')!).render(<EmbroiderySheet />))
const output = document.querySelector('output')!
let frames = 0
try {
  for (const fig of document.querySelectorAll('figure')) {
    frames += await inspect(fig)
    output.value = frames + ' an'
    await new Promise(requestAnimationFrame)
  }
  output.value += ' · ' + document.querySelectorAll('figure.fail').length + ' motifte taşma'
  output.dataset.checked = 'true'
} catch (e) {
  output.value = String(e)
  output.dataset.checked = 'error'
}
