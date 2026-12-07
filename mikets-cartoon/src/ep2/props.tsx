import React from 'react';
import {C, STROKE} from '../theme';
import {blink, rand, wiggle} from '../lib/anim';
import {Arm, Eye, Mood, Mouth} from '../components/Face';

// Nouveaux éléments de l'épisode 2 : char, chevaux, hérauts, Asnath, bébés, foule, objets.

/** Cheval de char, tourné vers la droite. Origine : sol sous le ventre. `gallop` 0..1, `phase` en radians. */
export const Horse: React.FC<{x: number; y: number; scale?: number; phase: number; gallop: number; coat?: string; mane?: string; uid: string; frame: number}> = ({
  x,
  y,
  scale = 1,
  phase,
  gallop,
  coat = '#B8743A',
  mane = '#4A2A16',
  uid,
  frame,
}) => {
  const bob = -Math.abs(Math.sin(phase)) * 14 * gallop;
  const leg = (lx: number, ph: number, front: boolean, shade: boolean) => {
    const a = Math.sin(phase + ph) * 32 * gallop;
    const knee = (front ? -1 : 1) * Math.max(0, Math.sin(phase + ph + 1)) * 50 * gallop;
    return (
      <g transform={`translate(${lx},-150) rotate(${a})`}>
        <rect x={-14} y={0} width={28} height={80} rx={14} fill={shade ? '#9A5E2C' : coat} stroke={C.outline} strokeWidth={STROKE} />
        <g transform={`translate(0,72) rotate(${knee})`}>
          <rect x={-11} y={0} width={22} height={78} rx={11} fill={shade ? '#9A5E2C' : coat} stroke={C.outline} strokeWidth={STROKE} />
          <rect x={-14} y={66} width={28} height={18} rx={6} fill="#3A2218" />
        </g>
      </g>
    );
  };
  const head = wiggle(frame, 1.4, 3) * 4 + Math.sin(phase * 2) * 5 * gallop;
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`}>
      <ellipse cx={0} cy={6} rx={150} ry={16} fill="#3A2218" opacity={0.2} />
      <g transform={`translate(0,${bob})`}>
        {leg(80, Math.PI, true, true)}
        {leg(-90, 0, false, true)}
        {/* queue */}
        <path d={`M -130,-210 Q ${-200 + wiggle(frame, 2, 5) * 10},-180 ${-190 + wiggle(frame, 2, 6) * 16},-90`} fill="none" stroke={C.outline} strokeWidth={30} strokeLinecap="round" />
        <path d={`M -130,-210 Q ${-200 + wiggle(frame, 2, 5) * 10},-180 ${-190 + wiggle(frame, 2, 6) * 16},-90`} fill="none" stroke={mane} strokeWidth={20} strokeLinecap="round" />
        {/* corps */}
        <ellipse cx={0} cy={-200} rx={140} ry={64} fill={coat} stroke={C.outline} strokeWidth={STROKE} />
        <path d="M -60,-150 Q 0,-140 70,-152" fill="none" stroke="#9A5E2C" strokeWidth={6} opacity={0.5} />
        {/* tapis de parade */}
        <path d="M -60,-262 L 50,-262 L 40,-170 L -52,-170 Z" fill={C.lapis} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        <path d="M -56,-190 L 44,-190" stroke={C.gold} strokeWidth={10} />
        {leg(110, 0, true, false)}
        {leg(-60, Math.PI, false, false)}
        {/* encolure et tête */}
        <g transform={`translate(110,-230) rotate(${head})`}>
          <path d="M -40,20 Q -20,-90 40,-140 L 96,-100 Q 40,-50 40,40 Z" fill={coat} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
          <path d="M -40,10 Q -26,-80 30,-138" fill="none" stroke={mane} strokeWidth={30} strokeLinecap="round" />
          <g transform="translate(70,-130) rotate(30)">
            <ellipse cx={30} cy={10} rx={62} ry={34} fill={coat} stroke={C.outline} strokeWidth={STROKE} />
            <ellipse cx={78} cy={18} rx={10} ry={7} fill="#3A2218" opacity={0.6} />
            <path d="M -14,-24 L -6,-64 L 14,-30 Z" fill={coat} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
            <Eye cx={14} cy={-6} rx={9} ry={10} open={blink(frame, 30, 110)} lookX={0.5} uid={`${uid}-e`} />
            {/* plumet rouge et or */}
            <path d="M -10,-30 Q -30,-110 10,-130 Q 20,-80 4,-30 Z" fill={C.red} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
            <circle cx={-2} cy={-34} r={9} fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 0.6} />
            {/* bride */}
            <path d="M -4,-14 L 70,30 M 30,-26 L 30,40" stroke={C.gold} strokeWidth={6} />
          </g>
        </g>
      </g>
    </g>
  );
};

/**
 * Char égyptien vers la droite, tiré par un cheval. Origine : sol sous la roue.
 * `children` = celui qui est debout dans le char (ses pieds en (0,-62)).
 */
export const Chariot: React.FC<{x: number; y: number; scale?: number; frame: number; speed: number; dist: number; royal?: boolean; uid: string; coat?: string; children?: React.ReactNode}> = ({
  x,
  y,
  scale = 1,
  frame,
  speed,
  dist,
  royal = false,
  uid,
  coat,
  children,
}) => {
  const phase = dist * 0.045;
  const wheel = (dist / 70) * (180 / Math.PI);
  const body = royal ? C.gold : '#E7B84A';
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`}>
      <ellipse cx={60} cy={6} rx={140} ry={14} fill="#3A2218" opacity={0.2} />
      <Horse x={350} y={0} scale={0.82} phase={phase} gallop={Math.min(1, speed)} uid={`${uid}-h`} frame={frame} coat={coat ?? (royal ? '#F4EEE2' : '#B8743A')} mane={royal ? '#C9B79A' : '#4A2A16'} />
      {/* timon */}
      <path d="M 60,-90 Q 200,-120 300,-178" fill="none" stroke={C.outline} strokeWidth={18} strokeLinecap="round" />
      <path d="M 60,-90 Q 200,-120 300,-178" fill="none" stroke={C.goldDark} strokeWidth={10} strokeLinecap="round" />
      {/* plancher et arrière de la caisse */}
      <path d="M -70,-62 L 96,-62 L 96,-50 L -70,-50 Z" fill="#8A552A" stroke={C.outline} strokeWidth={STROKE} />
      <path d="M -66,-62 Q -86,-130 -40,-150" fill="none" stroke={C.outline} strokeWidth={14} strokeLinecap="round" />
      <path d="M -66,-62 Q -86,-130 -40,-150" fill="none" stroke={body} strokeWidth={7} strokeLinecap="round" />
      {children}
      {/* caisse avant, dorée */}
      <path d="M -40,-62 L 100,-62 Q 128,-130 92,-176 Q 40,-188 6,-150 Q -20,-120 -40,-62 Z" fill={body} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <path d="M -24,-80 L 96,-80 M -10,-112 Q 40,-130 104,-118" fill="none" stroke={C.lapis} strokeWidth={10} strokeLinecap="round" />
      <circle cx={60} cy={-140} r={14} fill={C.red} stroke={C.outline} strokeWidth={STROKE * 0.7} />
      {royal ? <path d="M 30,-140 l 10,-14 l 10,14 l 10,-14 l 10,14 l 10,-14 l 10,14" fill="none" stroke={C.turquoise} strokeWidth={6} /> : null}
      {/* roue */}
      <g transform={`translate(0,-70) rotate(${wheel})`}>
        <circle r={70} fill="none" stroke={C.outline} strokeWidth={22} />
        <circle r={70} fill="none" stroke={royal ? C.goldDark : '#B9793A'} strokeWidth={13} />
        {[0, 60, 120].map((a) => (
          <path key={a} transform={`rotate(${a})`} d="M -64,0 L 64,0" stroke={C.outline} strokeWidth={11} strokeLinecap="round" />
        ))}
        {[0, 60, 120].map((a) => (
          <path key={`i${a}`} transform={`rotate(${a})`} d="M -62,0 L 62,0" stroke={royal ? C.gold : '#D9A35A'} strokeWidth={5} strokeLinecap="round" />
        ))}
        <circle r={16} fill={C.gold} stroke={C.outline} strokeWidth={STROKE} />
      </g>
      {/* poussière */}
      {speed > 0.05
        ? [0, 1, 2, 3].map((i) => {
            const p = ((frame * 0.05 + i * 0.25) % 1);
            return <circle key={i} cx={-60 - p * 160} cy={-14 - p * 40} r={14 + p * 26} fill="#E8D2A2" opacity={(1 - p) * 0.55 * Math.min(1, speed)} />;
          })
        : null}
    </g>
  );
};

