import type { ReactNode } from "react";

const css = (id: string) => `
.${id}-fl{transform-box:fill-box;transform-origin:center;animation:${id}-flt 3.2s ease-in-out infinite}
.${id}-fl2{transform-box:fill-box;transform-origin:center;animation:${id}-flt 4s ease-in-out infinite reverse}
.${id}-wing{transform-box:fill-box;transform-origin:100% 50%;animation:${id}-flap .5s ease-in-out infinite alternate}
.${id}-wingr{transform-box:fill-box;transform-origin:0% 50%;animation:${id}-flap2 .5s ease-in-out infinite alternate}
.${id}-sway{transform-box:fill-box;transform-origin:50% 100%;animation:${id}-sway 3s ease-in-out infinite alternate}
.${id}-bob{transform-box:fill-box;transform-origin:center;animation:${id}-bob 1.2s ease-in-out infinite}
.${id}-pulse{transform-box:fill-box;transform-origin:center;animation:${id}-pulse 2.4s ease-in-out infinite}
.${id}-drop{animation:${id}-drop 1.4s ease-in infinite}
.${id}-lift{animation:${id}-lift .63s cubic-bezier(.22,.8,.32,1) both}
.${id}-pop{transform-box:fill-box;transform-origin:center;animation:${id}-pop 2s ease-in-out infinite}
@keyframes ${id}-flt{0%,100%{transform:translate(0,0)}50%{transform:translate(10px,-8px)}}
@keyframes ${id}-flap{from{transform:scaleX(1)}to{transform:scaleX(.35)}}
@keyframes ${id}-flap2{from{transform:scaleX(1)}to{transform:scaleX(.35)}}
@keyframes ${id}-sway{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
@keyframes ${id}-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes ${id}-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
@keyframes ${id}-drop{0%{transform:translateY(-4px);opacity:0}30%{opacity:1}100%{transform:translateY(12px);opacity:0}}
@keyframes ${id}-lift{from{transform:translateY(9px)}to{transform:translateY(0)}}
@keyframes ${id}-pop{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}
@media (prefers-reduced-motion:reduce){svg *{animation:none!important}}
`;

function Butterfly({ id, x, y, s = 1, c1, c2, cls = "fl" }: { id: string; x: number; y: number; s?: number; c1: string; c2: string; cls?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className={`${id}-${cls}`}>
        <g className={`${id}-wing`}>
          <ellipse cx="-7" cy="-4" rx="7" ry="6" fill={c1} />
          <ellipse cx="-6" cy="5" rx="5" ry="4.5" fill={c2} />
          <circle cx="-7" cy="-4" r="2" fill="#fff" opacity=".6" />
        </g>
        <g className={`${id}-wingr`}>
          <ellipse cx="7" cy="-4" rx="7" ry="6" fill={c1} />
          <ellipse cx="6" cy="5" rx="5" ry="4.5" fill={c2} />
          <circle cx="7" cy="-4" r="2" fill="#fff" opacity=".6" />
        </g>
        <ellipse cx="0" cy="0" rx="1.8" ry="7" fill="#5b4a6b" />
        <circle cx="0" cy="-7" r="2.4" fill="#5b4a6b" />
        <path d="M-.8 -9 Q-4 -14 -6 -13 M.8 -9 Q4 -14 6 -13" stroke="#5b4a6b" strokeWidth=".8" fill="none" strokeLinecap="round" />
      </g>
    </g>
  );
}

