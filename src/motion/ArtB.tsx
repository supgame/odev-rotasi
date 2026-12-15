import type { ReactNode } from "react";

const P = "artb-";

function Face({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle cx="-4" cy="0" r="1.5" fill="#3b2f4a" />
      <circle cx="4" cy="0" r="1.5" fill="#3b2f4a" />
      <circle cx="-7" cy="3" r="2" fill="#ff9fb0" opacity=".6" />
      <circle cx="7" cy="3" r="2" fill="#ff9fb0" opacity=".6" />
      <path d="M-3 3.5 Q0 7 3 3.5" fill="none" stroke="#3b2f4a" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  );
}

function Kid({ x, y, shirt, hair, s = 1 }: { x: number; y: number; shirt: string; hair: string; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-9" y="10" width="18" height="20" rx="7" fill={shirt} />
      <rect x="-7" y="29" width="5" height="9" rx="2" fill="#5b6bb5" />
      <rect x="2" y="29" width="5" height="9" rx="2" fill="#5b6bb5" />
      <path d="M-8 38h7v-3h-4q-3 0-3 3ZM1 38h7q0-3-3-3H1Z" fill="#3d3d4d" />
      <circle cx="0" cy="0" r="11" fill="#ffd9b8" />
      <path d="M-11 0 Q-10 -13 0 -12 Q10 -13 11 0 Q5 -6 -2 -6 Q-8 -5 -11 0Z" fill={hair} />
      <Face x={0} y={1} />
    </g>
  );
}

