import * as THREE from 'three';
import type { RAPIER, Physics } from '../core/Physics';
import { toon } from '../core/Toon';
import { PALETTE } from '../data/palette';
import { CAR_PAINTS, HQ } from '../data/hq';
import { GADGETS, type GadgetId } from '../data/progress';
import { Builder, Door, textTexture } from '../heists/InteriorKit';
import { Furnishing } from '../heists/Furnishing';

/**
 * Le QG (jalon 16) : le rez-de-chaussée de la tour voisine du Moonlight Jazz.
 *
 *  - à l'est, le garage secret : une porte basculante sur la rue (elle s'enroule sous le
 *    plafond), l'emplacement de la voiture, le pistolet à peinture de Tony ;
 *  - à l'ouest, l'atelier de Tony : son établi, ses étagères et le tableau des gadgets
 *    (chaque gadget acheté s'y allume) ;
 *  - au nord, la porte de la planque (le mur sud du club est percé au même endroit).
 *
 * Tout est en coordonnées du monde (la tour est alignée sur les axes). Comme les autres
 * intérieurs, rien n'y reçoit l'ombre du soleil : les matériaux ont leur propre lumière.
 */

const C = {
  outer: '#8ee0bd', // la tour (P.mint) vue de la rue
  wallLow: '#3d4a52',
  wall: '#6f8791',
  concrete: '#8d8a82',
  ceiling: '#2b3036',
  beam: '#c94f3d',
  yellow: '#f2c230',
  wood: '#8a5a3c',
  woodDark: '#5b3a29',
  metal: '#4a5058',
  shutter: '#b8c2c6',
  rubber: '#1d1d24',
};

/** Hauteur à laquelle la porte basculante reste visible quand elle est enroulée. */
const ROLLED = 0.12;

export class HQInterior {
  /** Porte de la planque (battante, ouverte quand Johnny s'en approche). */
  readonly innerDoor: Door;
  /** Centre de la porte de la planque, au sol. */
  readonly innerDoorPos = new THREE.Vector3((HQ.innerDoor.x0 + HQ.innerDoor.x1) / 2, 0, HQ.z0);
  /** Porte basculante : 0 fermée, 1 enroulée. */
  private garageOpen = 0;
  private garageTarget = 0;
  private readonly shutter = new THREE.Group();
  private readonly shutterCollider: RAPIER.Collider;
  /** Le tableau des gadgets : un panneau par gadget, éteint tant qu'il n'est pas acheté. */
  private readonly gadgetMats = new Map<GadgetId, THREE.MeshBasicMaterial>();
  /** Le jet du pistolet à peinture (petit nuage coloré quand Tony repeint). */
  private readonly spray: THREE.Mesh;
  private sprayTime = 0;

  /** Coque : murs, sol, portes (toujours dessinée). */
  private readonly shell: Builder;
  /** Mobilier : seulement quand Johnny est dans les parages. */
  private readonly furn: Builder;
  private b: Builder;