/** Trompette droite, tenue dans la main ; `rot` oriente l'instrument dans le repère du bras. */
export const Trumpet: React.FC<{rot: number}> = ({rot}) => (
  <g transform={`rotate(${rot})`}>
    <path d="M -30,-5 L 170,-7 L 170,7 L -30,5 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
    <path d="M 160,-8 Q 196,-12 214,-40 L 214,40 Q 196,12 160,8 Z" fill={C.goldLight} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
    <rect x={60} y={-12} width={16} height={24} rx={4} fill={C.goldDark} stroke={C.outline} strokeWidth={3} />
    <path d="M 80,8 Q 90,60 70,90 L 64,80 Q 80,56 72,8 Z" fill={C.red} stroke={C.outline} strokeWidth={3} />
  </g>
);

export const Sword: React.FC<{rot?: number; out?: number}> = ({rot = 0, out = 1}) => (
  <g transform={`rotate(${rot})`}>
    <rect x={-8} y={-30} width={16} height={46} rx={6} fill="#6E3F1E" stroke={C.outline} strokeWidth={3} />
    <rect x={-26} y={10} width={52} height={12} rx={5} fill={C.gold} stroke={C.outline} strokeWidth={3} />
    <path d={`M -10,22 L 10,22 L 8,${22 + 120 * out} L 0,${36 + 120 * out} L -8,${22 + 120 * out} Z`} fill="#D9E2EA" stroke={C.outline} strokeWidth={3} strokeLinejoin="round" />
  </g>
);

