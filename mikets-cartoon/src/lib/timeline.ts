import {audioOf} from './audio';

/**
 * Une scène est une suite d'étapes :
 *  - action : du temps de jeu sans réplique ;
 *  - line   : une réplique d'un personnage du décor (la scène dure le temps de la voix) ;
 *  - rachi  : l'image se fige, le médaillon de Rachi s'ouvre, il parle, puis l'action reprend.
 *
 * `story` est le temps du décor : il n'avance pas pendant les étapes « rachi ».
 */
export type Step =
  | {id: string; kind: 'action'; frames: number}
  | {id: string; kind: 'line'; audio: string; tail?: number}
  | {id: string; kind: 'rachi'; audio: string; side?: 'left' | 'right'; wink?: boolean; label?: string; cast?: Cast};

/** Qui parle dans le médaillon : Rachi, ou les deux sages du Midrach (0 = Rabbi Yehouda, 1 = Rabbi Yossé). */
export type Cast = 'rachi' | 'sage0' | 'sage1';

export const RACHI_IN = 20;
export const RACHI_OUT = 16;
const RACHI_HOLD = 8;

export type Placed = {
  id: string;
  kind: Step['kind'];
  audio?: string;
  side?: 'left' | 'right';
  wink?: boolean;
  label?: string;
  cast?: Cast;
  from: number;
  duration: number;
  audioFrom: number;
  audioFrames: number;
  storyFrom: number;
};

export const buildTimeline = (steps: Step[]) => {
  let from = 0;
  let story = 0;
  const items: Placed[] = steps.map((s) => {
    let duration: number;
    let audioFrom = from;
    let audioFrames = 0;
    if (s.kind === 'action') {
      duration = s.frames;
    } else if (s.kind === 'line') {
      audioFrames = audioOf(s.audio).durationInFrames;
      duration = audioFrames + (s.tail ?? 12);
    } else {
      audioFrames = audioOf(s.audio).durationInFrames;
      audioFrom = from + RACHI_IN;
      duration = RACHI_IN + audioFrames + RACHI_HOLD + RACHI_OUT;
    }
    const placed: Placed = {
      id: s.id,
      kind: s.kind,
      audio: s.kind === 'action' ? undefined : s.audio,
      side: s.kind === 'rachi' ? s.side : undefined,
      wink: s.kind === 'rachi' ? s.wink : undefined,
      label: s.kind === 'rachi' ? s.label : undefined,
      cast: s.kind === 'rachi' ? s.cast : undefined,
      from,
      duration,
      audioFrom,
      audioFrames,
      storyFrom: story,
    };
    from += duration;
    if (s.kind !== 'rachi') story += duration;
    return placed;
  });

  const byId = Object.fromEntries(items.map((i) => [i.id, i]));

  /** Temps du décor pour une image réelle. */
  const storyAt = (frame: number) => {
    for (const it of items) {
      if (frame < it.from + it.duration) {
        return it.kind === 'rachi' ? it.storyFrom : it.storyFrom + Math.max(0, frame - it.from);
      }
    }
    return story;
  };

  /** 0..1 : intensité du « gel » (teinte) pendant une intervention de Rachi. */
  const rachiAmount = (frame: number) => {
    for (const it of items) {
      if (it.kind !== 'rachi') continue;
      const l = frame - it.from;
      if (l < 0 || l >= it.duration) continue;
      return Math.min(1, l / 12, (it.duration - l) / 12);
    }
    return 0;
  };

  return {items, byId, total: from, storyTotal: story, storyAt, rachiAmount};
};