  constructor(scene: THREE.Scene, physics: Physics) {
    this.shell = new Builder(scene, physics, 'qg');
    this.furn = new Builder(scene, physics, 'qg-mobilier');
    this.b = this.shell;
    this.innerDoor = this.buildShell();
    this.shutterCollider = this.buildShutter();
    this.b = this.furn;
    this.buildWorkshop();
    this.buildGarage();
    this.spray = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 }));
    this.spray.visible = false;
    this.furn.root.add(this.spray);
    this.shell.finish();
    this.furn.finish();
    this.innerDoor.set(false, true);
  }

  /** Johnny est-il dans le QG ? */
  inside(p: THREE.Vector3): boolean {
    const t = HQ.wall;
    return p.x > HQ.x0 + t && p.x < HQ.x1 - t && p.z > HQ.z0 + t && p.z < HQ.z1 - t && p.y < HQ.ceiling;
  }

  /** Un point est-il sur l'emplacement de la voiture ? */
  inBay(p: THREE.Vector3): boolean {
    const b = HQ.bay;
    return p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1;
  }

  /** Ouvre ou ferme la porte basculante (le collider tombe dès qu'elle commence à monter). */
  setGarage(open: boolean): void {
    if (open === (this.garageTarget === 1)) return;
    this.garageTarget = open ? 1 : 0;
    if (open) this.shutterCollider.setEnabled(false);
  }

  get garageIsOpen(): boolean {
    return this.garageTarget === 1;
  }

  /** Allume les gadgets achetés au tableau. */
  setGadgets(owned: readonly string[]): void {
    for (const [id, m] of this.gadgetMats) m.color.set(owned.includes(id) ? '#ffffff' : '#3a3f48');
  }

  /** Montre ou cache le mobilier (de loin, seule la coque compte). */
  setDetail(on: boolean): void {
    this.furn.root.visible = on;
  }

  /** Petit nuage de peinture au-dessus de la voiture. */
  puff(at: THREE.Vector3, color: string): void {
    (this.spray.material as THREE.MeshBasicMaterial).color.set(color);
    this.spray.position.set(at.x, 1.2, at.z);
    this.sprayTime = 1.2;
    this.spray.visible = true;
  }

  update(dt: number): void {
    this.innerDoor.update(dt);
    // La porte basculante s'enroule (ou se déroule) en un peu plus d'une seconde.
    const speed = 0.85;
    this.garageOpen = this.garageTarget > this.garageOpen
      ? Math.min(1, this.garageOpen + speed * dt)
      : Math.max(0, this.garageOpen - speed * dt);
    // Fermée (ou presque) : on remet la collision.
    if (this.garageTarget === 0 && this.garageOpen < 0.25) this.shutterCollider.setEnabled(true);
    const e = this.garageOpen * this.garageOpen * (3 - 2 * this.garageOpen);
    this.shutter.scale.y = Math.max(ROLLED / HQ.garageDoor.height, 1 - e);
    if (this.sprayTime > 0) {
      this.sprayTime -= dt;
      const k = 1 - Math.max(0, this.sprayTime) / 1.2;
      this.spray.scale.setScalar(0.8 + k * 2.6);
      (this.spray.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - k);
      if (this.sprayTime <= 0) this.spray.visible = false;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Outils                                                              */
  /* ------------------------------------------------------------------ */

  private mat(color: string, glow = 0.3): THREE.MeshToonMaterial {
    return this.b.mat(color, glow);
  }

  private block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material, collide = false): void {
    this.b.block(x0, x1, y0, y1, z0, z1, m, collide);
  }

  private solid(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): RAPIER.Collider {
    return this.b.physics.addStaticBox(
      { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 },
      { x: (x1 - x0) / 2, y: (y1 - y0) / 2, z: (z1 - z0) / 2 },
    );
  }

  /** Panneau peint (texte) posé contre un mur : `rot` 0 = tourné vers le sud. */
  private sign(text: string, fg: string, bg: string, w: number, h: number, x: number, y: number, z: number, rot: number): void {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(text, fg, bg, 512, Math.round(512 * h / w)) }));
    m.position.set(x, y, z);
    m.rotation.y = rot;
    this.b.root.add(m);
  }

  /* ------------------------------------------------------------------ */
  /* Coque                                                               */
  /* ------------------------------------------------------------------ */

  private buildShell(): Door {
    const { x0, x1, z0, z1, wall: t, floor: f, ceiling: ceil, upper: top } = HQ;
    const outer = this.mat(C.outer, 0.15);
    const wall = this.mat(C.wall, 0.32);
    const low = this.mat(C.wallLow, 0.32);
    const yellow = this.mat(C.yellow, 0.45);
    const skin = 0.06;
    const gd = HQ.garageDoor;

    // --- Façade (est) : la porte basculante au milieu -----------------------------------------
    for (const [m, xa, xb] of [[outer, x1 - skin, x1], [wall, x1 - t, x1 - skin]] as const) {
      this.block(xa, xb, 0, top, z0, gd.z0, m);
      this.block(xa, xb, 0, top, gd.z1, z1, m);
      this.block(xa, xb, gd.height, top, gd.z0, gd.z1, m);
    }
    this.solid(x1 - t, x1, 0, top, z0, gd.z0);
    this.solid(x1 - t, x1, 0, top, gd.z1, z1);
    this.solid(x1 - t, x1, gd.height, top, gd.z0, gd.z1);
    // Encadrement à bandes jaunes et noires (côté rue) et numéro discret : « LIVRAISONS ».
    const frame = this.mat(C.metal, 0.3);
    for (const z of [gd.z0 - 0.16, gd.z1]) this.block(x1, x1 + 0.08, 0, gd.height + 0.16, z, z + 0.16, frame);
    this.block(x1, x1 + 0.08, gd.height, gd.height + 0.16, gd.z0 - 0.16, gd.z1 + 0.16, frame);
    for (let i = 0; i < 6; i++) {
      const z = gd.z0 + 0.1 + i * ((gd.z1 - gd.z0 - 0.2) / 6);
      this.block(x1 + 0.02, x1 + 0.1, 0.02, 0.1, z, z + 0.3, i % 2 ? low : yellow, false);
    }
    this.sign('LIVRAISONS', '#1c1630', '#e9e2cf', 1.6, 0.36, x1 + 0.09, gd.height + 0.5, (gd.z0 + gd.z1) / 2, Math.PI / 2);

    // --- Murs ouest et sud (peau extérieure + mur intérieur) ----------------------------------
    for (const [m, xa, xb] of [[outer, x0, x0 + skin], [wall, x0 + skin, x0 + t]] as const) this.block(xa, xb, 1.1, top, z0, z1, m);
    this.block(x0, x0 + t, 0, 1.1, z0, z1, low);
    this.solid(x0, x0 + t, 0, top, z0, z1);
    for (const [m, za, zb] of [[outer, z1 - skin, z1], [wall, z1 - t, z1 - skin]] as const) this.block(x0, x1, 1.1, top, za, zb, m);
    this.block(x0, x1, 0, 1.1, z1 - t, z1, low);
    this.solid(x0, x1, 0, top, z1 - t, z1);

    // --- Mur nord (contre le club), percé de la porte de la planque ----------------------------
    const qd = HQ.innerDoor;
    for (const [xa, xb] of [[x0, qd.x0], [qd.x1, x1]]) {
      this.block(xa, xb, 0, 1.1, z0, z0 + t, low);
      this.block(xa, xb, 1.1, top, z0, z0 + t, wall);
      this.solid(xa, xb, 0, top, z0, z0 + t);
    }
    this.block(qd.x0, qd.x1, qd.height, top, z0, z0 + t, wall);
    this.solid(qd.x0, qd.x1, qd.height, top, z0, z0 + t);
    for (const x of [qd.x0 - 0.1, qd.x1]) this.block(x, x + 0.1, f, qd.height + 0.1, z0 + t, z0 + t + 0.04, yellow);
    this.block(qd.x0 - 0.1, qd.x1 + 0.1, qd.height, qd.height + 0.1, z0 + t, z0 + t + 0.04, yellow);

    // --- Sol, plafond, poutres, lignes jaunes -------------------------------------------------
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 2 * t, z1 - z0 - 2 * t).rotateX(-Math.PI / 2), this.mat(C.concrete, 0.26));
    floor.position.set((x0 + x1) / 2, f + 0.006, (z0 + z1) / 2);
    this.b.static(floor);
    this.block(x0 + t, x1 - t, ceil, ceil + 0.05, z0 + t, z1 - t, this.mat(C.ceiling, 0.3), false);
    const beam = this.mat(C.beam, 0.35);
    // Une poutre rouge et deux piliers séparent l'atelier du garage (on passe librement).
    this.block(HQ.splitX - 0.18, HQ.splitX + 0.18, ceil - 0.4, ceil, z0 + t, z1 - t, beam);
    for (const z of [z0 + t + 0.25, z1 - t - 0.25]) this.block(HQ.splitX - 0.18, HQ.splitX + 0.18, f, ceil - 0.4, z - 0.18, z + 0.18, beam, true);
    // Ligne jaune au sol, et le cadre de l'emplacement de la voiture.
    const line = (xa: number, xb: number, za: number, zb: number) => this.block(xa, xb, f, f + 0.012, za, zb, yellow, false);
    line(HQ.splitX - 0.06, HQ.splitX + 0.06, z0 + t, z1 - t);
    const bay = HQ.bay;
    line(bay.x0, bay.x1, bay.z0, bay.z0 + 0.1);
    line(bay.x0, bay.x1, bay.z1 - 0.1, bay.z1);
    line(bay.x0, bay.x0 + 0.1, bay.z0, bay.z1);

    // --- Plafonniers d'atelier : abat-jour en tôle, ampoule allumée ---------------------------
    const shade = this.mat(C.metal, 0.3);
    for (const [x, z] of [[-66.5, -1.0], [-66.5, 3.4], [-57.6, -0.4], [-57.6, 3.0], [-53.8, 1.0]] as const) {
      this.block(x - 0.015, x + 0.015, ceil - 0.9, ceil, z - 0.015, z + 0.015, shade, false);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.3, 14, 1, true), shade);
      cone.position.set(x, ceil - 0.95, z);
      this.b.static(cone);
      const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.22, 14).rotateX(Math.PI / 2), this.b.lampMat);
      bulb.position.set(x, ceil - 1.08, z);
      this.b.static(bulb);
    }

    // --- Porte de la planque (battante, côté QG) ----------------------------------------------
    const leaf = new THREE.Group();
    const w = qd.x1 - qd.x0;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w, qd.height, 0.06), toon('#5b3a29'));
    leaf.add(panel);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), toon(PALETTE.mustard));
    knob.position.set(w / 2 - 0.12, -0.15, 0.05);
    leaf.add(knob);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.18), new THREE.MeshBasicMaterial({ map: textTexture('QG', '#f2c230', '#1c1630', 256, 92) }));
    plate.position.set(0, 0.55, 0.035);
    leaf.add(plate);
    const pivot = new THREE.Group();
    pivot.position.set(qd.x0, f, z0 + t / 2);
    this.shell.root.add(pivot);
    const collider = this.solid(qd.x0, qd.x1, f, f + qd.height, z0, z0 + t);
    // Le vantail pivote vers le QG (sud) : il ne heurte pas le canapé de la planque.
    return new Door(pivot, new THREE.Vector3(0, 0, 0), w, qd.height, -Math.PI / 2 * 0.9, leaf, collider);
  }

  /** La porte basculante : des lames horizontales accrochées au rouleau, sous le linteau. */
  private buildShutter(): RAPIER.Collider {
    const { x1, wall: t } = HQ;
    const gd = HQ.garageDoor;
    const w = gd.z1 - gd.z0;
    const h = gd.height;
    const x = x1 - t + 0.08;
    // Le rouleau, côté garage, juste sous le linteau.
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, w + 0.2, 14).rotateX(Math.PI / 2), toon(C.metal));
    roll.position.set(x - 0.2, h + 0.2, (gd.z0 + gd.z1) / 2);
    this.shell.root.add(roll);
    // Les lames : une texture rayée sur une plaque, accrochée en haut (on l'écrase pour l'enrouler).
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 256;
    const g = c.getContext('2d')!;
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? '#aeb8bc' : '#c9d2d5';
      g.fillRect(0, i * 16, 64, 16);
      g.fillStyle = '#7d878b';
      g.fillRect(0, i * 16 + 14, 64, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const slats = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, w), new THREE.MeshToonMaterial({ color: '#ffffff', map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.18 }));
    slats.position.y = -h / 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, w), toon(C.metal));
    bar.position.y = -h + 0.06;
    this.shutter.add(slats, bar);
    this.shutter.position.set(x, h, (gd.z0 + gd.z1) / 2);
    this.shell.root.add(this.shutter);
    return this.solid(x1 - t, x1, 0, h, gd.z0, gd.z1);
  }

  /* ------------------------------------------------------------------ */
  /* L'atelier de Tony                                                   */
  /* ------------------------------------------------------------------ */

  private buildWorkshop(): void {
    const { x0, z0, z1, wall: t, floor: f } = HQ;
    const fu = new Furnishing(this.furn, f);
    const wood = this.mat(C.wood);
    const dark = this.mat(C.woodDark);
    const metal = this.mat(C.metal);
    const wx = x0 + t;

    // L'établi, contre le mur ouest : plateau épais, pieds, étau, outils au-dessus.
    const b0 = -3.5;
    const b1 = 0.9;
    this.block(wx, wx + 0.85, f + 0.86, f + 0.96, b0, b1, wood);
    this.block(wx, wx + 0.85, f, f + 0.86, b0, b1, dark, false);
    this.solid(wx, wx + 0.85, f, f + 0.96, b0, b1);
    for (let z = b0 + 0.5; z < b1 - 0.2; z += 1.1) this.block(wx + 0.7, wx + 0.84, f + 0.55, f + 0.62, z - 0.25, z + 0.25, metal); // tiroirs
    this.block(wx + 0.55, wx + 0.8, f + 0.96, f + 1.14, -2.9, -2.6, this.mat('#5f6b78', 0.35)); // étau
    this.block(wx + 0.62, wx + 0.72, f + 1.14, f + 1.2, -3.05, -2.45, metal);
    // Panneau perforé et silhouettes d'outils.
    this.block(wx, wx + 0.03, 1.35, 2.75, b0 + 0.2, b1 - 0.2, this.mat('#c9a77c', 0.3));
    const tools = this.mat('#3a3f48', 0.3);
    for (let i = 0; i < 7; i++) {
      const z = b0 + 0.55 + i * 0.52;
      const len = 0.35 + ((i * 37) % 5) * 0.08;
      this.block(wx + 0.03, wx + 0.06, 2.3 - len, 2.35, z - 0.04, z + 0.04, tools);
      this.block(wx + 0.03, wx + 0.06, 2.3, 2.42, z - 0.1, z + 0.1, tools);
    }
    // Une radio, une lampe d'architecte, un gadget en cours (un ressort doré).
    this.block(wx + 0.2, wx + 0.55, f + 0.96, f + 1.2, -0.4, 0.15, this.mat('#a8462f', 0.35));
    const spring = new THREE.Mesh(new THREE.TorusKnotGeometry(0.07, 0.018, 40, 6, 1, 6), this.mat(PALETTE.mustard, 0.5));
    spring.position.set(wx + 0.45, f + 1.06, -1.6);
    spring.rotation.x = Math.PI / 2;
    this.furn.static(spring);
    this.sign('L\'ATELIER DE TONY', '#ffe08a', '#2b2440', 3.2, 0.6, wx + 0.02, 3.35, (b0 + b1) / 2, Math.PI / 2);

    // Tabouret haut devant l'établi.
    this.block(-68.25, -67.95, f, f + 0.7, 0.2, 0.5, metal, true);
    this.block(-68.35, -67.85, f + 0.7, f + 0.76, 0.1, 0.6, this.mat('#a8462f', 0.35));

    // Le tableau des gadgets (mur ouest, au sud de l'établi).
    const gb = HQ.gadgetBoard;
    this.block(wx, wx + 0.05, 1.1, 2.9, gb.z - 1.05, gb.z + 1.05, this.mat('#2b2440', 0.3));
    this.sign('GADGETS', '#ffe08a', '#2b2440', 1.6, 0.34, wx + 0.06, 2.65, gb.z, Math.PI / 2);
    GADGETS.forEach((gad, i) => {
      const m = new THREE.MeshBasicMaterial({ map: gadgetCard(gad.icon, gad.name), color: '#3a3f48' });
      this.gadgetMats.set(gad.id, m);
      const card = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.78), m);
      card.position.set(wx + 0.07, 1.75, gb.z - 0.66 + i * 0.66);
      card.rotation.y = Math.PI / 2;
      this.furn.root.add(card);
    });

    // Étagères et caisses le long du mur sud.
    fu.prop({ kind: 'shelf', x: -66.4, z: z1 - t - 0.25, rot: Math.PI, length: 2.6, color: '#5b3a29' });
    fu.prop({ kind: 'crate', x: -63.6, z: z1 - t - 0.6 });
    fu.prop({ kind: 'crate', x: -62.5, z: z1 - t - 0.55, color: '#8f6a45' });
    const top = new THREE.Group();
    top.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.7), this.mat('#a2774f')));
    top.position.set(-63.55, f + 1.1, z1 - t - 0.6);
    top.rotation.y = 0.3;
    this.furn.static(top);
    fu.prop({ kind: 'poster', x: -62.4, z: z0 + t + 0.02, text: 'SUNSET MOTORS', color: '#a8462f' });
    fu.prop({ kind: 'plant', x: -69.3, z: z1 - t - 0.45 });
  }

  /* ------------------------------------------------------------------ */
  /* Le garage                                                           */
  /* ------------------------------------------------------------------ */

  private buildGarage(): void {
    const { x1, z0, z1, wall: t, floor: f } = HQ;
    const fu = new Furnishing(this.furn, f);
    const metal = this.mat(C.metal);
    const rubber = this.mat(C.rubber, 0.2);

    // Le pistolet à peinture : chariot, compresseur, pots de toutes les teintes.
    const ps = HQ.paintStation;
    this.block(ps.x - 0.55, ps.x + 0.55, f, f + 0.85, ps.z + 0.15, ps.z + 0.75, this.mat('#c94f3d', 0.35), true);
    this.block(ps.x - 0.6, ps.x + 0.6, f + 0.85, f + 0.9, ps.z + 0.1, ps.z + 0.8, metal);
    CAR_PAINTS.forEach((p, i) => {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.18, 10), this.mat(p.color, 0.4));
      can.position.set(ps.x - 0.45 + i * 0.18, f + 0.99, ps.z + 0.3);
      this.furn.static(can);
    });
    const gun = new THREE.Group();
    gun.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 10), this.mat('#d9dde6', 0.4)));
    const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.2), metal);
    nozzle.position.set(0, -0.02, -0.15);
    gun.add(nozzle);
    gun.position.set(ps.x + 0.3, f + 1.02, ps.z + 0.6);
    this.furn.static(gun);
    // Tuyau enroulé au mur.
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 20), this.mat('#e8b931', 0.35));
    hose.position.set(ps.x, 1.7, z1 - t - 0.04);
    this.furn.static(hose);
    this.sign('GARAGE', '#1c1630', '#f2c230', 2.4, 0.6, -57.0, 3.45, z1 - t - 0.02, Math.PI);

    // Piles de pneus et caisse à outils rouge.
    for (const [x, z, n] of [[-60.2, z1 - t - 0.5, 4], [-59.3, z1 - t - 0.5, 3], [-60.2, z0 + t + 0.6, 2]] as const) {
      for (let i = 0; i < n; i++) {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.13, 8, 16).rotateX(Math.PI / 2), rubber);
        tire.position.set(x, f + 0.13 + i * 0.26, z);
        this.furn.static(tire);
      }
      this.solid(x - 0.43, x + 0.43, f, f + n * 0.26, z - 0.43, z + 0.43);
    }
    this.block(-57.6, -56.4, f, f + 1.0, z0 + t, z0 + t + 0.55, this.mat('#c0392b', 0.35), true);
    for (const y of [0.3, 0.55, 0.8]) this.block(-57.5, -56.5, f + y, f + y + 0.04, z0 + t + 0.55, z0 + t + 0.58, metal);
    // Cric et tache d'huile sur l'emplacement.
    const stain = new THREE.Mesh(new THREE.CircleGeometry(0.7, 18).rotateX(-Math.PI / 2), this.mat('#4a4740', 0.2));
    stain.position.set(-56.4, f + 0.012, 1.2);
    stain.scale.set(1.3, 1, 0.8);
    this.furn.static(stain);
    fu.prop({ kind: 'cabinet', x: -54.4, z: z0 + t + 0.35, length: 2.2, color: '#6f8791' });
    fu.prop({ kind: 'poster', x: -59.2, z: z0 + t + 0.02, text: 'VITESSE MAX', color: '#2d2366' });
    // Les deux néons du garage (au-dessus de la porte, côté intérieur).
    this.block(x1 - t - 0.06, x1 - t, HQ.garageDoor.height + 0.55, HQ.garageDoor.height + 0.62, -0.6, 2.6, this.b.lampMat, false);
  }
}

/** Carte du tableau des gadgets : l'icône en grand, le nom dessous. */
function gadgetCard(icon: string, name: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f6eedc';
  g.fillRect(0, 0, 192, 256);
  g.strokeStyle = '#e8b931';
  g.lineWidth = 10;
  g.strokeRect(5, 5, 182, 246);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '96px sans-serif';
  g.fillText(icon, 96, 100);
  g.fillStyle = '#1c1630';
  g.font = '22px Bungee, sans-serif';
  const words = name.split(' ');
  const mid = Math.ceil(words.length / 2);
  g.fillText(words.slice(0, mid).join(' '), 96, 192, 176);
  g.fillText(words.slice(mid).join(' '), 96, 222, 176);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
