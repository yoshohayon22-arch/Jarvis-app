import React from 'react';
import {interpolateColors} from 'remotion';
import {C, STROKE} from '../theme';
import {rand, wiggle} from '../lib/anim';
import {LampGlowDefs} from './props';

const mix = (t: number, a: string, b: string) => interpolateColors(Math.max(0, Math.min(1, t)), [0, 1], [a, b]);

export const W4 = {w: 2400, h: 2200, floor: 1840};

const Clouds: React.FC<{frame: number; opacity?: number; tint?: string}> = ({frame, opacity = 0.85, tint = '#FFFFFF'}) => (
  <g opacity={opacity}>
    {[0, 1, 2].map((i) => (
      <g key={i} transform={`translate(${((i * 900 + frame * 0.4) % 2900) - 250},${240 + i * 140})`}>
        <ellipse cx={0} cy={0} rx={160} ry={44} fill={tint} />
        <ellipse cx={-70} cy={-30} rx={80} ry={44} fill={tint} />
        <ellipse cx={70} cy={-36} rx={96} ry={52} fill={tint} />
      </g>
    ))}
  </g>
);

const Olive: React.FC<{x: number; y: number; s?: number; dry?: number; frame: number}> = ({x, y, s = 1, dry = 0, frame}) => {
  const leaf = mix(dry, '#6F8F4A', '#8E8A6A');
  const sway = wiggle(frame, 0.8, x) * 3;
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <path d="M -20,0 Q -10,-120 -40,-220 L -10,-220 Q 10,-140 30,-200 L 50,-196 Q 20,-110 24,0 Z" fill="#6E4A2E" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <g transform={`rotate(${sway} 0 -220)`}>
        {[[-80, -260, 90], [10, -300, 110], [90, -250, 80], [-20, -220, 80]].map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill={leaf} stroke={C.outline} strokeWidth={STROKE} />
        ))}
      </g>
    </g>
  );
};

/**
 * Canaan : la tente de Yaakov dans des collines sèches. `time` 0 = jour, 1 = coucher de soleil, -1 = aube.
 * `dry` 0..1 : sécheresse (champs gris et craquelés). Sol à W4.floor.
 */
export const Canaan: React.FC<{frame: number; time?: number; dry?: number; flap?: number}> = ({frame, time = 0, dry = 0.5, flap = 1}) => {
  const sunset = Math.max(0, time);
  const dawn = Math.max(0, -time);
  const skyTop = mix(dawn, mix(sunset, mix(dry, '#4A93DA', '#8EA0B2'), '#4A2E78'), '#5C6FB8');
  const skyBot = mix(dawn, mix(sunset, mix(dry, '#CFEFFF', '#DCD2BE'), '#FF9E5A'), '#FFC9A0');
  const hill1 = mix(dry, '#9BB86A', '#B8A27A');
  const hill2 = mix(dry, '#7FA355', '#A08A66');
  const ground = mix(dry, '#C9B27A', '#C8B494');
  const sunY = 420 + sunset * 700 + dawn * 640;
  const sunC = mix(sunset + dawn, '#FFE45C', '#FF8A3A');
  const {w, floor} = W4;
  return (
    <g>
      <defs>
        <linearGradient id="cn-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={skyTop} />
          <stop offset="1" stopColor={skyBot} />
        </linearGradient>
      </defs>
      <rect width={w} height={2200} fill="url(#cn-sky)" />
      <circle cx={dawn > 0 ? 500 : 1800} cy={sunY} r={130} fill={sunC} />
      <circle cx={dawn > 0 ? 500 : 1800} cy={sunY} r={300} fill={sunC} opacity={0.2} />
      <Clouds frame={frame} opacity={0.7 - sunset * 0.3} tint={mix(sunset, '#FFFFFF', '#FFC6A0')} />
      <path d={`M 0,1200 Q 400,980 800,1150 Q 1200,1000 1700,1120 Q 2100,1020 2400,1140 L 2400,1500 L 0,1500 Z`} fill={hill1} stroke={C.outline} strokeWidth={STROKE} opacity={0.8} />
      <path d={`M 0,1380 Q 600,1220 1100,1360 Q 1700,1240 2400,1350 L 2400,1700 L 0,1700 Z`} fill={hill2} stroke={C.outline} strokeWidth={STROKE} />
      <rect x={0} y={1560} width={w} height={700} fill={ground} />
      <path d={`M 0,1560 Q 1200,1520 2400,1560`} fill="none" stroke={C.outline} strokeWidth={STROKE} />
      {/* craquelures de sécheresse */}
      <g opacity={dry}>
        {Array.from({length: 18}).map((_, i) => {
          const cx = rand(i + 40) * w;
          const cy = 1700 + rand(i + 60) * 420;
          return <path key={i} d={`M ${cx},${cy} l 40,-14 l 30,22 m -30,-22 l 10,-34`} fill="none" stroke="#8A7458" strokeWidth={5} strokeLinecap="round" />;
        })}
      </g>
      <Olive x={260} y={1600} s={1.1} dry={dry} frame={frame} />
      <Olive x={2220} y={1580} s={0.9} dry={dry} frame={frame} />
      {/* la tente en poil de chèvre */}
      <g transform="translate(1560,1640)">
        <path d="M -560,40 L -470,-330 Q 0,-440 470,-330 L 560,40 Z" fill="#4A3426" stroke={C.outline} strokeWidth={STROKE * 1.2} strokeLinejoin="round" />
        {[-380, -190, 0, 190, 380].map((sx, i) => (
          <path key={i} d={`M ${sx * 1.05},${-380 + Math.abs(sx) * 0.12} L ${sx * 1.18},40`} stroke={i % 2 ? '#E8D9A8' : '#6E4A2E'} strokeWidth={22} />
        ))}
        {/* ouverture */}
        <path d={`M -170,40 L -110,-300 L 110,-300 L 170,40 Z`} fill="#2A1A12" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        <path d="M -150,40 L -100,-200 L 100,-200 L 150,40 Z" fill="#FFB25E" opacity={0.12} />
        <path d={`M -110,-300 Q ${-110 - flap * 160},-160 ${-170 - flap * 120},40 L -170,40 Z`} fill="#5A4030" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        <path d="M -520,40 L -700,90 M 520,40 L 700,90" stroke={C.outline} strokeWidth={6} />
        <rect x={-14} y={-470} width={28} height={70} fill="#6E4A2E" stroke={C.outline} strokeWidth={STROKE} />
      </g>
    </g>
  );
};