export const Sickle: React.FC<{rot?: number}> = ({rot = 0}) => (
  <g transform={`rotate(${rot})`}>
    <rect x={-8} y={-10} width={16} height={50} rx={6} fill="#8A552A" stroke={C.outline} strokeWidth={3} />
    <path d="M 0,40 Q 70,50 80,120 Q 50,80 -2,70 Z" fill="#D9E2EA" stroke={C.outline} strokeWidth={3} strokeLinejoin="round" />
  </g>
);

/** Tablette de scribe avec des traits de comptage (`marks`). */
export const Tablet: React.FC<{rot?: number; marks?: number}> = ({rot = 0, marks = 0}) => (
  <g transform={`rotate(${rot})`}>
    <rect x={-60} y={-10} width={120} height={84} rx={8} fill="#C9A06A" stroke={C.outline} strokeWidth={STROKE * 0.8} />
    {Array.from({length: Math.min(30, Math.floor(marks))}).map((_, i) => (
      <path key={i} d={`M ${-48 + (i % 15) * 7 + (i % 5 === 4 ? -14 : 0)},${4 + Math.floor(i / 15) * 34} l ${i % 5 === 4 ? 30 : 0},22`} stroke="#3A2218" strokeWidth={3.5} strokeLinecap="round" />
    ))}
  </g>
);

/**
 * Asnath, épouse de Yossef : robe de lin blanche, grand col coloré, perruque noire égyptienne et diadème.
 * Origine : entre les pieds, regard vers la gauche par défaut (dir = -1).
 */