function Scene({ id, css, children, bg = ["#d9f0ff", "#fdf1d6"] }: { id: string; css: string; children: ReactNode; bg?: [string, string] }) {
  return (
    <svg viewBox="0 0 300 162" width="100%" aria-hidden="true">
      <defs>
        <linearGradient id={`${P}${id}-bg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={bg[0]} />
          <stop offset="1" stopColor={bg[1]} />
        </linearGradient>
      </defs>
      <style>{css}</style>
      <rect width="300" height="162" rx="10" fill={`url(#${P}${id}-bg)`} />
      {children}
    </svg>
  );
}

const STAR = "M0 -6 l1.8 4 4.2 .6 -3 3 .8 4.2 -3.8 -2 -3.8 2 .8 -4.2 -3 -3 4.2 -.6z";

function Puppet() {
  const css = `
.${P}pu-l{animation:${P}pu-sw 1.6s ease-in-out infinite;transform-origin:110px 40px}
.${P}pu-r{animation:${P}pu-sw 1.6s ease-in-out infinite reverse;transform-origin:190px 40px}
.${P}pu-c{animation:${P}pu-op 3s ease-in-out infinite alternate}
.${P}pu-s{animation:${P}pu-tw 1.4s ease-in-out infinite}
@keyframes ${P}pu-sw{0%,100%{transform:rotate(-9deg)}50%{transform:rotate(9deg)}}
@keyframes ${P}pu-op{from{transform:scaleX(1)}to{transform:scaleX(.7)}}
@keyframes ${P}pu-tw{0%,100%{opacity:.3}50%{opacity:1}}`;
  return (
    <Scene id="pu" css={css} bg={["#ffe6cf", "#f9c9d6"]}>
      <rect x="40" y="26" width="220" height="104" rx="6" fill="#7a4b8f" />
      <rect x="52" y="36" width="196" height="84" rx="4" fill="#ffd98a" />
      <circle cx="220" cy="52" r="10" fill="#fff3b0" />
      <g className={`${P}pu-s`} transform="translate(82 52)"><path d={STAR} fill="#fff" /></g>
      <rect x="60" y="100" width="180" height="20" fill="#8fd18a" />
      <g className={`${P}pu-l`}>
        <line x1="110" y1="40" x2="110" y2="66" stroke="#9a7b4f" strokeWidth="1.5" />
        <circle cx="110" cy="76" r="13" fill="#ff8f7a" />
        <circle cx="102" cy="66" r="4" fill="#ff8f7a" /><circle cx="118" cy="66" r="4" fill="#ff8f7a" />
        <Face x={110} y={75} />
        <rect x="100" y="88" width="20" height="26" rx="8" fill="#6ec1e4" />
      </g>
      <g className={`${P}pu-r`}>
        <line x1="190" y1="40" x2="190" y2="66" stroke="#9a7b4f" strokeWidth="1.5" />
        <circle cx="190" cy="76" r="13" fill="#ffe08a" />
        <path d="M178 72 Q190 56 202 72 Z" fill="#a46bd1" />
        <Face x={190} y={79} />
        <rect x="180" y="90" width="20" height="24" rx="8" fill="#a78bfa" />
      </g>
      <g className={`${P}pu-c`} style={{ transformOrigin: "24px 70px" }}>
        <path d="M44 26 Q70 70 44 130 L24 130 L24 26Z" fill="#e0526b" />
        <path d="M36 30 Q58 70 36 126" fill="none" stroke="#b83a52" strokeWidth="2" />
      </g>
      <g className={`${P}pu-c`} style={{ transformOrigin: "276px 70px" }}>
        <path d="M256 26 Q230 70 256 130 L276 130 L276 26Z" fill="#e0526b" />
        <path d="M264 30 Q242 70 264 126" fill="none" stroke="#b83a52" strokeWidth="2" />
      </g>
      <rect x="30" y="130" width="240" height="12" rx="4" fill="#8a5a3c" />
      <rect x="116" y="141" width="68" height="16" rx="4" fill="#fff6e0" stroke="#e9b44c" strokeWidth="1.5" />
      <rect x="124" y="146" width="30" height="3" rx="1.5" fill="#d8c9a8" />
      <circle cx="170" cy="149" r="4" fill="none" stroke="#c9b17a" strokeWidth="1.5" />
    </Scene>
  );
}

function Bus() {
  const css = `
.${P}bu-b{animation:${P}bu-m 6s ease-in-out infinite alternate}
.${P}bu-w{animation:${P}bu-r 1s linear infinite;transform-box:fill-box;transform-origin:center}
.${P}bu-c{animation:${P}bu-cl 9s linear infinite}
.${P}bu-k{animation:${P}bu-wv 1s ease-in-out infinite}
@keyframes ${P}bu-m{from{transform:translateX(-30px)}to{transform:translateX(0)}}
@keyframes ${P}bu-r{to{transform:rotate(360deg)}}
@keyframes ${P}bu-cl{from{transform:translateX(-60px)}to{transform:translateX(320px)}}
@keyframes ${P}bu-wv{0%,100%{transform:rotate(-15deg)}50%{transform:rotate(20deg)}}`;
  const wheel = (cx: number) => (
    <g>
      <circle cx={cx} cy="122" r="12" fill="#3d3d4d" />
      <g className={`${P}bu-w`}>
        <circle cx={cx} cy="122" r="6" fill="#c9ccd6" />
        <line x1={cx} y1="116" x2={cx} y2="128" stroke="#7d8597" strokeWidth="2" />
      </g>
    </g>
  );
  return (
    <Scene id="bu" css={css} bg={["#ffe9b8", "#cdeec4"]}>
      <circle cx="240" cy="30" r="14" fill="#ffd24a" />
      <g className={`${P}bu-c`}><ellipse cx="30" cy="30" rx="22" ry="8" fill="#fff" /><ellipse cx="42" cy="26" rx="12" ry="8" fill="#fff" /></g>
      <path d="M0 100 Q80 80 160 98 T300 92 V162 H0Z" fill="#a8dd8f" />
      <rect x="0" y="112" width="300" height="30" fill="#7d8597" />
      <line x1="0" y1="127" x2="300" y2="127" stroke="#fff" strokeWidth="2" strokeDasharray="12 10" />
      <g transform="translate(212 70)">
        <rect x="-3" y="0" width="6" height="42" fill="#8a6a4a" />
        <circle cx="0" cy="-2" r="12" fill="#ffb4c0" />
        <rect x="-5" y="-6" width="10" height="3" rx="1.5" fill="#e0526b" />
      </g>
      <g transform="translate(254 71)">
        <rect x="-8" y="10" width="16" height="22" rx="6" fill="#ffb74a" />
        <circle cx="0" cy="0" r="10" fill="#ffd9b8" />
        <path d="M-10 0 Q-9 -12 0 -11 Q9 -12 10 0 Q4 -5 -2 -5 Q-7 -4 -10 0Z" fill="#6b4226" />
        <Face x={0} y={1} s={0.9} />
        <rect x="-6" y="32" width="5" height="9" rx="2" fill="#5b6bb5" /><rect x="1" y="32" width="5" height="9" rx="2" fill="#5b6bb5" />
        <path d="M-7 41h7v-3h-4q-3 0-3 3ZM0 41h7q0-3-3-3H0Z" fill="#3d3d4d" />
        <rect x="-13" y="15" width="7" height="14" rx="3" fill="#5ec2b7" />
        <g transform="translate(6 14)">
          <g className={`${P}bu-k`}><path d="M0 0L9 0L14-8" fill="none" stroke="#ffd9b8" strokeWidth="5" strokeLinecap="round" /></g>
        </g>
      </g>
      <g className={`${P}bu-b`}>
        <rect x="30" y="68" width="150" height="52" rx="12" fill="#ffc83d" />
        <rect x="30" y="100" width="150" height="6" fill="#f2a516" />
        <rect x="40" y="76" width="26" height="22" rx="4" fill="#dff4ff" />
        <rect x="72" y="76" width="26" height="22" rx="4" fill="#dff4ff" />
        <rect x="104" y="76" width="26" height="22" rx="4" fill="#dff4ff" />
        <rect x="138" y="76" width="34" height="38" rx="4" fill="#bfe6fa" />
        <circle cx="53" cy="90" r="5" fill="#ffd9b8" /><circle cx="85" cy="90" r="5" fill="#ffd9b8" />
        <path d="M47 88 Q53 80 59 88Z" fill="#c45a8a" /><path d="M79 88 Q85 80 91 88Z" fill="#3b7dd8" />
        <circle cx="176" cy="108" r="4" fill="#fff3a0" />
        {wheel(58)}
        {wheel(148)}
      </g>
    </Scene>
  );
}

function Birds({ phase }: { phase: number }) {
  const css = `
.${P}bi-h{animation:${P}bi-h 1.4s ease-in-out infinite}
.${P}bi-s{animation:${P}bi-sun 2.4s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:center}
@keyframes ${P}bi-h{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes ${P}bi-sun{from{transform:scale(.9)}to{transform:scale(1.1)}}`;
  const puddles = phase === 0;
  const tree = puddles ? "#6fa56a" : "#7bd070";
  const bird = (x: number, y: number, c: string, d = "0s") => (
    <g className={`${P}bi-h`} style={{ animationDelay: d }}>
      <g transform={`translate(${x} ${y})`}>
        <ellipse cx="0" cy="0" rx="13" ry="10" fill={c} />
        <ellipse cx="-3" cy="3" rx="7" ry="5" fill="#fff3dc" />
        <path d="M-12 -2 L-22 -8 L-20 2Z" fill="#b57a45" />
        <path d="M-4 -2 Q-12 -10 -2 -8Z" fill="#a8693a" />
        <circle cx="8" cy="-8" r="7" fill={c} />
        <circle cx="10" cy="-9" r="1.5" fill="#2e2438" />
        <path d="M14 -7 L20 -5 L14 -3Z" fill="#ffa43a" />
        <circle cx="8" cy="-5" r="1.8" fill="#ff9fb0" opacity=".7" />
        <line x1="-2" y1="9" x2="-2" y2="14" stroke="#e08a2e" strokeWidth="1.5" /><line x1="4" y1="9" x2="4" y2="14" stroke="#e08a2e" strokeWidth="1.5" />
      </g>
    </g>
  );
  return (
    <Scene id="bi" css={css} bg={puddles ? ["#b9c8dc", "#d9e5d2"] : ["#cfeeff", "#f8f3cf"]}>
      {puddles ? (
        <g>
          <ellipse cx="70" cy="28" rx="40" ry="16" fill="#8f9bb3" /><ellipse cx="120" cy="24" rx="34" ry="14" fill="#9aa6bd" /><ellipse cx="220" cy="30" rx="44" ry="16" fill="#8f9bb3" />
        </g>
      ) : (
        <g>
          <g className={`${P}bi-s`}><circle cx="240" cy="36" r="16" fill="#ffd24a" /></g>
          <ellipse cx="80" cy="30" rx="30" ry="10" fill="#fff" /><ellipse cx="96" cy="24" rx="16" ry="9" fill="#fff" />
          <path d="M110 66 Q150 40 190 66" fill="none" stroke="#ff8fa3" strokeWidth="3" opacity=".5" />
          <path d="M116 70 Q150 48 184 70" fill="none" stroke="#ffd24a" strokeWidth="3" opacity=".5" />
        </g>
      )}
      <path d="M0 118 Q70 98 150 112 T300 106 V162 H0Z" fill={puddles ? "#8fbf8a" : "#9be08a"} />
      <rect x="0" y="132" width="300" height="30" fill={puddles ? "#7fae7a" : "#86d27a"} />
      <rect x="244" y="88" width="8" height="42" fill="#8a5a3c" />
      <circle cx="248" cy="80" r="22" fill={tree} /><circle cx="232" cy="92" r="14" fill={tree} />
      <circle cx="262" cy="90" r="12" fill={puddles ? "#78b073" : "#8fdc80"} />
      {puddles ? (
        <g>
          <ellipse cx="110" cy="146" rx="22" ry="5" fill="#8fc2ee" opacity=".7" />
          <ellipse cx="190" cy="150" rx="16" ry="4" fill="#8fc2ee" opacity=".7" />
        </g>
      ) : (
        <g>
          {[40, 80, 150].map((x, i) => (
            <g key={x} transform={`translate(${x} ${140 + (i % 2) * 8})`}>
              <line x1="0" y1="0" x2="0" y2="-10" stroke="#4aa14f" strokeWidth="2" />
              <circle cx="0" cy="-12" r="4" fill={["#ff8fb0", "#ffd24a", "#fff"][i]} />
              <circle cx="0" cy="-12" r="1.6" fill="#ffb74a" />
            </g>
          ))}
          {phase >= 1 && (
            <g>
              {bird(112, 126, "#c8935a")}
              {bird(184, 122, "#d9a46a", "0.5s")}
            </g>
          )}
        </g>
      )}
    </Scene>
  );
}

function Book({ phase }: { phase: number }) {
  const css = `
.${P}bo-f{animation:${P}bo-fl 3s ease-in-out infinite}
.${P}bo-t{animation:${P}bo-tw 1.8s ease-in-out infinite}
@keyframes ${P}bo-fl{0%,100%{transform:translate(0,0)}50%{transform:translate(8px,-6px)}}
@keyframes ${P}bo-tw{0%,100%{opacity:.4}50%{opacity:1}}`;
  const two = phase >= 1;
  return (
    <Scene id="bo" css={css} bg={["#e9ddff", "#ffeccf"]}>
      <rect x="0" y="118" width="300" height="44" fill="#d9a56b" />
      <rect x="0" y="118" width="300" height="5" fill="#c58d52" />
      <rect x="216" y="26" width="60" height="52" rx="4" fill="#bfe6ff" stroke="#fff" strokeWidth="4" />
      <line x1="246" y1="26" x2="246" y2="78" stroke="#fff" strokeWidth="3" /><line x1="216" y1="52" x2="276" y2="52" stroke="#fff" strokeWidth="3" />
      <g className={`${P}bo-t`} transform="translate(230 38)"><path d={STAR} fill="#fff3a0" /></g>
      <Kid x={74} y={80} shirt="#ff8fb0" hair="#5a3a28" />
      {two && <Kid x={226} y={82} shirt="#6ec1e4" hair="#2d2a4a" s={0.95} />}
      <g transform="translate(96 88)">
        <path d="M0 0 Q30 -12 60 0 L60 30 Q30 18 0 30Z" fill="#fff6e0" stroke="#c9885a" strokeWidth="2" />
        <path d="M60 0 Q90 -12 120 0 L120 30 Q90 18 60 30Z" fill="#fffaf0" stroke="#c9885a" strokeWidth="2" />
        <g stroke="#e3cfa8" strokeWidth="2" strokeLinecap="round"><line x1="10" y1="9" x2="48" y2="6" /><line x1="10" y1="16" x2="48" y2="13" /><line x1="70" y1="6" x2="108" y2="9" /><line x1="70" y1="13" x2="108" y2="16" /></g>
        <rect x="-4" y="28" width="128" height="7" rx="3" fill="#e0526b" />
      </g>
      <rect x="79" y="95" width="24" height="5" rx="2.5" fill="#ffd9b8" />
      {two && <rect x="207" y="99" width="17" height="5" rx="2.5" fill="#ffd9b8" />}
      <g className={`${P}bo-f`}>
        <path d="M156 62 q-6 -10 -14 -6 q6 4 14 6z" fill="#ff9ec4" /><path d="M156 62 q6 -10 14 -6 q-6 4 -14 6z" fill="#ffc86b" />
        <circle cx="156" cy="64" r="2" fill="#6b4a8a" />
      </g>
      <g className={`${P}bo-t`} transform="translate(156 40)"><path d={STAR} fill={two ? "#ff9ec4" : "#a78bfa"} /></g>
    </Scene>
  );
}

function Post() {
  const css = `
.${P}po-c{animation:${P}po-arrive .65s ease-out both}
@keyframes ${P}po-arrive{from{transform:translate(12px,-8px);opacity:0}to{transform:translate(0,0);opacity:1}}`;
  return (
    <Scene id="po" css={css} bg={["#d7eaff", "#fff0d2"]}>
      <path d="M0 126H300V152Q300 162 290 162H10Q0 162 0 152Z" fill="#c7e5a8" />
      <ellipse cx="89" cy="139" rx="28" ry="5" fill="#9dbc7f" />
      <rect x="83" y="93" width="12" height="45" rx="3" fill="#805433" />
      <rect x="52" y="52" width="74" height="48" rx="9" fill="#be3c54" />
      <path d="M52 70v-4a14 14 0 0 1 14-14h46a14 14 0 0 1 14 14v4Z" fill="#e86d80" />
      <rect x="68" y="71" width="42" height="7" rx="3.5" fill="#622b3e" />
      <circle cx="89" cy="88" r="2.5" fill="#ffc18b" />
      <g transform="translate(147 55) rotate(-6 48 32)">
        <g className={`${P}po-c`}>
          <rect x="0" y="0" width="96" height="64" rx="6" fill="#fffaf0" stroke="#9e7754" strokeWidth="2" />
          <rect x="6" y="7" width="40" height="50" rx="2" fill="#a9e2fa" />
          <circle cx="33" cy="19" r="7" fill="#ffcf55" />
          <path d="M6 39L20 21L32 38L41 28L46 35V57H6Z" fill="#64b88a" />
          <path d="M6 46Q16 39 28 46T46 46V57H6Z" fill="#408ec2" />
          <rect x="74" y="7" width="15" height="17" fill="#e77587" stroke="#ae4858" strokeDasharray="2 2" />
          <path d="M52 7V57M58 32H89M58 40H89M58 48H82" stroke="#896041" strokeWidth="1.7" />
        </g>
      </g>
    </Scene>
  );
}

function Tree({ phase }: { phase: number }) {
  const css = `
.${P}tr-g{animation:${P}tr-sw 2.4s ease-in-out infinite;transform-origin:150px 118px}
.${P}tr-d{animation:${P}tr-dr 1s ease-in infinite}
@keyframes ${P}tr-sw{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}
@keyframes ${P}tr-dr{0%{transform:translate(0,0);opacity:0}14%,86%{opacity:1}100%{transform:translate(-11px,16px);opacity:0}}`;
  const diary = phase >= 1;
  function wateringCan(x: number, y: number) {
    return (
      <g transform={`translate(${x} ${y})`}>
        <path d="M19 4h6q7 1 4 7-2 3-9 3" fill="none" stroke="#287c78" strokeWidth="3" />
        <path d="M4 10L-8 1l-3 3 15 11" fill="#489f96" />
        <path d="M1 3h21l-2 17H4Z" fill="#60b9ac" />
        <path d="M6 3a5 5 0 0 1 10 0" fill="none" stroke="#287c78" strokeWidth="2" />
      </g>
    );
  }

  return (
    <Scene id="tr" css={css} bg={["#c9ecff", "#e6f6c8"]}>
      <circle cx="40" cy="30" r="14" fill="#ffd24a" />
      <ellipse cx="200" cy="28" rx="30" ry="9" fill="#fff" /><ellipse cx="216" cy="23" rx="14" ry="8" fill="#fff" />
      <path d="M0 96 Q80 80 160 94 T300 90 V162 H0Z" fill="#a6e08a" />
      <rect x="0" y="118" width="300" height="44" fill="#8bcf72" />
      <ellipse cx="150" cy="123" rx="41" ry="10" fill="#9a6b45" />
      <ellipse cx="150" cy="121" rx="29" ry="6" fill="#b8814f" />
      <g className={`${P}tr-g`}>
        <rect x="147" y="88" width="5" height="33" fill="#8a5a3c" />
        <path d="M150 98 Q136 94 132 82 Q146 84 150 98Z" fill="#378a47" />
        <path d="M150 92 Q164 86 168 74 Q154 76 150 92Z" fill="#55a955" />
        <path d="M150 88 Q146 76 150 68 Q156 76 150 88Z" fill="#368847" />
      </g>
      <Kid x={78} y={81} shirt="#ff9a62" hair="#3a2a22" />
      <Kid x={228} y={82} shirt="#a78bfa" hair="#8a4a2a" />
      {diary ? (
        <>
          <path d="M60 137l31-7" stroke="#805433" strokeWidth="4" strokeLinecap="round" />
          <path d="M89 127l14-4 3 8-14 4Z" fill="#c9ccd6" stroke="#626878" />
          {wateringCan(189, 119)}
          <g transform="translate(38 105) rotate(-8)">
            <path d="M0 0q10-6 20 0 10-6 20 0v17q-10-6-20 0-10-6-20 0Z" fill="#fff6e0" stroke="#a16643" strokeWidth="1.5" />
            <path d="M20 0v17m-15-12q6-2 10 0m10 0q6-2 10 0" fill="none" stroke="#c18d61" strokeWidth="1.5" />
          </g>
          <path d="M70 99l-10 7" stroke="#ffd9b8" strokeWidth="5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M99 96l21 26" stroke="#805433" strokeWidth="4" strokeLinecap="round" />
          <path d="M117 120l7-5 8 6-9 6Z" fill="#c9ccd6" stroke="#626878" />
          <path d="M86 99l15 2" stroke="#ffd9b8" strokeWidth="5" strokeLinecap="round" />
          {wateringCan(183, 100)}
          <path d="M220 99l-10 8" stroke="#ffd9b8" strokeWidth="5" strokeLinecap="round" />
          <path d="M173 105q-7 6-11 16" fill="none" stroke="#5a99cb" strokeWidth="2" opacity=".75" />
          <g fill="#5a99cb">
            {[0, 1, 2].map(i => (
              <ellipse key={i} className={`${P}tr-d`} style={{ animationDelay: `${i * -.33}s` }} cx="173" cy="105" rx="1.4" ry="2" />
            ))}
          </g>
        </>
      )}
    </Scene>
  );
}

function Pen({ phase }: { phase: number }) {
  const css = `
.${P}pe-m{animation:${P}pe-mg 3s ease-in-out infinite;transform-origin:150px 127px}
.${P}pe-n{animation:${P}pe-pin .56s ease-out both;transform-origin:150px 20px}
@keyframes ${P}pe-mg{0%,100%{transform:rotate(-1.5deg)}50%{transform:rotate(1.5deg)}}
@keyframes ${P}pe-pin{from{transform:rotate(-3deg);opacity:.5}to{transform:rotate(0deg);opacity:1}}`;
  const board = phase >= 1;
  return (
    <Scene id="pe" css={css} bg={["#e6e0ff", "#ffe9d6"]}>
      {board ? (
        <>
          <rect x="0" y="136" width="300" height="26" fill="#d9c2f0" />
          <rect x="70" y="16" width="160" height="84" rx="6" fill="#c98f5a" />
          <rect x="78" y="24" width="144" height="68" rx="3" fill="#e9c98f" />
          <g className={`${P}pe-n`}>
            <rect x="91" y="31" width="118" height="53" rx="3" fill="#fffaf0" />
            <circle cx="150" cy="34" r="3" fill="#e0526b" />
            <text x="150" y="53" textAnchor="middle" fill="#542968" fontSize="11" fontWeight="750">?</text>
            <g stroke="#ad896d" strokeWidth="2" strokeLinecap="round">
              <line x1="119" y1="62" x2="181" y2="62" /><line x1="126" y1="69" x2="175" y2="69" />
            </g>
          </g>
          <Kid x={44} y={98} shirt="#ffb74a" hair="#3a2a22" />
          <path d="M51 114l19-13 13-10" fill="none" stroke="#ffd9b8" strokeWidth="5" strokeLinecap="round" />
          <Kid x={256} y={98} shirt="#6ec1e4" hair="#a0522d" />
        </>
      ) : (
        <>
          <rect x="0" y="129" width="300" height="33" fill="#d9a56b" />
          <ellipse cx="150" cy="130" rx="58" ry="5" fill="#bd895c" />
          <g className={`${P}pe-m`}>
            <rect x="100" y="18" width="101" height="110" rx="4" fill="#eee6dc" />
            <rect x="97" y="15" width="101" height="110" rx="5" fill="#542968" />
            <path d="M102 15h90a6 6 0 0 1 6 6v97H103Z" fill="#764b94" />
            <text x="150" y="35" textAnchor="middle" fontSize="10" fontWeight="750" fill="#fff">MERAKLI KALEM</text>
            <circle cx="150" cy="75" r="33" fill="#f4cc75" />
            <g transform="translate(125 92) rotate(-40)">
              <rect x="0" y="-6" width="48" height="12" fill="#e65c70" />
              <path d="M13-6h35v4H13Z" fill="#ff94a2" />
              <rect x="-5" y="-6" width="13" height="12" rx="4" fill="#d24b6a" />
              <path d="M6-6h6V6H6Z" fill="#fff0c4" />
              <path d="M48-6l16 6-16 6Z" fill="#f9e7c7" />
              <path d="M59-2l5 2-5 2Z" fill="#35284a" />
            </g>
            <path d="M120 99q-2 8 11 6 13-1 24-5 12-4 19 2" fill="none" stroke="#734762" strokeWidth="1.6" strokeLinecap="round" />
            <rect x="178" y="111" width="11" height="5" rx="1" fill="#fff0c4" />
          </g>
        </>
      )}
    </Scene>
  );
}

export function ArtB({ name, phase }: { name: string; phase: number }) {
  switch (name) {
    case "puppet": return <Puppet />;
    case "bus": return <Bus />;
    case "birds": return <Birds phase={phase} />;
    case "book": return <Book phase={phase} />;
    case "post": return <Post />;
    case "tree": return <Tree phase={phase} />;
    case "pen": return <Pen phase={phase} />;
    default: return null;
  }
}
