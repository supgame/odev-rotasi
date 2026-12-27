import type { ReactNode } from 'react'
import {
  Bird, Bubble, Butterfly, Candy, Firefly, Fish, Flower, Glint, GoldStar, Kite, Leaf,
  Motion, PaperPlane, Pinwheel, Placed, Rocket, Snowflake,
} from './Motifs'

interface Reaction {
  label: string
  motion: 'cross' | 'bloom' | 'lift' | 'tumble' | 'draw' | 'dash'
  x: number
  y: number
  xTravel?: number
  yTravel?: number
  art: ReactNode
}

interface World {
  image?: boolean
  ambient: ReactNode
  reaction: Reaction
}

export const worlds = {
  space: {
    image: true,
    ambient: <>
      <Motion x={72} y={28} size={.78} motion="twinkle" duration={3.4} phase={.4}><Glint /></Motion>
      <Motion x={25} y={68} size={.48} motion="twinkle" duration={4.3} phase={2}><Glint color="#edd4ff" /></Motion>
      <Motion x={77} y={44} size={.77} motion="orbit" duration={9} xTravel={11} yTravel={-9}><Rocket /></Motion>
    </>,
    reaction: {
      label: 'Yıldız kaydır',
      motion: 'dash', x: 72, y: 19, xTravel: -32, yTravel: 8,
      art: <g transform="rotate(-15)"><path d="M0 0 21-1.5 4 1.25Z" fill="#f9d6ff" /><Glint /></g>,
    },
  },
  under: {
    image: true,
    ambient: <>
      <Motion x={20} y={38} size={.9} motion="swim" xTravel={13} yTravel={4} duration={8}><Fish /></Motion>
      <Motion x={79} y={49} size={.7} turn={177} motion="swim" xTravel={9} yTravel={4} duration={7} phase={2}><Fish color="#adf6dd" fin="#459cc8" /></Motion>
      <Motion x={79} y={70} size={.74} motion="rise" xTravel={5} yTravel={-29} duration={8} phase={2}><Bubble color="#d1fff4" water /></Motion>
      <Motion x={15} y={62} size={.39} motion="rise" xTravel={8} yTravel={-36} duration={6.5} phase={1}><Bubble color="#ddfff2" water /></Motion>
    </>,
    reaction: {
      label: 'Balıkları çağır',
      motion: 'cross', x: 22, y: 29, xTravel: 24, yTravel: -5,
      art: <>
        <Placed x={0} y={0}><Fish color="#ffac8c" fin="#f16f93" /></Placed>
        <Placed x={-8} y={-4} size={.53}><Fish color="#ffda78" fin="#f18c6f" /></Placed>
        <Placed x={-11} y={3} size={.47}><Fish color="#efd5fa" fin="#d09cc3" /></Placed>
      </>,
    },
  },
  forest: {
    image: true,
    ambient: <>
      <Motion x={20} y={46} motion="hover" xTravel={4} yTravel={-6} duration={6}><Firefly /></Motion>
      <Motion x={82} y={57} size={.9} motion="hover" xTravel={-4} yTravel={-7} duration={7} phase={2}><Firefly /></Motion>
      <Motion x={74} y={26} size={.6} motion="twinkle" duration={4.6} phase={1.7}><Firefly /></Motion>
    </>,
    reaction: {
      label: 'Ateş böceklerini çağır',
      motion: 'lift', x: 25, y: 46, xTravel: 3, yTravel: -24,
      art: <>
        <Placed x={-5} y={3} size={.8}><Firefly /></Placed><Placed x={0} y={-4} size={1.25}><Firefly /></Placed>
        <Placed x={6} y={-10} size={.7}><Firefly /></Placed><Placed x={-4} y={-12} size={.53}><Firefly /></Placed>
      </>,
    },
  },
  snow: {
    image: true,
    ambient: <>
      <Motion x={22} y={29} size={.93} motion="snow" xTravel={9} yTravel={31} duration={11} phase={2}><Snowflake /></Motion>
      <Motion x={74} y={19} size={.56} motion="snow" xTravel={8} yTravel={31} duration={10} phase={3}><Snowflake /></Motion>
      <Motion x={83} y={42} size={.87} motion="snow" xTravel={2} yTravel={27} duration={10}><Snowflake /></Motion>
      <Motion x={15} y={58} size={.48} motion="snow" xTravel={8} yTravel={30} duration={9} phase={1}><Snowflake /></Motion>
    </>,
    reaction: {
      label: 'Kar yağdır',
      motion: 'tumble', x: 71, y: 19, xTravel: 12, yTravel: 14,
      art: <>
        <Placed x={0} y={-3} size={.87}><Snowflake /></Placed>
        <Placed x={-8} y={3} size={.64}><Snowflake /></Placed>
        <Placed x={6} y={4} size={.77}><Snowflake /></Placed>
      </>,
    },
  },
  sunset: {
    image: true,
    ambient: <>
      <Motion x={24} y={35} size={.74} motion="glide" xTravel={9} yTravel={-4} duration={12}><Bird color="#694061" light="#d58d86" /></Motion>
      <Motion x={73} y={24} size={.66} motion="glide" xTravel={10} yTravel={3} duration={10} phase={2}><Bird color="#63405e" light="#e3a884" /></Motion>
      <Motion x={79} y={55} motion="shimmer" duration={7} phase={2}>
        <path d="M-7 0H3m-7 2H7m-3 2h3" stroke="#ffe3a8" strokeWidth=".66" strokeLinecap="round" fill="none" opacity=".8" />
      </Motion>
    </>,
    reaction: {
      label: 'Kuşları çağır',
      motion: 'cross', x: 24, y: 23, xTravel: 25, yTravel: -9,
      art: <>
        <Placed x={0} y={0}><Bird color="#6d435f" light="#f4c29b" /></Placed>
        <Placed x={-6} y={7} size={.67}><Bird color="#6d435f" light="#edab8a" /></Placed>
        <Placed x={-13} y={2} size={.62}><Bird color="#6d435f" light="#edab8a" /></Placed>
      </>,
    },
  },
  sea: {
    image: true,
    ambient: <>
      <Motion x={89.25} y={30.15} motion="beam" duration={7} phase={1.3} origin="right center">
        <path d="M.6-.25-19-4.15v10L.6.25Z" fill="#fff6c0" opacity=".34" />
        <path d="M.6-.25-14-1.9v4.1L.6.25Z" fill="#fff8d5" opacity=".52" />
      </Motion>
      <Motion x={78} y={66} size={.9} motion="bob" yTravel={1.6} duration={5}>
        <path d="M0-7v7m0-6-3 5H0m.8-4 2.8 4H.8Z" fill="#fff1d2" stroke="#40648c" strokeWidth=".37" strokeLinejoin="round" />
        <path d="M-4.5 0h9L3 2.25h-5.7Z" fill="#cb715b" stroke="#40648c" strokeWidth=".4" />
        <path d="M-7 3h5m4 0h3" fill="none" stroke="#e4f8ec" strokeWidth=".46" strokeLinecap="round" />
      </Motion>
      <Motion x={20} y={67} motion="wave" xTravel={4} yTravel={3} duration={7} phase={1.7}>
        <path d="M-7 1q4-2 8 0t8 0m-13 3q3-1.5 6 0" fill="none" stroke="#e8fff2" strokeWidth=".66" strokeLinecap="round" opacity=".8" />
      </Motion>
    </>,
    reaction: {
      label: 'Yunusu çağır',
      motion: 'lift', x: 23, y: 61, xTravel: 4, yTravel: -9,
      art: <g>
        <path d="M-7 0q-.5-5 3.5-6 2.5-.7 4.5 1l2 1.4-1.2 1.1-2.2-.7-2.2.3C-1-.2.1 1.6 0 3.7l2.1 1.1-2.2.9-1.7-1.5C-1.6 1.9-3.6.8-7 0Z" fill="#577eaa" stroke="#effcf8" strokeWidth=".45" strokeLinejoin="round" />
        <circle cx="-.7" cy="-4.2" r=".34" fill="#2b3b61" />
        <path d="M-6 4-8 2m9 4 2-1m-6 2v-2" stroke="#ebfff5" strokeWidth=".63" strokeLinecap="round" />
      </g>,
    },
  },
  sky: {
    image: true,
    ambient: <>
      <Motion x={72} y={22} size={.81} motion="glide" xTravel={12} yTravel={-6} duration={10} phase={3}><PaperPlane /></Motion>
      <Motion x={19} y={43} size={.68} motion="glide" xTravel={8} yTravel={-4} duration={9}><Bird color="#637c9d" /></Motion>
    </>,
    reaction: {
      label: 'Uçağı uçur',
      motion: 'cross', x: 21, y: 30, xTravel: 49, yTravel: -13,
      art: <><path d="M-18 4c4 0 6-5 11-4" stroke="#4d6e98" strokeWidth=".53" strokeDasharray="1 1.3" fill="none" opacity=".78" /><PaperPlane /></>,
    },
  },
  lava: {
    image: true,
    ambient: <>
      <Motion x={21} y={71} size={.8} motion="ember" xTravel={8} yTravel={-30} duration={8} phase={1}><Glint color="#ffcf7d" /></Motion>
      <Motion x={74} y={59} size={.65} motion="ember" xTravel={2} yTravel={-26} duration={6} phase={1.4}><Glint color="#ffe899" /></Motion>
      <Motion x={79} y={75} size={.82} motion="ember" xTravel={4} yTravel={-22} duration={7} phase={3}><Glint color="#ff9c67" /></Motion>
    </>,
    reaction: {
      label: 'Kıvılcım saç',
      motion: 'lift', x: 76, y: 65, xTravel: -4, yTravel: -26,
      art: <>
        <path d="M-8 5q4-3 8 0t8 0m-6 3h4m-12 0h-3" fill="none" stroke="#ffd69b" strokeWidth=".7" strokeLinecap="round" />
        <Placed x={0} y={-3} size={1.15}><Glint color="#ffeb95" /></Placed>
        <Placed x={-5} y={0} size={.62}><Glint color="#ffa56c" /></Placed>
        <Placed x={5} y={-6} size={.5}><Glint color="#ffeeb5" /></Placed>
      </>,
    },
  },
  night: {
    image: true,
    ambient: <>
      <Motion x={22} y={30} size={.68} motion="twinkle" duration={4} phase={1.1}><Glint color="#fbe1b8" /></Motion>
      <Motion x={74} y={18} size={.72} motion="twinkle" duration={5.4} phase={2.4}><Glint /></Motion>
      <Motion x={82} y={40} size={.47} motion="twinkle" duration={3.1}><Glint color="#e2e2ff" /></Motion>
      <Motion x={20} y={66} size={.59} motion="hover" xTravel={5} yTravel={-5} duration={8}><Firefly /></Motion>
    </>,
    reaction: {
      label: 'Yıldızları birleştir',
      motion: 'draw', x: 24, y: 25,
      art: <>
        <path className="av-world__line" pathLength="1" d="m-4 10 3-7 7-2 1-8 8-2" fill="none" stroke="#f6ddae" strokeWidth=".6" strokeLinecap="round" />
        <Placed x={-4} y={10} size={.56}><Glint /></Placed><Placed x={-1} y={3} size={.5}><Glint /></Placed>
        <Placed x={6} y={1} size={.68}><Glint /></Placed><Placed x={7} y={-7} size={.54}><Glint /></Placed>
        <Placed x={15} y={-9} size={.66}><Glint /></Placed>
      </>,
    },
  },
  autumn: {
    image: true,
    ambient: <>
      <Motion x={22} y={26} size={.69} motion="leaf" xTravel={-8} yTravel={28} duration={10} phase={3}><Leaf color="#eba64b" /></Motion>
      <Motion x={78} y={28} size={.76} motion="leaf" xTravel={9} yTravel={34} duration={9} phase={1}><Leaf color="#ce5e44" /></Motion>
      <Motion x={22} y={59} size={.6} motion="leaf" xTravel={-5} yTravel={20} duration={11} phase={3}><Leaf color="#d67743" /></Motion>
    </>,
    reaction: {
      label: 'Yaprakları savur',
      motion: 'tumble', x: 24, y: 31, xTravel: -5, yTravel: 28,
      art: <>
        <Placed x={0} y={-3} turn={22}><Leaf color="#e28543" /></Placed>
        <Placed x={-6} y={4} size={.68} turn={-48}><Leaf color="#c6533d" /></Placed>
        <Placed x={5} y={3} size={.76} turn={53}><Leaf color="#efa440" /></Placed>
      </>,
    },
  },
  grass: {
    ambient: <>
      <Motion x={22} y={34} size={.78} motion="flutter" xTravel={11} yTravel={-7} duration={6}><Butterfly /></Motion>
      <Motion x={81} y={46} size={.63} motion="flutter" xTravel={5} yTravel={-8} duration={7} phase={2}><Butterfly color="#e8a5c2" /></Motion>
      <Motion x={19} y={72} size={.86} motion="sway" duration={4.3}><Flower color="#ffe8a4" /></Motion>
    </>,
    reaction: {
      label: 'Çiçek açtır',
      motion: 'bloom', x: 75, y: 49,
      art: <>
        <Placed x={0} y={0} size={1.27}><Flower color="#f1a0aa" /></Placed>
        <Placed x={-5} y={3} size={.9} turn={-15}><Flower color="#fff0b8" /></Placed>
        <Placed x={5} y={4} size={.82} turn={12}><Flower color="#b79dcf" /></Placed>
      </>,
    },
  },
  rainbow: {
    ambient: <>
      <Motion x={26} y={46} size={.72} motion="kite" xTravel={6} yTravel={-8} duration={8} phase={1}><Kite /></Motion>
      <Motion x={75} y={37} size={.57} motion="twinkle" duration={5} phase={1.3}><Glint color="#fffbeb" /></Motion>
      <Motion x={83} y={54} size={.54} motion="twinkle" duration={3.7} phase={2.6}><Glint color="#fff4c5" /></Motion>
    </>,
    reaction: {
      label: 'Uçurtma uçur',
      motion: 'lift', x: 74, y: 47, xTravel: -5, yTravel: -23,
      art: <><Kite /><Placed x={6} y={6} size={.6}><Glint color="#f6ad98" /></Placed><Placed x={-5} y={3} size={.43}><Glint color="#c190d0" /></Placed></>,
    },
  },
  polka: {
    ambient: <>
      <Motion x={25} y={30} size={.94} motion="spin" duration={12}><Pinwheel /></Motion>
      <Motion x={78} y={49} size={.62} motion="spin-back" duration={10} phase={1.2}><Pinwheel /></Motion>
      <Motion x={20} y={59} size={.51} motion="twinkle" duration={3.7} phase={.3}><Glint color="#b972a9" /></Motion>
    </>,
    reaction: {
      label: 'Fırıldağı çevir',
      motion: 'tumble', x: 74, y: 23, xTravel: 6, yTravel: 15,
      art: <><Pinwheel /><circle cx="-6" cy="5" r="1.19" fill="#df7a9f" /><circle cx="5" cy="7" r=".89" fill="#ac81bc" /><circle cx="7" cy="-3" r="1.3" fill="#eeb064" /></>,
    },
  },
  checker: {
    ambient: <>
      <Motion x={13} y={61} motion="march" xTravel={6} yTravel={-1.3} duration={9}>
        <g transform="rotate(-14)" fill="#463747">
          <path d="M2.3-.6q1.3-2 2.4-1.7M2 .5q1.3 2 2.5 1.7" stroke="#463747" strokeWidth=".56" fill="none" strokeLinecap="round"/>
          <circle cx="2.2" r="1.68"/>
          <ellipse cx="-.6" rx="3.15" ry="2.82" stroke="#672d37" strokeWidth=".56" fill="#e95047"/>
          <path d="M-3.6 0H2.4" stroke="#672d37" strokeWidth=".45"/>
          {[-1, 1].map(y => <g key={y}><circle cx="-1.65" cy={y * 1.12} r=".6"/><circle cx=".65" cy={y * 1.38} r=".5"/></g>)}
          <ellipse cx="-1.38" cy="-2" rx=".95" ry=".31" fill="#fff3d8"/>
        </g>
      </Motion>
      <Motion x={77} y={36} size={.67} motion="flutter" xTravel={4} yTravel={-7} duration={8} phase={1.5}><Butterfly color="#eaaf94" /></Motion>
    </>,
    reaction: {
      label: 'Piknik sepetini getir',
      motion: 'bloom', x: 23, y: 41,
      art: <g>
        <path d="m-5 0 1 5h8l1-5Zm2 0C-3-5 3-5 3 0" fill="#eabc83" stroke="#93643f" strokeWidth=".68" strokeLinejoin="round" />
        <path d="M-4 2h8m-7 1.5h6m-5-3.5.6 5M2 0l-.6 5" fill="none" stroke="#ae784e" strokeWidth=".45" />
        <path d="M-5 0q2-2 5 0 2-2 5 0" fill="#b8d7a1" stroke="#659b73" strokeWidth=".63" />
      </g>,
    },
  },
  board: {
    ambient: <>
      <Motion x={19} y={47} size={.72} motion="chalk" xTravel={6} yTravel={-5} duration={8}>
        <path d="m-4 1 6-6 2 2-6 6h-2Z" fill="#f9e1ba" stroke="#c6ba93" strokeWidth=".4" />
        <path d="m-4 1 2 2m6-6-2-2" stroke="#fff6d8" strokeWidth=".55" />
      </Motion>
      <Motion x={78} y={38} size={.63} motion="shimmer" duration={5}><Glint color="#cef0c5" /></Motion>
    </>,
    reaction: {
      label: 'Yıldız çiz',
      motion: 'draw', x: 76, y: 28,
      art: <>
        <path className="av-world__line" pathLength="1" d="m0-6 1.8 4 4.4.4-3.3 2.8.9 4.3L0 3.2-3.8 5.5l.9-4.3-3.3-2.8 4.4-.4Z" fill="none" stroke="#fcdf98" strokeWidth=".74" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M-8 3h-2m7-9-1-2m11 9 2-1" stroke="#f7dcb0" strokeWidth=".52" strokeLinecap="round" />
      </>,
    },
  },
  desert: {
    ambient: <>
      <Motion x={24} y={65} size={.71} motion="roll" xTravel={12} duration={9}>
        <path d="M4 0Q3.5-4-1-3.2-4-2.5-4 0t3 3.35Q2.4 4.25 4 0ZM-4-.6q3.4-.9 5.3 3.7M-1.5-3.2 3.7 1M2.6-2.9q.9 2-5 5.8m1.5-3.3L1-2.9" fill="none" stroke="#946c4c" strokeWidth=".67" strokeLinecap="round" />
      </Motion>
      <Motion x={78} y={55} motion="wave" xTravel={6} yTravel={1.5} duration={9} phase={3}>
        <path d="M-6 0h11m-8 2h8m-7 2h4" stroke="#fff0bc" fill="none" strokeWidth=".55" strokeLinecap="round" />
      </Motion>
    </>,
    reaction: {
      label: 'Kertenkeleyi çağır',
      motion: 'dash', x: 22, y: 57, xTravel: 14, yTravel: -5,
      art: <g fill="#668969" stroke="#f6dca3" strokeWidth=".28">
        <path d="M-8 2q3 2 3-.7 0-2 4-2 2-.2 3-1.9 1.2-1.5 3 .1 1.3 1.4-1.2 1.7C2-.2 1 2-1 2.1q-2-.2-2.5.9-1.8 2.5-4.5-1Z" />
        <path d="m.2.5 2 2.3 1.5-.7m-5.8-.4-2.2-2.4-1.2.8" fill="none" stroke="#668969" strokeWidth=".7" strokeLinecap="round" /><circle cx="4.1" cy="-1.8" r=".27" fill="#293a4a" stroke="none" />
      </g>,
    },
  },
  candy: {
    ambient: <>
      <Motion x={22} y={37} size={.9} turn={-14} motion="bob" yTravel={5} duration={5}><Candy /></Motion>
      <Motion x={76} y={33} size={.69} turn={13} motion="bob" yTravel={4} duration={6} phase={1.4}><Candy color="#baa8da" /></Motion>
    </>,
    reaction: {
      label: 'Şekeri parlat',
      motion: 'tumble', x: 73, y: 28, xTravel: 5, yTravel: 16,
      art: <>
        <Candy color="#ff9c9e" />
        <Placed x={-6} y={-4} size={.45}><Glint color="#a976b0" /></Placed>
        <Placed x={7} y={5} size={.57}><Glint color="#dd8768" /></Placed>
        <Placed x={-4} y={6} size={.45}><Glint color="#a976b0" /></Placed>
      </>,
    },
  },
  mountain: {
    ambient: <>
      <Motion x={26} y={25} size={.85} motion="glide" xTravel={10} yTravel={-4} duration={10}><Bird color="#3d5f75" /></Motion>
      <Motion x={76} y={39} size={.63} motion="glide" xTravel={9} yTravel={-6} duration={13} phase={3}><Bird color="#3d5f75" /></Motion>
      <Motion x={20} y={53} motion="mist" xTravel={7} duration={14} phase={2.8}>
        <path d="M-9 1q3-4 8-1 2-3 6-1.5 1 1 2 2.5Z" fill="#eff6e7" opacity=".62" />
      </Motion>
    </>,
    reaction: {
      label: 'Kartalı çağır',
      motion: 'cross', x: 25, y: 23, xTravel: 36, yTravel: -8,
      art: <g fill="#385970">
        <path d="M-8-2c3 .1 4.7.4 7.5 2.9C1 0 3.25-2.1 7-3c-.7 2.5-2.4 3.7-5.1 4.4l.3 1.2-2.4-.3-2 .6.7-1.4Q-6.1.2-8-2Z" />
        <path d="M-.7.8 1.3 0l.7.6-1.25.7Z" fill="#f5deab" />
      </g>,
    },
  },
  bubbles: {
    ambient: <>
      <Motion x={22} y={56} size={.82} motion="rise" xTravel={3} yTravel={-27} duration={8} phase={1}><Bubble /></Motion>
      <Motion x={77} y={60} size={1.03} motion="rise" xTravel={7} yTravel={-29} duration={10} phase={2.3}><Bubble /></Motion>
      <Motion x={83} y={39} size={.59} motion="rise" xTravel={-4} yTravel={-16} duration={7} phase={3}><Bubble /></Motion>
    </>,
    reaction: {
      label: 'Baloncuk patlat',
      motion: 'bloom', x: 26, y: 31,
      art: <>
        <Placed x={0} y={0} size={.8}><Bubble /></Placed>
        <path d="m-6-5-2-2m9 1 .7-3m4 3 2-2m-2 10 2 1.5m-10 1 0 2.5m-5-4-2 1" fill="none" stroke="#bc699d" strokeWidth=".75" strokeLinecap="round" />
      </>,
    },
  },
  gold: {
    ambient: <>
      <Motion x={23} y={30} size={.75} motion="coin" duration={7}><GoldStar /></Motion>
      <Motion x={78} y={25} size={.65} motion="shimmer" duration={4.4} phase={1.7}><Glint color="#fffbe4" /></Motion>
      <Motion x={76} y={68} size={.62} motion="coin" duration={6} phase={1.4}><GoldStar /></Motion>
    </>,
    reaction: {
      label: 'Altın yıldızı parlat',
      motion: 'lift', x: 73, y: 47, xTravel: -4, yTravel: -23,
      art: <>
        <Placed x={0} y={-1} size={1.19}><GoldStar /></Placed>
        <Placed x={-7} y={3} size={.62}><Glint color="#fffcdf" /></Placed>
        <Placed x={5} y={5} size={.58}><Glint color="#b97430" /></Placed>
      </>,
    },
  },
} satisfies Record<string, World>

export type WorldId = keyof typeof worlds
export type { World }
