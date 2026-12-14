import { CARD_COLORS, initials } from '../student/SinifIsim'

/** Cinsiyeti henüz seçilmemiş öğrenci için avatar yerine renkli, yuvarlak baş harf. */
export function InitialsBadge({ name, size }: { name: string; size: number }) {
  const color = CARD_COLORS[Array.from(name).reduce((n, c) => n + c.codePointAt(0)!, 0) % CARD_COLORS.length]
  return (
    <span aria-hidden="true" style={{
      display: 'inline-grid', placeItems: 'center', flex: 'none', width: size, height: size, borderRadius: '50%',
      background: color, color: '#102d46', fontFamily: 'var(--display)', fontWeight: 800, fontSize: size * .38, lineHeight: 1,
    }}>{initials(name)}</span>
  )
}