/** L'auberge de nuit sur la route : ciel étoilé, lune, maison de terre éclairée, palmier. */
export const InnNight: React.FC<{frame: number}> = ({frame}) => {
  const {w, floor} = W4;
  return (
    <g>
      <LampGlowDefs />
      <defs>
        <linearGradient id="inn-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#101A3E" />
          <stop offset="1" stopColor="#3A3A6E" />
        </linearGradient>
        <radialGradient id="inn-door">
          <stop offset="0" stopColor="#FFC870" stopOpacity={0.6} />
          <stop offset="1" stopColor="#FFC870" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width={w} height={2200} fill="url(#inn-sky)" />
      {Array.from({length: 60}).map((_, i) => (
        <circle key={i} cx={rand(i) * w} cy={rand(i + 100) * 1100} r={2 + rand(i + 7) * 4} fill="#FFFFFF" opacity={0.4 + 0.5 * Math.abs(Math.sin(frame * 0.05 + i))} />
      ))}
      <circle cx={420} cy={360} r={110} fill="#F4F0D8" />
      <circle cx={460} cy={330} r={100} fill="#101A3E" opacity={0.9} />
      <path d="M 0,1300 Q 700,1180 1400,1290 Q 1900,1220 2400,1300 L 2400,1600 L 0,1600 Z" fill="#2A2A4E" />
      <rect x={0} y={1520} width={w} height={700} fill="#3E3A54" />
      <path d="M 0,1520 Q 1200,1490 2400,1520" fill="none" stroke={C.outline} strokeWidth={STROKE} />
      {/* maison de terre */}
      <g transform="translate(1800,1560)">
        <path d="M -380,40 L -380,-420 L 380,-420 L 380,40 Z" fill="#8A6A52" stroke={C.outline} strokeWidth={STROKE * 1.2} />
        <rect x={-400} y={-450} width={800} height={40} rx={8} fill="#6E5240" stroke={C.outline} strokeWidth={STROKE} />
        {[-300, -180, -60, 60, 180, 300].map((bx) => (
          <rect key={bx} x={bx - 10} y={-440} width={20} height={20} fill="#4A3426" />
        ))}
        <circle cx={-120} cy={-170} r={300} fill="url(#inn-door)" />
        <path d="M -220,40 L -220,-240 Q -120,-320 -20,-240 L -20,40 Z" fill="#FFC870" stroke={C.outline} strokeWidth={STROKE} />
        <rect x={120} y={-300} width={120} height={100} rx={12} fill="#FFC870" stroke={C.outline} strokeWidth={STROKE} />
        <path d="M 180,-300 L 180,-200" stroke={C.outline} strokeWidth={8} />
      </g>
      {/* palmier */}
      <g transform="translate(900,1540)">
        <path d="M -16,0 Q -30,-300 20,-560 L 40,-556 Q 0,-300 16,0 Z" fill="#4A3A30" stroke={C.outline} strokeWidth={STROKE} />
        {[-70, -30, 10, 50, 90, 130].map((a, i) => (
          <path key={i} transform={`translate(30,-560) rotate(${a + wiggle(frame, 0.6, i) * 3})`} d="M 0,0 Q 120,-40 230,30 Q 120,0 0,12 Z" fill="#2F4A3A" stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
        ))}
      </g>
    </g>
  );
};

