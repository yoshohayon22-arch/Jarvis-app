import React from 'react';
import {C} from '../theme';
import {blink, clamp, rand} from '../lib/anim';
import {Ctx} from '../lib/scene';
import {Courtier} from '../components/Courtier';
import {Pharaoh, PharaohPose} from '../components/Pharaoh';
import {Yossef, YossefPose} from '../components/Yossef';
import {Chariot, Person, Trumpet} from './props';
import {AVENUE, Avenue} from './sets';
import {PH_LEG} from './common';

export const ROAD_Y = 1660;
export const CH_SCALE = 1.25;

/** Les deux chars, la foule des deux côtés et les hérauts, sur la grande avenue. */
export const Procession: React.FC<{
  c: Ctx;
  phX: number;
  yoX: number;
  speed: number;
  dist: number;
  pharaoh: PharaohPose;
  yossef: YossefPose;
  heralds?: {x: number; blow: number; walk: number} | null;
  /** Agenouillement (0..1) d'une personne de la foule à l'abscisse x. */
  kneel: (x: number) => number;
  cheer: number;
  mid?: React.ReactNode;
}> = ({c, phX, yoX, speed, dist, pharaoh, yossef, heralds, kneel, cheer, mid}) => {
  const {s} = c;
  const back: React.ReactNode[] = [];
  for (let i = 0; i < 40; i++) {
    const x = i * 108 + rand(i) * 40;
    back.push(<Person key={`b2${i}`} x={x + 50} y={1400} scale={0.72} seed={i + 300} frame={s} kneel={kneel(x)} cheer={cheer * (1 - kneel(x))} lookX={0.4} />);
  }
  for (let i = 0; i < 38; i++) {
    const x = i * 112 + rand(i + 50) * 40;
    back.push(<Person key={`b1${i}`} x={x} y={1452} scale={0.82} seed={i + 100} frame={s} kneel={kneel(x)} cheer={cheer * (1 - kneel(x))} lookX={0.4} />);
  }
  const front: React.ReactNode[] = [];
  for (let i = 0; i < 20; i++) {
    const x = i * 230 + rand(i + 9) * 60;
    front.push(<Person key={`f${i}`} x={x} y={2190} scale={1.6} seed={i + 700} frame={s} kneel={kneel(x)} cheer={cheer * (1 - kneel(x))} lookX={0} />);
  }
  return (
    <g>
      <Avenue frame={s} />
      {back}
      {mid}
      {/* char de Pharaon (le premier) */}
      <Chariot x={phX} y={ROAD_Y} scale={CH_SCALE} frame={s} speed={speed} dist={dist} royal uid="chp">
        <g transform={`translate(10,0) scale(-1,1)`}>
          <Pharaoh x={0} y={-62 - PH_LEG * 0.55} scale={0.55} frame={s} pose={{standing: 1, ...pharaoh}} />
        </g>
      </Chariot>
      {heralds
        ? [0, 1].map((i) => {
            const hx = heralds.x + i * 150;
            const ph = s * 0.3 + i;
            return (
              <Courtier
                key={i}
                uid={`he${i}`}
                x={hx}
                y={ROAD_Y + 40 + i * 30}
                frame={s}
                scale={1.05}
                seed={i + 40}
                hat="band"
                robe={i ? C.red : C.lapis}
                trim={C.gold}
                lookX={0.6}
                eyeOpen={heralds.blow > 0.5 ? 0.2 : blink(s, 44 + i)}
                arm={[-120 * heralds.blow + 10 * (1 - heralds.blow), -10 * heralds.blow + 4 * (1 - heralds.blow)]}
                held={<g transform={`rotate(${heralds.blow * 114}) translate(0,4)`}><Trumpet rot={-90 + heralds.blow * 10} /></g>}
                nod={Math.sin(ph) * 3 * heralds.walk}
              />
            );
          })
        : null}
      {/* char de Yossef (le deuxième) */}
      <Chariot x={yoX} y={ROAD_Y + 40} scale={CH_SCALE} frame={s} speed={speed} dist={dist + 300} uid="chy">
        <Yossef x={14} y={-62} scale={0.82} frame={s} pose={yossef} />
      </Chariot>
      {front}
    </g>
  );
};

export const crowdKneel = (passX: number, x: number, on: number) => on * clamp((passX - x + 200) / 260);
export {AVENUE};
