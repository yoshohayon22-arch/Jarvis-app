import React from 'react';
import {C, STROKE} from '../theme';
import {rand, wiggle} from '../lib/anim';

export const ROOM = {w: 2400, h: 2200, floorY: 1750, daisY: 1560, daisX: 1470};

const Column: React.FC<{x: number; baseY: number; w: number; topY: number; dim?: number}> = ({x, baseY, w, topY, dim = 0}) => {
  const h = baseY - topY;
  const capH = w * 1.25;
  return (
    <g transform={`translate(${x},${baseY})`}>
      <rect x={-w * 0.75} y={-w * 0.22} width={w * 1.5} height={w * 0.3} rx={w * 0.1} fill={C.sandDark} stroke={C.outline} strokeWidth={STROKE} />
      <path d={`M ${-w * 0.5},${-w * 0.2} L ${-w * 0.42},${-h + capH} L ${w * 0.42},${-h + capH} L ${w * 0.5},${-w * 0.2} Z`} fill="url(#tr-shaft)" stroke={C.outline} strokeWidth={STROKE} />
      {/* bandes peintes */}
      {[
        [0.06, C.lapis],
        [0.1, C.gold],
        [0.14, C.red],
        [0.46, C.turquoise],
        [0.5, C.gold],
        [0.54, C.turquoise],
        [0.8, C.red],
        [0.84, C.gold],
        [0.88, C.lapis],
      ].map(([t, c], i) => {
        const yy = -w * 0.2 - (h - capH - w * 0.2) * (t as number);
        const ww = w * (0.5 - 0.08 * (t as number));
        return <rect key={i} x={-ww} y={yy - w * 0.045} width={ww * 2} height={w * 0.09} fill={c as string} stroke={C.outline} strokeWidth={STROKE * 0.6} />;
      })}
      {/* zigzag central */}
      <path
        d={Array.from({length: 9})
          .map((_, i) => `${i === 0 ? 'M' : 'L'} ${-w * 0.44 + (i * w * 0.88) / 8},${-w * 0.2 - (h - capH - w * 0.2) * 0.66 + (i % 2 ? -w * 0.07 : w * 0.07)}`)
          .join(' ')}
        fill="none"
        stroke={C.lapis}
        strokeWidth={w * 0.045}
        strokeLinejoin="round"
      />
      {/* chapiteau en fleur de papyrus */}
      <g transform={`translate(0,${-h + capH})`}>
        <path d={`M ${-w * 0.42},0 C ${-w * 0.5},${-capH * 0.5} ${-w * 0.95},${-capH * 0.65} ${-w * 1.0},${-capH * 0.9} L ${w * 1.0},${-capH * 0.9} C ${w * 0.95},${-capH * 0.65} ${w * 0.5},${-capH * 0.5} ${w * 0.42},0 Z`} fill={C.turquoise} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        {[-0.6, -0.2, 0.2, 0.6].map((t, i) => (
          <path key={i} d={`M ${w * t * 0.5},-4 Q ${w * t * 1.1},${-capH * 0.5} ${w * t * 1.35},${-capH * 0.88}`} fill="none" stroke={i % 2 ? C.gold : C.red} strokeWidth={w * 0.07} strokeLinecap="round" />
        ))}
        <rect x={-w * 1.05} y={-capH * 1.06} width={w * 2.1} height={capH * 0.18} rx={6} fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
        <rect x={-w * 0.85} y={-capH * 1.3} width={w * 1.7} height={capH * 0.26} fill={C.sandDark} stroke={C.outline} strokeWidth={STROKE} />
      </g>
      {dim > 0 ? <rect x={-w * 1.1} y={-h - 10} width={w * 2.2} height={h + 20} fill="#4A2A3A" opacity={dim} /> : null}
    </g>
  );
};

const Brazier: React.FC<{x: number; y: number; frame: number; seed: number}> = ({x, y, frame, seed}) => {
  const f1 = 1 + wiggle(frame, 3.1, seed) * 0.12;
  const f2 = 1 + wiggle(frame, 4.3, seed + 3) * 0.16;
  return (
    <g transform={`translate(${x},${y})`}>
      <circle cy={-250} r={170 + f1 * 20} fill="url(#tr-fire)" style={{mixBlendMode: 'screen'}} />
      <path d="M -10,0 L -6,-190 L 6,-190 L 10,0 Z" fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE} />
      <path d="M -44,0 Q 0,-26 44,0 Z" fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE} />
      <g transform={`translate(0,-214) scale(${f2},${f1})`}>
        <path d="M -30,0 C -50,-40 -10,-60 -6,-104 C 20,-72 46,-46 30,0 Z" fill={C.red} />
        <path d="M -20,0 C -32,-28 -4,-42 0,-76 C 14,-52 30,-34 20,0 Z" fill={C.gold} />
        <path d="M -9,0 C -14,-16 -2,-24 0,-42 C 8,-28 14,-18 9,0 Z" fill={C.lightCore} />
      </g>
      <path d="M -52,-226 Q 0,-176 52,-226 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <rect x={-56} y={-234} width={112} height={14} rx={7} fill={C.goldLight} stroke={C.outline} strokeWidth={STROKE} />
    </g>
  );
};