function Face({ x, y, mood = "smile", r = 7 }: { x: number; y: number; mood?: "smile" | "strain" | "joy" | "think"; r?: number }) {
  const k = r / 7;
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      {mood === "strain" ? (
        <>
          <path d="M-4 -1 L-1.5 0 M4 -1 L1.5 0" stroke="#4a3328" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M-4 -2.6 L-1 -1.6 M4 -2.6 L1 -1.6" stroke="#4a3328" strokeWidth=".8" strokeLinecap="round" />
          <ellipse cx="0" cy="3.4" rx="2" ry="1.4" fill="#b5524a" />
        </>
      ) : mood === "joy" ? (
        <>
          <path d="M-4.5 0 Q-3 -2 -1.5 0 M1.5 0 Q3 -2 4.5 0" stroke="#4a3328" strokeWidth="1.3" fill="none" strokeLinecap="round" />
          <path d="M-3 2 Q0 6.5 3 2 Z" fill="#b5524a" />
        </>
      ) : mood === "think" ? (
        <>
          <circle cx="-3" cy="0" r="1.2" fill="#4a3328" />
          <circle cx="3" cy="0" r="1.2" fill="#4a3328" />
          <path d="M-2 3.4 Q0 4.2 2 3.2" stroke="#b5524a" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="-3" cy="0" r="1.2" fill="#4a3328" />
          <circle cx="3" cy="0" r="1.2" fill="#4a3328" />
          <path d="M-2.6 3 Q0 5.6 2.6 3" stroke="#b5524a" strokeWidth="1.2" fill="none" strokeLinecap="round" />
        </>
      )}
      <circle cx="-5" cy="3" r="1.5" fill="#ff9a8a" opacity=".5" />
      <circle cx="5" cy="3" r="1.5" fill="#ff9a8a" opacity=".5" />
    </g>
  );
}

function Flower({ x, y, c, id, d = 0 }: { x: number; y: number; c: string; id: string; d?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={`${id}-sway`} style={{ animationDelay: `${d}s` }}>
        <path d="M0 0 L0 -12" stroke="#5aa05a" strokeWidth="1.5" />
        <circle cx="-3" cy="-13" r="3" fill={c} />
        <circle cx="3" cy="-13" r="3" fill={c} />
        <circle cx="0" cy="-16" r="3" fill={c} />
        <circle cx="0" cy="-10.5" r="3" fill={c} />
        <circle cx="0" cy="-13" r="2" fill="#ffd95a" />
      </g>
    </g>
  );
}

function Sky({ id, tint = "#bfe8ff", tint2 = "#fff3d6" }: { id: string; tint?: string; tint2?: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={tint} />
          <stop offset="1" stopColor={tint2} />
        </linearGradient>
      </defs>
      <rect width="300" height="162" fill={`url(#${id}-sky)`} />
    </>
  );
}

function Cloud({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" opacity=".9">
      <ellipse cx="0" cy="0" rx="16" ry="6" />
      <ellipse cx="-6" cy="-5" rx="8" ry="6" />
      <ellipse cx="6" cy="-4" rx="9" ry="6" />
    </g>
  );
}

function Wrap({ id, children }: { id: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 300 162" width="100%" aria-hidden="true">
      <style>{css(id)}</style>
      {children}
    </svg>
  );
}

