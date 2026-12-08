import type { StyleDef } from './types';
import { johnnyLowPoly } from './johnny-02-low-poly';
import { johnnyCubique } from './johnny-03-cubique';
import { johnnyMinimaliste } from './johnny-09-minimaliste-flottant';

export type { StyleDef, CharacterId } from './types';

/**
 * Catalogue des styles, dans l'ordre du carrousel : les 9 trios, puis les 10 styles de Johnny.
 * Pour ajouter un style : créer son fichier dans ce dossier et l'ajouter ici.
 *
 * Construits (étape 1) : johnny-02, johnny-03, johnny-09.
 * À venir : A, B, B1, B2, B3, C, N1, N2, N3 (trios), puis johnny-01, 04, 05, 06, 07, 08, 10.
 */
export const STYLES: StyleDef[] = [
  johnnyLowPoly,
  johnnyCubique,
  johnnyMinimaliste,
];

/** Style de Johnny tant que le joueur n'a rien choisi. */
export const DEFAULT_STYLE = STYLES[0].id;

/** Style de Tony et Harlow quand le joueur choisit un style « Johnny seul ». */
export const DEFAULT_CREW_STYLE = 'N1-formes-fortes';

export function findStyle(id: string | null | undefined): StyleDef | undefined {
  return STYLES.find((s) => s.id === id);
}