export const Asnath: React.FC<{
  x: number;
  y: number;
  frame: number;
  scale?: number;
  dir?: 1 | -1;
  mouth?: number;
  mood?: Mood;
  eyeOpen?: number;
  lookX?: number;
  lookY?: number;
  nearArm?: [number, number];
  farArm?: [number, number];
  held?: React.ReactNode;
  head?: number;
}> = ({x, y, frame, scale = 1, dir = -1, mouth = 0, mood = 'smile', eyeOpen, lookX = 0.6, lookY = 0, nearArm = [6, 8], farArm = [-8, -10], held, head = 0}) => {
  const skin = '#D9A177';
  const shade = '#BF8458';
  const breathe = Math.sin(frame * 0.07 + 2) * 1.5;
  const open = eyeOpen ?? blink(frame, 41, 100);
  return (
    <g transform={`translate(${x},${y}) scale(${scale * -dir},${scale})`}>
      <ellipse cx={0} cy={4} rx={76} ry={13} fill="#3A2218" opacity={0.2} />
      <rect x={-30} y={-20} width={24} height={22} rx={10} fill={skin} stroke={C.outline} strokeWidth={STROKE} />
      <rect x={6} y={-20} width={26} height={22} rx={10} fill={skin} stroke={C.outline} strokeWidth={STROKE} />
      <g transform={`translate(0,${breathe})`}>
        <Arm shoulder={[40, -250]} upper={farArm[0]} fore={farArm[1]} upperLen={60} foreLen={56} width={22} skin={shade} band={C.gold} />
        {/* robe fourreau blanche */}
        <path d="M -44,-262 Q -46,-280 -26,-280 L 30,-280 Q 50,-280 46,-262 L 64,-14 Q 0,4 -64,-14 Z" fill="#FFFFFF" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        <path d="M 20,-270 L 40,-20" stroke="#E2ECF4" strokeWidth={14} />
        <path d="M -58,-40 Q 0,-26 58,-40 L 62,-24 Q 0,-10 -62,-24 Z" fill={C.turquoise} stroke={C.outline} strokeWidth={STROKE * 0.7} strokeLinejoin="round" />
        {/* grand col (ousekh) */}
        <path d="M -54,-276 Q 4,-196 60,-276 Q 4,-256 -54,-276 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        <path d="M -40,-268 Q 4,-218 46,-268" fill="none" stroke={C.turquoise} strokeWidth={9} />
        <path d="M -30,-268 Q 4,-236 36,-268" fill="none" stroke={C.red} strokeWidth={7} />
        <g transform={`translate(4,-280) rotate(${head})`}>
          <rect x={-12} y={-16} width={26} height={24} rx={9} fill={shade} stroke={C.outline} strokeWidth={STROKE} />
          <g transform="translate(4,-58)">
            {/* perruque noire (derrière) */}
            <path d="M -66,-10 C -76,-70 -30,-84 4,-84 C 46,-84 76,-62 68,-10 L 72,64 Q 40,74 30,60 L -40,60 Q -60,74 -72,64 Z" fill="#1E1420" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
            <ellipse cx={0} cy={0} rx={52} ry={56} fill={skin} stroke={C.outline} strokeWidth={STROKE} />
            {/* frange */}
            <path d="M -60,-14 C -60,-64 -20,-76 6,-76 C 40,-76 66,-56 62,-14 Q 30,-34 4,-30 Q -30,-30 -60,-14 Z" fill="#1E1420" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
            <path d="M -62,-14 L -62,58 M 64,-14 L 66,58" stroke="#1E1420" strokeWidth={14} />
            {/* diadème et lotus */}
            <path d="M -60,-30 Q 4,-58 64,-30" fill="none" stroke={C.gold} strokeWidth={10} strokeLinecap="round" />
            <g transform="translate(40,-52)">
              <path d="M 0,0 Q -14,-22 0,-34 Q 14,-22 0,0 Z M 0,0 Q -22,-12 -24,-26 Q -6,-24 0,0 Z M 0,0 Q 22,-12 24,-26 Q 6,-24 0,0 Z" fill="#F08AB0" stroke={C.outline} strokeWidth={3} />
            </g>
            <circle cx={30} cy={20} r={12} fill="#F08A6E" opacity={0.45} />
            <path d="M -2,-18 Q 10,-24 22,-18 M 34,-18 Q 42,-22 50,-16" fill="none" stroke="#1E1420" strokeWidth={5} strokeLinecap="round" />
            <path d="M -4,-2 L -14,-6 M 52,-2 L 60,-6" stroke={C.outline} strokeWidth={4} strokeLinecap="round" />
            <Eye cx={10} cy={-2} rx={11} ry={13} open={open} lookX={lookX} lookY={lookY} uid="as-l" />
            <Eye cx={40} cy={-2} rx={9} ry={12} open={open} lookX={lookX} lookY={lookY} uid="as-r" />
            <path d="M 30,8 Q 38,14 30,18" fill="none" stroke={shade} strokeWidth={4} strokeLinecap="round" />
            <g transform="translate(26,32)">
              <Mouth open={mouth} w={12} frame={frame} uid="as" mood={mood} />
            </g>
            <circle cx={-46} cy={30} r={8} fill={C.gold} stroke={C.outline} strokeWidth={3} />
          </g>
        </g>
        <Arm shoulder={[-30, -250]} upper={nearArm[0]} fore={nearArm[1]} upperLen={60} foreLen={56} width={23} skin={skin} band={C.gold}>
          {held}
        </Arm>
      </g>
    </g>
  );
};

