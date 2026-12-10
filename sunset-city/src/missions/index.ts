import type { MissionDef } from './types';
import { BIJOUTERIE } from './bijouterie';
import { DISQUAIRE } from './disquaire';
import { VILLA } from './villa';
import { FOURGON } from './fourgon';
import { ENTREPOT } from './entrepot';
import { BANQUE } from './banque';
import { BATEAU } from './bateau';
import { CASINO_HEIST } from './casino';

/**
 * Le registre des missions (jalon 8). Ajouter une mission = créer son fichier dans ce dossier,
 * puis l'ajouter à cette liste. Tout le reste (zone de discrétion, intérieur, fiche du tableau
 * des plans, une du journal, camionnette de Tony) s'en déduit. Voir `README.md`.
 *
 * L'ordre n'a pas d'importance : le tableau des plans trie les coups par réputation requise.
 */
export const MISSIONS: MissionDef[] = [BIJOUTERIE, DISQUAIRE, VILLA, FOURGON, ENTREPOT, BANQUE, BATEAU, CASINO_HEIST];

export function findMission(id: string): MissionDef | undefined {
  return MISSIONS.find((m) => m.id === id);
}