function Garden({ phase }: { phase: number }) {
  const id = "arta-garden";
  const sunY = phase === 0 ? 118 : phase === 1 ? 58 : 36;
  return (
    <Wrap id={id}>
      <Sky id={id} tint={phase === 0 ? "#ffd6c2" : "#bfe8ff"} tint2={phase === 0 ? "#fff1c9" : "#f3fbe0"} />
      <g className={`${id}-pulse`}>
        <circle cx="240" cy={sunY} r="30" fill="#ffe9a0" opacity=".5" />
        <circle cx="240" cy={sunY} r="20" fill="#ffc94d" />
        <Face x={240} y={sunY} mood="smile" r={9} />
      </g>
      <Cloud x={60} y={30} />
      <Cloud x={150} y={22} s={0.7} />
      <path d="M0 118 Q70 96 150 112 T300 104 V162 H0 Z" fill="#a9dd8c" />
      <path d="M0 134 Q80 118 170 130 T300 126 V162 H0 Z" fill="#82c76f" />
      <rect x="198" y="96" width="5" height="40" fill="#b98a5e" />
      <circle cx="200" cy="86" r="22" fill="#6fbf73" />
      <circle cx="188" cy="94" r="14" fill="#86d08a" />
      <circle cx="212" cy="92" r="13" fill="#5eb066" />
      <circle cx="196" cy="80" r="3" fill="#ff9aa8" />
      <circle cx="208" cy="90" r="3" fill="#ff9aa8" />
      {[20, 46, 74, 110, 140, 230, 262, 286].map((x, i) => (
        <Flower key={x} x={x} y={140 + (i % 3) * 5} c={["#ff8fab", "#ffd166", "#b79cff", "#ff9f68"][i % 4]} id={id} d={i * 0.3} />
      ))}
      {phase === 0 && (
        <>
          <Butterfly id={id} x={90} y={70} c1="#ff9ec7" c2="#ffd1e6" />
          <Butterfly id={id} x={130} y={90} c1="#8ecbff" c2="#cdeaff" cls="fl2" s={0.9} />
        </>
      )}
      {phase === 1 && (
        <>
          <Butterfly id={id} x={92} y={76} c1="#ff9ec7" c2="#ffd1e6" />
          <Butterfly id={id} x={170} y={92} c1="#8ecbff" c2="#cdeaff" cls="fl2" s={0.9} />
        </>
      )}
      {phase >= 2 && (
        <>
          <Butterfly id={id} x={100} y={72} c1="#ff9ec7" c2="#ffd1e6" />
          <Butterfly id={id} x={165} y={82} c1="#8ecbff" c2="#cdeaff" cls="fl2" s={1.2} />
          <path d="M136 98 q8 -6 14 -2" stroke="#fff" strokeWidth="1.5" strokeDasharray="2 3" fill="none" />
        </>
      )}
    </Wrap>
  );
}

function Cover({ phase }: { phase: number }) {
  const id = "arta-cover";
  return (
    <Wrap id={id}>
      <Sky id={id} tint="#e6dcff" tint2="#ffe6f0" />
      <rect y="124" width="300" height="38" fill="#e8c9a0" />
      <rect y="124" width="300" height="3" fill="#d4ad7c" />
      {phase === 0 ? (
        <g className={`${id}-bob`}>
          <rect x="92" y="14" width="116" height="132" rx="8" fill="#9a7fe0" />
          <rect x="86" y="10" width="116" height="132" rx="8" fill="#fff8ee" />
          <rect x="86" y="10" width="116" height="132" rx="8" fill="none" stroke="#e5d6c0" strokeWidth="2" />
          <rect x="96" y="20" width="96" height="22" rx="6" fill="#ffd166" />
          <rect x="106" y="27" width="34" height="8" rx="4" fill="#ff8fab" />
          <rect x="146" y="27" width="36" height="8" rx="4" fill="#8ecbff" />
          <rect x="96" y="50" width="96" height="62" rx="8" fill="#cdeeff" />
          <circle cx="172" cy="64" r="8" fill="#ffd95a" />
          <path d="M96 112 Q120 94 144 108 T192 102 V112 Z" fill="#9ed98a" />
          <Butterfly id={id} x={126} y={80} s={1.6} c1="#ff9ec7" c2="#ffd1e6" />
          <Butterfly id={id} x={160} y={90} s={1.1} c1="#8ecbff" c2="#b9f0d0" cls="fl2" />
          <rect x="96" y="118" width="60" height="6" rx="3" fill="#ffc9dd" />
          <rect x="96" y="128" width="40" height="5" rx="2.5" fill="#d9ccf5" />
        </g>
      ) : (
        <>
          <ellipse cx="81" cy="127" rx="47" ry="4" fill="#b78b60" opacity=".25" />
          <g transform="translate(40 24)">
            <rect x="0" y="0" width="82" height="100" rx="7" fill="#fff8ee" stroke="#e5d6c0" strokeWidth="2" />
            <rect x="8" y="8" width="66" height="16" rx="5" fill="#ffd166" />
            <rect x="14" y="13" width="24" height="6" rx="3" fill="#ff8fab" />
            <rect x="42" y="13" width="26" height="6" rx="3" fill="#8ecbff" />
            <rect x="8" y="30" width="66" height="44" rx="6" fill="#cdeeff" />
            <path d="M8 74 Q28 62 46 72 T74 68 V74 Z" fill="#9ed98a" />
            <Butterfly id={id} x={36} y={52} s={1.2} c1="#ff9ec7" c2="#ffd1e6" />
            <rect x="8" y="80" width="46" height="5" rx="2.5" fill="#ffc9dd" />
            <rect x="8" y="89" width="32" height="4" rx="2" fill="#d9ccf5" />
          </g>
          <g transform="translate(176 40)">
            <path d="M9 89 L13 65 Q17 52 30 50 Q46 50 51 65 L56 89 Z" fill="#ff9f68" />
            <path d="M24 36 H36 V51 Q30 59 24 51 Z" fill="#edb38c" />
            <circle cx="30" cy="22" r="19" fill="#ffd9b8" />
            <path d="M10 20 Q12 -2 30 0 Q50 -2 50 20 Q44 8 30 8 Q16 8 10 20 Z" fill="#6b4a3a" />
            <Face x={30} y={25} mood="joy" r={9} />
            <path d="M17 64 Q10 71 1 73 L-11 72" fill="none" stroke="#ffd9b8" strokeWidth="8" strokeLinecap="round" />
            <path d="M19 59 L13 66" stroke="#ff9f68" strokeWidth="11" strokeLinecap="round" />
          </g>
          <g className={`${id}-pop`}>
            <path d="M150 44 l3 -9 l3 9 l9 3 l-9 3 l-3 9 l-3 -9 l-9 -3 z" fill="#ffd166" />
          </g>
          <Butterfly id={id} x={236} y={32} s={1} c1="#8ecbff" c2="#b9f0d0" cls="fl2" />
          <Butterfly id={id} x={150} y={110} s={1.3} c1="#b79cff" c2="#e0d4ff" />
        </>
      )}
    </Wrap>
  );
}

