import type { ReactNode } from "react";

type Mood = "smile" | "sad" | "think" | "oh";

function Face({ x, y, mood }: { x: number; y: number; mood: Mood }) {
  const mouth =
    mood === "sad"
      ? `M${x - 3} ${y + 5.5} Q${x} ${y + 2.5} ${x + 3} ${y + 5.5}`
      : mood === "oh"
        ? ""
        : mood === "think"
          ? `M${x - 2.5} ${y + 4.5} L${x + 3} ${y + 4}`
          : `M${x - 3.5} ${y + 3.5} Q${x} ${y + 7.5} ${x + 3.5} ${y + 3.5}`;
  return (
    <g>
      <circle cx={x - 3.6} cy={y - 0.5} r="1.3" fill="#3b2a2a" />
      <circle cx={x + 3.6} cy={y - 0.5} r="1.3" fill="#3b2a2a" />
      {mood === "oh" ? (
        <ellipse cx={x} cy={y + 4.5} rx="1.7" ry="2.2" fill="#b4505a" />
      ) : (
        <path d={mouth} stroke="#b4505a" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      )}
      <circle cx={x - 6.2} cy={y + 3} r="1.8" fill="#ff9aa2" opacity=".55" />
      <circle cx={x + 6.2} cy={y + 3} r="1.8" fill="#ff9aa2" opacity=".55" />
    </g>
  );
}

function Kid({
  x,
  y,
  shirt,
  hair,
  mood = "smile",
  skin = "#ffd9b8",
  scale = 1,
  longHair = false,
  walking = false,
  armL = [-9, 12],
  armR = [9, 12],
}: {
  x: number;
  y: number;
  shirt: string;
  hair: string;
  mood?: Mood;
  skin?: string;
  scale?: number;
  longHair?: boolean;
  walking?: boolean;
  armL?: [number, number];
  armR?: [number, number];
}) {
  // x,y = ayak ortası
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="1" rx="12" ry="2.5" fill="#000" opacity=".12" />
      {walking ? (
        <g>
          <path d="M-3 -14 L-7 -5 L-12 0 M3 -14 L10 -8 L13 0" stroke="#6c7bd1" strokeWidth="5" fill="none" strokeLinecap="round" />
          <ellipse cx="-12" cy="0" rx="4.5" ry="2.2" fill="#7a4b3a" />
          <ellipse cx="15" cy="0" rx="4.5" ry="2.2" fill="#7a4b3a" />
        </g>
      ) : (
        <g>
          <rect x="-6" y="-14" width="4.6" height="14" rx="2" fill="#6c7bd1" />
          <rect x="1.4" y="-14" width="4.6" height="14" rx="2" fill="#6c7bd1" />
          <ellipse cx="-4" cy="0" rx="4" ry="2" fill="#7a4b3a" />
          <ellipse cx="4" cy="0" rx="4" ry="2" fill="#7a4b3a" />
        </g>
      )}
      {longHair && <rect x="-10" y="-46" width="20" height="22" rx="8" fill={hair} />}
      <rect x="-9" y="-32" width="18" height="21" rx="7" fill={shirt} />
      <path d={`M-8 -29 L${-8 + armL[0]} ${-29 + armL[1]}`} stroke={shirt} strokeWidth="5" strokeLinecap="round" />
      <path d={`M8 -29 L${8 + armR[0]} ${-29 + armR[1]}`} stroke={shirt} strokeWidth="5" strokeLinecap="round" />
      <circle cx={-8 + armL[0]} cy={-29 + armL[1]} r="2.8" fill={skin} />
      <circle cx={8 + armR[0]} cy={-29 + armR[1]} r="2.8" fill={skin} />
      <circle cx="0" cy="-40" r="11" fill={skin} />
      <path d="M-11 -42 Q-10 -53 0 -52 Q10 -53 11 -42 Q5 -47 0 -46 Q-6 -47 -11 -42Z" fill={hair} />
      <Face x={0} y={-38.5} mood={mood} />
    </g>
  );
}

function Sparkle({ x, y, d = 0, c = "#fff3a8" }: { x: number; y: number; d?: number; c?: string }) {
  return (
    <path
      className="ac-tw"
      style={{ animationDelay: `${d}s`, transformOrigin: `${x}px ${y}px` }}
      d={`M${x} ${y - 5} L${x + 1.5} ${y - 1.5} L${x + 5} ${y} L${x + 1.5} ${y + 1.5} L${x} ${y + 5} L${x - 1.5} ${y + 1.5} L${x - 5} ${y} L${x - 1.5} ${y - 1.5}Z`}
      fill={c}
    />
  );
}

