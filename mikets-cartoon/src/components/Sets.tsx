import React from 'react';
import {C, STROKE} from '../theme';
import {rand, wiggle} from '../lib/anim';

const W = 2400;
const H = 2200;

/** Nuit sur le Nil, pyramides au loin. */
export const NightNile: React.FC<{frame: number}> = ({frame}) => (
  <g>
    <defs>
      <linearGradient id="nn-sky" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="#0E1238" />
        <stop offset="0.7" stopColor="#2B3A8A" />
        <stop offset="1" stopColor="#6A6FC0" />
      </linearGradient>
      <linearGradient id="nn-water" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="#3A4FA8" />
        <stop offset="1" stopColor="#131A4A" />
      </linearGradient>
      <radialGradient id="nn-moon">
        <stop offset="0" stopColor="#FFF6D0" stopOpacity={0.7} />
        <stop offset="1" stopColor="#FFF6D0" stopOpacity={0} />
      </radialGradient>
    </defs>
    <rect width={W} height={H} fill="url(#nn-sky)" />
    {Array.from({length: 120}).map((_, i) => (
      <circle key={i} cx={rand(i) * W} cy={rand(i + 7) * 1350} r={1.5 + rand(i + 3) * 4} fill="#FFFFFF" opacity={0.4 + 0.5 * Math.sin(frame * 0.09 + i * 1.3)} />
    ))}
    <circle cx={1760} cy={520} r={380} fill="url(#nn-moon)" />
    <circle cx={1760} cy={520} r={120} fill="#FFF6D0" />
    <circle cx={1810} cy={490} r={104} fill="#161C52" />
    {[[520, 520], [980, 380], [1330, 250]].map(([px, ph], i) => (
      <g key={i}>
        <path d={`M ${px - ph * 0.82},1420 L ${px},${1420 - ph} L ${px + ph * 0.82},1420 Z`} fill="#3B3F8E" stroke="#1A1D52" strokeWidth={STROKE} strokeLinejoin="round" />
        <path d={`M ${px},${1420 - ph} L ${px + ph * 0.82},1420 L ${px + ph * 0.25},1420 Z`} fill="#1A1D52" opacity={0.45} />
      </g>
    ))}
    <rect x={0} y={1410} width={W} height={H - 1410} fill="url(#nn-water)" />
    <rect x={1700} y={1420} width={120} height={700} fill="#FFF6D0" opacity={0.14} />
    {Array.from({length: 22}).map((_, i) => (
      <path key={i} d={`M ${((i * 170 + frame * (0.5 + (i % 3) * 0.3)) % (W + 300)) - 150},${1460 + (i % 8) * 86} q 34,-14 68,0 t 68,0`} fill="none" stroke="#C9D2FF" strokeWidth={6} strokeLinecap="round" opacity={0.4} />
    ))}
    {[[150, 1520, 1.5], [2230, 1560, 1.7], [1560, 1440, 0.9]].map(([px, py, sc], i) => (
      <g key={i} transform={`translate(${px},${py}) scale(${sc}) rotate(${wiggle(frame, 0.7, i) * 2})`}>
        <path d="M 0,0 Q 16,-120 0,-250" fill="none" stroke="#0E1238" strokeWidth={22} strokeLinecap="round" />
        {[-100, -60, -20, 20, 60, 100].map((a) => (
          <path key={a} transform={`translate(0,-250) rotate(${a})`} d="M 0,0 Q 40,-70 0,-150 Q -18,-70 0,0 Z" fill="#0E1238" />
        ))}
      </g>
    ))}
  </g>
);

