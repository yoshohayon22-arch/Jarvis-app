import * as THREE from 'three';
import type { Physics } from '../core/Physics';
import type { Input } from '../core/Input';
import type { AudioSystem } from '../core/Audio';
import type { HUD } from '../ui/HUD';
import type { Vehicle } from '../vehicles/Vehicle';
import { CharacterModel } from '../characters/CharacterModel';
import { hint, key, pad } from '../ui/Glyphs';
import { CAR_PAINTS, GARAGE_OPEN, HQ as PLAN, RESPRAY_PRICE, TONY_LINES } from '../data/hq';
import { GADGETS } from '../data/progress';
import { money, type Progress } from '../hideout/Progress';
import { HQInterior } from './HQInterior';

/**
 * Le QG (jalon 16) : le garage secret et l'atelier de Tony, sous la tour voisine du club.
 *
 *  - la porte de la planque s'ouvre devant Johnny ; la porte basculante du garage se lève
 *    quand il s'approche, à pied ou en voiture (et reste levée tant qu'une voiture est dessous) ;
 *  - au pistolet à peinture : une voiture garée sur l'emplacement est remise à neuf et
 *    repeinte (500 $). Si la police cherche Johnny sans le voir, elle perd sa trace ;
 *  - Tony vend ses gadgets, un par un, du moins cher au plus cher ; le tableau les allume.
 */

export interface HQHost {
  scene: THREE.Scene;
  physics: Physics;
  input: Input;
  audio: AudioSystem;
  hud: HUD;
  progress: Progress;
  styleId: () => string | null;
  /** Toutes les voitures (pour l'emplacement et le dessous de la porte basculante). */
  vehicles: () => readonly Vehicle[];
  /** La police voit-elle Johnny en ce moment ? Combien d'étoiles ? */
  wanted: () => number;
  seen: () => boolean;
  /** La police perd sa trace. */
  loseCops: () => void;
  /** Un coup est en cours (Tony est alors dans sa camionnette, pas à l'atelier). */
  busy: () => boolean;
  /** Après un achat ou une dépense : argent affiché, effets des gadgets. */
  changed: () => void;
}

/** Au-delà, on n'anime plus le QG et on cache son mobilier. */
const ANIM_RANGE = 40;
/** Distance à laquelle la porte de la planque s'ouvre. */
const DOOR_RANGE = 2.0;

export class HQ {
  readonly interior: HQInterior;
  readonly tony: CharacterModel;
  consumedInteract = false;
  private current = false;
  private tonyLine = 0;
  private readonly center = new THREE.Vector3((PLAN.x0 + PLAN.x1) / 2, 0, (PLAN.z0 + PLAN.z1) / 2);
  private readonly tonyPos = new THREE.Vector3(PLAN.tony.x, PLAN.floor, PLAN.tony.z);

  constructor(private readonly host: HQHost) {
    this.interior = new HQInterior(host.scene, host.physics);
    this.interior.setGadgets(host.progress.data.upgrades);
    this.tony = new CharacterModel('tony', host.styleId());
    this.tony.root.position.copy(this.tonyPos);
    this.tony.root.rotation.y = Math.PI / 2; // tourné vers la salle (est)
    host.scene.add(this.tony.root);
  }

  /** Johnny est-il au QG ? */
  inside(p: THREE.Vector3): boolean {
    return this.interior.inside(p);
  }

  /** Le joueur a changé de style : Tony suit. */
  refreshStyle(): void {
    const id = this.host.styleId();
    if (id) this.tony.setStyle(id);
  }

  /** Le prochain gadget que Tony propose (le moins cher qu'on n'a pas), ou null. */
  private nextGadget(): (typeof GADGETS)[number] | null {
    const left = GADGETS.filter((g) => !this.host.progress.hasUpgrade(g.id));
    left.sort((a, b) => a.price - b.price);
    return left[0] ?? null;
  }

  /** La voiture garée sur l'emplacement (pas celle qu'on conduit), ou null. */
  private parked(): Vehicle | null {
    for (const v of this.host.vehicles()) if (v.mode !== 'driven' && this.interior.inBay(v.renderPos)) return v;
    return null;
  }

