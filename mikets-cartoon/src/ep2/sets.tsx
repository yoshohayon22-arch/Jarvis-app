import React from 'react';
import {interpolateColors} from 'remotion';
import {C, STROKE} from '../theme';
import {rand, wiggle} from '../lib/anim';
import {Granary} from '../components/Egypt';

export const AVENUE = {w: 4200, h: 2200, horizon: 1180, roadTop: 1460, roadBot: 1760};

const Obelisk: React.FC<{x: number; y: number; h: number}> = ({x, y, h}) => (
  <g>
    <path d={`M ${x - 34},${y} L ${x - 22},${y - h} L ${x},${y - h - 40} L ${x + 22},${y - h} L ${x + 34},${y} Z`} fill={C.sandLight} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <path d={`M ${x - 22},${y - h} L ${x},${y - h - 40} L ${x + 22},${y - h} Z`} fill={C.gold} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    <path d={`M ${x + 6},${y - h} L ${x + 34},${y} L ${x + 14},${y} Z`} fill="#3A2218" opacity={0.15} />
  </g>
);

const Banner: React.FC<{x: number; y: number; color: string; frame: number; seed: number}> = ({x, y, color, frame, seed}) => {
  const w = wiggle(frame, 2, seed) * 14;
  return (
    <g>
      <path d={`M ${x},${y} L ${x},${y - 520}`} stroke={C.outline} strokeWidth={16} strokeLinecap="round" />
      <path d={`M ${x},${y} L ${x},${y - 520}`} stroke="#8A552A" strokeWidth={9} strokeLinecap="round" />
      <path d={`M ${x + 4},${y - 510} Q ${x + 60},${y - 500 + w} ${x + 120 + w},${y - 496} L ${x + 110 + w * 1.4},${y - 420} Q ${x + 60},${y - 430 - w} ${x + 4},${y - 420} Z`} fill={color} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
      <circle cx={x} cy={y - 530} r={12} fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 0.7} />
    </g>
  );
};

