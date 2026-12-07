import React from 'react';
import {AbsoluteFill, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Audio} from '@remotion/media';
import {Format} from '../theme';
import {blink, ease, track, wiggle} from '../lib/anim';
import {audioOf, mouthAt} from '../lib/audio';
import {CamKey, cameraAt} from '../lib/camera';
import {Step, buildTimeline} from '../lib/timeline';
import {NameBubble} from '../components/NameBubble';
import {DivineLight} from '../components/DivineLight';
import {Pharaoh, PharaohPose, Throne, ThroneFront} from '../components/Pharaoh';
import {RachiMedallion} from '../components/RachiMedallion';
import {ROOM, ThroneRoomBack, ThroneRoomFront} from '../components/ThroneRoom';
import {Yossef, YossefPose} from '../components/Yossef';

/**
 * Scène 1 — « Ce n'est pas moi » (Bérechit 41, 15-16)
 * Salle du trône immense. Yossef s'avance, petit face à Pharaon.
 * La durée de la scène suit celle des voix (src/data/audio.json).
 */
const STEPS: Step[] = [
  {id: 'entree', kind: 'action', frames: 150},
  {id: 'pharaon', kind: 'line', audio: 's01_01_pharaon', tail: 14},
  {id: 'rachi1', kind: 'rachi', audio: 's01_02_rachi', label: 'Rachi'},
  {id: 'lumiere', kind: 'action', frames: 120},
  {id: 'yossef', kind: 'line', audio: 's01_03_yossef', tail: 18},
  {id: 'rachi2', kind: 'rachi', audio: 's01_04_rachi', side: 'right'},
  {id: 'fin', kind: 'action', frames: 80},
];

export const TL01 = buildTimeline(STEPS);
export const SCENE01_FRAMES = TL01.total;

// Repères dans le temps du décor (qui se fige pendant Rachi).
const P = TL01.byId.pharaon.storyFrom;
const B = TL01.byId.lumiere.storyFrom;
const Y = TL01.byId.yossef.storyFrom;
const O = TL01.byId.fin.storyFrom;
const END = TL01.storyTotal;

const YOSSEF_X = 900;
const YOSSEF_Y = ROOM.floorY + 105;
const THRONE = {x: 1930, y: 1320, scale: 1.2};

// Même animation, deux cadrages : seules les clés de caméra diffèrent.
const CAMERA: Record<Format, CamKey[]> = {
  landscape: [
    {f: 0, cx: 1200, cy: 1300, vw: 2400},
    {f: 110, cx: 1420, cy: 1330, vw: 1950},
    {f: P - 4, cx: 1420, cy: 1330, vw: 1950},
    {f: P + 14, cx: 1800, cy: 1130, vw: 1300},
    {f: P + 100, cx: 1790, cy: 1120, vw: 1240},
    {f: P + 122, cx: 1440, cy: 1310, vw: 1800},
    {f: B, cx: 1440, cy: 1310, vw: 1800},
    {f: B + 28, cx: 960, cy: 1480, vw: 1150},
    {f: B + 50, cx: 960, cy: 1480, vw: 1150},
    {f: B + 104, cx: 960, cy: 1260, vw: 1560},
    {f: Y - 2, cx: 960, cy: 1260, vw: 1560},
    {f: Y + 22, cx: 1180, cy: 1440, vw: 1120},
    {f: O, cx: 1190, cy: 1430, vw: 1100},
    {f: END, cx: 1380, cy: 1300, vw: 2050},
  ],
  portrait: [
    {f: 0, cx: 760, cy: 1100, vw: 1237},
    {f: 110, cx: 1320, cy: 1100, vw: 1237},
    {f: P - 4, cx: 1320, cy: 1100, vw: 1237},
    {f: P + 14, cx: 1880, cy: 1150, vw: 800},
    {f: P + 100, cx: 1870, cy: 1140, vw: 770},
    {f: P + 122, cx: 1400, cy: 1280, vw: 1180},
    {f: B, cx: 1400, cy: 1280, vw: 1180},
    {f: B + 28, cx: 910, cy: 1420, vw: 640},
    {f: B + 50, cx: 910, cy: 1420, vw: 640},
    {f: B + 104, cx: 910, cy: 1150, vw: 860},
    {f: Y - 2, cx: 910, cy: 1150, vw: 860},
    {f: Y + 22, cx: 930, cy: 1330, vw: 640},
    {f: O, cx: 930, cy: 1320, vw: 630},
    {f: END, cx: 1380, cy: 1150, vw: 1237},
  ],
};

