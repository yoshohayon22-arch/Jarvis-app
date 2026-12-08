import type { StyleDef } from './types';
import { johnnyAnimationDouce } from './johnny-01-animation-douce';
import { johnnyLowPoly } from './johnny-02-low-poly';
import { johnnyCubique } from './johnny-03-cubique';
import { johnnyGrosseTete } from './johnny-04-grosse-tete';
import { johnnyCaricature } from './johnny-05-caricature';
import { johnnyElancee } from './johnny-06-elancee';
import { johnnyRenard } from './johnny-07-renard';
import { johnnyLigneClaire } from './johnny-08-ligne-claire';
import { johnnyMinimaliste } from './johnny-09-minimaliste-flottant';
import { johnnyHeroique } from './johnny-10-heroique';

export type { StyleDef, CharacterId } from './types';

/**
 * Catalogue des styles, dans l'ordre du carrousel : les 9 trios, puis les 10 styles de Johnny.
 * Pour ajouter un style : créer son fichier dans ce dossier et l'ajouter ici.
 *
 * Construits : les 10 styles de Johnny (étapes 1 et 2).
 * À venir (étape 3) : les trios A, B, B1, B2, B3, C, N1, N2, N3, qui se placeront en tête.
 */
export const STYLES: StyleDef[] = [
  johnnyAnimationDouce,
  johnnyLowPoly,
  johnnyCubique,
  johnnyGrosseTete,
  johnnyCaricature,
  johnnyElancee,
  johnnyRenard,
  johnnyLigneClaire,
  johnnyMinimaliste,
  johnnyHeroique,
];

/** Style de Johnny tant que le joueur n'a rien choisi. */
export const DEFAULT_STYLE = 'johnny-02-low-poly';

/** Style de Tony et Harlow quand le joueur choisit un style « Johnny seul ». */
export const DEFAULT_CREW_STYLE = 'N1-formes-fortes';

export function findStyle(id: string | null | undefined): StyleDef | undefined {
  return STYLES.find((s) => s.id === id);
}
