import React from 'react';
import {blink, ease} from '../lib/anim';
import {makeScene} from '../lib/scene';
import {Prison} from '../components/Sets';
import {Flash, Tag, shots} from '../scenes/common';
import {TEN} from './characters';
import {Family, Guard, HALL, Hall, Placed, governor} from './common';
import {Donkey} from './props';
import {DesertRoad, W4} from './sets';

const BACK = ['issachar', 'zevouloun', 'dan', 'naftali', 'gad'];
const FRONT = ['acher', 'levi', 'chimon', 'reouven', 'yehouda'];
const NAMES: Record<string, string> = {
  issachar: 'Issachar', zevouloun: 'Zevouloun', dan: 'Dan', naftali: 'Naftali', gad: 'Gad',
  acher: 'Acher', levi: 'Lévi', chimon: 'Chimon', reouven: 'Reouven', yehouda: 'Yehouda',
};

// ÉPISODE 4 — SCÈNE 0 : le rappel (fin de Bérechit 42, 1-18).

/** Les dix frères dans la salle : deux rangées face à Yossef. */
export const HALL_SPOTS: Record<string, [number, number]> = {
  issachar: [330, 1880],
  zevouloun: [540, 1880],
  dan: [750, 1880],
  naftali: [960, 1880],
  gad: [1170, 1880],
  acher: [420, 2000],
  levi: [640, 2000],
  chimon: [850, 2000],
  reouven: [1070, 2000],
  yehouda: [1290, 2000],
};

