import React from 'react';
import {C} from '../theme';
import {blink} from '../lib/anim';
import {Ctx} from '../lib/scene';
import {Courtier} from '../components/Courtier';
import {ROOM, ThroneRoomBack, ThroneRoomFront} from '../components/ThroneRoom';
import {Yossef, YossefPose} from '../components/Yossef';
import {DivineLight} from '../components/DivineLight';
import {voice} from '../scenes/common';
import {FAMILY, Hebrew, HebrewPose, Member} from './characters';
import {Sword} from '../ep2/props';

export {FAMILY};

/** Pose d'un frère qui parle avec `ids` (bouche + gestes). */
export const talk = (c: Ctx, ids: string[], over: HebrewPose = {}, seed = 0): HebrewPose => {
  const v = voice(c, ids);
  return {
    mouth: v.m,
    nearArm: v.on ? [-30 + v.g * 10, -64 + v.g * 20 - v.m * 8] : [4, 6],
    farArm: v.on ? [-12 - v.g * 6, -26 - v.g * 10] : [-6, -8],
    eyeOpen: blink(c.s, seed + 11),
    head: v.on ? -2 - v.m * 3 : 0,
    ...over,
  };
};

export type Placed = {who: Member; x: number; y: number; s?: number; dir?: 1 | -1; pose?: HebrewPose};

/** Dessine une rangée de membres de la famille, triés du fond vers l'avant (y croissant). */
export const Family: React.FC<{c: Ctx; list: Placed[]}> = ({c, list}) => (
  <g>
    {[...list]
      .sort((a, b) => a.y - b.y)
      .map((p, i) => (
        <Hebrew key={p.who} uid={`fm-${p.who}`} x={p.x} y={p.y} scale={p.s ?? 1} dir={p.dir ?? 1} frame={c.s} look={FAMILY[p.who]} pose={p.pose} seed={i * 7 + p.x} />
      ))}
  </g>
);

/** Menaché adulte, l'interprète : jeune Égyptien élégant en lin blanc et col d'or. */
export const Menache: React.FC<{c: Ctx; x: number; y: number; s?: number; dir?: 1 | -1; ids?: string[]; lookX?: number; arm?: [number, number]; chat?: boolean}> = ({c, x, y, s = 1, dir = -1, ids = [], lookX = 0.6, arm, chat = false}) => {
  const v0 = voice(c, ids);
  const fake = Math.max(0, Math.sin(c.frame * 0.9) * Math.sin(c.frame * 0.23)) * 0.8;
  const v = chat ? {on: true, m: fake, g: Math.sin(c.frame * 0.15)} : v0;
  return (
    <Courtier
      x={x}
      y={y}
      uid="menache"
      frame={c.s}
      scale={s}
      dir={dir}
      robe="#FFFFFF"
      trim={C.gold}
      skin="#E0A46E"
      hat="band"
      mouth={v.m}
      lookX={lookX}
      eyeOpen={blink(c.s, 31)}
      arm={arm ?? (v.on ? [-30 + v.g * 8, -60 + v.g * 14] : undefined)}
      seed={4}
    />
  );
};

/** Garde égyptien. */
export const Guard: React.FC<{c: Ctx; x: number; y: number; s?: number; dir?: 1 | -1; seed?: number; arm?: [number, number]}> = ({c, x, y, s = 1, dir = -1, seed = 0, arm}) => (
  <Courtier x={x} y={y} uid={`guard${seed}`} frame={c.s} scale={s} dir={dir} robe={C.lapis} trim={C.gold} skin="#C98654" hat="cloth" arm={arm ?? [8, 60]} held={<Sword rot={170} />} eyeOpen={blink(c.s, seed + 50)} seed={seed} />
);

/** Yossef gouverneur (lin, anneau, collier), sévère par défaut. */
export const governor = (c: Ctx, ids: string[] = [], over: Partial<YossefPose> = {}): YossefPose => {
  const v = voice(c, ids);
  return {
    head: -2 - v.m * 3,
    nearArm: v.on ? [-34 + v.g * 10, -70 + v.g * 22 - v.m * 8] : [4, 6],
    farArm: v.on ? [-14 + v.g * -6, -30 + v.g * -12] : [-6, -8],
    mouth: v.m,
    mood: 'neutral',
    eyeOpen: blink(c.s, 1),
    lookX: -0.7,
    lookY: 0.2,
    royal: true,
    collar: 1,
    ring: true,
    ...over,
  };
};

/** Position de Yossef sur l'estrade de la salle. */
export const HALL = {yx: 1720, yy: ROOM.daisY + 60, floor: ROOM.floorY + 120};

/** La grande salle du palais (sans Pharaon) : Yossef debout sur l'estrade, tourné vers la gauche. */
export const Hall: React.FC<{c: Ctx; yossef?: YossefPose | null; yx?: number; yy?: number; light?: number; mid?: React.ReactNode; children?: React.ReactNode}> = ({
  c,
  yossef,
  yx = HALL.yx,
  yy = HALL.yy,
  light = 0,
  mid,
  children,
}) => (
  <g>
    <ThroneRoomBack frame={c.s} />
    {mid}
    {yossef ? (
      <g transform={`translate(${yx},0) scale(-1,1) translate(${-yx},0)`}>
        <DivineLight x={yx} floorY={yy} amount={light} frame={c.frame} layer="back" />
        <Yossef x={yx} y={yy} scale={1.05} frame={c.s} pose={{...yossef, lookX: -(yossef.lookX ?? -0.7)}} />
        <DivineLight x={yx} floorY={yy} amount={light} frame={c.frame} layer="front" />
      </g>
    ) : null}
    {children}
    <ThroneRoomFront frame={c.s} />
  </g>
);