  /** Une frame : portes, Tony, invites. Renvoie l'invite à afficher (vide si rien). */
  update(dt: number, johnny: THREE.Vector3, driving: boolean, canAct: boolean): string {
    this.consumedInteract = false;
    const far = johnny.distanceToSquared(this.center) > ANIM_RANGE * ANIM_RANGE;
    this.interior.setDetail(!far);
    this.tony.root.visible = !far && !this.host.busy();
    if (far) {
      this.interior.setGarage(false);
      this.interior.update(dt);
      return '';
    }

    // Les portes.
    const d = this.interior.innerDoorPos;
    const atDoor = !driving && Math.hypot(johnny.x - d.x, johnny.z - d.z) < DOOR_RANGE;
    if (atDoor !== this.interior.innerDoor.isOpen) this.interior.innerDoor.set(atDoor);
    const nearGarage = Math.hypot(johnny.x - GARAGE_OPEN.x, johnny.z - GARAGE_OPEN.z) < GARAGE_OPEN.range;
    // Une voiture à cheval sur le seuil : on ne lui referme pas la porte dessus.
    const blocked = this.host.vehicles().some((v) => Math.abs(v.renderPos.x - PLAN.x1) < 3.2
      && v.renderPos.z > PLAN.garageDoor.z0 - 1.2 && v.renderPos.z < PLAN.garageDoor.z1 + 1.2);
    this.interior.setGarage(nearGarage || blocked);
    this.interior.update(dt);
    if (this.tony.root.visible) {
      this.tony.animate(dt, { speed: 0, grounded: true, verticalVelocity: 0, running: false, crouching: false });
      // Tony suit Johnny du regard quand il est dans l'atelier.
      const want = Math.atan2(johnny.x - this.tonyPos.x, johnny.z - this.tonyPos.z);
      const inRoom = this.interior.inside(johnny) && !driving;
      const target = inRoom ? want : Math.PI / 2;
      const diff = Math.atan2(Math.sin(target - this.tony.root.rotation.y), Math.cos(target - this.tony.root.rotation.y));
      this.tony.root.rotation.y += diff * (1 - Math.exp(-4 * dt));
    }

    // Arrivée au QG.
    const here = !driving && this.interior.inside(johnny);
    if (here && !this.current) this.host.hud.toast('🔧 <b>Le QG</b> — le garage secret et l\'atelier de Tony', 2600);
    this.current = here;
    if (!here || !canAct) return '';

    const E = hint(key('E'), pad('square'));
    const near = (s: { x: number; z: number; r: number }) => Math.hypot(johnny.x - s.x, johnny.z - s.z) < s.r;

    // --- Tony et ses gadgets --------------------------------------------------------------------
    if (near(PLAN.tony) && this.tony.root.visible) {
      const g = this.nextGadget();
      const label = g ? `Acheter <b>${g.icon} ${g.name}</b> à Tony — ${money(g.price)}` : 'Parler à <b>Tony</b>';
      if (this.host.input.pressed('interact')) {
        this.consumedInteract = true;
        this.talkToTony();
      }
      return `${E} ${label}`;
    }

    // --- Le tableau des gadgets -----------------------------------------------------------------
    if (near(PLAN.gadgetBoard)) {
      if (this.host.input.pressed('interact')) {
        this.consumedInteract = true;
        const lines = GADGETS.map((g) => `${this.host.progress.hasUpgrade(g.id) ? '✅' : '⬜'} ${g.icon} <b>${g.name}</b> — ${g.desc}`);
        this.host.hud.toast(lines.join('<br>'), 6500);
      }
      return `${E} Regarder le <b>tableau des gadgets</b>`;
    }

    // --- Le pistolet à peinture -----------------------------------------------------------------
    if (near(PLAN.paintStation)) {
      const car = this.parked();
      const label = car
        ? `Remettre la voiture à neuf et la repeindre — ${money(RESPRAY_PRICE)}`
        : 'Pistolet à peinture <i>(gare une voiture sur l\'emplacement)</i>';
      if (this.host.input.pressed('interact')) {
        this.consumedInteract = true;
        this.respray(car);
      }
      return `${E} ${label}`;
    }
    return '';
  }

  private talkToTony(): void {
    const { hud, progress, audio } = this.host;
    const g = this.nextGadget();
    if (!g) {
      hud.toast(`<b>Tony</b> : « ${TONY_LINES.done[this.tonyLine++ % TONY_LINES.done.length]} »`, 4200);
      return;
    }
    const r = progress.buyUpgrade(g.id);
    if (r === 'broke') {
      hud.toast(`<b>Tony</b> : « ${g.name}, ${money(g.price)}. ${TONY_LINES.broke} »`, 4200);
      return;
    }
    audio.fanfare();
    this.interior.setGadgets(progress.data.upgrades);
    hud.toast(`${g.icon} <b>${g.name}</b> — ${g.desc}`, 5200);
    this.host.changed();
  }

  private respray(car: Vehicle | null): void {
    const { hud, progress, audio } = this.host;
    if (!car) {
      hud.toast(`<b>Tony</b> : « ${TONY_LINES.noCar} »`, 3600);
      return;
    }
    if (this.host.wanted() > 0 && this.host.seen()) {
      hud.toast(`<b>Tony</b> : « ${TONY_LINES.seen} »`, 3600);
      return;
    }
    if (!progress.pay(RESPRAY_PRICE)) {
      hud.toast(`<b>Tony</b> : « ${money(RESPRAY_PRICE)}, patron. ${TONY_LINES.broke.split('. ')[0]}. »`, 3600);
      return;
    }
    // La voiture de Johnny garde sa teinte (sauvegardée) ; les autres en prennent une au hasard.
    let paint: (typeof CAR_PAINTS)[number];
    if (car.isJohnnys) {
      progress.carPaint = (progress.carPaint + 1) % CAR_PAINTS.length;
      paint = CAR_PAINTS[progress.carPaint];
    } else {
      paint = CAR_PAINTS[1 + Math.floor(Math.random() * (CAR_PAINTS.length - 1))];
    }
    car.repair();
    car.repaint(paint.color);
    this.interior.puff(car.renderPos, paint.color);
    audio.fanfare();
    let msg = `🎨 <b>Remise à neuf</b> : la voiture est ${paint.name}, sans une bosse. (−${money(RESPRAY_PRICE)})`;
    if (this.host.wanted() > 0) {
      this.host.loseCops();
      msg += `<br>🚨 ${TONY_LINES.lost}`;
    }
    hud.toast(msg, 4800);
    this.host.changed();
  }
}