/** La grande avenue de la capitale : ciel, temple au loin, obélisques, oriflammes, route. (La foule est dessinée par la scène.) */
export const Avenue: React.FC<{frame: number}> = ({frame}) => {
  const {w, h, horizon, roadTop, roadBot} = AVENUE;
  return (
    <g>
      <defs>
        <linearGradient id="av-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#3F8FE0" />
          <stop offset="1" stopColor="#D8F2FF" />
        </linearGradient>
      </defs>
      <rect width={w} height={horizon + 20} fill="url(#av-sky)" />
      <circle cx={3300} cy={380} r={120} fill="#FFE45C" />
      <circle cx={3300} cy={380} r={260} fill="#FFE45C" opacity={0.25} />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(${((i * 1200 + frame * 0.6) % (w + 600)) - 300},${240 + (i % 2) * 160})`} opacity={0.85}>
          <ellipse cx={0} cy={0} rx={160} ry={44} fill="#FFFFFF" />
          <ellipse cx={-70} cy={-30} rx={80} ry={44} fill="#FFFFFF" />
          <ellipse cx={70} cy={-36} rx={96} ry={52} fill="#FFFFFF" />
        </g>
      ))}
      {/* ville au loin */}
      {Array.from({length: 22}).map((_, i) => {
        const bx = i * 200 - 60 + rand(i) * 60;
        const bh = 120 + rand(i + 9) * 160;
        return <rect key={i} x={bx} y={horizon - bh} width={170} height={bh + 10} rx={6} fill={interpolateColors(rand(i + 4), [0, 1], ['#EBCB86', '#D9B06A'])} stroke={C.outline} strokeWidth={STROKE * 0.6} opacity={0.9} />;
      })}
      {/* grand temple à pylônes au centre */}
      <g transform={`translate(2100,${horizon})`}>
        <path d="M -620,0 L -560,-520 L -200,-520 L -150,0 Z M 620,0 L 560,-520 L 200,-520 L 150,0 Z" fill={C.sand} stroke={C.outline} strokeWidth={STROKE * 1.2} strokeLinejoin="round" />
        <path d="M -580,-470 L -190,-470 M 580,-470 L 190,-470" stroke={C.lapis} strokeWidth={18} />
        <path d="M -560,-520 L -200,-520 L -205,-494 L -556,-494 Z M 560,-520 L 200,-520 L 205,-494 L 556,-494 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 0.8} />
        <rect x={-150} y={-380} width={300} height={380} fill="#B9793A" stroke={C.outline} strokeWidth={STROKE} />
        <rect x={-100} y={-300} width={200} height={300} rx={10} fill="#6E3F1E" stroke={C.outline} strokeWidth={STROKE} />
        <path d="M -170,-400 L 170,-400 L 150,-380 L -150,-380 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
        <circle cx={0} cy={-430} r={28} fill={C.red} stroke={C.outline} strokeWidth={STROKE} />
        <path d="M -30,-430 Q -110,-460 -170,-426 Q -110,-418 -30,-420 Z M 30,-430 Q 110,-460 170,-426 Q 110,-418 30,-420 Z" fill={C.turquoise} stroke={C.outline} strokeWidth={STROKE * 0.7} />
        {[-420, -330].map((px) => (
          <path key={px} d={`M ${px},-80 l 0,-300 M ${-px},-80 l 0,-300`} stroke="#C99A55" strokeWidth={10} opacity={0.6} />
        ))}
      </g>
      <Obelisk x={1250} y={horizon + 10} h={560} />
      <Obelisk x={2950} y={horizon + 10} h={560} />
      {/* palmiers */}
      {[[300, 0.9], [760, 1], [3500, 1.05], [3950, 0.9]].map(([px, sc], i) => (
        <g key={i} transform={`translate(${px},${horizon + 20}) scale(${sc}) rotate(${wiggle(frame, 0.8, i) * 2})`}>
          <path d="M 0,0 Q 16,-140 0,-280" fill="none" stroke={C.outline} strokeWidth={26} strokeLinecap="round" />
          <path d="M 0,0 Q 16,-140 0,-280" fill="none" stroke="#A8703A" strokeWidth={17} strokeLinecap="round" />
          {[-100, -60, -20, 20, 60, 100].map((a) => (
            <path key={a} transform={`translate(0,-280) rotate(${a})`} d="M 0,0 Q 40,-70 0,-150 Q -18,-70 0,0 Z" fill="#6FBF5A" stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
          ))}
        </g>
      ))}
      {/* sol, bas-côtés et route pavée */}
      <rect x={0} y={horizon} width={w} height={h - horizon} fill="#E3C07E" />
      <path d={`M 0,${horizon} L ${w},${horizon}`} stroke={C.outline} strokeWidth={STROKE} />
      <rect x={0} y={roadTop} width={w} height={roadBot - roadTop} fill="#F4E2B4" stroke={C.outline} strokeWidth={STROKE} />
      {Array.from({length: 30}).map((_, i) => (
        <path key={i} d={`M ${i * 150},${roadTop + 20} l 90,0 M ${i * 150 + 70},${roadTop + 120} l 90,0 M ${i * 150 + 20},${roadTop + 220} l 90,0`} stroke="#D9BE84" strokeWidth={7} strokeLinecap="round" />
      ))}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <Banner key={i} x={150 + i * 560} y={roadTop - 6} color={[C.red, C.lapis, C.turquoise, C.gold][i % 4]} frame={frame} seed={i} />
      ))}
    </g>
  );
};

export const HOUSE = {w: 2400, h: 2200, floorY: 1780, win: {x: 1420, y: 560, w: 760, h: 760}};

/**
 * La maison de Yossef, chaleureuse. Par la fenêtre : les champs (verts), puis les greniers pleins qui brillent.
 * `granaries` 0..1 fait briller les greniers ; `sun` 0..1 éclaire la fenêtre.
 */
export const House: React.FC<{frame: number; granaries?: number; sun?: number}> = ({frame, granaries = 0, sun = 0.4}) => {
  const {w, h, floorY, win} = HOUSE;
  return (
    <g>
      <defs>
        <linearGradient id="ho-wall" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#8E4E30" />
          <stop offset="0.5" stopColor="#D08A52" />
          <stop offset="1" stopColor="#E8B370" />
        </linearGradient>
        <linearGradient id="ho-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#5AA6EA" />
          <stop offset="1" stopColor="#DFF4FF" />
        </linearGradient>
        <clipPath id="ho-win">
          <path d={`M ${win.x},${win.y + win.h} L ${win.x},${win.y + 200} Q ${win.x + win.w / 2},${win.y - 120} ${win.x + win.w},${win.y + 200} L ${win.x + win.w},${win.y + win.h} Z`} />
        </clipPath>
        <linearGradient id="ho-beam" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#FFF1C4" stopOpacity={0.55} />
          <stop offset="1" stopColor="#FFF1C4" stopOpacity={0} />
        </linearGradient>
      </defs>
      <rect width={w} height={floorY} fill="url(#ho-wall)" />
      {/* frise de lotus */}
      <rect x={0} y={420} width={w} height={70} fill={C.turquoise} stroke={C.outline} strokeWidth={STROKE} />
      {Array.from({length: 30}).map((_, i) => (
        <path key={i} transform={`translate(${40 + i * 84},470)`} d="M 0,0 Q -16,-24 0,-40 Q 16,-24 0,0 Z M 0,0 Q -26,-12 -28,-30 Q -8,-26 0,0 Z M 0,0 Q 26,-12 28,-30 Q 8,-26 0,0 Z" fill={i % 2 ? '#F08AB0' : C.cream} stroke={C.outline} strokeWidth={3} />
      ))}
      {/* fenêtre et paysage */}
      <g clipPath="url(#ho-win)">
        <rect x={win.x} y={win.y - 140} width={win.w} height={win.h + 140} fill="url(#ho-sky)" />
        <circle cx={win.x + 560} cy={win.y + 150} r={70 + sun * 10} fill="#FFE45C" />
        <path d={`M ${win.x},${win.y + 470} Q ${win.x + 300},${win.y + 420} ${win.x + win.w},${win.y + 460} L ${win.x + win.w},${win.y + win.h} L ${win.x},${win.y + win.h} Z`} fill="#6FBF5A" stroke={C.outline} strokeWidth={STROKE * 0.6} />
        <path d={`M ${win.x},${win.y + 580} Q ${win.x + 400},${win.y + 540} ${win.x + win.w},${win.y + 590} L ${win.x + win.w},${win.y + win.h} L ${win.x},${win.y + win.h} Z`} fill="#8FCB6B" stroke={C.outline} strokeWidth={STROKE * 0.6} />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            {granaries > 0 ? <circle cx={win.x + 170 + i * 230} cy={win.y + 400} r={90 + 20 * Math.sin(frame * 0.1 + i)} fill="#FFE9A8" opacity={0.5 * granaries} /> : null}
            <Granary x={win.x + 170 + i * 230} y={win.y + 480 + (i % 2) * 20} scale={0.7} full={granaries > 0.3} />
          </g>
        ))}
      </g>
      <path d={`M ${win.x},${win.y + win.h} L ${win.x},${win.y + 200} Q ${win.x + win.w / 2},${win.y - 120} ${win.x + win.w},${win.y + 200} L ${win.x + win.w},${win.y + win.h} Z`} fill="none" stroke={C.outline} strokeWidth={STROKE * 2} />
      <path d={`M ${win.x - 30},${win.y + win.h + 10} L ${win.x + win.w + 30},${win.y + win.h + 10}`} stroke={C.outline} strokeWidth={36} strokeLinecap="round" />
      <path d={`M ${win.x - 30},${win.y + win.h + 10} L ${win.x + win.w + 30},${win.y + win.h + 10}`} stroke={C.sandLight} strokeWidth={24} strokeLinecap="round" />
      {/* rayon de soleil à travers la fenêtre */}
      <path d={`M ${win.x + 40},${win.y + 220} L ${win.x + win.w - 40},${win.y + 220} L ${win.x + 300},${floorY + 260} L ${win.x - 700},${floorY + 260} Z`} fill="url(#ho-beam)" opacity={0.25 + sun * 0.6} style={{mixBlendMode: 'screen'}} />
      {/* sol */}
      <rect x={0} y={floorY} width={w} height={h - floorY} fill="#C98A48" />
      <path d={`M 0,${floorY} L ${w},${floorY}`} stroke={C.outline} strokeWidth={STROKE} />
      <path d={`M 200,${floorY + 80} L 1300,${floorY + 80} L 1380,${floorY + 300} L 120,${floorY + 300} Z`} fill={C.red} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <path d={`M 230,${floorY + 110} L 1290,${floorY + 110} M 160,${floorY + 270} L 1350,${floorY + 270}`} stroke={C.gold} strokeWidth={10} />
      {/* banquette et coussins */}
      <rect x={90} y={floorY - 200} width={560} height={200} rx={30} fill="#8A552A" stroke={C.outline} strokeWidth={STROKE} />
      <rect x={110} y={floorY - 260} width={520} height={90} rx={40} fill={C.lapis} stroke={C.outline} strokeWidth={STROKE} />
      {[[180, C.gold], [330, C.turquoise], [480, C.red]].map(([cx, col], i) => (
        <ellipse key={i} cx={cx as number} cy={floorY - 290} rx={80} ry={52} fill={col as string} stroke={C.outline} strokeWidth={STROKE} />
      ))}
      {/* lampe à huile */}
      <g transform={`translate(860,${floorY - 6})`}>
        <rect x={-14} y={-300} width={28} height={300} fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE} />
        <path d="M -60,-300 Q 0,-250 60,-300 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
        <path d={`M 0,-300 Q ${-14 + wiggle(frame, 3, 1) * 5},-340 0,${-370 + wiggle(frame, 4, 2) * 6} Q 14,-340 0,-300 Z`} fill="#FFB43A" />
        <circle cx={0} cy={-330} r={70} fill="#FFC65A" opacity={0.18} />
      </g>
      {/* plantes */}
      {[[1280, 1.0], [2300, 1.2]].map(([px, sc], i) => (
        <g key={i} transform={`translate(${px},${floorY}) scale(${sc})`}>
          {[-40, -15, 10, 35].map((a) => (
            <path key={a} transform={`rotate(${a + wiggle(frame, 0.6, i + a) * 2})`} d="M 0,-110 Q 30,-200 0,-300 Q -30,-200 0,-110 Z" fill="#4FA85A" stroke={C.outline} strokeWidth={STROKE * 0.8} />
          ))}
          <path d="M -60,-120 L 60,-120 L 44,0 L -44,0 Z" fill="#B9793A" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        </g>
      ))}
    </g>
  );
};

/** Mur de pierre où les images de l'épisode 1 sont peintes comme des fresques. */
export const FrescoWall: React.FC<{w: number; h: number}> = ({w, h}) => (
  <g>
    <rect width={w} height={h} fill="#D9B47A" />
    {Array.from({length: 18}).map((_, r) =>
      Array.from({length: 22}).map((__, c) => (
        <rect key={`${r}-${c}`} x={c * 220 - (r % 2) * 110} y={r * 130} width={220} height={130} fill="none" stroke="#B88F55" strokeWidth={5} opacity={0.6} />
      )),
    )}
    <rect x={0} y={300} width={w} height={60} fill={C.lapisDark} opacity={0.7} />
    <rect x={0} y={1840} width={w} height={60} fill={C.lapisDark} opacity={0.7} />
  </g>
);

/** Cadre d'une fresque, avec son contenu (déjà en couleurs « peintes »). */
export const FrescoPanel: React.FC<{x: number; y: number; w: number; h: number; children: React.ReactNode; uid: string}> = ({x, y, w, h, children, uid}) => (
  <g transform={`translate(${x},${y})`}>
    <clipPath id={`fp-${uid}`}>
      <rect width={w} height={h} rx={14} />
    </clipPath>
    <rect width={w} height={h} rx={14} fill="#F1DDB0" />
    <g clipPath={`url(#fp-${uid})`} filter="url(#fresco)">
      {children}
    </g>
    <rect width={w} height={h} rx={14} fill="none" stroke="#8A552A" strokeWidth={22} />
    <rect x={-14} y={-14} width={w + 28} height={h + 28} rx={20} fill="none" stroke={C.gold} strokeWidth={10} opacity={0.7} />
  </g>
);