function FlowerPot({ x, y }: { x: number; y: number }) {
  const flowers = [
    { x: -17, y: -31, color: "#ed7d9e" },
    { x: 1, y: -44, color: "#f5bd4b" },
    { x: 17, y: -33, color: "#b389e0" },
  ];
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-27 2 H27 L21 29 Q0 36 -21 29 Z" fill="#ca704b" stroke="#a75338" strokeWidth="1.5" />
      <path d="M-23 8 H23 L21 14 H-22 Z" fill="#db845d" />
      <path d="M-19 14 L-17 25 Q-13 27 -9 27" fill="none" stroke="#ed9b71" strokeWidth="2" strokeLinecap="round" />
      <ellipse cy="-1" rx="27" ry="6" fill="#c57250" />
      <ellipse cy="-2" rx="23" ry="3.7" fill="#674834" />
      {flowers.map(({ x: dx, y: dy, color }) => (
        <g key={dx}>
          <path d={`M${dx * .54} -2 Q${dx * .62} -23 ${dx} ${dy}`} fill="none" stroke="#3f774e" strokeWidth="2" />
          <g transform={`translate(${dx} ${dy})`}>
            <path d="M0 9 Q-5 3 -12 4 Q-11 12 0 12 M0 14 Q6 7 12 9 Q9 16 0 17" fill="#639f59" />
            <path d="M0 5 C-5 10 -10 4 -6 0 C-12 -5 -6 -10 -2 -7 C1 -13 8 -9 7 -4 C14 -3 12 4 6 5 C6 10 1 10 0 5 Z" fill={color} />
            <circle r="3" fill="#fff1ac" />
          </g>
        </g>
      ))}
      <path d="M-28 0 Q0 7 28 0 L27 6 Q0 13 -27 6 Z" fill="#e2956c" stroke="#a75338" strokeWidth="1.5" />
      <path d="M-24 4 Q0 9 24 4" fill="none" stroke="#f2ac83" strokeWidth="1.5" />
    </g>
  );
}

const childSkin = ["#ffd6b4", "#b77c55"] as const;

