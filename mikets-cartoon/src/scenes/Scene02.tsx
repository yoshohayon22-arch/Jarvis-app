import React from 'react';
import {blink, clamp, ease, rand} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Cow, DREAM, DreamVignette, DreamWorld} from '../components/Dream';
import {Flash, ROOM_SHOTS, ThroneStage, WORLD, peak, pharaohIdle, shots} from './common';

// SCÈNE 2 — Le rêve des vaches. Pharaon raconte ; on entre dans son rêve.
const FAT = Array.from({length: 7}).map((_, i) => ({x: 260 + (i % 4) * 270 + (i > 3 ? 130 : 0), y: i > 3 ? DREAM.shoreY + 330 : DREAM.shoreY + 130, sc: i > 3 ? 1 : 0.86}));
const THIN = Array.from({length: 7}).map((_, i) => ({x: 1420 + (i % 4) * 250 + (i > 3 ? 120 : 0), y: i > 3 ? DREAM.shoreY + 340 : DREAM.shoreY + 140, sc: i > 3 ? 1 : 0.86}));

export const S02 = makeScene({
  id: 'S02',
  world: WORLD,
  steps: [
    {id: 'p1', kind: 'line', audio: 's02_01_pharaon', tail: 14},
    {id: 'r1', kind: 'rachi', audio: 's02_02_rachi'},
    {id: 'r2', kind: 'rachi', audio: 's02_03_rachi', wink: true, side: 'right'},
    {id: 'avale', kind: 'action', frames: 76},
    {id: 'p2', kind: 'line', audio: 's02_04_pharaon', tail: 34},
  ],
  camera: (m) => {
    const IN = m.cue('p1', 'Sept') - 8;
    const TH = m.cue('p1', 'Puis');
    const UG = m.cue('p1', 'Jamais');
    const AV = m.at('avale');
    const P2 = m.at('p2');
    const WK = m.cue('p2', 'Et', 0, 0.82);
    return shots(
      [
        [0, 'pharaoh'],
        [IN - 1, 'pharaoh'],
        [IN, 'fleuve'],
        [TH - 20, 'grasses'],
        [TH + 30, 'tout'],
        [UG, 'maigres'],
        [AV, 'maigres'],
        [AV + 40, 'tout'],
        [P2 + 20, 'tout'],
        [WK - 30, 'maigres2'],
        [WK - 1, 'maigres2'],
        [WK, 'pharaoh'],
        [m.end, 'two'],
      ],
      {
        ...ROOM_SHOTS,
        fleuve: {l: [900, 1500, 1900], p: [780, 1500, 1237]},
        grasses: {l: [800, 1750, 1500], p: [760, 1700, 1100]},
        tout: {l: [1200, 1650, 2300], p: [1250, 1600, 1237]},
        maigres: {l: [1800, 1780, 1250], p: [1800, 1700, 1000]},
        maigres2: {l: [1500, 1780, 1500], p: [1500, 1700, 1100]},
      },
    );
  },
  render: (c) => {
    const {s} = c;
    const IN = c.cue('p1', 'Sept') - 8;
    const TH = c.cue('p1', 'Puis');
    const AV = c.at('avale');
    const WK = c.cue('p2', 'Et', 0, 0.82);
    if (s < IN || s >= WK) {
      const woke = s >= WK;
      return (
        <ThroneStage
          c={c}
          yossef={{head: -2, mood: 'neutral', eyeOpen: blink(s, 1), lookX: 0.8, lookY: -0.3}}
          pharaoh={pharaohIdle(c, ['p1', 'p2'], {
            brows: woke ? 1 : 0.2,
            eyeOpen: woke ? 1.1 : blink(s, 7),
            lean: woke ? 8 - peak(s, WK + 8, 10) * 8 : 6,
            lookX: woke ? -0.85 : -0.2,
            lookY: woke ? 0.4 : -0.6,
          })}
        />
      );
    }
    const eat = ease(s, AV + 8, AV + 60, 0, 1);
    return (
      <g>
        <DreamWorld frame={s} />
        {/* les sept vaches grasses sortent du fleuve et broutent */}
        {FAT.map((p, i) => {
          const t = ease(s, IN + 10 + i * 9, IN + 60 + i * 9, 0, 1);
          const gone = clamp(eat * 1.6 - i * 0.08);
          if (t <= 0 || gone >= 1) return null;
          const tx = p.x + (THIN[i].x - 120 - p.x) * gone;
          return (
            <g key={i} opacity={Math.min(1, t * 3)}>
              <Cow uid={`f${i}`} x={tx} y={DREAM.waterY + 60 + (p.y - DREAM.waterY - 60) * t} scale={p.sc * (0.5 + 0.5 * t) * (1 - gone)} fat frame={s} seed={i} graze={t >= 1 && eat === 0 ? 0.5 + 0.5 * Math.sin(s * 0.06 + i * 2) : 0} />
            </g>
          );
        })}
        {/* puis les sept vaches maigres */}
        {THIN.map((p, i) => {
          const t = ease(s, TH + i * 8, TH + 50 + i * 8, 0, 1);
          if (t <= 0) return null;
          const lunge = Math.sin(clamp(eat * 1.6 - i * 0.08) * Math.PI);
          return <Cow key={i} uid={`t${i}`} x={p.x + (1 - t) * 1200 - lunge * 90} y={p.y} scale={p.sc} dir={-1} fat={false} frame={s} seed={i + 9} gulp={lunge} />;
        })}
        {/* après le repas : toujours aussi maigres (rien n'a changé) */}
        {s > AV + 60 ? [0, 1, 2].map((i) => <circle key={i} cx={1500 + rand(i) * 600} cy={1500 - ((s - AV) * 3 + i * 40) % 200} r={8} fill="#FFFFFF" opacity={0.5} />) : null}
      </g>
    );
  },
  overlay: (c) => {
    const {s} = c;
    const IN = c.cue('p1', 'Sept') - 8;
    const WK = c.cue('p2', 'Et', 0, 0.82);
    return (
      <>
        <DreamVignette amount={s >= IN && s < WK ? 1 : 0} />
        <Flash amount={Math.max(peak(s, IN, 9), peak(s, WK, 9))} />
      </>
    );
  },
});