function Frame({ id, sky, ground, children }: { id: string; sky: [string, string]; ground: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 300 162" width="100%" aria-hidden="true">
      <style>{`
        .ac-tw{animation:ac-tw 1.8s ease-in-out infinite}
        @keyframes ac-tw{0%,100%{opacity:.25;transform:scale(.6)}50%{opacity:1;transform:scale(1.1)}}
        .ac-bob{animation:ac-bob 2.4s ease-in-out infinite}
        @keyframes ac-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
        .ac-sway{animation:ac-sway 3s ease-in-out infinite}
        @keyframes ac-sway{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}
        .ac-cloud{animation:ac-cloud 14s linear infinite}
        @keyframes ac-cloud{from{transform:translateX(-30px)}to{transform:translateX(40px)}}
        .ac-hop{animation:ac-hop 1.6s ease-in infinite}
        @keyframes ac-hop{0%{transform:translate(0,-26px);opacity:0}25%{opacity:1}70%{transform:translate(0,0)}100%{transform:translate(0,0);opacity:1}}
        .ac-sew{animation:ac-sew 1s ease-in-out infinite}
        @keyframes ac-sew{0%,100%{transform:translate(0,-3px)}50%{transform:translate(0,3px)}}
        .ac-push{animation:ac-push 3.2s ease-in-out infinite alternate}
        @keyframes ac-push{from{transform:translateX(-8px)}to{transform:translateX(12px)}}
        .ac-spin{animation:ac-spin 1.6s linear infinite}
        @keyframes ac-spin{to{transform:rotate(360deg)}}
        .ac-wave{animation:ac-wave 1s ease-in-out infinite}
        @keyframes ac-wave{0%,100%{transform:rotate(-14deg)}50%{transform:rotate(14deg)}}
        .ac-fly{animation:ac-fly 3.4s ease-in-out infinite}
        @keyframes ac-fly{0%,100%{transform:translate(0,0) rotate(-6deg)}50%{transform:translate(8px,-7px) rotate(6deg)}}
        .ac-snip{animation:ac-snip .7s ease-in-out infinite;transform-origin:0 0}
        @keyframes ac-snip{0%,100%{transform:rotate(0)}50%{transform:rotate(-14deg)}}
        .ac-drift{animation:ac-drift 5s ease-in-out infinite alternate}
        @keyframes ac-drift{from{transform:translateX(0)}to{transform:translateX(-22px)}}
      `}</style>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="1" stopColor={sky[1]} />
        </linearGradient>
      </defs>
      <rect width="300" height="162" fill={`url(#${id}-sky)`} />
      {children}
      <rect x="0" y="0" width="300" height="162" fill="none" stroke={ground} strokeOpacity=".0" />
    </svg>
  );
}

function Cloud({ x, y, s = 1, d = 0 }: { x: number; y: number; s?: number; d?: number }) {
  return (
    <g className="ac-cloud" style={{ animationDelay: `${d}s` }}>
      <g transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" opacity=".9">
        <ellipse cx="0" cy="0" rx="16" ry="6" />
        <circle cx="-6" cy="-5" r="7" />
        <circle cx="5" cy="-7" r="8" />
      </g>
    </g>
  );
}

