import { BUILDINGS } from '../data/downtown';
import type { Footprint, MissionDef } from './types';

/**
 * L'emprise d'une mission (jalon 12) : son `footprint` s'il est donné, sinon le bâtiment de
 * `downtown.ts` qu'elle désigne. Le moteur, le tableau des plans et la carte passent tous par ici.
 */
export function missionFootprint(m: MissionDef): Footprint {
  if (m.footprint) return m.footprint;
  const b = BUILDINGS.find((x) => x.id === m.building);
  if (!b || (b.facing !== 'N' && b.facing !== 'S')) {
    throw new Error(`Mission ${m.id} : il faut un « footprint » ou un bâtiment de downtown.ts à façade nord ou sud.`);
  }
  return { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, facing: b.facing };
}