/** Prison sombre, une petite fenêtre et son rayon de lune. Sol à y = 1850. */
export const Prison: React.FC<{frame: number}> = ({frame}) => (
  <g>
    <defs>
      <linearGradient id="pr-beam" x1="1" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="#CFE0FF" stopOpacity={0.6} />
        <stop offset="1" stopColor="#CFE0FF" stopOpacity={0} />
      </linearGradient>
    </defs>
    <rect width={W} height={H} fill="#2A2740" />
    {Array.from({length: 11}).map((_, r) =>
      Array.from({length: 9}).map((__, c) => (
        <rect key={`${r}-${c}`} x={c * 300 - (r % 2) * 150} y={r * 170} width={290} height={160} rx={18} fill={rand(r * 9 + c) > 0.5 ? '#3A3658' : '#343050'} stroke="#211E36" strokeWidth={6} />
      )),
    )}
    <rect x={0} y={1850} width={W} height={350} fill="#221F36" />
    <path d="M 0,1850 L 2400,1850" stroke="#15132A" strokeWidth={8} />
    {/* fenêtre à barreaux */}
    <rect x={1500} y={760} width={260} height={280} rx={28} fill="#6A78D8" stroke="#15132A" strokeWidth={14} />
    <circle cx={1680} cy={850} r={5} fill="#FFFFFF" opacity={0.6 + 0.4 * Math.sin(frame * 0.1)} />
    <circle cx={1580} cy={920} r={4} fill="#FFFFFF" opacity={0.6 + 0.4 * Math.sin(frame * 0.13 + 2)} />
    {[1565, 1630, 1695].map((bx) => (
      <rect key={bx} x={bx - 9} y={760} width={18} height={280} fill="#15132A" />
    ))}
    <path d="M 1500,780 L 1760,780 L 1260,1900 L 760,1900 Z" fill="url(#pr-beam)" style={{mixBlendMode: 'screen'}} />
    {/* chaîne et paille */}
    <path d="M 520,900 q 20,60 0,120 q -20,60 0,120 q 20,60 0,120" fill="none" stroke="#15132A" strokeWidth={14} strokeLinecap="round" strokeDasharray="36 22" />
    <path d="M 1300,1850 q 120,-70 300,-10 q 60,30 120,10 L 1740,1880 L 1300,1880 Z" fill="#8A7A4A" opacity={0.7} />
  </g>
);

/** Les grandes portes du palais qui s'ouvrent sur la lumière. `open` 0..1. Sol à y = 1850. */
export const PalaceDoors: React.FC<{frame: number; open: number}> = ({frame, open}) => {
  const door = (sign: number) => (
    <g transform={`translate(${1200 + sign * 420},0) scale(${sign * (1 - open * 0.86)},1) translate(${-420},0)`}>
      <rect x={0} y={420} width={420} height={1430} fill={C.lapis} stroke={C.outline} strokeWidth={STROKE * 1.6} />
      <rect x={36} y={470} width={348} height={620} rx={20} fill={C.lapisDark} stroke={C.gold} strokeWidth={12} />
      <rect x={36} y={1150} width={348} height={640} rx={20} fill={C.lapisDark} stroke={C.gold} strokeWidth={12} />
      <circle cx={210} cy={780} r={90} fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
      <circle cx={210} cy={780} r={50} fill={C.red} />
      <circle cx={370} cy={1120} r={26} fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
    </g>
  );
  return (
    <g>
      <defs>
        <radialGradient id="pd-light" cx="0.5" cy="0.6" r="0.6">
          <stop offset="0" stopColor="#FFFDF0" />
          <stop offset="0.6" stopColor={C.goldLight} />
          <stop offset="1" stopColor="#F7BE2D" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill="#5A3324" />
      <rect x={780} y={420} width={840} height={1430} fill="url(#pd-light)" />
      <g style={{mixBlendMode: 'screen'}} opacity={open}>
        {Array.from({length: 9}).map((_, i) => (
          <path key={i} transform={`rotate(${-64 + i * 16 + Math.sin(frame * 0.03 + i) * 2} 1200 1300)`} d="M 1200,1300 L 1140,-400 L 1260,-400 Z" fill="#FFF6D0" opacity={0.35} />
        ))}
      </g>
      {door(-1)}
      {door(1)}
      {/* encadrement */}
      <path d="M 700,1850 L 700,330 L 1700,330 L 1700,1850 L 1620,1850 L 1620,420 L 780,420 L 780,1850 Z" fill={C.sand} stroke={C.outline} strokeWidth={STROKE * 1.4} strokeLinejoin="round" />
      <rect x={640} y={250} width={1120} height={90} rx={16} fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 1.4} />
      {Array.from({length: 12}).map((_, i) => (
        <path key={i} d={`M ${690 + i * 90},330 l 30,-60 l 30,60 Z`} fill={i % 2 ? C.turquoise : C.red} />
      ))}
      <rect x={0} y={1850} width={W} height={350} fill="#B67F3E" />
      <path d={`M 780,1850 L 1620,1850 L ${1900 + open * 200},2200 L ${500 - open * 200},2200 Z`} fill="#FFF1C4" opacity={0.55 * open} />
      <path d="M 0,1850 L 2400,1850" stroke={C.outline} strokeWidth={STROKE} />
    </g>
  );
};

