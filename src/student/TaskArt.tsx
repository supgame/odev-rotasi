const INK = '#17405a';
const TEAL = '#1f9e94';
const GOLD = '#f4b82e';
const CORAL = '#ef6f61';
const MINT = '#d6f1e8';
const SHADOW = '#17405a22';

const stroke = { stroke: INK, strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const line = { fill: 'none', ...stroke } as const;

function Spark({ x, y, s = 6, fill = GOLD }: { x: number; y: number; s?: number; fill?: string }) {
  const d = `M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`;
  return <path d={d} fill={fill} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />;
}

function Prepare() {
  return (
    <>
      <path d="M22 70C14 40 44 14 86 14s90 16 92 50-34 54-78 52S30 100 22 70Z" fill={MINT} />
      <ellipse cx="102" cy="114" rx="62" ry="6" fill={SHADOW} />
      <g transform="rotate(-5 90 64)">
        <path d="M54 26h74a6 6 0 0 1 6 6v74a6 6 0 0 1-6 6H54Z" fill="#fff" {...stroke} />
        <path d="M54 32h-6v74h6" fill={TEAL} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        <path d="M66 46h54M66 60h54M66 74h40M66 88h30" {...line} stroke={TEAL} strokeWidth={2} />
        <path d="M70 34h18" {...line} stroke={CORAL} />
        {[34, 48, 62, 76, 90, 104].map((y) => (
          <path key={y} d={`M44 ${y}h14`} {...line} stroke={INK} />
        ))}
      </g>
      <g transform="translate(96 106) rotate(-22)">
        <rect x="-4" y="-6" width="12" height="12" rx="3" fill={CORAL} stroke={INK} strokeWidth={2.5} />
        <rect x="8" y="-6" width="6" height="12" fill="#e5e9ee" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        <rect x="14" y="-6" width="56" height="12" fill={GOLD} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        <path d="M22 0h40" {...line} strokeWidth={1.6} />
        <path d="M70-6 90 0 70 6Z" fill="#f6dcb4" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        <path d="M83-2.4 90 0 83 2.4Z" fill={INK} />
      </g>
      <Spark x={168} y={30} s={8} />
      <Spark x={30} y={36} s={5} fill={CORAL} />
      <path d="M150 52l8-4M152 62l10-2" {...line} stroke={TEAL} strokeWidth={2} />
    </>
  );
}

function Listen() {
  return (
    <>
      <ellipse cx="100" cy="64" rx="84" ry="52" fill={MINT} />
      <ellipse cx="100" cy="114" rx="40" ry="5" fill={SHADOW} />
      <path d="M74 56v8a26 26 0 0 0 52 0v-8" {...line} />
      <path d="M100 90v14" {...line} />
      <rect x="76" y="102" width="48" height="10" rx="5" fill={TEAL} stroke={INK} strokeWidth={2.5} />
      <rect x="82" y="18" width="36" height="58" rx="18" fill={CORAL} stroke={INK} strokeWidth={2.5} />
      <path d="M88 32h24M86 42h28M86 52h28M88 62h24" {...line} stroke="#fff" strokeWidth={2} opacity={0.85} />
      <path d="M82 70h36" {...line} stroke={GOLD} strokeWidth={4.5} />
      <path d="M64 42q-8 12 0 24M52 34q-14 20 0 40" {...line} stroke={TEAL} />
      <path d="M136 42q8 12 0 24M148 34q14 20 0 40" {...line} stroke={TEAL} />
      <path d="M40 46q-6 8 0 16M160 46q6 8 0 16" {...line} stroke={GOLD} strokeWidth={2} />
      <Spark x={164} y={22} s={6} />
      <Spark x={34} y={100} s={5} fill={CORAL} />
    </>
  );
}

function Done() {
  return (
    <>
      <path d="M18 76C10 44 46 16 96 18s86 24 86 56-36 42-84 40S26 106 18 76Z" fill={MINT} />
      <ellipse cx="136" cy="116" rx="26" ry="4" fill={SHADOW} />
      <path d="M22 104C44 112 54 82 76 90s20-8 30-16" {...line} stroke={TEAL} strokeDasharray="5 7" />
      <path d="M160 24 108 60l22 6Z" fill="#fff" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <path d="M160 24 130 66 138 92Z" fill={GOLD} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <path d="M130 66 138 92 146 72" fill={CORAL} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <path d="M130 66 160 24" {...line} strokeWidth={2} />
      <path d="M92 44l-14 2M96 56l-18 4M120 94l-4 12" {...line} stroke={TEAL} strokeWidth={2} />
      <Spark x={176} y={56} s={7} />
      <Spark x={52} y={32} s={5} fill={CORAL} />
      <Spark x={150} y={102} s={4} />
    </>
  );
}

export function TaskArt({ kind, className }: { kind: 'prepare' | 'listen' | 'done'; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 128" aria-hidden="true" focusable="false">
      {kind === 'prepare' ? <Prepare /> : kind === 'listen' ? <Listen /> : <Done />}
    </svg>
  );
}
