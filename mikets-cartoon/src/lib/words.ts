import raw from '../data/words.json';
import {FPS} from '../theme';
import {audioOf} from './audio';

// Début de chaque mot (en secondes) pour chaque réplique, fourni par ElevenLabs.
const WORDS = raw as unknown as Record<string, Array<[string, number]>>;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9']/g, '');

/**
 * Image (locale à la réplique) où commence le n-ième mot débutant par `word`.
 * Si le mot est introuvable, on retombe sur `ratio` × durée de la réplique.
 */
export const cueFrame = (key: string, word: string, n = 0, ratio = 0.5) => {
  const list = WORDS[key] ?? [];
  const w = norm(word);
  let seen = 0;
  for (const [text, start] of list) {
    if (norm(text).startsWith(w)) {
      if (seen === n) return Math.round(start * FPS);
      seen++;
    }
  }
  return Math.round(audioOf(key).durationInFrames * ratio);
};