/** Bébé emmailloté, couché (tête à droite). Origine : centre. */
export const Baby: React.FC<{frame: number; scale?: number; awake?: boolean; seed?: number; band?: string}> = ({frame, scale = 1, awake = false, seed = 0, band = C.lapis}) => {
  const k = 1 + Math.sin(frame * 0.12 + seed) * 0.015;
  return (
    <g transform={`scale(${scale * k})`}>
      <path d="M -70,-6 Q -76,-36 -36,-40 L 26,-40 Q 46,-38 46,0 Q 46,36 20,38 L -40,36 Q -74,30 -70,-6 Z" fill={C.cream} stroke={C.outline} strokeWidth={STROKE * 0.9} strokeLinejoin="round" />
      <path d="M -40,-38 Q -30,0 -42,34 M -6,-40 Q 4,0 -8,38" fill="none" stroke={band} strokeWidth={9} />
      <circle cx={56} cy={-4} r={34} fill="#EDB98E" stroke={C.outline} strokeWidth={STROKE * 0.9} />
      <path d="M 50,-38 Q 62,-48 66,-34" fill="none" stroke={C.hair} strokeWidth={6} strokeLinecap="round" />
      <circle cx={70} cy={8} r={7} fill="#F08A6E" opacity={0.5} />
      {awake ? (
        <g>
          <circle cx={58} cy={-8} r={5} fill="#1B0F0A" />
          <circle cx={76} cy={-8} r={4.5} fill="#1B0F0A" />
        </g>
      ) : (
        <path d="M 52,-8 q 6,5 12,0 M 70,-8 q 5,4 10,0" fill="none" stroke={C.outline} strokeWidth={3.5} strokeLinecap="round" />
      )}
      <path d="M 62,10 q 6,5 12,0" fill="none" stroke={C.outline} strokeWidth={3.5} strokeLinecap="round" />
    </g>
  );
};

