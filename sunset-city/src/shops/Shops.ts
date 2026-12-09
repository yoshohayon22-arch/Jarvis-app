import * as THREE from 'three';
import type { Physics } from '../core/Physics';
import type { Input } from '../core/Input';
import type { HUD } from '../ui/HUD';
import { hint, key, pad } from '../ui/Glyphs';
import { BUILDINGS } from '../data/downtown';
import { SHOPS, type ShopDef } from '../data/shops';
import { ShopInterior } from './ShopInterior';

/**
 * Les boutiques ouvertes (jalon 15) : on entre dans les bâtiments à enseigne du centre-ville.
 *
 *  - aux heures d'ouverture, la porte s'ouvre toute seule quand Johnny s'en approche (et reste
 *    ouverte tant qu'il est dedans : on ne l'enferme jamais) ;
 *  - fermé : la porte reste close, la salle est en veilleuse, une invite donne l'heure d'ouverture ;
 *  - dedans : le commerçant suit Johnny du regard ; E (□) lui fait dire une réplique.
 *
 * Rien n'y est volé ni acheté : ce sont des lieux de balade (et de repérage, pour plus tard).
 */

export interface ShopsHost {
  scene: THREE.Scene;
  physics: Physics;
  input: Input;
  hud: HUD;
  /** Heure du jeu (0–24). */
  hours: () => number;
}

interface Shop {
  def: ShopDef;
  room: ShopInterior;
  open: boolean;
  /** Réplique suivante du commerçant. */
  line: number;
}

/** Distance (m) à laquelle la porte s'ouvre devant Johnny. */
const DOOR_RANGE = 2.4;
/** Au-delà, on n'anime plus la boutique et on cache son mobilier (vu de loin, la salle suffit). */
const ANIM_RANGE = 40;
/** Distance pour parler au commerçant. */
const TALK_RANGE = 2.6;

export class Shops {
  private readonly shops: Shop[] = [];
  private current: Shop | null = null;
  consumedInteract = false;

  constructor(private readonly host: ShopsHost) {
    for (const def of SHOPS) {
      const bld = BUILDINGS.find((b) => b.id === def.building);
      if (!bld?.interior) throw new Error(`Boutique ${def.building} : bâtiment introuvable ou sans intérieur`);
      const room = new ShopInterior(host.scene, host.physics, def, bld);
      const open = this.isOpen(def, host.hours());
      room.setLit(open);
      this.shops.push({ def, room, open, line: 0 });
    }
  }

  /** La boutique est-elle ouverte à cette heure ? (fermeture après minuit acceptée : 20 → 2.) */
  isOpen(def: ShopDef, h: number): boolean {
    if (!def.hours) return true;
    const [o, c] = def.hours;
    return o < c ? h >= o && h < c : h >= o || h < c;
  }

  /** Johnny est-il dans une boutique ? (laquelle) */
  inside(p: THREE.Vector3): ShopDef | null {
    for (const s of this.shops) if (s.room.inside(p)) return s.def;
    return null;
  }

  /** Une frame : portes, lumières, accueil, et l'invite à afficher (vide si rien). */
  update(dt: number, johnny: THREE.Vector3, driving: boolean, canAct: boolean): string {
    this.consumedInteract = false;
    const h = this.host.hours();
    let prompt = '';
    let here: Shop | null = null;
    for (const s of this.shops) {
      const open = this.isOpen(s.def, h);
      if (open !== s.open) {
        s.open = open;
        s.room.setLit(open);
      }
      const dx = johnny.x - s.room.doorPos.x;
      const dz = johnny.z - s.room.doorPos.z;
      const far = dx * dx + dz * dz > ANIM_RANGE * ANIM_RANGE;
      const inside = !driving && s.room.inside(johnny);
      if (inside) here = s;
      // La porte : ouverte devant Johnny (à pied) quand c'est ouvert, toujours quand il est dedans.
      const atDoor = !driving && Math.hypot(dx, dz) < DOOR_RANGE;
      const wantOpen = inside || (open && atDoor) || (atDoor && s.room.toLocal(johnny).z < s.room.D / 2 - 0.1);
      if (wantOpen !== s.room.door.isOpen) s.room.door.set(wantOpen);
      s.room.setDetail(!far);
      if (!far) s.room.update(dt, inside ? johnny : null);
      // Fermé : on le dit devant la porte.
      if (!open && atDoor && !inside && canAct) {
        prompt = `🔒 <b>${s.def.name}</b> est fermé — ouvre à <b>${s.def.hours![0]} h</b>`;
      }
    }

    // Entrée dans une boutique : son nom (et ses horaires).
    if (here && here !== this.current) {
      const hrs = here.def.hours ? `${here.def.hours[0]} h – ${here.def.hours[1] % 24} h` : 'ouvert jour et nuit';
      this.host.hud.toast(`${here.def.icon} <b>${here.def.name}</b> — ${hrs}`, 2400);
    }
    this.current = here;

    // Parler au commerçant.
    if (here && canAct) {
      const c = here.room.clerk.pos;
      if (Math.hypot(johnny.x - c.x, johnny.z - c.z) < TALK_RANGE) {
        prompt = `${hint(key('E'), pad('square'))} Parler à <b>${here.def.clerk.name}</b>`;
        if (this.host.input.pressed('interact')) {
          this.consumedInteract = true;
          const lines = here.def.clerk.lines;
          this.host.hud.toast(`<b>${here.def.clerk.name}</b> : « ${lines[here.line % lines.length]} »`, 4200);
          here.line++;
        }
      }
    }
    return prompt;
  }
}
