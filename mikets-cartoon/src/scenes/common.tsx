import React from 'react';
import {C, Format, STROKE} from '../theme';
import {blink, clamp, wiggle} from '../lib/anim';
import {CamKey} from '../lib/camera';
import {Ctx} from '../lib/scene';
import {Pharaoh, PharaohPose, Throne, ThroneFront} from '../components/Pharaoh';
import {ROOM, ThroneRoomBack, ThroneRoomFront} from '../components/ThroneRoom';
import {Yossef, YossefPose} from '../components/Yossef';
import {DivineLight} from '../components/DivineLight';
import {NameBubble} from '../components/NameBubble';

export const THRONE = {x: 1930, y: 1320, scale: 1.2};
export const YX = 900;
export const YY = ROOM.floorY + 105;
export const WORLD = {w: 2400, h: 2200};

type S3 = [number, number, number];
export type ShotTable = Record<string, {l: S3; p: S3}>;

/**
 * Caméra écrite comme une liste [image, plan]. Deux plans à une image d'écart = coupe franche.
 * Chaque plan a un cadrage paysage (l) et portrait (p) : même animation, recadrée.
 */
export const shots = (list: Array<[number, string]>, table: ShotTable): Record<Format, CamKey[]> => {
  const build = (k: 'l' | 'p') => {
    let last = -1;
    return list.map(([f, name]) => {
      const fr = Math.max(Math.round(f), last + 1);
      last = fr;
      const [cx, cy, vw] = table[name][k];
      return {f: fr, cx, cy, vw};
    });
  };
  return {landscape: build('l'), portrait: build('p')};
};

/** Plans habituels de la salle du trône. */
export const ROOM_SHOTS: ShotTable = {
  wide: {l: [1380, 1300, 2050], p: [1380, 1150, 1237]},
  two: {l: [1400, 1290, 1800], p: [1400, 1280, 1180]},
  yossef: {l: [1010, 1400, 1150], p: [920, 1330, 660]},
  yossefUp: {l: [1010, 1180, 1500], p: [910, 1150, 860]},
  pharaoh: {l: [1800, 1150, 1250], p: [1870, 1140, 780]},
  left: {l: [820, 1400, 1500], p: [640, 1330, 1000]},
};

/** Pop élastique 0 → 1 à partir de l'image `at`. */
export const pop = (s: number, at: number, dur = 14) => {
  const t = clamp((s - at) / dur);
  if (t <= 0) return 0;
  return 1 + Math.sin(t * Math.PI) * 0.18 * (1 - t) - Math.pow(1 - t, 3);
};

/** Répliques en cours parmi `ids` : ouverture de bouche et petit geste de la main. */
export const voice = (c: Ctx, ids: string[]) => {
  const id = ids.find((i) => c.speaking(i));
  const m = id ? c.mouth(id) : 0;
  return {id, on: !!id, m, g: id ? wiggle(c.frame, 2.2, 5) : 0};
};

export const yossefTalk = (c: Ctx, ids: string[], over: Partial<YossefPose> = {}): YossefPose => {
  const v = voice(c, ids);
  return {
    head: -3 - v.m * 3,
    nearArm: v.on ? [-34 + v.g * 10, -70 + v.g * 22 - v.m * 8] : [4, 6],
    farArm: v.on ? [-14 + v.g * -6, -30 + v.g * -12] : [-6, -8],
    mouth: v.m,
    mood: 'smile',
    eyeOpen: blink(c.s, 1),
    lookX: 0.7,
    lookY: -0.3,
    ...over,
  };
};

export const pharaohIdle = (c: Ctx, ids: string[] = [], over: Partial<PharaohPose> = {}): PharaohPose => {
  const v = voice(c, ids);
  return {
    lean: 5 + (v.on ? 2 : 0),
    head: 2 + v.m * 2.5,
    arm: v.on ? [32 + v.g * 8, 104 + v.g * 16] : [14, 62],
    mouth: v.m,
    mood: 'worried',
    brows: 0.4,
    eyeOpen: blink(c.s, 7, 90),
    lookX: -0.85,
    lookY: 0.4,
    ...over,
  };
};

