import raw from '../data/audio.json';

export type AudioEntry = {
  file: string;
  scene: string;
  speaker: string;
  durationInFrames: number;
  mouth: number[];
  /** Voix pas encore enregistrée : durée estimée, pas de son. */
  pending?: boolean;
};

// Généré par `npm run audio` à partir de public/audio/sXX/*.mp3
export const AUDIO = raw as Record<string, AudioEntry>;

export const audioOf = (key: string): AudioEntry => {
  const a = AUDIO[key];
  if (!a) throw new Error(`Réplique audio inconnue : ${key}. Lancez "npm run audio".`);
  return a;
};

/** Ouverture de bouche 0..1 pour une réplique, à l'image locale donnée. */
export const mouthAt = (key: string, localFrame: number) => {
  const a = audioOf(key);
  const m = a.mouth;
  const i = Math.floor(localFrame);
  if (a.pending) return i >= 0 && i < a.durationInFrames ? 0.35 + 0.35 * Math.sin(i * 0.9) * Math.sin(i * 0.23) : 0;
  return i >= 0 && i < m.length ? m[i] : 0;
};
