import * as THREE from 'three';
import { Animator, type AnimState } from './Animator';
import type { CharacterRig } from './Rig';
import { DEFAULT_CREW_STYLE, DEFAULT_STYLE, findStyle, type CharacterId, type StyleDef } from './styles';

export type { AnimState } from './Animator';

/**
 * Modèle visuel d'un personnage, dont on peut changer le style à tout moment.
 *
 * `root` ne change jamais : le contrôleur le place et l'oriente, la scène le garde.
 * Changer de style remplace seulement son contenu (le squelette du nouveau style),
 * sans recharger la scène ni toucher à la physique (la capsule de collision est la même
 * pour tous les styles).
 */
export class CharacterModel {
  readonly root = new THREE.Group();
  private rig!: CharacterRig;
  private animator!: Animator;
  /** Appelé après chaque changement de style (le rendu met à jour son masque de contours). */
  onStyleChange: (() => void) | null = null;
  styleId = '';

  constructor(readonly who: CharacterId, styleId: string | null) {
    this.root.name = `personnage-${who}`;
    this.setStyle(styleId ?? DEFAULT_STYLE);
  }

  /** Change de style. Renvoie faux si le style n'existe pas (on garde l'actuel). */
  setStyle(id: string): boolean {
    const style = findStyle(id) ?? findStyle(DEFAULT_STYLE)!;
    if (style.id === this.styleId) return true;
    const built = this.styleFor(style);
    if (this.rig) {
      this.root.remove(this.rig.root);
      disposeGeometries(this.rig.root);
    }
    this.rig = built.build(this.who);
    this.animator = new Animator(this.rig);
    this.root.add(this.rig.root);
    this.styleId = style.id;
    this.onStyleChange?.();
    return style.id === id;
  }

  /** Un style « Johnny seul » ne concerne que Johnny : Tony et Harlow gardent le style d'équipe. */
  private styleFor(style: StyleDef): StyleDef {
    if (style.kind === 'trio' || this.who === 'johnny') return style;
    return findStyle(DEFAULT_CREW_STYLE) ?? style;
  }

  /** Vrai si le contour du moteur de rendu ne doit pas toucher ce style (aplats, ou trait d'encre propre). */
  get noOutline(): boolean {
    return this.rig.outline !== 'post';
  }

  /** Le squelette actuel (pièces nommées). */
  get pieces(): CharacterRig {
    return this.rig;
  }

  tipHat(): void {
    this.animator.tipHat();
  }

  cameraHeights(): { pivot: number; eyes: number } {
    return this.animator.cameraHeights();
  }

  animate(dt: number, s: AnimState): void {
    this.animator.update(dt, s);
  }
}

/**
 * Libère les géométries d'un ancien modèle. Les matériaux et textures sont gardés :
 * ils sont en cache et partagés avec l'aperçu de l'écran de choix.
 */
function disposeGeometries(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
}