/** La salle du trône avec Pharaon et Yossef ; `mid` passe derrière Yossef, `children` devant. */
export const ThroneStage: React.FC<{
  c: Ctx;
  yossef?: YossefPose | null;
  pharaoh: PharaohPose;
  light?: number;
  yx?: number;
  mid?: React.ReactNode;
  children?: React.ReactNode;
}> = ({c, yossef, pharaoh, light = 0, yx = YX, mid, children}) => (
  <g>
    <ThroneRoomBack frame={c.s} />
    <Throne {...THRONE} />
    <Pharaoh {...THRONE} frame={c.s} pose={pharaoh} />
    <ThroneFront {...THRONE} />
    {mid}
    {yossef ? (
      <>
        <DivineLight x={yx} floorY={YY} amount={light} frame={c.frame} layer="back" />
        <Yossef x={yx} y={YY} scale={1.05} frame={c.s} pose={yossef} />
        <DivineLight x={yx} floorY={YY} amount={light} frame={c.frame} layer="front" />
      </>
    ) : null}
    {children}
    <ThroneRoomFront frame={c.s} />
  </g>
);

/** Bulle de nom ancrée sur un point du décor. */
export const Tag: React.FC<{c: Ctx; text: string; wx: number; wy: number; at: number; duration?: number; tail?: 'down' | 'up' | 'right' | 'none'; size?: number}> = ({c, text, wx, wy, at, duration = 72, tail = 'down', size = 1}) => {
  const p = c.toScreen(wx, wy);
  return <NameBubble text={text} x={p.x} y={p.y} frame={c.s - at} duration={duration} tail={tail} size={size} />;
};

/** Bulle de pensée (rêve) dessinée dans le décor. */
export const Thought: React.FC<{x: number; y: number; r: number; scale: number; children?: React.ReactNode; tailTo?: [number, number]; uid: string}> = ({x, y, r, scale, children, tailTo, uid}) => {
  if (scale <= 0) return null;
  return (
    <g>
      {tailTo
        ? [0.3, 0.55, 0.78].map((t, i) => (
            <circle key={i} cx={x + (tailTo[0] - x) * (0.5 + t * 0.5)} cy={y + (tailTo[1] - y) * (0.5 + t * 0.5)} r={(26 - i * 7) * scale} fill="#FFFFFF" stroke={C.outline} strokeWidth={STROKE} opacity={scale} />
          ))
        : null}
      <g transform={`translate(${x},${y}) scale(${scale})`}>
        <clipPath id={`th-${uid}`}>
          <circle r={r - 8} />
        </clipPath>
        <circle r={r} fill="#EAF4FF" stroke={C.outline} strokeWidth={STROKE * 1.3} />
        <g clipPath={`url(#th-${uid})`}>{children}</g>
        <circle r={r} fill="none" stroke="#FFFFFF" strokeWidth={8} opacity={0.6} />
      </g>
    </g>
  );
};

/** Fondu plein écran (blanc pour entrer dans un rêve, noir pour la fin). */
export const Flash: React.FC<{amount: number; color?: string}> = ({amount, color = '#FFFFFF'}) =>
  amount > 0 ? <div style={{position: 'absolute', inset: 0, backgroundColor: color, opacity: amount}} /> : null;

/** Pic 0 → 1 → 0 centré sur `at`. */
export const peak = (s: number, at: number, half = 8) => clamp(1 - Math.abs(s - at) / half);

/** Cadre d'illustration à côté du médaillon de Rachi (repère -300..300). */
export const Panel: React.FC<{frame: number; width: number; height: number; children?: React.ReactNode}> = ({frame, width, height, children}) => {
  const size = Math.min(width, height) * 0.82;
  const k = pop(frame, 4, 16);
  return (
    <svg viewBox="-300 -300 600 600" width={size} height={size} style={{position: 'absolute', left: (width - size) / 2, top: (height - size) / 2, overflow: 'visible', transform: `scale(${k})`, filter: 'drop-shadow(0 14px 22px rgba(20,10,40,0.4))'}}>
      <rect x={-290} y={-230} width={580} height={460} rx={60} fill="#FBF3E0" stroke={C.outline} strokeWidth={STROKE * 1.4} />
      <rect x={-270} y={-210} width={540} height={420} rx={46} fill="none" stroke={C.gold} strokeWidth={8} strokeDasharray="22 14" />
      {children}
    </svg>
  );
};
