import React from 'react';
import {AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Audio} from '@remotion/media';
import {Format} from '../theme';
import {audioOf, mouthAt} from './audio';
import {CamKey, cameraAt} from './camera';
import {Step, buildTimeline} from './timeline';
import {cueFrame} from './words';
import {RachiMedallion} from '../components/RachiMedallion';

/** Repères en temps du décor, pour écrire caméras et animations. */
export type Marks = {
  /** Début d'une étape. */
  at: (id: string) => number;
  /** Fin d'une étape. */
  endOf: (id: string) => number;
  /** Image où commence un mot d'une réplique (étape de type `line`). */
  cue: (id: string, word: string, n?: number, ratio?: number) => number;
  end: number;
};

export type Ctx = Marks & {
  /** Temps du décor (figé pendant Rachi). */
  s: number;
  /** Temps réel de la scène. */
  frame: number;
  width: number;
  height: number;
  format: Format;
  portrait: boolean;
  /** Ouverture de bouche de la réplique `id` à cet instant. */
  mouth: (id: string) => number;
  speaking: (id: string) => boolean;
  toScreen: (wx: number, wy: number) => {x: number; y: number};
  /** Vrai dans le film complet (les présentations se font une seule fois). */
  inFilm: boolean;
};

export type RachiExtra = (p: {frame: number; width: number; height: number; portrait: boolean}) => React.ReactNode;

export type SceneDef = {
  id: string;
  steps: Step[];
  world: {w: number; h: number};
  bg?: string;
  camera: (m: Marks) => Record<Format, CamKey[]>;
  /** Contenu SVG du décor, en unités du décor. */
  render: (c: Ctx) => React.ReactNode;
  /** Calque HTML par-dessus (bulles, effets plein écran). */
  overlay?: (c: Ctx) => React.ReactNode;
  /** Illustration affichée à côté du médaillon pendant un commentaire de Rachi. */
  rachiExtra?: Record<string, RachiExtra>;
  sfx?: Array<{step: string; offset?: number; file: string; volume?: number; frames?: number}>;
};

export type SceneProps = {format: Format; inFilm?: boolean};

export const makeScene = (def: SceneDef) => {
  const tl = buildTimeline(def.steps);
  const marks: Marks = {
    at: (id) => tl.byId[id].storyFrom,
    endOf: (id) => tl.byId[id].storyFrom + (tl.byId[id].kind === 'rachi' ? 0 : tl.byId[id].duration),
    cue: (id, word, n = 0, ratio = 0.5) => tl.byId[id].storyFrom + cueFrame(tl.byId[id].audio!, word, n, ratio),
    end: tl.storyTotal,
  };
  const cams = def.camera(marks);

  const Component: React.FC<SceneProps> = ({format, inFilm = false}) => {
    const frame = useCurrentFrame();
    const {width, height} = useVideoConfig();
    const s = tl.storyAt(frame);
    const frozen = tl.rachiAmount(frame);
    const cam = cameraAt(s, cams[format], width / height, def.world);
    const ctx: Ctx = {
      ...marks,
      s,
      frame,
      width,
      height,
      format,
      portrait: height > width,
      inFilm,
      mouth: (id) => mouthAt(tl.byId[id].audio!, frame - tl.byId[id].audioFrom),
      speaking: (id) => {
        const l = frame - tl.byId[id].audioFrom;
        return l >= 0 && l < tl.byId[id].audioFrames;
      },
      toScreen: (wx, wy) => ({x: ((wx - cam.x) / cam.w) * width, y: ((wy - cam.y) / cam.h) * height}),
    };
    return (
      <AbsoluteFill style={{backgroundColor: def.bg ?? '#1E0F24'}}>
        <AbsoluteFill style={{filter: frozen > 0 ? `saturate(${1 - 0.45 * frozen}) brightness(${1 - 0.12 * frozen})` : undefined}}>
          <svg width={width} height={height} viewBox={`${cam.x} ${cam.y} ${cam.w} ${cam.h}`} preserveAspectRatio="xMidYMid slice">
            {def.render(ctx)}
          </svg>
          {def.overlay && frozen === 0 ? def.overlay(ctx) : null}
        </AbsoluteFill>

        {/* Rachi : un seul composant, une <Sequence> par commentaire */}
        {tl.items
          .filter((it) => it.kind === 'rachi')
          .map((it) => (
            <Sequence key={it.id} from={it.from} durationInFrames={it.duration} name={`Rachi — ${it.audio}`}>
              <RachiMedallion audio={it.audio!} side={it.side} wink={it.wink} label={inFilm ? undefined : it.label} extra={def.rachiExtra?.[it.id]} />
              <Audio src={staticFile('music/sfx_medaillon.mp3')} volume={0.5} />
            </Sequence>
          ))}

        {/* Une piste audio par réplique */}
        {tl.items
          .filter((it) => it.audio && !audioOf(it.audio).pending)
          .map((it) => (
            <Sequence key={`a-${it.id}`} from={it.audioFrom} durationInFrames={it.audioFrames + 6} name={`Voix — ${it.audio}`}>
              <Audio src={staticFile(audioOf(it.audio!).file)} />
            </Sequence>
          ))}
        {(def.sfx ?? []).map((fx, i) => (
          <Sequence key={`fx-${i}`} from={tl.byId[fx.step].from + (fx.offset ?? 0)} durationInFrames={fx.frames ?? 180}>
            <Audio src={staticFile(`music/${fx.file}.mp3`)} volume={fx.volume ?? 0.5} />
          </Sequence>
        ))}
      </AbsoluteFill>
    );
  };
  return {id: def.id, Component, frames: tl.total, tl};
};