function PotFeet({ carrying, mirror = false }: { carrying: boolean; mirror?: boolean }) {
  return (
    <g transform={mirror ? "translate(300 0) scale(-1 1)" : undefined}>
      <path d={carrying ? "M89 115 L80 130 L77 147 M101 115 L108 131 L102 147" : "M86 117 L70 130 L67 147 M99 118 L109 132 L104 147"}
        fill="none" stroke={mirror ? "#506d83" : "#586ba3"} strokeWidth="10" strokeLinejoin="round" strokeLinecap="round" />
      <path d={carrying ? "M74 147 H82 M100 147 H108" : "M64 147 H72 M101 147 H111"}
        stroke={mirror ? "#654932" : "#785550"} strokeWidth="7" strokeLinecap="round" />
    </g>
  );
}

function PotChild({ carrying, strain, mirror = false }: { carrying: boolean; strain: boolean; mirror?: boolean }) {
  const skin = childSkin[mirror ? 1 : 0];
  const shirt = mirror ? "#73b9d3" : "#efbe56";
  return (
    <g transform={mirror ? "translate(300 0) scale(-1 1)" : undefined}>
      <path d={carrying ? "M84 116 Q85 98 90 88 Q101 82 105 93 L107 115 Q96 123 84 116 Z" : "M81 120 Q81 106 95 91 Q105 88 110 99 L105 117 Q96 125 81 120 Z"} fill={shirt} />
      <path d="M95 85 L100 94" stroke={skin} strokeWidth="9" strokeLinecap="round" />
      <circle cx={carrying ? 95 : 104} cy="77" r="13" fill={skin} />
      <g transform={carrying ? undefined : "translate(9 0)"}>
        <path d={mirror ? "M81 78 Q79 62 94 61 Q110 61 109 76 L103 72 L101 74 Q90 68 82 80 Z" :
          "M81 79 Q79 61 96 61 Q111 61 109 74 Q99 72 94 67 Q91 74 81 79 Z"} fill={mirror ? "#633e31" : "#634335"} />
        <Face x={96} y={79} mood={carrying ? "joy" : strain ? "strain" : "think"} r={8} />
      </g>
      <path d={carrying ? "M98 94 Q110 103 124 92 M99 101 Q109 111 128 102" : "M104 99 Q119 116 138 112 M103 105 Q120 121 143 122"}
        fill="none" stroke={skin} strokeWidth="7" strokeLinecap="round" />
      <path d={carrying ? "M94 93 L101 98" : "M101 97 L110 105"} stroke={shirt} strokeWidth="10" strokeLinecap="round" />
    </g>
  );
}

function PotGrip({ carrying, mirror = false }: { carrying: boolean; mirror?: boolean }) {
  const skin = childSkin[mirror ? 1 : 0];
  const x = carrying ? 124 : 138;
  const y = carrying ? 92 : 112;
  return (
    <g transform={mirror ? "translate(300 0) scale(-1 1)" : undefined}>
      <path d={`M${x - 2} ${y} l5 1 M${x + 2} ${y + 10} l6 1`} stroke={skin} strokeWidth="7" strokeLinecap="round" />
      <path d={`M${x + 2} ${y - 1} l-1 3 M${x + 7} ${y + 9} l-1 3`} stroke={mirror ? "#905736" : "#cd9069"} strokeWidth=".8" strokeLinecap="round" />
    </g>
  );
}