/* ---------- DÜĞME ---------- */
function ButtonArt({ phase }: { phase: number }) {
  const id = "artc-button";
  const btn = (x: number, y: number, c: string, r = 4.5) => (
    <g>
      <circle cx={x} cy={y} r={r} fill={c} stroke="#ffffff" strokeOpacity=".7" strokeWidth=".8" />
      <circle cx={x - r * 0.28} cy={y - r * 0.28} r=".9" fill="#3b2a2a" />
      <circle cx={x + r * 0.28} cy={y - r * 0.28} r=".9" fill="#3b2a2a" />
      <circle cx={x - r * 0.28} cy={y + r * 0.28} r=".9" fill="#3b2a2a" />
      <circle cx={x + r * 0.28} cy={y + r * 0.28} r=".9" fill="#3b2a2a" />
    </g>
  );
  const puppet = (
    <g>
      <path d="M-13 14 Q0 7 13 14 L16 34 Q0 37 -16 34Z" fill="#ffaf51" stroke="#b75b3f" strokeWidth="1.5" />
      <path d="M-13 18 Q-21 18 -28 9 M13 18 Q21 18 28 9" fill="none" stroke="#b75b3f" strokeWidth="9" strokeLinecap="round" />
      <path d="M-13 18 Q-21 18 -28 9 M13 18 Q21 18 28 9" fill="none" stroke="#ffaf51" strokeWidth="6" strokeLinecap="round" />
      <path d="M-26 9 Q-34 13 -34 7 L-33 3 Q-32 0 -30 4 Q-26 0 -24 6Z M26 9 Q34 13 34 7 L33 3 Q32 0 30 4 Q26 0 24 6Z"
        fill="#ffe2a4" stroke="#b75b3f" strokeWidth="1.3" strokeLinejoin="round" />
      <ellipse cx="0" cy="-4" rx="19" ry="19" fill="#ffe2a4" stroke="#b75b3f" strokeWidth="1.5" />
      <path d="M-18 -10 Q-15 -25 -4 -23 Q4 -28 7 -22 Q16 -23 19 -10 Q9 -11 6 -17 Q-2 -10 -18 -10Z" fill="#9963a7" />
      {btn(-7, -6, "#6fd0c2", 5.4)}
      {btn(7, -6, "#ff7aa8", 5.4)}
      <circle cx="-12" cy="4" r="2.4" fill="#f99aa2" />
      <circle cx="12" cy="4" r="2.4" fill="#f99aa2" />
      <path d="M-6 5 Q0 14 6 5Z" fill="#a63852" />
    </g>
  );
  return (
    <Frame id={id} sky={["#ffe9d6", "#ffd3c4"]} ground="#e8b48a">
      {/* oda: duvar, pencere, raf, zemin */}
      <rect x="0" y="120" width="300" height="42" fill="#e9b98d" />
      <path d="M0 126 H300" stroke="#d99f70" strokeWidth="1" />
      <path d="M0 140 H300" stroke="#d99f70" strokeWidth=".6" opacity=".6" />
      <rect x="196" y="18" width="62" height="52" rx="5" fill="#bfe6ff" stroke="#fff" strokeWidth="4" />
      <path d="M227 18 V70 M196 44 H258" stroke="#fff" strokeWidth="3" />
      <g className="ac-drift" opacity=".9">
        <ellipse cx="240" cy="34" rx="9" ry="3.5" fill="#fff" />
      </g>
      <path d="M190 14 Q198 40 192 74 L200 74 Q206 40 200 14Z" fill="#ff9fb2" opacity=".85" />
      <rect x="24" y="30" width="80" height="5" rx="2.5" fill="#b9825a" />
      <rect x="34" y="14" width="14" height="16" rx="3" fill="#9ad3a7" />
      <rect x="54" y="18" width="12" height="12" rx="3" fill="#ffcf6e" />
      <circle cx="86" cy="22" r="8" fill="#ff9aa2" />
      <path d="M86 14 q4 -6 8 -3" stroke="#6bb36f" strokeWidth="2" fill="none" />
      {/* masa */}
      <rect x="40" y="96" width="200" height="9" rx="3" fill="#c98f5e" />
      <rect x="52" y="105" width="7" height="30" fill="#b57b4d" />
      <rect x="221" y="105" width="7" height="30" fill="#b57b4d" />
      <ellipse cx="150" cy="96" rx="96" ry="1.5" fill="#e3b387" />

      {phase === 0 && (
        <g>
          {/* eski gömlek */}
          <g transform="translate(70 70)">
            <path d="M0 8 L14 0 L22 6 L34 0 L48 8 L42 24 L36 20 L36 26 L12 26 L12 20 L6 24Z" fill="#a9c8f0" stroke="#86a8d6" strokeWidth="1" />
            <path d="M22 6 L24 26" stroke="#86a8d6" strokeWidth="1" />
            {[10, 16, 22].map((yy) => (
              <circle key={yy} cx="24" cy={yy} r="1.6" fill="#fff" stroke="#86a8d6" strokeWidth=".6" />
            ))}
          </g>
          {/* teneke kutu */}
          <g transform="translate(166 70)">
            <rect x="0" y="6" width="34" height="26" rx="4" fill="#ffb86b" />
            <rect x="-2" y="2" width="38" height="8" rx="4" fill="#ff9d3c" />
            <path d="M6 16 H28" stroke="#fff" strokeOpacity=".5" strokeWidth="2" strokeLinecap="round" />
            <circle cx="12" cy="24" r="2" fill="#fff" opacity=".5" />
          </g>
          <g className="ac-hop" style={{ transformOrigin: "184px 66px" }}>{btn(184, 60, "#ff7aa8")}</g>
          <g className="ac-hop" style={{ animationDelay: ".5s" }}>{btn(176, 54, "#6fd0c2", 4)}</g>
          <Sparkle x={202} y={58} d={0.2} />
          {/* dağınık düğmeler */}
          {btn(130, 94, "#ffd24a", 3.5)}
          {btn(140, 96, "#9b8cff", 3)}
          <Kid x={124} y={135} shirt="#ff8fab" hair="#7a4b3a" longHair armL={[10, 6]} armR={[14, -2]} />
          <g className="ac-bob">
            <circle cx="150" cy="84" r="3" fill="#fff" opacity=".0" />
          </g>
        </g>
      )}

      {phase === 1 && (
        <g>
          {/* kukla */}
          <g transform="translate(155 62)">{puppet}</g>
          {/* iğne ve iplik */}
          <g className="ac-sew">
            <path d="M195 40 L178 52" stroke="#6f7892" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="195" cy="40" r="1.2" fill="none" stroke="#6f7892" />
            <path d="M195 40 Q186 26 177 35" stroke="#cc456e" strokeWidth="1" fill="none" />
          </g>
          {/* kutudan düğmeler */}
          <g transform="translate(198 82)">
            <rect x="0" y="6" width="30" height="18" rx="4" fill="#ffb86b" />
            <rect x="-2" y="2" width="34" height="7" rx="3.5" fill="#ff9d3c" />
          </g>
          {btn(205, 78, "#ffd24a", 3.5)}
          {btn(216, 80, "#9b8cff", 3.5)}
          <Kid x={112} y={135} shirt="#ff8fab" hair="#7a4b3a" longHair armL={[24, -4]} armR={[22, -10]} />
          <Sparkle x={160} y={50} d={0} />
          <Sparkle x={124} y={72} d={0.7} c="#ffd1e6" />
          <Sparkle x={186} y={72} d={1.2} />
        </g>
      )}

      {phase >= 2 && (
        <g>
          {/* kukla bitmiş */}
          <g transform="translate(150 60)">
            <g className="ac-bob">{puppet}</g>
          </g>
          <Sparkle x={122} y={52} d={0} />
          <Sparkle x={182} y={46} d={0.6} />
          <Sparkle x={150} y={36} d={1.1} c="#ffd1e6" />
          {/* kutu: bir kısmı hâlâ dolu */}
          <g transform="translate(60 76)">
            <rect x="0" y="6" width="30" height="18" rx="4" fill="#ffb86b" />
            <rect x="-2" y="2" width="34" height="7" rx="3.5" fill="#ff9d3c" />
          </g>
          {btn(70, 74, "#ffd24a", 3.5)}
          {btn(80, 76, "#9b8cff", 3)}
          <Kid x={214} y={135} shirt="#ff8fab" hair="#7a4b3a" longHair armL={[-14, 4]} armR={[-6, 0]} />
        </g>
      )}
    </Frame>
  );
}

