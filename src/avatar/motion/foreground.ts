import { draw, type Part } from '../render'
import type { HeldArt } from '../held'

export type Cover = { art: HeldArt; hand?: string } | { overlays: Part[][] }

// Eşya kıpırdadığında kumaşta bir delik açılmaması için bu siluet yalnızca
// yer seçiminde kullanılır. Öndeki el ve nesne HeldScene tarafından çizilir.
export async function foreground(cover: Cover, n: number) {
  if ('overlays' in cover) {
    // Her katmanın kendi ölçeğini ve kırpmasını koru. Hayvanın sakin
    // ve tepki veren iki hâlinde de omuzdaki nakış açıkta kalsın.
    const union = document.createElement('canvas')
    union.width = union.height = n
    const ctx = union.getContext('2d')!
    for (const group of cover.overlays) ctx.drawImage(await draw(group, n), 0, 0)
    return ctx.getImageData(0, 0, n, n).data
  }
  const { art, hand } = cover
  const fixed = [hand, art.fixed].flatMap(src => src ? [{ src }] : [])
  const items = [art.item, art.top, art.item === 'held/flower-item.webp' && 'held/bouquet.svg']
    .flatMap(src => src ? [{ src }] : [])
  const [under, upper] = await Promise.all([draw(fixed, n), draw(items, n)])
  const g = under.getContext('2d')!
  const [dx, dy, scale, angle] = art.place ?? [0, 0, 1, 0]
  const [px, py] = art.pivot ?? [.5, .5]
  g.translate(n * (px + dx / 512), n * (py + dy / 512))
  g.rotate(angle * Math.PI / 180)
  g.scale(scale, scale)
  g.drawImage(upper, -px * n, -py * n)
  return g.getImageData(0, 0, n, n).data
}