const Fan: React.FC<{x: number; y: number; frame: number; seed: number}> = ({x, y, frame, seed}) => (
  <g transform={`translate(${x},${y}) rotate(${wiggle(frame, 0.9, seed) * 5})`}>
    <rect x={-6} y={-620} width={12} height={620} fill={C.goldDark} stroke={C.outline} strokeWidth={STROKE * 0.8} />
    <g transform="translate(0,-620)">
      {[-60, -36, -12, 12, 36, 60].map((a, i) => (
        <path key={i} transform={`rotate(${a})`} d="M 0,0 C -30,-60 -26,-150 0,-190 C 26,-150 30,-60 0,0 Z" fill={i % 2 ? C.turquoise : C.cream} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
      ))}
      <path d="M -40,0 A 40,40 0 0 1 40,0 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
    </g>
  </g>
);

/** Arrière-plan de la salle du trône : mur, frise, colonnes du fond, sol, estrade. */
export const ThroneRoomBack: React.FC<{frame: number}> = ({frame}) => {
  const {w, h, floorY, daisY, daisX} = ROOM;
  return (
    <g>
      <defs>
        <linearGradient id="tr-wall" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#4B2A2E" />
          <stop offset="0.35" stopColor="#9A5E34" />
          <stop offset="0.75" stopColor="#D79C55" />
          <stop offset="1" stopColor="#E8B96C" />
        </linearGradient>
        <linearGradient id="tr-floor" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#E3B36A" />
          <stop offset="1" stopColor="#A86E38" />
        </linearGradient>
        <linearGradient id="tr-shaft" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#C9A66B" />
          <stop offset="0.3" stopColor={C.sandLight} />
          <stop offset="0.7" stopColor={C.sand} />
          <stop offset="1" stopColor="#B88F55" />
        </linearGradient>
        <linearGradient id="tr-ray" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#FFF1C4" stopOpacity={0.5} />
          <stop offset="1" stopColor="#FFF1C4" stopOpacity={0} />
        </linearGradient>
        <radialGradient id="tr-fire">
          <stop offset="0" stopColor="#FFC65A" stopOpacity={0.6} />
          <stop offset="1" stopColor="#FFC65A" stopOpacity={0} />
        </radialGradient>
        <linearGradient id="tr-carpet" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={C.lapisDark} />
          <stop offset="1" stopColor={C.lapis} />
        </linearGradient>
      </defs>

      {/* mur */}
      <rect x={0} y={0} width={w} height={floorY} fill="url(#tr-wall)" />
      {/* grands panneaux peints */}
      {[300, 760, 1220].map((px, i) => (
        <g key={i} transform={`translate(${px},980)`} opacity={0.5}>
          <rect x={-150} y={0} width={300} height={600} rx={20} fill="#C98A48" stroke="#8A552A" strokeWidth={6} />
          <circle cy={170} r={70} fill={C.gold} opacity={0.8} />
          {[0, 1, 2, 3].map((k) => (
            <path key={k} d={`M -110,${330 + k * 46} q 27,-26 55,0 t 55,0 t 55,0 t 55,0`} fill="none" stroke={C.lapis} strokeWidth={10} strokeLinecap="round" />
          ))}
          {[-90, -45, 0, 45, 90].map((rx) => (
            <path key={rx} d={`M ${rx},560 L ${rx},500 M ${rx - 14},512 Q ${rx},486 ${rx + 14},512`} fill="none" stroke={C.turquoise} strokeWidth={8} strokeLinecap="round" />
          ))}
        </g>
      ))}
      {/* frise peinte tout le long du mur */}
      <rect x={0} y={800} width={w} height={110} fill={C.lapisDark} stroke={C.outline} strokeWidth={STROKE} />
      {Array.from({length: 30}).map((_, i) => (
        <g key={i} transform={`translate(${40 + i * 80},855)`}>
          <path d="M -30,36 L 0,-36 L 30,36 Z" fill={i % 2 ? C.gold : C.turquoise} />
          <circle cy={12} r={10} fill={i % 2 ? C.red : C.gold} />
        </g>
      ))}
      <rect x={0} y={790} width={w} height={14} fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 0.6} />
      <rect x={0} y={906} width={w} height={14} fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 0.6} />

      {/* rayons tombant des hautes fenêtres */}
      <g style={{mixBlendMode: 'screen'}}>
        {[180, 640, 1120, 1560].map((rx, i) => (
          <path key={i} d={`M ${rx},0 L ${rx + 150},0 L ${rx + 620},${floorY} L ${rx + 300},${floorY} Z`} fill="url(#tr-ray)" opacity={0.55 + wiggle(frame, 0.4, i) * 0.08} />
        ))}
      </g>

      {/* colonnes du fond */}
      <Column x={520} baseY={floorY + 6} w={120} topY={120} dim={0.18} />
      <Column x={1060} baseY={floorY + 6} w={120} topY={120} dim={0.18} />

      {/* sol poli + dalles en perspective */}
      <rect x={0} y={floorY} width={w} height={h - floorY} fill="url(#tr-floor)" />
      <path d={`M 0,${floorY} L ${w},${floorY}`} stroke={C.outline} strokeWidth={STROKE} />
      {Array.from({length: 15}).map((_, i) => {
        const x0 = -400 + i * 230;
        const vx = 1200;
        return <path key={i} d={`M ${vx + (x0 - vx) * 0.55},${floorY} L ${vx + (x0 - vx) * 1.9},${h}`} stroke="#8A552A" strokeWidth={4} opacity={0.35} />;
      })}
      {[floorY + 46, floorY + 120, floorY + 230, floorY + 370].map((yy) => (
        <path key={yy} d={`M 0,${yy} L ${w},${yy}`} stroke="#8A552A" strokeWidth={4} opacity={0.3} />
      ))}
      {/* long tapis bleu et or vers l'estrade */}
      <path d={`M -40,${floorY + 40} L ${daisX + 40},${floorY + 40} L ${daisX + 40},${floorY + 150} L -40,${floorY + 190} Z`} fill="url(#tr-carpet)" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <path d={`M -40,${floorY + 56} L ${daisX + 40},${floorY + 54} M -40,${floorY + 172} L ${daisX + 40},${floorY + 136}`} stroke={C.gold} strokeWidth={9} />

      {/* estrade à trois marches */}
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={daisX + i * 70} y={daisY + (2 - i) * 64 + 0} width={w - daisX + 40} height={floorY - daisY + 130 - (2 - i) * 64} rx={16} fill={i === 2 ? C.sandLight : C.sand} stroke={C.outline} strokeWidth={STROKE} />
          <rect x={daisX + i * 70} y={daisY + (2 - i) * 64} width={w - daisX + 40} height={16} rx={8} fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 0.6} />
        </g>
      ))}

      {/* grands éventails de plumes derrière le trône */}
      <Fan x={1610} y={daisY + 6} frame={frame} seed={1} />
      <Fan x={2190} y={daisY + 6} frame={frame} seed={2} />
    </g>
  );
};