/* ---------- UÇURTMA ---------- */
function KiteArt({ phase }: { phase: number }) {
  const id = "artc-kite";
  const ruler = (x: number, y: number, rot = 0) => (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect x="0" y="0" width="52" height="8" rx="1.5" fill="#ffe27a" stroke="#e8c04a" strokeWidth=".8" />
      {Array.from({ length: 12 }).map((_, i) => (
        <path key={i} d={`M${4 + i * 4} 0 V${i % 2 ? 3 : 5}`} stroke="#b88a1c" strokeWidth=".7" />
      ))}
    </g>
  );
  return (
    <Frame id={id} sky={["#bfe8ff", "#e9f7ff"]} ground="#9fd28a">
      <circle cx="262" cy="28" r="13" fill="#fff0a0" />
      <circle cx="262" cy="28" r="18" fill="#fff0a0" opacity=".3" />
      <Cloud x={60} y={26} s={1} />
      <Cloud x={160} y={42} s={0.8} d={-4} />
      {/* tepe ve çim */}
      <path d="M0 112 Q70 88 150 108 T300 104 V162 H0Z" fill="#a8dc8f" />
      <path d="M0 130 Q90 114 180 130 T300 126 V162 H0Z" fill="#8ccf78" />
      {[20, 70, 120, 240, 280].map((x, i) => (
        <g key={x}>
          <path d={`M${x} 150 v-6`} stroke="#5fae55" strokeWidth="1.5" />
          <circle cx={x} cy="143" r="2.6" fill={["#ff9aa2", "#fff", "#ffd24a", "#c9a0ff", "#ff9aa2"][i]} />
        </g>
      ))}
      {/* ağaç */}
      <rect x="268" y="82" width="8" height="30" rx="3" fill="#b57b4d" />
      <circle cx="272" cy="76" r="18" fill="#7ccf8a" />
      <circle cx="262" cy="84" r="11" fill="#92dba0" />

      {phase === 0 && (
        <g>
          {/* çalışma masası */}
          <rect x="82" y="104" width="130" height="8" rx="3" fill="#c98f5e" />
          <rect x="92" y="112" width="6" height="28" fill="#b57b4d" />
          <rect x="196" y="112" width="6" height="28" fill="#b57b4d" />
          {/* kağıt */}
          <path d="M120 100 L150 86 L180 100 L150 108Z" fill="#ff9fb2" />
          {/* eşit olmayan çıtalar */}
          <rect x="112" y="97" width="46" height="3" rx="1.5" fill="#e0b070" transform="rotate(-8 112 97)" />
          <rect x="148" y="92" width="34" height="3" rx="1.5" fill="#e0b070" transform="rotate(12 148 92)" />
          <rect x="108" y="102" width="26" height="3" rx="1.5" fill="#e0b070" />
          {/* cetvel kenarda duruyor, kullanılmıyor */}
          {ruler(40, 126, -10)}
          {/* makas kesiyor */}
          <g transform="translate(176 92)">
            <g className="ac-snip">
              <path d="M0 0 L16 -6" stroke="#9aa5b4" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="-3" cy="2" r="3" fill="none" stroke="#ff7a8a" strokeWidth="1.6" />
            </g>
            <g>
              <path d="M0 0 L16 5" stroke="#9aa5b4" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="-3" cy="-2" r="3" fill="none" stroke="#ff7a8a" strokeWidth="1.6" />
            </g>
          </g>
          <Kid x={70} y={140} shirt="#5fb0ff" hair="#4a3224" mood="oh" armL={[10, 6]} armR={[22, -6]} />
          <Sparkle x={104} y={88} d={0} />
          {/* uçurtma özlemi: uzaktaki bir uçurtma */}
          <g className="ac-fly" style={{ transformOrigin: "220px 50px" }}>
            <path d="M220 36 L232 50 L220 70 L208 50Z" fill="#ffd24a" />
            <path d="M220 36 V70 M208 50 H232" stroke="#fff" strokeOpacity=".7" strokeWidth=".8" />
            <path d="M220 70 q-4 8 2 14 q-6 6 0 12" stroke="#ff7aa8" strokeWidth="1.4" fill="none" />
          </g>
        </g>
      )}

      {phase === 1 && (
        <g>
          <g transform="translate(217 57) rotate(-13)">
            <path d="M0 -24 L21 -1 L-7 23 L-25 -1Z" fill="#ff9fb2" stroke="#ac4f72" strokeWidth="1.6" />
            <path d="M0 -24 L-7 23 M-25 -1 L21 -1" stroke="#885338" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M-7 23 q-3 5 3 8" stroke="#ac4f72" strokeWidth="1.6" fill="none" />
          </g>
          {/* Çıtalar aynı çizgiden başlar. Cetvel masanın üzerinde durur. */}
          <rect x="105" y="125" width="7" height="25" fill="#98674b" />
          <rect x="236" y="125" width="7" height="25" fill="#98674b" />
          <rect x="98" y="89" width="152" height="41" rx="4" fill="#ffe2b7" stroke="#9b6549" strokeWidth="2" />
          <path d="M100 126 H248" stroke="#ba8564" strokeWidth="3" />
          <path d="M114 94 V116" stroke="#7d5c4b" strokeWidth="1.5" strokeDasharray="2 2" />
          <rect x="114" y="96" width="117" height="7" rx="1.5" fill="#a95c32" />
          <rect x="114" y="108" width="68" height="7" rx="1.5" fill="#a95c32" />
          <path d="M118 98 H228 M118 110 H179" stroke="#e4a16a" strokeWidth="1" strokeLinecap="round" />
          <path d="M182 111 H231" stroke="#875239" strokeWidth="1.2" strokeDasharray="3 3" opacity=".65" />
          {ruler(190, 117)}
          <Kid x={76} y={145} shirt="#5fb0ff" hair="#4a3224" mood="think" armL={[-5, 9]} armR={[18, -3]} />
        </g>
      )}

      {phase >= 2 && (
        <g>
          {/* solda: eğri uçurtma, sağda: yeni düzgün iskelet */}
          <g transform="translate(90 112) rotate(-10)">
            <path d="M0 -26 L17 -4 L-6 20 L-20 -4Z" fill="#ff9fb2" stroke="#e46f8a" strokeWidth="1.2" />
            <path d="M0 -26 L-6 20 M-20 -4 L17 -4" stroke="#c99250" strokeWidth="2" strokeLinecap="round" />
          </g>
          <g transform="translate(206 108)">
            <path d="M0 -34 L22 -8 L0 28 L-22 -8Z" fill="#8fe0b0" stroke="#4fb27a" strokeWidth="1.2" />
            <path d="M0 -34 V28 M-22 -8 H22" stroke="#c99250" strokeWidth="2" strokeLinecap="round" />
            <path d="M0 28 q-5 8 1 14 q-5 5 0 10" stroke="#ffd24a" strokeWidth="1.6" fill="none" />
          </g>
          {ruler(170, 140, 0)}
          <Kid x={148} y={140} shirt="#5fb0ff" hair="#4a3224" mood="think" armL={[-12, 4]} armR={[12, -8]} />
          <g className="ac-bob">
            <circle cx="140" cy="76" r="2.2" fill="#fff" />
            <circle cx="148" cy="68" r="3.4" fill="#fff" />
            <ellipse cx="160" cy="54" rx="16" ry="9" fill="#fff" stroke="#cfe3f3" strokeWidth="1" />
            <circle cx="153" cy="54" r="1.6" fill="#6a8fb3" />
            <circle cx="160" cy="54" r="1.6" fill="#6a8fb3" />
            <circle cx="167" cy="54" r="1.6" fill="#6a8fb3" />
          </g>
        </g>
      )}
    </Frame>
  );
}