export const Scene01: React.FC<{format: Format; inFilm?: boolean}> = ({format, inFilm = false}) => {
  const music = !inFilm;
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const s = TL01.storyAt(frame); // temps du décor
  const frozen = TL01.rachiAmount(frame);
  const cam = cameraAt(s, CAMERA[format], width / height, ROOM);

  const toScreen = (wx: number, wy: number) => ({x: ((wx - cam.x) / cam.w) * width, y: ((wy - cam.y) / cam.h) * height});

  // ----- Yossef -----
  const walkT = ease(s, 0, 112, 0, 1, (t) => 1 - Math.pow(1 - t, 2.2));
  const yx = 210 + (YOSSEF_X - 210) * walkT;
  const walking = ease(s, 0, 8, 0, 1) * ease(s, 100, 116, 1, 0);
  const yLine = TL01.byId.yossef;
  const yMouth = mouthAt(yLine.audio!, frame - yLine.audioFrom);
  const ySpeak = s >= Y && s < Y + yLine.audioFrames;
  const light = ease(s, B + 46, B + 112, 0, 1);
  const yossef: YossefPose = {
    walk: walking,
    walkPhase: s * 0.3,
    // il baisse la tête, puis lève les yeux vers le haut
    head: track(s, [
      [0, 2],
      [P, 0],
      [B + 4, 0],
      [B + 34, 22],
      [B + 52, 22],
      [B + 88, -26],
      [Y, -24],
      [Y + 16, -2],
      [Y + 40, -4],
      [Y + 56, -14],
      [Y + 96, -8],
      [O + 10, -4],
      [END, -2],
    ]),
    // « Ce n'est pas moi » : petit non de la tête
    headShake: s >= Y + 4 && s < Y + 34 ? Math.sin((s - Y - 4) * 0.62) * 5 * ease(s, Y + 22, Y + 34, 1, 0) : 0,
    // main sur le cœur
    nearArm: [
      track(s, [[Y - 6, 4], [Y + 10, -20], [O, -20], [O + 30, 4]]),
      track(s, [[Y - 6, 6], [Y + 10, -128], [O, -128], [O + 30, 6]]) + (ySpeak ? yMouth * -5 : 0),
    ],
    // « C'est Hachem » : l'autre main s'ouvre vers la lumière, puis vers Pharaon
    farArm: [
      track(s, [[Y + 30, -6], [Y + 52, -135], [Y + 92, -135], [Y + 110, -82], [O + 14, -82], [O + 44, -6]]),
      track(s, [[Y + 30, -8], [Y + 52, -24], [Y + 92, -24], [Y + 110, -12], [O + 14, -12], [O + 44, -8]]),
    ],
    mouth: yMouth,
    mood: s > B + 80 ? 'smile' : 'neutral',
    eyeOpen: s > B + 8 && s < B + 54 ? ease(s, B + 8, B + 24, 1, 0.1) : blink(s, 1),
    lookX: track(s, [[0, 0.7], [B + 60, 0.7], [B + 88, 0.2], [Y + 16, 0.7], [Y + 40, 0.7], [Y + 56, 0.3], [Y + 96, 0.8]]),
    lookY: track(s, [[0, -0.3], [B + 60, -0.3], [B + 88, -1], [Y + 16, -0.3], [Y + 40, -0.3], [Y + 56, -0.9], [Y + 96, -0.3]]),
  };

  // ----- Pharaon -----
  const pLine = TL01.byId.pharaon;
  const pMouth = mouthAt(pLine.audio!, frame - pLine.audioFrom);
  const pSpeak = s >= P && s < P + pLine.audioFrames;
  const gesture = pSpeak ? wiggle(s, 2.4, 3) : 0;
  const pharaoh: PharaohPose = {
    lean: track(s, [[0, 0], [70, 0], [110, 6], [P + 100, 7], [P + 125, 9], [B + 60, 6], [B + 100, -3], [Y + 60, -2], [END, 3]]),
    head: track(s, [[0, 4], [60, -3], [100, 4], [P, 2], [B + 60, 2], [B + 100, -5], [O, -2], [END, 3]]) + (pSpeak ? pMouth * 2.5 : 0),
    arm: [
      track(s, [[0, 14], [P, 14], [P + 12, 32], [P + 96, 30], [P + 114, 72], [P + 190, 70], [P + 214, 14]]) + gesture * 6,
      track(s, [[0, 62], [P, 62], [P + 12, 112], [P + 96, 104], [P + 114, 14], [P + 190, 16], [P + 214, 62]]) +
        gesture * 14 +
        (s < P ? Math.max(0, Math.sin(s * 0.5)) * 5 : 0),
    ],
    // « On m'a dit que TOI… »
    point: s > P + 106 && s < P + 200,
    mouth: pMouth,
    mood: 'worried',
    brows: track(s, [[0, 0], [P + 100, 0], [P + 116, 0.5], [B + 60, 0.3], [B + 96, 1], [END, 0.8]]),
    eyeOpen: blink(s, 7, 90),
    // regard inquiet qui se pose enfin sur Yossef
    lookX: s < 96 ? Math.sin(s * 0.09) * 0.9 : -0.85,
    lookY: track(s, [[0, 0.1], [96, 0.5], [B + 70, 0.5], [B + 100, 0.1], [END, 0.4]]),
  };

  const musicVolume = (f: number) =>
    interpolate(f, [0, 20, 130, 160, SCENE01_FRAMES - 70, SCENE01_FRAMES - 40, SCENE01_FRAMES - 1], [0, 0.5, 0.5, 0.2, 0.2, 0.42, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

  return (
    <AbsoluteFill style={{backgroundColor: '#1E0F24'}}>
      <AbsoluteFill style={{filter: frozen > 0 ? `saturate(${1 - 0.45 * frozen}) brightness(${1 - 0.12 * frozen})` : undefined}}>
        <svg width={width} height={height} viewBox={`${cam.x} ${cam.y} ${cam.w} ${cam.h}`} preserveAspectRatio="xMidYMid slice">
          <ThroneRoomBack frame={s} />
          <Throne {...THRONE} />
          <Pharaoh {...THRONE} frame={s} pose={pharaoh} />
          <ThroneFront {...THRONE} />
          <DivineLight x={YOSSEF_X} floorY={YOSSEF_Y} amount={light} frame={frame} layer="back" />
          <Yossef x={yx} y={YOSSEF_Y} scale={1.05} frame={s} pose={yossef} />
          <DivineLight x={YOSSEF_X} floorY={YOSSEF_Y} amount={light} frame={frame} layer="front" />
          <ThroneRoomFront frame={s} />
        </svg>
      </AbsoluteFill>

      {/* Petites bulles de présentation, ancrées sur les personnages */}
      {inFilm ? null : <NameBubble text="Yossef" x={toScreen(yx + 6, YOSSEF_Y - 475).x} y={toScreen(yx + 6, YOSSEF_Y - 475).y} frame={frozen > 0 ? -1 : s - 28} duration={76} />}
      {inFilm ? null : <NameBubble text="Pharaon" x={toScreen(1768, 935).x} y={toScreen(1768, 935).y} frame={frozen > 0 ? -1 : s - (P + 20)} duration={72} tail="right" />}

      {/* Rachi : un seul composant, une <Sequence> par commentaire */}
      {TL01.items
        .filter((it) => it.kind === 'rachi')
        .map((it) => (
          <Sequence key={it.id} from={it.from} durationInFrames={it.duration} name={`Rachi — ${it.audio}`}>
            <RachiMedallion audio={it.audio!} side={it.side} wink={it.wink} label={inFilm ? undefined : it.label} />
            <Audio src={staticFile('music/sfx_medaillon.mp3')} volume={0.5} />
          </Sequence>
        ))}

      {/* Une piste audio par réplique */}
      {TL01.items
        .filter((it) => it.audio)
        .map((it) => (
          <Sequence key={`a-${it.id}`} from={it.audioFrom} durationInFrames={it.audioFrames + 6} name={`Voix — ${it.audio}`}>
            <Audio src={staticFile(audioOf(it.audio!).file)} />
          </Sequence>
        ))}
      <Sequence from={TL01.byId.lumiere.from + 44} durationInFrames={180} name="Lumière (carillon)">
        <Audio src={staticFile('music/sfx_lumiere.mp3')} volume={0.55} />
      </Sequence>
      {music ? <Audio src={staticFile('music/theme_palais.mp3')} volume={musicVolume} /> : null}
    </AbsoluteFill>
  );
};
