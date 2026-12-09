import { buildFromSvg, loadSvg, svgExtent, type Look } from '../svgModel';
import type { CharacterId, StyleDef } from './types';
import { SPEC_A, SPEC_B, SPEC_B1, SPEC_C, SPEC_N1, SPEC_N2, SPEC_N3, type TrioSpecs } from './trio-specs';

/**
 * Les 9 trios (Johnny, Tony et Harlow dans le même style), construits directement depuis
 * leurs maquettes SVG (voir `svgModel.ts`). B2 et B3 reprennent les formes de B (leurs
 * maquettes réutilisent le même dessin) avec un autre rendu.
 */

/** Les maquettes, embarquées telles quelles dans le jeu. */
const RAW = import.meta.glob('../svg/*/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

function raw(folder: string, who: CharacterId): string {
  const text = RAW[`../svg/${folder}/${who}.svg`];
  if (!text) throw new Error(`Maquette introuvable : ${folder}/${who}.svg`);
  return text;
}

/** Hauteur de Johnny (sol → haut du chapeau), en mètres : Tony et Harlow suivent la même échelle. */
const JOHNNY_HEIGHT = 2.05;

function trio(def: {
  id: string; name: string; blurb: string; backdrop: string;
  folder: string; specs: TrioSpecs; look: Look;
}): StyleDef {
  let scale = 0;
  return {
    id: def.id,
    name: def.name,
    kind: 'trio',
    blurb: def.blurb,
    backdrop: def.backdrop,
    build: (who) => {
      if (!scale) {
        const j = svgExtent(loadSvg(`${def.folder}/johnny`, raw(def.folder, 'johnny')), def.specs.johnny);
        scale = JOHNNY_HEIGHT / (j.ground - j.top);
      }
      const doc = loadSvg(`${def.folder}/${who}`, raw(def.folder, who));
      return buildFromSvg(doc, def.specs[who], def.look, scale);
    },
  };
}

export const TRIOS: StyleDef[] = [
  trio({
    id: 'A-retro-geometrique',
    name: 'Rétro géométrique',
    blurb: 'Formes taillées à facettes, sans contour, comme une affiche des années 50.',
    backdrop: '#E3D5BD',
    folder: 'A', specs: SPEC_A,
    look: { id: 'A', shade: 'toon', ramp: [120, 255], flat: true, seg: 8, ink: 0 },
  }),
  trio({
    id: 'B-cartoon-arrondi',
    name: 'Cartoon arrondi',
    blurb: 'Tout en rondeurs avec un gros trait noir, comme un dessin animé du samedi matin.',
    backdrop: '#E3D5BD',
    folder: 'B', specs: SPEC_B,
    look: { id: 'B', shade: 'toon', ramp: [100, 255], flat: false, seg: 32, ink: 3 },
  }),
  trio({
    id: 'B1-arrondi-elegant',
    name: 'Arrondi élégant',
    blurb: 'Plus élancés et dessinés d\'un trait fin : la version chic du cartoon.',
    backdrop: '#E3D5BD',
    folder: 'B1', specs: SPEC_B1,
    look: { id: 'B1', shade: 'toon', ramp: [105, 255], flat: false, seg: 32, ink: 2.2 },
  }),
  trio({
    id: 'B2-arrondi-bd-ombre',
    name: 'BD ombrée',
    blurb: 'Trait épais et ombre franche en deux tons, comme dans une bande dessinée.',
    backdrop: '#E3D5BD',
    folder: 'B', specs: SPEC_B,
    look: { id: 'B2', shade: 'toon', ramp: [150, 255], flat: false, seg: 32, ink: 4.2 },
  }),
  trio({
    id: 'B3-arrondi-neon',
    name: 'Néon',
    blurb: 'Les rondeurs du cartoon sous une lumière de néon : rose d\'un côté, turquoise de l\'autre.',
    backdrop: '#1B1636',
    folder: 'B', specs: SPEC_B,
    look: { id: 'B3', shade: 'toon', ramp: [110, 255], flat: false, seg: 32, ink: 3, rim: ['#FF4FA3', '#2EE6D6'], dim: 0.82 },
  }),
  trio({
    id: 'C-noir-stylise',
    name: 'Noir stylisé',
    blurb: 'Silhouettes étirées et contraste dur, ambiance film noir.',
    backdrop: '#DCD2C0',
    folder: 'C', specs: SPEC_C,
    look: { id: 'C', shade: 'toon', ramp: [55, 255], flat: false, seg: 24, ink: 1.8, inkColor: '#141414' },
  }),
  trio({
    id: 'N1-formes-fortes',
    name: 'Formes fortes',
    blurb: 'Une forme simple pour chacun : Johnny le triangle, Tony la boule, Harlow le rectangle.',
    backdrop: '#E3D5BD',
    folder: 'N1', specs: SPEC_N1,
    look: { id: 'N1', shade: 'toon', ramp: [100, 255], flat: false, seg: 32, ink: 4 },
  }),
  trio({
    id: 'N2-figurine-vinyle',
    name: 'Figurine vinyle',
    blurb: 'Grosses têtes et plastique brillant, comme des figurines de collection.',
    backdrop: '#E3D5BD',
    folder: 'N2', specs: SPEC_N2,
    look: { id: 'N2', shade: 'vinyl', ramp: [255], flat: false, seg: 40, ink: 0 },
  }),
  trio({
    id: 'N3-rubber-hose',
    name: 'Rubber hose',
    blurb: 'Bras en tuyau, gants blancs et yeux en part de tarte, façon dessin animé des années 30.',
    backdrop: '#E3D5BD',
    folder: 'N3', specs: SPEC_N3,
    look: { id: 'N3', shade: 'toon', ramp: [100, 255], flat: false, seg: 32, ink: 4 },
  }),
];