/** Éléments devant les personnages : braseros, colonnes du premier plan, poussières, vignette. */
export const ThroneRoomFront: React.FC<{frame: number}> = ({frame}) => {
  const {w, h, floorY} = ROOM;
  return (
    <g>
      <Brazier x={1400} y={floorY + 70} frame={frame} seed={1} />
      <Brazier x={2340} y={floorY + 130} frame={frame} seed={2} />
      {/* poussières dans la lumière */}
      <g style={{mixBlendMode: 'screen'}}>
        {Array.from({length: 40}).map((_, i) => {
          const px = (rand(i) * w + frame * (0.2 + rand(i + 5) * 0.5)) % w;
          const py = 300 + rand(i + 11) * 1400 + Math.sin(frame * 0.02 + i) * 24;
          return <circle key={i} cx={px} cy={py} r={2.5 + rand(i + 3) * 3.5} fill="#FFF1C4" opacity={0.25 + 0.25 * Math.sin(frame * 0.05 + i * 1.7)} />;
        })}
      </g>
      {/* colonnes du premier plan : donnent l'échelle immense de la salle */}
      <Column x={20} baseY={floorY + 250} w={210} topY={-200} dim={0.42} />
      <Column x={2420} baseY={floorY + 330} w={230} topY={-200} dim={0.42} />
      {/* assombrissement vers le haut */}
      <rect x={0} y={0} width={w} height={700} fill="url(#tr-top)" />
      <defs>
        <linearGradient id="tr-top" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#1E0F24" stopOpacity={0.75} />
          <stop offset="1" stopColor="#1E0F24" stopOpacity={0} />
        </linearGradient>
      </defs>
      <rect x={0} y={h - 200} width={w} height={200} fill="#3A2218" opacity={0.12} />
    </g>
  );
};