/** L'entrepôt à blé du palais : murs de pierre, piliers, montagnes de grain, sacs, rayons de lumière. */
export const Warehouse: React.FC<{frame: number}> = ({frame}) => {
  const {w, floor} = W4;
  return (
    <g>
      <defs>
        <linearGradient id="wh-beam" x1="0" x2="0.3" y1="0" y2="1">
          <stop offset="0" stopColor="#FFF2C0" stopOpacity={0.55} />
          <stop offset="1" stopColor="#FFF2C0" stopOpacity={0} />
        </linearGradient>
      </defs>
      <rect width={w} height={2200} fill="#C9A06A" />
      {Array.from({length: 12}).map((_, r) =>
        Array.from({length: 8}).map((__, c) => (
          <rect key={`${r}-${c}`} x={c * 330 - (r % 2) * 165} y={r * 150} width={320} height={140} rx={10} fill={rand(r * 8 + c) > 0.5 ? '#D2AA72' : '#C49A60'} stroke="#A8804C" strokeWidth={5} />
        )),
      )}
      {[500, 1300, 2100].map((wx) => (
        <g key={wx}>
          <rect x={wx - 90} y={260} width={180} height={140} rx={16} fill="#FFF2C0" stroke={C.outline} strokeWidth={STROKE} />
          <path d={`M ${wx - 90},300 L ${wx + 90},300 L ${wx + 380},1900 L ${wx - 60},1900 Z`} fill="url(#wh-beam)" style={{mixBlendMode: 'screen'}} />
        </g>
      ))}
      {[180, 900, 1700, 2300].map((px) => (
        <g key={px}>
          <rect x={px - 60} y={120} width={120} height={1700} fill={C.sandLight} stroke={C.outline} strokeWidth={STROKE} />
          <rect x={px - 80} y={100} width={160} height={50} fill={C.sandDark} stroke={C.outline} strokeWidth={STROKE} />
          <rect x={px - 60} y={500} width={120} height={20} fill={C.lapis} />
          <rect x={px - 60} y={530} width={120} height={14} fill={C.gold} />
        </g>
      ))}
      <rect x={0} y={floor - 60} width={w} height={500} fill="#B08A58" />
      <path d={`M 0,${floor - 60} L ${w},${floor - 60}`} stroke={C.outline} strokeWidth={STROKE} />
      {/* montagnes de grain au fond */}
      {[[420, 1780, 300], [1320, 1790, 360], [2080, 1780, 260]].map(([hx, hy, r], i) => (
        <g key={i}>
          <path d={`M ${hx - r * 1.4},${hy} Q ${hx},${hy - r * 1.3} ${hx + r * 1.4},${hy} Z`} fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
          {Array.from({length: 12}).map((_, k) => (
            <ellipse key={k} cx={hx - r + rand(k + i * 20) * r * 2} cy={hy - 20 - rand(k + i * 30) * r * 0.5} rx={8} ry={12} fill={C.goldDark} opacity={0.6} />
          ))}
        </g>
      ))}
    </g>
  );
};

/** La route du désert : dunes, chemin qui file vers l'horizon. `dawn` 0..1 (aube rose → jour). `egypt` : villes et pyramides au loin. */
export const DesertRoad: React.FC<{frame: number; dawn?: number; egypt?: number}> = ({frame, dawn = 0, egypt = 0}) => {
  const {w} = W4;
  const top = mix(dawn, '#4A93DA', '#6A5AA8');
  const bot = mix(dawn, '#FBE6B0', '#FFB98A');
  return (
    <g>
      <defs>
        <linearGradient id="dr-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bot} />
        </linearGradient>
      </defs>
      <rect width={w} height={2200} fill="url(#dr-sky)" />
      <circle cx={1900} cy={700 + dawn * 300} r={140} fill={mix(dawn, '#FFE45C', '#FF8A3A')} />
      <Clouds frame={frame} opacity={0.5} />
      {egypt > 0 ? (
        <g opacity={egypt} transform="translate(0,1180)">
          {[[1500, 220], [1720, 160], [1880, 120]].map(([px, ph], i) => (
            <path key={i} d={`M ${px - ph},0 L ${px},${-ph} L ${px + ph},0 Z`} fill="#E8C888" stroke={C.outline} strokeWidth={STROKE * 0.6} />
          ))}
          {Array.from({length: 10}).map((_, i) => (
            <rect key={i} x={1000 + i * 70} y={-40 - rand(i) * 50} width={60} height={60 + rand(i) * 50} fill="#E0BE80" stroke={C.outline} strokeWidth={3} />
          ))}
        </g>
      ) : null}
      <path d="M 0,1220 Q 500,1120 1000,1200 Q 1600,1110 2400,1210 L 2400,1500 L 0,1500 Z" fill="#E8C27A" stroke={C.outline} strokeWidth={STROKE} />
      <path d="M 0,1380 Q 700,1260 1300,1360 Q 1900,1280 2400,1370 L 2400,2200 L 0,2200 Z" fill="#F0CF8A" stroke={C.outline} strokeWidth={STROKE} />
      {/* la route */}
      <path d="M 1180,1260 Q 1100,1500 700,1700 Q 300,1900 -100,2200 L 900,2200 Q 1100,1900 1220,1600 Q 1280,1420 1230,1260 Z" fill="#D9B070" opacity={0.9} />
      {Array.from({length: 14}).map((_, i) => (
        <circle key={i} cx={rand(i + 5) * w} cy={1500 + rand(i + 9) * 600} r={8 + rand(i) * 10} fill="#C9A060" />
      ))}
    </g>
  );
};