function Pot({ phase }: { phase: number }) {
  const id = "arta-pot";
  const carrying = phase >= 2;
  return (
    <Wrap id={id}>
      <Sky id={id} tint="#c8ecff" tint2="#fdf5d8" />
      <Cloud x={70} y={26} />
      <Cloud x={230} y={34} s={0.8} />
      <rect x="0" y="62" width="300" height="12" fill="#f4d9a8" />
      <rect x="20" y="40" width="70" height="26" fill="#ffb4a2" />
      <path d="M14 42 L55 20 L96 42 Z" fill="#e5707e" />
      <rect x="46" y="48" width="18" height="18" fill="#fff3d6" />
      <rect x="0" y="108" width="300" height="54" fill="#bde6a0" />
      <rect x="0" y="108" width="300" height="5" fill="#a7d68a" />
      <path d="M0 120 H300" stroke="#c6eaa9" strokeWidth="1" />
      <ellipse cx="87" cy="151" rx="33" ry="4" fill="#395d35" opacity=".16" />
      <ellipse cx={carrying ? 150 : 166} cy="145" rx={carrying ? 25 : 29} ry="4" fill="#395d35" opacity={carrying ? ".12" : ".24"} />
      {carrying && <ellipse cx="213" cy="151" rx="33" ry="4" fill="#395d35" opacity=".16" />}
      <PotFeet carrying={carrying} />
      {carrying && <PotFeet carrying mirror />}
      <g className={carrying ? `${id}-lift` : undefined}>
        <PotChild carrying={carrying} strain={phase === 1} />
        {carrying && <PotChild carrying strain={false} mirror />}
        <FlowerPot x={carrying ? 150 : 166} y={carrying ? 90 : 111} />
        <PotGrip carrying={carrying} />
        {carrying && <PotGrip carrying mirror />}
      </g>
      {phase === 1 && <ellipse cx="117" cy="72" rx="2" ry="3" fill="#6cb9dc" className={`${id}-drop`} />}
    </Wrap>
  );
}