/* ---------- BİSİKLET ---------- */
function Bike({ x, y, flat = false, moving = !flat, chainOff = false, scale = 1, color = "#ff7aa8" }: {
  x: number; y: number; flat?: boolean; moving?: boolean; chainOff?: boolean; scale?: number; color?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="2" rx="30" ry="3" fill="#000" opacity=".12" />
      <circle cx="-20" cy="-12" r="12" fill="none" stroke="#3e3f53" strokeWidth="3" />
      {flat ? (
        <g>
          <path d="M20 -24 C27 -24 31 -19 31 -12 Q31 -8 36 -3 Q37 0 33 0 H7 Q3 0 4 -3 Q9 -8 9 -12 C9 -19 13 -24 20 -24Z"
            fill="#3e3f53" />
          <circle cx="20" cy="-12" r="8" fill="#fff6df" stroke="#a2a5b1" strokeWidth="1" />
          <path d="M20 -19 V-5 M13 -12 H27 M9 -2 H31" stroke="#717285" strokeWidth="1" strokeLinecap="round" />
        </g>
      ) : <circle cx="20" cy="-12" r="12" fill="none" stroke="#3e3f53" strokeWidth="3" />}
      <g className={moving ? "ac-spin" : undefined} style={{ transformOrigin: "-20px -12px" }}>
        <path d="M-20 -22 V-2 M-30 -12 H-10" stroke="#717285" strokeWidth="1" />
      </g>
      <path d="M-20 -12 L-4 -12 L8 -28 L-8 -28Z" fill="none" stroke={color} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M20 -12 L8 -28 L10 -34" stroke={color} strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M5 -34 H15" stroke="#3e3f53" strokeWidth="3" strokeLinecap="round" />
      <path d="M-8 -28 L-9 -33 M-13 -33 H-4" stroke="#4a4a5e" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="-4" cy="-12" r="3" fill="#ffd24a" />
      {chainOff && <path d="M-4 -9 Q-12 2 -22 -2" stroke="#6b6b7e" strokeWidth="1.6" fill="none" />}
    </g>
  );
}