/** Petit garçon (Menaché ou Éphraïm grandis). Origine : entre les pieds, regard à droite. */
export const Kid: React.FC<{x: number; y: number; frame: number; scale?: number; tunic?: string; walkPhase?: number; walk?: number; arm?: [number, number]; mouth?: number; lookX?: number; seed?: number; dir?: 1 | -1}> = ({
  x,
  y,
  frame,
  scale = 1,
  tunic = C.turquoise,
  walkPhase = 0,
  walk = 0,
  arm = [8, 10],
  mouth = 0,
  lookX = 0.5,
  seed = 0,
  dir = 1,
}) => {
  const skin = '#E3A877';
  const sw = Math.sin(walkPhase) * 26 * walk;
  const bob = -Math.abs(Math.cos(walkPhase)) * 6 * walk;
  return (
    <g transform={`translate(${x},${y}) scale(${scale * dir},${scale})`}>
      <ellipse cx={0} cy={4} rx={50} ry={9} fill="#3A2218" opacity={0.2} />
      <g transform={`translate(0,${bob})`}>
        {[[12, -sw, true], [-12, sw, false]].map(([lx, a, sh], i) => (
          <g key={i} transform={`translate(${lx},-74) rotate(${a})`}>
            <rect x={-10} y={0} width={20} height={70} rx={10} fill={sh ? '#C98E5E' : skin} stroke={C.outline} strokeWidth={STROKE * 0.8} />
          </g>
        ))}
        <Arm shoulder={[26, -150]} upper={-8 - sw * 0.5} fore={-10} upperLen={36} foreLen={34} width={17} skin="#C98E5E" />
        <path d="M -34,-160 Q -36,-172 -20,-172 L 22,-172 Q 38,-172 36,-160 L 44,-66 Q 0,-56 -44,-66 Z" fill={tunic} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
        <rect x={-42} y={-92} width={84} height={10} fill={C.gold} stroke={C.outline} strokeWidth={2.5} />
        <g transform={`translate(2,-178) rotate(${wiggle(frame, 1.2, seed) * 3})`}>
          <ellipse cx={0} cy={-46} rx={46} ry={46} fill={skin} stroke={C.outline} strokeWidth={STROKE * 0.8} />
          {[[-34, -70], [-14, -88], [10, -90], [32, -76], [-40, -46]].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r={14} fill={C.hair} stroke={C.outline} strokeWidth={3} />
          ))}
          <Eye cx={10} cy={-46} rx={10} ry={12} open={blink(frame, seed + 60, 90)} lookX={lookX} uid={`kid${seed}-l`} />
          <Eye cx={34} cy={-46} rx={8} ry={11} open={blink(frame, seed + 60, 90)} lookX={lookX} uid={`kid${seed}-r`} />
          <circle cx={26} cy={-24} r={9} fill="#F08A6E" opacity={0.5} />
          <g transform="translate(24,-18)">
            <Mouth open={mouth} w={10} frame={frame} uid={`kid${seed}`} mood="smile" />
          </g>
        </g>
        <Arm shoulder={[-24, -150]} upper={arm[0] + sw * 0.5} fore={arm[1]} upperLen={36} foreLen={34} width={18} skin={skin} />
      </g>
    </g>
  );
};

