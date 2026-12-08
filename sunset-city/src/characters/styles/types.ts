import type { CharacterRig } from '../Rig';

/** Les trois personnages principaux. */
export type CharacterId = 'johnny' | 'tony' | 'harlow';

/**
 * Un style de personnage.
 *  - `trio` : Johnny, Tony et Harlow existent dans ce style ;
 *  - `johnny` : style de Johnny seul (Tony et Harlow gardent le style par défaut de l'équipe).
 */
export interface StyleDef {
  id: string;
  name: string;
  kind: 'trio' | 'johnny';
  /** Phrase courte affichée sous le nom dans l'écran de choix. */
  blurb: string;
  /** Couleur de fond de la maquette (fond de l'aperçu). */
  backdrop: string;
  build: (who: CharacterId) => CharacterRig;
}
