import { useId } from 'react';
import type { Color, PieceSymbol } from 'chess.js';

const palettes = {
  w: {
    body: ['#fffdf4', '#f4e6c9', '#cba772', '#fff1cf'],
    lip: ['#fff5da', '#c9a16a', '#fcdda1'],
    outline: '#543820',
    glint: '#fffcf1',
    detail: '#98673e',
    jewel: '#756243',
  },
  b: {
    body: ['#b3a4cf', '#51406f', '#241831', '#684f83'],
    lip: ['#9684b7', '#271934', '#614a79'],
    outline: '#1a1129',
    glint: '#d1c4ed',
    detail: '#b49acb',
    jewel: '#e0c18b',
  },
};

type PieceProps = { type: PieceSymbol; color: Color; className?: string };

export function Piece({ type, color, className }: PieceProps) {
  const id = useId();
  const tone = palettes[color];
  const body = `url(#${id}-body)`;
  const lip = `url(#${id}-lip)`;

  return (
    <svg
      className={className ? `or-chess-piece ${className}` : 'or-chess-piece'}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={`${id}-body`} x1="0%" y1="8%" x2="100%" y2="75%">
          <stop stopColor={tone.body[0]} />
          <stop offset=".39" stopColor={tone.body[1]} />
          <stop offset=".79" stopColor={tone.body[2]} />
          <stop offset="1" stopColor={tone.body[3]} />
        </linearGradient>
        <linearGradient id={`${id}-lip`} x1="0%" y1="0%" x2="8%" y2="100%">
          <stop stopColor={tone.lip[0]} />
          <stop offset=".72" stopColor={tone.lip[1]} />
          <stop offset="1" stopColor={tone.lip[2]} />
        </linearGradient>
      </defs>
      <g fill={body} stroke={tone.outline} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        {type === 'p' && (
          <>
            <path d="M19 21h10c.2 6 2.1 10.4 6.6 15H12.4C16.9 31.4 18.8 27 19 21Z" />
            <path fill={lip} d="M17.1 21.5h13.8c2.1 0 2.1 3 0 3H17.1c-2.1 0-2.1-3 0-3Z" />
            <circle cx="24" cy="15.2" r="7.1" />
            <path fill="none" stroke={tone.glint} strokeWidth="1.45" d="M19.6 14.1a4.6 4.6 0 0 1 4.7-3.5M18.6 31.8a20 20 0 0 0 2.4-5.1" />
          </>
        )}
        {type === 'r' && (
          <>
            <path d="M16.9 20.1h14.2l1.8 10.7 3.6 5.3h-25l3.6-5.3 1.8-10.7Z" />
            <path d="M11.3 9.7h6v4h3.7v-4h6v4h3.7v-4h6v8.4l-5.3 4h-15l-5.1-4V9.7Z" />
            <path fill={lip} d="M15.6 29.5h16.8l1.4 3.5H14.2l1.4-3.5Z" />
            <path fill="none" stroke={tone.glint} strokeWidth="1.45" d="M14.3 12.4v4.5l3.1 2.6h12.4M19.8 24.7l-.5 2.6" />
          </>
        )}
        {type === 'n' && (
          <>
            <path fill={lip} d="M28.3 7.4c9.9 2.2 13.8 11.8 11 23.4l-2 5.7h-8.4l1.5-9.5-5.1-13.2 3-6.4Z" />
            <path d="M18.6 8.8V3.9c2.8.5 5.4 2.2 6.8 4.5 5.9.4 10.3 5.9 10.4 12.7.2 5-1.2 9.9.1 15H13.1c.3-3.3 2.4-6.8 6.7-9.2 3.7-2.2 5.7-4.2 5.5-7.3-1.8 1.9-3.5 2.8-7 2.9l-3.8 3-4.7-2.4.3-4.3 8.5-10Z" />
            <path fill="none" stroke={tone.glint} strokeWidth="1.4" d="m12.9 20 7.2-8.4m-.9 19.8c1-1.1 2.5-2.2 4.3-3.3m5.3-16.5a11 11 0 0 1 4.2 8.8" />
            <path fill="none" stroke={tone.detail} strokeWidth="1.3" d="M36.1 14.9c1 2 1.6 4.6 1.5 7.1m-1.1 4.6-.7 3.6" />
            <circle cx="21.6" cy="14.1" r="1.4" fill={tone.outline} stroke="none" />
          </>
        )}
        {type === 'b' && (
          <>
            <path d="M19.7 24h8.6c.7 4.2 3.1 8.5 6.8 12.2H12.9c3.7-3.7 6.1-8 6.8-12.2Z" />
            <path d="M24 6.7c-6.8 4.4-9.3 9.2-9.3 13.1 0 4.4 3.4 7.6 9.3 7.6s9.3-3.2 9.3-7.6c0-3.9-2.5-8.7-9.3-13.1Z" />
            <path fill="none" stroke={tone.outline} strokeWidth="2.15" d="m25.5 20 4.4-7" />
            <circle cx="24" cy="6.2" r="2.6" />
            <path fill={lip} d="M17.7 25.7h12.6c2.1 0 2.1 3.1 0 3.1H17.7c-2.1 0-2.1-3.1 0-3.1Z" />
            <path fill="none" stroke={tone.glint} strokeWidth="1.4" d="M17.6 19.9c0-2.8 1.6-5.4 3.9-7.5m-2 20.6 1.2-2.1" />
          </>
        )}
        {type === 'q' && (
          <>
            <path d="M18.5 26h11l2.6 6 3.5 4.4H12.4l3.5-4.4 2.6-6Z" />
            <path d="m9.6 12.9 7.5 8.1.4-10.5 6.5 9 6.5-9 .4 10.5 7.5-8.1-4.8 14.6H14.4L9.6 12.9Z" />
            <path fill={lip} d="M17.3 26.5h13.4l1.6 3.7H15.7l1.6-3.7Z" />
            <circle cx="9.7" cy="11.7" r="2.5" />
            <circle cx="17.5" cy="9.7" r="2.45" />
            <circle cx="30.5" cy="9.7" r="2.45" />
            <circle cx="38.3" cy="11.7" r="2.5" />
            <path d="m24 5.2 3.2 3.2-3.2 3.2-3.2-3.2L24 5.2Z" />
            <path fill={tone.jewel} strokeWidth="1.1" d="m24 21.7 1.8 2.1-1.8 1.7-1.8-1.7 1.8-2.1Z" />
            <path fill="none" stroke={tone.glint} strokeWidth="1.35" d="m12.6 17.3 3.1 6.2m4.1 9.2-.6 1.1" />
          </>
        )}
        {type === 'k' && (
          <>
            <path d="M18.5 26h11l2.3 5.8 4.3 4.6H11.9l4.3-4.6 2.3-5.8Z" />
            <path d="M21.5 3.5h5v3.7h4v4.5h-4v5.5h-5v-5.5h-4V7.2h4V3.5Z" />
            <path d="M24 20.3c-5.3-6.1-12.4-5.9-13.7.1-.7 3.5 2.6 7.2 5.9 9.1h15.6c3.3-1.9 6.6-5.6 5.9-9.1-1.3-6-8.4-6.2-13.7-.1Z" />
            <path fill={lip} d="M16.3 28h15.4l1.9 3.8H14.4l1.9-3.8Z" />
            <path fill="none" stroke={tone.glint} strokeWidth="1.45" d="M13.1 21.4c.4-2.8 3.1-3.1 5.4-1.9m.5 14.8.8-1.1" />
            <path fill={tone.jewel} strokeWidth="1.1" d="m24 21.2 2.4 2.7-2.4 2.3-2.4-2.3 2.4-2.7Z" />
          </>
        )}
        <path fill={lip} d="M13.7 35.2h20.6c2.2 0 3.8 1.7 4.1 3.8H9.6c.3-2.1 1.9-3.8 4.1-3.8Z" />
        <path fill={lip} d="M10.3 39h27.4c2.5 0 4.1 1.8 4.1 4v1.6H6.2V43c0-2.2 1.6-4 4.1-4Z" />
        <path fill="none" stroke={tone.glint} strokeWidth="1.3" d="M13.4 37h20.1M9.7 41.8H32" />
      </g>
    </svg>
  );
}