/** Une personne de la foule (silhouette simple). `kneel` 0..1 : s'agenouille et s'incline. `cheer` : bras levés. */
export const Person: React.FC<{x: number; y: number; scale?: number; seed: number; frame: number; kneel?: number; cheer?: number; lookX?: number}> = ({x, y, scale = 1, seed, frame, kneel = 0, cheer = 0, lookX = 0}) => {
  const robes = ['#D2492E', '#2DBDAE', '#F7BE2D', '#7A4FA0', '#FBF3E0', '#2456B4', '#C9762A', '#3E8A5E'];
  const skins = ['#D69A68', '#C98654', '#E6AE7C', '#B87C4E', '#DDA374'];
  const robe = robes[Math.floor(rand(seed) * robes.length)];
  const skin = skins[Math.floor(rand(seed + 1) * skins.length)];
  const hat = rand(seed + 2);
  const h = 1 + (rand(seed + 3) - 0.5) * 0.16;
  const sink = kneel * 80;
  const bow = kneel * 14;
  const jump = cheer * Math.max(0, Math.sin(frame * 0.3 + seed)) * 10;
  const armUp = cheer * (150 + Math.sin(frame * 0.4 + seed) * 20);
  return (
    <g transform={`translate(${x},${y - jump}) scale(${scale * h})`}>
      <ellipse cx={0} cy={2} rx={46} ry={8} fill="#3A2218" opacity={0.18} />
      <g transform={`translate(0,${sink}) rotate(${bow} 0 -60)`}>
        <g transform={`translate(0,${-sink}) scale(1,${1 - kneel * 0.38}) translate(0,${sink})`}>
        <path d={`M -10,-150 L ${-26 - Math.sin((armUp * Math.PI) / 180) * 50},${-150 + Math.cos((armUp * Math.PI) / 180) * 50 + (cheer > 0 ? 0 : 40)}`} stroke={C.outline} strokeWidth={18} strokeLinecap="round" />
        <path d={`M -10,-150 L ${-26 - Math.sin((armUp * Math.PI) / 180) * 50},${-150 + Math.cos((armUp * Math.PI) / 180) * 50 + (cheer > 0 ? 0 : 40)}`} stroke={skin} strokeWidth={10} strokeLinecap="round" />
        <path d={`M 10,-150 L ${26 + Math.sin((armUp * Math.PI) / 180) * 50},${-150 + Math.cos((armUp * Math.PI) / 180) * 50 + (cheer > 0 ? 0 : 40)}`} stroke={C.outline} strokeWidth={18} strokeLinecap="round" />
        <path d={`M 10,-150 L ${26 + Math.sin((armUp * Math.PI) / 180) * 50},${-150 + Math.cos((armUp * Math.PI) / 180) * 50 + (cheer > 0 ? 0 : 40)}`} stroke={skin} strokeWidth={10} strokeLinecap="round" />
        <path d="M -34,-162 Q -36,-174 -20,-174 L 20,-174 Q 36,-174 34,-162 L 44,0 Q 0,8 -44,0 Z" fill={robe} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
        </g>
        <g transform={`translate(0,${-212 + kneel * 70}) rotate(${kneel * 20})`}>
          <circle r={40} fill={skin} stroke={C.outline} strokeWidth={STROKE * 0.8} />
          {hat < 0.4 ? (
            <path d="M -40,-4 C -46,-40 -20,-50 0,-50 C 24,-50 46,-36 40,-6 Q 20,-24 0,-22 Q -22,-22 -40,-4 Z" fill={C.hair} stroke={C.outline} strokeWidth={3} />
          ) : hat < 0.7 ? (
            <path d="M -42,0 C -48,-44 -14,-50 0,-50 C 30,-50 48,-30 42,0 Q 24,-18 0,-18 Q -30,-18 -42,40 L -54,36 Q -54,10 -42,0 Z" fill={C.cream} stroke={C.outline} strokeWidth={3} strokeLinejoin="round" />
          ) : (
            <path d="M -40,-6 C -44,-44 -16,-50 0,-50 C 24,-50 44,-36 40,-6 Z" fill="#1E1420" stroke={C.outline} strokeWidth={3} />
          )}
          <circle cx={-12 + lookX * 6} cy={0} r={5} fill="#1B0F0A" />
          <circle cx={12 + lookX * 6} cy={0} r={5} fill="#1B0F0A" />
          <path d={cheer > 0.3 ? 'M -10,16 Q 0,30 10,16 Z' : 'M -8,18 Q 0,24 8,18'} fill={cheer > 0.3 ? C.mouth : 'none'} stroke={C.outline} strokeWidth={3} strokeLinecap="round" />
        </g>
      </g>
    </g>
  );
};

/** Filtre « fresque » : couleurs ocre passées et léger grain de pierre. */
export const FrescoDefs: React.FC = () => (
  <defs>
    <filter id="fresco" x="-5%" y="-5%" width="110%" height="110%">
      <feColorMatrix type="matrix" values="0.55 0.35 0.1 0 0.08  0.35 0.5 0.1 0 0.05  0.2 0.25 0.25 0 0.02  0 0 0 1 0" result="c" />
      <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={2} seed={3} result="n" />
      <feDisplacementMap in="c" in2="n" scale={6} xChannelSelector="R" yChannelSelector="G" />
    </filter>
  </defs>
);