export const E4S00 = makeScene({
  id: 'E4S00',
  world: W4,
  bg: '#1E0F24',
  steps: [
    {id: 'route', kind: 'action', frames: 80},
    {id: 'n1', kind: 'line', audio: 'e4s00_01_narrateur', tail: 10},
    {id: 'pointe', kind: 'action', frames: 45},
    {id: 'n2', kind: 'line', audio: 'e4s00_02_narrateur', tail: 40},
  ],
  camera: (m) => {
    const hall = m.cue('n1', 'devant', 0, 0.4) - 8;
    const prison = m.cue('n2', 'gardes', 0, 0.45) - 4;
    const back = m.cue('n2', 'troisieme', 0, 0.7) - 4;
    return shots(
      [
        [0, 'route'],
        [hall - 1, 'routeNear'],
        [hall, 'hallWide'],
        [m.cue('n1', 'yossef', 0, 0.6) - 10, 'hallWide'],
        [m.cue('n1', 'yossef', 0, 0.6) + 20, 'yossef'],
        [m.at('pointe') - 1, 'yossef'],
        [m.at('pointe') + 25, 'hallWide'],
        [prison - 1, 'hallWide'],
        [prison, 'prison'],
        [back - 1, 'prison'],
        [back, 'hall'],
        [m.end, 'hall'],
      ],
      {
        route: {l: [1100, 1500, 2400], p: [900, 1550, 1237]},
        routeNear: {l: [900, 1650, 1700], p: [800, 1650, 1100]},
        hall: {l: [1180, 1520, 2300], p: [1000, 1420, 1000]},
        hallWide: {l: [1180, 1520, 2300], p: [820, 1560, 1350]},
        yossef: {l: [1620, 1350, 1250], p: [1700, 1400, 800]},
        prison: {l: [1200, 1500, 2300], p: [1150, 1500, 1237]},
      },
    );
  },
  render: (c) => {
    const {s} = c;
    const hall = c.cue('n1', 'devant', 0, 0.4) - 8;
    const prison = c.cue('n2', 'gardes', 0, 0.45) - 4;
    const back = c.cue('n2', 'troisieme', 0, 0.7) - 4;
    const P = c.at('pointe');
    if (s < hall) {
      // la caravane arrive aux portes de l'Égypte
      const walk = s * 0.22;
      const k = ease(s, 0, hall, 0, 1, (t) => t);
      return (
        <g>
          <DesertRoad frame={s} egypt={1} />
          {TEN.map((who, i) => {
            const t = (i % 5) / 5;
            const x = -500 + k * 900 + (9 - i) * 120;
            const y = 1760 + (i % 2) * 70 + t * 20;
            return <Family key={who} c={c} list={[{who, x, y, s: 0.62, pose: {walk: 1, walkPhase: walk + i, eyeOpen: blink(s, i), lookX: 0.8}}]} />;
          })}
          <Donkey x={-640 + k * 900} y={1830} scale={0.6} frame={s} walk={1} phase={walk} />
          <Donkey x={-140 + k * 900 + 900} y={1880} scale={0.6} frame={s} walk={1} phase={walk + 1} />
        </g>
      );
    }
    if (s >= prison && s < back) {
      // trois jours dans une salle sombre
      const list: Placed[] = TEN.map((who, i) => ({
        who,
        x: 360 + (i % 5) * 400 + (i >= 5 ? 180 : 0),
        y: i >= 5 ? 2020 : 1880,
        s: 0.9,
        dir: i % 2 ? -1 : 1,
        pose: {kneel: 1, head: 14, brow: 'sad', mood: 'worried', eyeOpen: blink(s, i) * 0.7, lookY: 0.5},
      }));
      return (
        <g>
          <Prison frame={s} />
          <Family c={c} list={list} />
        </g>
      );
    }
    const bowed = ease(s, hall + 10, hall + 40, 0, 1) * (s < back ? 1 : ease(s, back, back + 30, 1, 0));
    const fear = s > P ? 1 : 0;
    const point = ease(s, P, P + 12, 0, 1) * ease(s, prison - 30, prison - 10, 1, 0);
    const guards = ease(s, P + 20, P + 60, 0, 1);
    const list: Placed[] = TEN.map((who, i) => {
      const [x, y] = HALL_SPOTS[who];
      return {
        who,
        x,
        y,
        s: 0.95,
        pose: {
          kneel: bowed,
          bow: bowed * 0.75 * (1 - fear * 0.6),
          brow: fear ? 'fear' : 'calm',
          mood: fear ? 'worried' : 'neutral',
          eyeOpen: blink(s, i),
          lookX: 0.8,
          lookY: bowed > 0.5 ? 0.6 : -0.2,
          shake: fear * 1.5,
        },
      };
    });
    return (
      <Hall c={c} yossef={governor(c, [], {nearArm: point > 0 ? [-100 * point, -6 * point] : [4, 6], lookY: 0.4, mood: 'worried'})}>
        <Family c={c} list={list} />
        {guards > 0 ? (
          <g opacity={guards}>
            <Guard c={c} x={1500 + (1 - guards) * 300} y={1960} seed={1} />
            <Guard c={c} x={1640 + (1 - guards) * 300} y={2060} seed={2} />
          </g>
        ) : null}
      </Hall>
    );
  },
  overlay: (c) => {
    const hall = c.cue('n1', 'devant', 0, 0.4) - 8;
    const wave1 = hall + 14;
    const wave1End = c.cue('n1', 'yossef', 0, 0.6) - 12;
    const wave2 = c.at('pointe') + 32;
    const wave2End = c.cue('n2', 'gardes', 0, 0.45) - 8;
    return (
    <>
      <Flash amount={ease(c.s, 0, 14, 1, 0)} color="#1E0F24" />
      {BACK.map((who, i) => (
        <Tag key={who} c={c} text={NAMES[who]} size={0.72} wx={HALL_SPOTS[who][0]} wy={HALL_SPOTS[who][1] - (i % 2 ? 420 : 330)} at={wave1 + i * 4} duration={wave1End - wave1 - i * 4} />
      ))}
      {FRONT.map((who, i) => (
        <Tag key={who} c={c} text={NAMES[who]} size={0.72} wx={HALL_SPOTS[who][0]} wy={HALL_SPOTS[who][1] - (i % 2 ? 440 : 350)} at={wave2 + i * 5} duration={Math.min(80, wave2End - wave2) - i * 5} />
      ))}
      <Tag c={c} text="Les gardes" wx={1580} wy={1560} at={wave2 + 30} duration={50} />
      <Tag c={c} text="Les dix frères" wx={700} wy={1420} at={24} duration={70} />
      <Tag c={c} text="Yossef" wx={HALL.yx - 20} wy={HALL.yy - 460} at={c.cue('n1', 'yossef', 0, 0.6) + 10} duration={70} />
    </>
    );
  },
});