function BikeArt({ phase }: { phase: number }) {
  const id = "artc-bike";
  return (
    <Frame id={id} sky={phase === 0 ? ["#c8ecff", "#f0fbff"] : ["#ffd6a5", "#ffe9cf"]} ground="#9fd28a">
      {phase === 0 ? (
        <g>
          <circle cx="40" cy="30" r="12" fill="#fff0a0" />
          <Cloud x={150} y={30} />
        </g>
      ) : (
        <g>
          <circle cx="250" cy="76" r="16" fill="#ffb86b" />
          <circle cx="250" cy="76" r="24" fill="#ffb86b" opacity=".3" />
          <Cloud x={100} y={30} s={0.9} />
        </g>
      )}
      {/* tepe */}
      <path d="M0 96 Q80 76 160 92 T300 88 V162 H0Z" fill={phase === 0 ? "#a8dc8f" : "#b9c97a"} />
      {/* ağaçlar */}
      {[24, 270].map((x) => (
        <g key={x}>
          <rect x={x - 3} y="72" width="6" height="22" rx="2" fill="#b57b4d" />
          <circle cx={x} cy="66" r="14" fill={phase === 0 ? "#7ccf8a" : "#9fbf6a"} />
        </g>
      ))}
      {/* patika */}
      <path d="M0 140 Q100 112 300 124 V150 Q130 140 0 162Z" fill="#f2d9a8" />
      <path d="M0 148 Q100 128 300 134" stroke="#e5c68d" strokeWidth="1" fill="none" strokeDasharray="6 5" />

      {phase === 0 && (
        <g>
          {/* uzaklaşan grup */}
          <g className="ac-drift" style={{ animationDuration: "6s" }}>
            <g transform="translate(250 112) scale(.55)">
              <Bike x={0} y={0} color="#6fd0c2" />
              <Kid x={0} y={-12} shirt="#ffd24a" hair="#4a3224" />
            </g>
            <g transform="translate(226 114) scale(.6)">
              <Bike x={0} y={0} color="#9b8cff" />
              <Kid x={0} y={-12} shirt="#ff8fab" hair="#7a4b3a" longHair />
            </g>
          </g>
          {/* bozuk bisiklet */}
          <Bike x={92} y={134} flat chainOff color="#ff7aa8" />
          {/* alet kutusu ve cıvata */}
          <rect x="150" y="128" width="22" height="12" rx="2" fill="#ff7a5a" />
          <rect x="156" y="124" width="10" height="5" rx="2" fill="none" stroke="#c9553a" strokeWidth="1.6" />
          <circle cx="182" cy="140" r="2" fill="#9aa5b4" />
          <Kid x={132} y={140} shirt="#c9a0ff" hair="#3b2a2a" mood="sad" longHair armL={[-8, 8]} armR={[-14, 0]} />
          <g className="ac-bob">
            <path d="M126 82 q-3 -8 3 -10 q8 -2 8 5 q0 4 -4 6" stroke="#fff" strokeWidth="0" fill="none" />
            <path d="M138 96 q2 6 0 8 q-3 -2 0 -8Z" fill="#8fd0ff" />
          </g>
        </g>
      )}

      {phase >= 1 && (
        <g>
          {/* uzakta ev ve ışık */}
          <g transform="translate(236 70)">
            <rect x="0" y="8" width="30" height="22" rx="2" fill="#ffd1a8" />
            <path d="M-4 10 L15 -6 L34 10Z" fill="#e8806a" />
            <rect x="12" y="16" width="8" height="14" rx="1" fill="#b57b4d" />
            <rect x="3" y="14" width="6" height="6" fill="#fff3a8" />
          </g>
          <g className="ac-push">
            <path d="M85 112 H108 M93 119 H107" stroke="#7f7965" strokeWidth="1.6" strokeLinecap="round" />
            <Bike x={142} y={138} scale={1.15} flat moving color="#dd4080" />
            <Kid x={132} y={138} shirt="#5fb0ff" hair="#4a3224" walking armL={[-10, 8]} armR={[19, -10]} />
          </g>
          <Kid x={211} y={138} shirt="#c9a0ff" hair="#3b2a2a" mood={phase >= 2 ? "smile" : "think"} longHair walking armL={[-8, 8]} armR={[7, 8]} />
          {phase >= 2 && (
            <g>
              <Sparkle x={180} y={84} d={0} c="#ffd1e6" />
              <Sparkle x={230} y={91} d={0.6} />
              <Sparkle x={196} y={72} d={1.1} c="#fff3a8" />
            </g>
          )}
        </g>
      )}
    </Frame>
  );
}