/** Carte de l'Égypte sur parchemin. Le Nil descend du haut (delta) vers le bas. */
export const MAP_CITIES: Array<[number, number]> = [
  [1250, 620],
  [1560, 800],
  [1180, 1010],
  [1500, 1220],
  [1240, 1440],
  [1560, 1660],
];

export const MapWorld: React.FC<{frame: number; unroll: number; children?: React.ReactNode}> = ({frame, unroll, children}) => (
  <g>
    <rect width={W} height={H} fill="#B67F3E" />
    {Array.from({length: 12}).map((_, i) => (
      <path key={i} d={`M ${1200 + (i * 230 - 1380) * 0.5},0 L ${1200 + (i * 230 - 1380) * 2},${H}`} stroke="#8A552A" strokeWidth={4} opacity={0.3} />
    ))}
    <clipPath id="mp-clip">
      <rect x={800} y={200} width={1300 * unroll} height={1800} />
    </clipPath>
    <g clipPath="url(#mp-clip)">
      <rect x={800} y={260} width={1300} height={1680} rx={30} fill="#F6E4B4" stroke={C.outline} strokeWidth={STROKE * 1.4} />
      <rect x={830} y={290} width={1240} height={1620} rx={20} fill="none" stroke="#C99A55" strokeWidth={8} strokeDasharray="30 18" />
      {/* mer et delta */}
      <path d="M 830,290 L 2070,290 L 2070,400 Q 1700,470 1400,420 Q 1100,380 830,440 Z" fill="#7FC4E6" stroke={C.outline} strokeWidth={STROKE * 0.8} />
      <path d="M 1380,560 L 1180,420 M 1380,560 L 1380,420 M 1380,560 L 1600,430" stroke="#3FA8E6" strokeWidth={22} strokeLinecap="round" />
      {/* le Nil */}
      <path d="M 1380,560 Q 1480,760 1360,940 T 1380,1300 T 1400,1660 T 1380,1900" fill="none" stroke={C.outline} strokeWidth={50} strokeLinecap="round" />
      <path d="M 1380,560 Q 1480,760 1360,940 T 1380,1300 T 1400,1660 T 1380,1900" fill="none" stroke="#3FA8E6" strokeWidth={38} strokeLinecap="round" />
      {/* bandes vertes le long du fleuve */}
      <path d="M 1380,560 Q 1480,760 1360,940 T 1380,1300 T 1400,1660 T 1380,1900" fill="none" stroke="#8FCB6B" strokeWidth={130} strokeLinecap="round" opacity={0.35} />
      {/* pyramides et dunes dessinées */}
      <path d="M 940,820 l 60,-90 l 60,90 Z M 1010,860 l 44,-66 l 44,66 Z" fill="#E3B76B" stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
      {[[900, 1300], [1860, 1040], [1820, 1500], [930, 1640]].map(([dx, dy], i) => (
        <path key={i} d={`M ${dx},${dy} q 50,-40 100,0 q 50,-40 100,0`} fill="none" stroke="#C99A55" strokeWidth={8} strokeLinecap="round" />
      ))}
      {/* routes entre les villes */}
      {MAP_CITIES.slice(0, -1).map(([cx, cy], i) => (
        <path key={i} d={`M ${cx},${cy} L ${MAP_CITIES[i + 1][0]},${MAP_CITIES[i + 1][1]}`} stroke="#8A552A" strokeWidth={8} strokeDasharray="18 16" strokeLinecap="round" />
      ))}
      {MAP_CITIES.map(([cx, cy], i) => (
        <g key={i} transform={`translate(${cx},${cy})`}>
          <rect x={-34} y={-30} width={36} height={34} rx={5} fill={C.sandLight} stroke={C.outline} strokeWidth={STROKE * 0.8} />
          <rect x={-2} y={-46} width={40} height={50} rx={5} fill={C.sand} stroke={C.outline} strokeWidth={STROKE * 0.8} />
          <rect x={10} y={-18} width={14} height={22} fill="#6E3F1E" />
        </g>
      ))}
      {children}
    </g>
    {/* rouleau */}
    <g transform={`translate(${800 + 1300 * unroll},0)`}>
      <rect x={-30} y={220} width={60} height={1760} rx={30} fill="#E3C98A" stroke={C.outline} strokeWidth={STROKE * 1.4} />
      <rect x={-22} y={190} width={44} height={50} rx={12} fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE} />
      <rect x={-22} y={1960} width={44} height={50} rx={12} fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE} />
    </g>
    <rect x={770} y={220} width={60} height={1760} rx={30} fill="#E3C98A" stroke={C.outline} strokeWidth={STROKE * 1.4} />
  </g>
);