function Roof({ phase }: { phase: number }) {
  const id = "arta-roof";
  const house = (x: number, y: number, roof: boolean, bird = false) => (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-26" y="0" width="52" height="46" rx="3" fill="#f2c078" />
      <path d="M-26 12 H26 M-26 24 H26 M-26 36 H26" stroke="#d9a35c" strokeWidth="1" />
      <circle cx="0" cy="22" r="9" fill="#5a3a2a" />
      <circle cx="0" cy="22" r="6" fill="#3a2418" />
      {bird && (
        <g className={`${id}-bob`}>
          <circle cx="0" cy="22" r="6" fill="#ffd166" />
          <circle cx="-2" cy="21" r="1" fill="#3a2418" />
          <circle cx="2" cy="21" r="1" fill="#3a2418" />
          <path d="M-1 23 L1 23 L0 25 Z" fill="#ff8a3d" />
        </g>
      )}
      <rect x="-4" y="46" width="8" height="30" fill="#b98a5e" />
      {roof && (
        <>
          <path d="M-32 2 L0 -22 L32 2 Z" fill="#e5707e" />
          <path d="M-22 -4 H22" stroke="#f59aa3" strokeWidth="2" />
        </>
      )}
    </g>
  );
  const oya = (x: number, y: number, mood: "smile" | "strain" | "joy" | "think") => (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-9" y="26" width="7" height="22" rx="3" fill="#6a7fc0" />
      <rect x="2" y="26" width="7" height="22" rx="3" fill="#6a7fc0" />
      <ellipse cx="-6" cy="49" rx="6" ry="3" fill="#8a5a3a" />
      <ellipse cx="6" cy="49" rx="6" ry="3" fill="#8a5a3a" />
      <rect x="-12" y="6" width="24" height="26" rx="9" fill="#b79cff" />
      <circle cx="0" cy="-6" r="13" fill="#ffd9b8" />
      <path d="M-14 -4 Q-14 -22 0 -21 Q14 -22 14 -4 Q8 -13 0 -13 Q-8 -13 -14 -4 Z" fill="#3a2a2a" />
      <circle cx="-15" cy="0" r="5" fill="#3a2a2a" />
      <circle cx="15" cy="0" r="5" fill="#3a2a2a" />
      <circle cx="-15" cy="-4" r="2.5" fill="#ff8fab" />
      <Face x={0} y={-3} mood={mood} r={8} />
    </g>
  );
  return (
    <Wrap id={id}>
      <Sky id={id} tint="#d4f0ff" tint2="#fff0d0" />
      <Cloud x={230} y={26} />
      <rect x="0" y="118" width="300" height="44" fill="#b9e49c" />
      <rect x="150" y="96" width="140" height="10" rx="3" fill="#c98f5e" />
      <rect x="160" y="106" width="8" height="28" fill="#a8744a" />
      <rect x="272" y="106" width="8" height="28" fill="#a8744a" />
      <ellipse cx="80" cy="150" rx="40" ry="5" fill="#000" opacity=".1" />
      {phase === 0 && (
        <>
          {house(70, 70, false)}
          {oya(116, 80, "smile")}
          <rect x="168" y="86" width="64" height="10" rx="2" fill="#e0b27a" />
          <path d="M176 86 V96 M188 86 V96 M200 86 V96 M212 86 V96" stroke="#c98f5e" strokeWidth="1" />
          <rect x="238" y="74" width="30" height="22" rx="3" fill="#ff9f68" />
          <rect x="242" y="78" width="22" height="6" rx="2" fill="#ffd1b0" />
          <g className={`${id}-pop`}>
            <circle cx="146" cy="52" r="3" fill="#fff" />
            <circle cx="154" cy="44" r="5" fill="#fff" />
          </g>
        </>
      )}
      {phase === 1 && (
        <>
          {house(60, 70, false)}
          {oya(110, 80, "think")}
          <rect x="146" y="82" width="86" height="14" rx="2" fill="#e0b27a" />
          <g stroke="#7a5a3a" strokeWidth="1">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <path key={i} d={`M${152 + i * 9} 82 v${i % 3 === 0 ? 8 : 4}`} />
            ))}
          </g>
          <rect x="146" y="75" width="86" height="8" rx="2" fill="#ffd95a" stroke="#e0a800" strokeWidth="1" />
          <path d="M152 75 v4 M161 75 v3 M170 75 v4 M179 75 v3 M188 75 v4 M197 75 v3 M206 75 v4 M215 75 v3" stroke="#a87a00" strokeWidth="1" />
          <path d="M146 90 v-15" stroke="#ff5a5a" strokeWidth="2" />
          <ellipse cx="262" cy="96" rx="24" ry="2" fill="#8d6046" opacity=".28" />
          <path d="M239 86 L273 83 L274 93 H271 L269 96 L266 93 L263 96 L260 93 L257 96 L254 93 L251 96 L248 93 L245 96 L242 93 Z" fill="#cfd8e3" stroke="#8594a4" strokeWidth="1" />
          <path d="M270 86 Q270 82 276 82 H284 Q289 82 289 88 V91 Q289 96 284 96 H274 Q270 96 270 92 Z" fill="#db799f" />
          <rect x="276" y="86" width="8" height="6" rx="2.5" fill="#efd3b2" />
          <path d="M122 92 L146 80" stroke="#ffd9b8" strokeWidth="6" strokeLinecap="round" />
        </>
      )}
      {phase >= 2 && (
        <>
          {house(150, 60, true, true)}
          {oya(78, 82, "joy")}
          <path d="M92 94 L124 74" stroke="#ffd9b8" strokeWidth="6" strokeLinecap="round" />
          <g className={`${id}-pop`}>
            <circle cx="198" cy="48" r="11" fill="#fff" stroke="#6fcf8f" strokeWidth="3" />
            <path d="M193 48 l4 4 l8 -9" stroke="#6fcf8f" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <path d="M120 40 q6 -8 14 -2 M126 34 l2 -6" stroke="#ffd166" strokeWidth="2" fill="none" strokeLinecap="round" />
          <Flower x={230} y={140} c="#ff8fab" id={id} />
          <Flower x={252} y={146} c="#ffd166" id={id} d={0.4} />
        </>
      )}
    </Wrap>
  );
}

export function ArtA({ name, phase }: { name: string; phase: number }) {
  switch (name) {
    case "garden":
      return <Garden phase={phase} />;
    case "cover":
      return <Cover phase={phase} />;
    case "pot":
      return <Pot phase={phase} />;
    case "roof":
      return <Roof phase={phase} />;
    default:
      return null;
  }
}