/* ---------- EVLER ---------- */
function House({ x, y, wall, roof, door = "#b57b4d", lit = false }: { x: number; y: number; wall: string; roof: string; door?: string; lit?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="0" y="22" width="64" height="48" rx="3" fill={wall} />
      <path d="M-6 26 L32 -4 L70 26Z" fill={roof} />
      <rect x="46" y="2" width="8" height="16" fill="#c98f5e" />
      <rect x="26" y="40" width="13" height="30" rx="2" fill={door} />
      <circle cx="36" cy="56" r="1.2" fill="#ffd24a" />
      <rect x="6" y="34" width="14" height="14" rx="2" fill={lit ? "#fff3a8" : "#bfe6ff"} stroke="#fff" strokeWidth="2" />
      <rect x="44" y="34" width="14" height="14" rx="2" fill="#bfe6ff" stroke="#fff" strokeWidth="2" />
    </g>
  );
}

function HomesArt({ phase }: { phase: number }) {
  const id = "artc-homes";
  return (
    <Frame id={id} sky={["#c8ecff", "#fff4dc"]} ground="#a8dc8f">
      <circle cx="40" cy="26" r="12" fill="#fff0a0" />
      <Cloud x={150} y={24} s={0.9} />
      <Cloud x={250} y={40} s={0.7} d={-5} />
      <rect x="0" y="100" width="300" height="62" fill="#a8dc8f" />
      <path d="M0 132 H300 V150 H0Z" fill="#f2d9a8" />
      <path d="M0 141 H300" stroke="#e5c68d" strokeWidth="1" strokeDasharray="8 6" />

      {phase === 0 && (
        <g>
          <House x={20} y={36} wall="#ffd1a8" roof="#e8806a" />
          <House x={150} y={36} wall="#c9e4ff" roof="#6f8fe0" lit />
          {/* çit */}
          <path d="M100 100 H140" stroke="#fff" strokeWidth="3" />
          {[102, 112, 122, 132].map((x) => (
            <rect key={x} x={x} y="92" width="4" height="16" rx="1.5" fill="#fff" />
          ))}
          {/* aile yürüyor */}
          <g className="ac-drift" style={{ animationDuration: "7s", animationDirection: "alternate-reverse" }}>
            <Kid x={92} y={146} shirt="#ff8fab" hair="#7a4b3a" longHair scale={1.05} />
            <Kid x={122} y={147} shirt="#5fb0ff" hair="#3b2a2a" scale={1.1} />
            <Kid x={108} y={148} shirt="#ffd24a" hair="#4a3224" scale={0.75} armL={[-8, 8]} armR={[8, 8]} />
          </g>
          {/* pencerede el sallayan komşu */}
          <g transform="translate(187 76)">
            <circle cx="0" cy="0" r="4.5" fill="#ffd9b8" />
            <path d="M-4.5 -1 Q0 -7 4.5 -1 Q2 -3 0 -3 Q-2 -3 -4.5 -1Z" fill="#9aa5b4" />
            <g className="ac-wave" style={{ transformOrigin: "6px 4px" }}>
              <circle cx="9" cy="-4" r="2" fill="#ffd9b8" />
              <path d="M6 4 L9 -4" stroke="#ffd9b8" strokeWidth="2" strokeLinecap="round" />
            </g>
          </g>
        </g>
      )}

      {phase === 1 && (
        <g>
          <House x={30} y={32} wall="#ffd1a8" roof="#e8806a" />
          <House x={190} y={44} wall="#c9e4ff" roof="#6f8fe0" lit />
          {/* ağaç */}
          <rect x="136" y="70" width="7" height="34" rx="2" fill="#b57b4d" />
          <circle cx="140" cy="62" r="18" fill="#7ccf8a" />
          <circle cx="132" cy="70" r="10" fill="#92dba0" />
          {/* aile kapıda, ikinci evi gösteriyor */}
          <Kid x={64} y={118} shirt="#ff8fab" hair="#7a4b3a" longHair scale={0.9} armL={[-6, 10]} armR={[10, 2]} />
          <Kid x={82} y={120} shirt="#5fb0ff" hair="#3b2a2a" scale={0.95} armR={[18, -4]} />
          <Kid x={100} y={121} shirt="#ffd24a" hair="#4a3224" scale={0.7} mood="oh" armR={[12, -8]} />
          <path d="M112 112 q10 -10 20 0" stroke="#ff9aa2" strokeWidth="2" fill="none" strokeLinecap="round" strokeDasharray="3 4" />
          <Sparkle x={216} y={34} d={0.3} />
        </g>
      )}

      {phase >= 2 && (
        <g>
          <House x={36} y={40} wall="#ffd1a8" roof="#e8806a" lit />
          <House x={200} y={40} wall="#c9e4ff" roof="#6f8fe0" lit />
          {/* ortada ortak çit ve çiçekler */}
          <path d="M104 106 H196" stroke="#fff" strokeWidth="3" />
          {[106, 120, 134, 148, 162, 176, 190].map((x) => (
            <rect key={x} x={x} y="98" width="4" height="16" rx="1.5" fill="#fff" />
          ))}
          {[112, 142, 182].map((x, i) => (
            <g key={x}>
              <path d={`M${x} 114 v-8`} stroke="#5fae55" strokeWidth="1.5" />
              <circle cx={x} cy="104" r="3" fill={["#ff9aa2", "#ffd24a", "#c9a0ff"][i]} />
            </g>
          ))}
          {/* komşular el sallıyor, çocuklar birlikte oynuyor */}
          <Kid x={92} y={134} shirt="#ff8fab" hair="#7a4b3a" longHair scale={0.95} armL={[-6, 10]} armR={[8, -12]} />
          <Kid x={110} y={136} shirt="#ffd24a" hair="#4a3224" scale={0.75} />
          <Kid x={190} y={136} shirt="#6fd0c2" hair="#3b2a2a" scale={0.75} armL={[-8, -6]} />
          <Kid x={216} y={134} shirt="#9b8cff" hair="#8a5a3a" scale={0.95} armL={[-8, -12]} armR={[6, 10]} />
          {/* top */}
          <g className="ac-bob">
            <circle cx="150" cy="122" r="5" fill="#ff7aa8" />
            <path d="M145 122 H155 M150 117 V127" stroke="#fff" strokeWidth="1" />
          </g>
          <Sparkle x={150} y={80} d={0} c="#ffd1e6" />
          <Sparkle x={130} y={92} d={0.7} />
          <Sparkle x={172} y={90} d={1.2} />
        </g>
      )}
    </Frame>
  );
}

export function ArtC({ name, phase }: { name: string; phase: number }) {
  const p = Number.isFinite(phase) ? phase : 0;
  if (name === "button") return <ButtonArt phase={p} />;
  if (name === "kite") return <KiteArt phase={p} />;
  if (name === "bike") return <BikeArt phase={p} />;
  if (name === "homes") return <HomesArt phase={p} />;
  return null;
}
