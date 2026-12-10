import * as THREE from 'three';
import { COUNT as K } from '../data/comptage';
import { Builder, Door, checkerTexture, textTexture } from '../heists/InteriorKit';
import { Furnishing } from '../heists/Furnishing';
import { GLOW_LAYER } from '../world/NightLights';
import type { ExtraInteraction, HeistActions, InteriorContext, MissionInterior, Waypoint } from './types';
import type { Stealth } from '../stealth/Stealth';

/**
 * La salle de comptage du Royal Flamingo (jalon 20), branchée par `buildInterior` dans
 * `missions/casino.ts`. La salle de jeu (`casino/CasinoInterior.ts`) s'arrête au mur du fond
 * (x 238) ; on construit ici la bande de service derrière elle :
 *  - les murs extérieurs (nord, est, sud avec la porte de service), sols, plafond bas ;
 *  - le vestiaire des vigiles (casiers, banc, machine à café), le dos de la porte « PRIVÉ » ;
 *  - le bureau de la sécurité : le mur d'écrans et le pupitre (grille, caméras) ;
 *  - la grille d'acier, et la salle de comptage : tables, compteuses, chariots de la recette.
 */

/** Les butins construits ici (le coffre de la sécurité passe par l'ameublement partagé). */
const OWN = new Set(['recette', 'jetons', 'liasses']);

/** Place un objet et le renvoie (pratique pour les petites pièces). */
function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

/** Une ouverture dans un mur : de `a` à `b` le long du mur, de `y0` à `y1`. */
interface Hole {
  a: number;
  b: number;
  y0: number;
  y1: number;
}

/** Les écrans de surveillance : vues de caméra en noir et blanc, une par case. */
function screenTexture(label: string, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#9fb8b0';
  g.fillRect(0, 0, 128, 96);
  // Une perspective de couloir ou de salle, très simple, et des silhouettes.
  g.strokeStyle = '#4a5f5a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 96);
  g.lineTo(40 + (seed % 3) * 8, 40);
  g.lineTo(88 - (seed % 2) * 10, 40);
  g.lineTo(128, 96);
  g.stroke();
  g.fillStyle = '#3c4d49';
  for (let i = 0; i < 1 + (seed % 3); i++) g.fillRect(30 + i * 26 + seed * 3, 50 + (i % 2) * 6, 8, 22);
  // Lignes de balayage.
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < 96; y += 4) g.fillRect(0, y, 128, 2);
  g.fillStyle = '#1c1630';
  g.font = 'bold 12px monospace';
  g.fillText(label, 5, 14);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CountingRoom implements MissionInterior {
  readonly serviceDoor: Door;
  private readonly b: Builder;
  private readonly f: Furnishing;
  private readonly heist: HeistActions;
  private readonly stealth: Stealth;
  /** Les butins faits ici : ce qui disparaît quand on les prend. */
  private readonly own = new Map<string, { item: THREE.Object3D; taken: boolean }>();
  /** La grille d'acier : barreaux qui montent, et la collision qu'on coupe. */
  private readonly grille = new THREE.Group();
  private grilleCollider!: ReturnType<Builder['physics']['addStaticBox']>;
  private grilleOpen = false;
  private grilleY = 0;
  /** Les voyants du pupitre (grille, caméras) et les écrans qui grésillent. */
  private grilleLed!: THREE.MeshBasicMaterial;
  private camLed!: THREE.MeshBasicMaterial;
  private readonly screens: THREE.MeshBasicMaterial[] = [];
  private camerasOff = false;
  private time = 0;

  constructor({ scene, physics, mission, heist, stealth }: InteriorContext) {
    this.heist = heist;
    this.stealth = stealth;
    this.b = new Builder(scene, physics, 'interieur-comptage');
    this.f = new Furnishing(this.b, K.floor);
    this.buildShell();
    this.buildPartitions();
    this.buildLockerRoom();
    this.buildSecurity();
    this.buildCountingTables();
    this.buildCarts();
    this.serviceDoor = this.buildServiceDoor();
    for (const p of mission.props ?? []) this.f.prop(p);
    for (const l of mission.loot) if (!OWN.has(l.id)) this.f.add(l);
    // Le boîtier d'alarme, sur le mur de la rue de traverse (face au sud).
    this.f.alarmBox(mission.alarm!, 0);
    this.b.finish();
    this.serviceDoor.set(false, true);
    this.setOpen(false);
  }

  /* ------------------------------------------------------------------ */
  /* Murs                                                                */
  /* ------------------------------------------------------------------ */

  /** Découpe un pan de `from` à `to` (et de `y0` à `y1`) autour de ses ouvertures. */
  private slabs(from: number, to: number, y0: number, y1: number, holes: Hole[], put: (a: number, c: number, ya: number, yb: number) => void): void {
    let at = from;
    for (const h of [...holes].sort((p, q) => p.a - q.a)) {
      if (h.a > at) put(at, h.a, y0, y1);
      if (h.y0 > y0) put(h.a, h.b, y0, h.y0);
      if (h.y1 < y1) put(h.a, h.b, h.y1, y1);
      at = h.b;
    }
    if (at < to) put(at, to, y0, y1);
  }

  /** Mur le long de X (épaisseur de z0 à z1) : face nord `north`, face sud `south`. */
  private wallX(z0: number, z1: number, x0: number, x1: number, y0: number, y1: number, north: THREE.Material, south: THREE.Material, holes: Hole[] = []): void {
    const zm = (z0 + z1) / 2;
    this.slabs(x0, x1, y0, y1, holes, (a, c, ya, yb) => {
      this.b.block(a, c, ya, yb, z0, zm, north, false);
      this.b.block(a, c, ya, yb, zm, z1, south, false);
      this.b.physics.addStaticBox({ x: (a + c) / 2, y: (ya + yb) / 2, z: zm }, { x: (c - a) / 2, y: (yb - ya) / 2, z: (z1 - z0) / 2 });
    });
  }

  /** Une plaque de texte (face vers +Z, puis tournée de `rot`). */
  private plate(text: string, fg: string, bg: string, w: number, h: number, x: number, y: number, z: number, rot: number): void {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(text, fg, bg, 512, Math.round((512 * h) / w)) }));
    m.rotation.y = rot;
    this.b.add(m, x, y, z);
  }

  /** Les murs extérieurs, les sols, le plafond et les plafonniers. */
  private buildShell(): void {
    const { b } = this;
    const t = K.wall;
    const f = K.floor;
    const top = K.upper;
    const ix1 = K.x1 - t;
    const iz0 = K.z0 + t;
    const iz1 = K.z1 - t;
    // Dehors : le même rose que la façade du casino ; dedans : peinture de service.
    const outer = b.mat('#ff8fb4', 0.3);
    const plinth = b.mat('#c25c83', 0.3);
    const service = b.mat('#c9c2ad', 0.4);
    const security = b.mat('#8a9a8c', 0.4);
    const counting = b.mat('#6f8a7a', 0.4);

    // --- Mur sud (rue de traverse) : la porte de service du vestiaire --------------------------
    const bd = K.backDoor;
    const door: Hole = { a: bd.x - bd.width / 2, b: bd.x + bd.width / 2, y0: 0, y1: bd.height };
    this.wallX(iz1, K.z1, K.x0, K.x1, 0, top, service, outer, [door]);
    const dark = b.mat('#3a2a3e', 0.3);
    b.block(door.a - 0.12, door.a, 0, bd.height + 0.12, K.z1, K.z1 + 0.05, dark, false);
    b.block(door.b, door.b + 0.12, 0, bd.height + 0.12, K.z1, K.z1 + 0.05, dark, false);
    b.block(door.a - 0.12, door.b + 0.12, bd.height, bd.height + 0.12, K.z1, K.z1 + 0.05, dark, false);
    b.block(door.a - 0.4, door.b + 0.4, bd.height + 0.35, bd.height + 0.45, K.z1, K.z1 + 0.7, b.mat('#2ec4b6', 0.35), false);
    b.block(K.x0, door.a - 0.12, 0, 0.5, K.z1, K.z1 + 0.06, plinth, false);
    b.block(door.b + 0.12, K.x1, 0, 0.5, K.z1, K.z1 + 0.06, plinth, false);
    this.plate('PERSONNEL', '#fff3d1', '#2a1838', 0.9, 0.22, bd.x, bd.height + 0.25, K.z1 + 0.06, 0);

    // --- Mur nord et flanc est -------------------------------------------------------------------
    this.wallX(K.z0, iz0, K.x0, K.x1, 0, top, outer, counting);
    const east = (z0: number, z1: number, inside: THREE.Material) => {
      b.block(ix1, (ix1 + K.x1) / 2, 0, top, z0, z1, inside, false);
      b.block((ix1 + K.x1) / 2, K.x1, 0, top, z0, z1, outer, false);
    };
    east(K.z0, K.grilleWall.z, counting);
    east(K.grilleWall.z, K.lockerWall.z, security);
    east(K.lockerWall.z, K.z1, service);
    b.physics.addStaticBox({ x: (ix1 + K.x1) / 2, y: top / 2, z: 0 }, { x: t / 2, y: top / 2, z: (K.z1 - K.z0) / 2 });
    b.block(K.x1, K.x1 + 0.06, 0, 0.5, K.z0, K.z1, plinth, false);
    b.block(K.x0, K.x1, 0, 0.5, K.z0 - 0.06, K.z0, plinth, false);

    // Le dos du mur du fond de la salle de jeu (il existe déjà, avec sa collision) : on le peint.
    const west = (z0: number, z1: number, m: THREE.Material) => b.block(K.x0, K.x0 + 0.03, f, K.ceiling, z0, z1, m, false);
    west(iz0, K.grilleWall.z, counting);
    west(K.grilleWall.z, K.lockerWall.z, security);
    west(K.lockerWall.z, iz1, service);

    // --- Sols ----------------------------------------------------------------------------------
    const floor = (x0: number, x1: number, z0: number, z1: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), m);
      b.add(mesh, (x0 + x1) / 2, f + 0.006, (z0 + z1) / 2);
    };
    b.block(K.x0, ix1, 0, f, iz0, iz1, b.mat('#5a5560', 0.3));
    const lino = checkerTexture('#d8d2c0', '#5a6b78');
    lino.repeat.set((ix1 - K.x0) / 1.2, (iz1 - K.lockerWall.z) / 1.2);
    floor(K.x0, ix1, K.lockerWall.z, iz1, b.mat('#ffffff', 0.35, lino));
    floor(K.x0, ix1, K.grilleWall.z, K.lockerWall.z, b.mat('#55606b', 0.35));
    floor(K.x0, ix1, iz0, K.grilleWall.z, b.mat('#2f6b4f', 0.35));

    // --- Plafond bas, et plafonniers ------------------------------------------------------------
    b.block(K.x0, ix1, K.ceiling, K.ceiling + 0.05, iz0, iz1, b.mat('#e6e0cf', 0.4), false);
    const disc = new THREE.CircleGeometry(0.28, 16).rotateX(Math.PI / 2);
    const rim = b.mat('#9aa3a8', 0.4);
    for (const [x, z] of [[242, 13], [242, 3], [240.2, -9], [243.8, -9], [242, -15]]) {
      b.add(new THREE.Mesh(disc, b.lampMat), x, K.ceiling - 0.01, z);
      b.block(x - 0.34, x + 0.34, K.ceiling - 0.05, K.ceiling, z - 0.34, z + 0.34, rim, false);
    }
  }

  /** Les deux cloisons : la porte du vestiaire, et la grille d'acier de la salle de comptage. */
  private buildPartitions(): void {
    const { b } = this;
    const f = K.floor;
    const ix1 = K.x1 - K.wall;
    const service = b.mat('#c9c2ad', 0.4);
    const security = b.mat('#8a9a8c', 0.4);
    const counting = b.mat('#6f8a7a', 0.4);

    // Vestiaire / sécurité : un simple passage (porte ouverte).
    const lw = K.lockerWall;
    const ld: Hole = { a: lw.door.x0, b: lw.door.x1, y0: f, y1: f + 2.3 };
    this.wallX(lw.z - lw.thick / 2, lw.z + lw.thick / 2, K.x0, ix1, f, K.ceiling, security, service, [ld]);
    this.plate('SÉCURITÉ', '#fff3d1', '#2a1838', 0.9, 0.22, (ld.a + ld.b) / 2, f + 2.55, lw.z + lw.thick / 2 + 0.01, 0);

    // Sécurité / comptage : un mur épais, percé pour la grille.
    const gw = K.grilleWall;
    const gd: Hole = { a: gw.gate.x0, b: gw.gate.x1, y0: f, y1: f + 2.4 };
    this.wallX(gw.z - gw.thick / 2, gw.z + gw.thick / 2, K.x0, ix1, f, K.ceiling, counting, security, [gd]);
    this.plate('SALLE DE COMPTAGE', '#1c1630', '#e8b931', 1.6, 0.26, (gd.a + gd.b) / 2, f + 2.7, gw.z + gw.thick / 2 + 0.01, 0);
    // Rails de la grille.
    const steel = b.mat('#4f565d', 0.35);
    for (const x of [gd.a, gd.b]) b.block(x - 0.06, x + 0.06, f, f + 2.4, gw.z - 0.05, gw.z + 0.05, steel, false);

    // La grille : barreaux verticaux et traverses (elle monte dans le mur quand on l'ouvre).
    const bar = b.mat('#3a3f46', 0.35);
    const w = gd.b - gd.a;
    for (let x = 0.1; x < w; x += 0.16) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.36, 0.04), bar);
      m.position.set(x - w / 2, 1.18, 0);
      this.grille.add(m);
    }
    for (const y of [0.15, 1.2, 2.25]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.06, 0.06), bar);
      m.position.set(0, y, 0);
      this.grille.add(m);
    }
    this.b.add(this.grille, (gd.a + gd.b) / 2, f, gw.z);
    this.grilleCollider = b.physics.addStaticBox({ x: (gd.a + gd.b) / 2, y: f + 1.2, z: gw.z }, { x: w / 2, y: 1.2, z: 0.08 });
  }

  /* ------------------------------------------------------------------ */
  /* Le vestiaire des vigiles                                            */
  /* ------------------------------------------------------------------ */

  private buildLockerRoom(): void {
    const { b } = this;
    const f = K.floor;
    // Les casiers, contre le mur est (portes tournées vers l'ouest).
    const lk = K.lockers;
    const colors = ['#6b7f8f', '#5d7080'];
    let i = 0;
    for (let z = lk.z0; z < lk.z1 - 0.1; z += 0.6) {
      b.block(lk.x - 0.25, lk.x + 0.3, f, f + 1.9, z, z + 0.58, b.mat(colors[i++ % 2], 0.35));
      b.block(lk.x - 0.27, lk.x - 0.25, f + 1.55, f + 1.7, z + 0.15, z + 0.43, b.mat('#2b2b33', 0.3), false);
      b.block(lk.x - 0.28, lk.x - 0.25, f + 0.95, f + 1.1, z + 0.46, z + 0.5, b.mat('#c9a227', 0.45), false);
    }
    // Le banc, au milieu.
    const wood = b.mat('#8a5a3a', 0.35);
    b.block(243.6, 244.0, f + 0.4, f + 0.48, 10.0, 14.0, wood);
    for (const z of [10.2, 13.8]) b.block(243.7, 243.9, f, f + 0.4, z - 0.08, z + 0.08, b.mat('#3a3f46', 0.3), false);
    // La machine à café, contre le mur ouest (là où Max vient se servir).
    const tableTop = b.mat('#5b3a29', 0.35);
    b.block(K.x0 + 0.05, K.x0 + 0.65, f, f + 0.95, 10.0, 11.2, tableTop);
    b.block(K.x0 + 0.12, K.x0 + 0.55, f + 0.95, f + 1.5, 10.2, 10.65, b.mat('#b0b7bc', 0.4), false);
    b.block(K.x0 + 0.5, K.x0 + 0.56, f + 1.2, f + 1.32, 10.3, 10.55, b.mat('#e63946', 0.5), false);
    for (const z of [10.85, 11.0]) b.block(K.x0 + 0.3, K.x0 + 0.4, f + 0.95, f + 1.05, z - 0.05, z + 0.05, b.mat('#fff7e0', 0.4), false);
    // Le dos de la porte « PRIVÉ » de la salle de jeu (fermée de ce côté-ci, au verrou).
    const pz = 9;
    b.block(K.x0, K.x0 + 0.08, f, f + 2.45, pz - 0.7, pz + 0.7, b.mat('#3d3d4d', 0.3), false);
    b.block(K.x0 + 0.08, K.x0 + 0.14, f + 1.0, f + 1.1, pz + 0.2, pz + 0.55, b.mat('#c9a227', 0.45), false);
    // Patère et imperméables.
    b.block(K.x0 + 0.05, K.x0 + 0.12, f + 1.7, f + 1.76, 14.6, 16.6, wood, false);
    for (const [z, c] of [[15.0, '#2a1838'], [15.7, '#7a1f3d'], [16.3, '#4a4f5a']] as const) {
      b.block(K.x0 + 0.1, K.x0 + 0.35, f + 0.8, f + 1.7, z - 0.22, z + 0.22, b.mat(c, 0.3), false);
    }
  }

  /* ------------------------------------------------------------------ */
  /* La sécurité : le mur d'écrans et le pupitre                         */
  /* ------------------------------------------------------------------ */

  private buildSecurity(): void {
    const { b } = this;
    const f = K.floor;
    const ix1 = K.x1 - K.wall;
    const sc = K.screens;
    // Le mur d'écrans (3 × 2), dans un caisson sombre.
    b.block(ix1 - 0.3, ix1, f + 1.15, f + 2.95, sc.z0 - 0.1, sc.z1 + 0.1, b.mat('#2b2b33', 0.3), false);
    const labels = ['CAM 1', 'CAM 2', 'CAM 3', 'SALLE', 'CAISSE', 'PARKING'];
    const w = (sc.z1 - sc.z0) / 3;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const mat = new THREE.MeshBasicMaterial({ map: screenTexture(labels[row * 3 + col], row * 3 + col) });
        this.screens.push(mat);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.12, 0.72), mat);
        m.rotation.y = -Math.PI / 2;
        this.b.add(m, ix1 - 0.31, f + 1.65 + row * 0.85, sc.z0 + w * (col + 0.5));
      }
    }
    // Le pupitre : un meuble incliné, le levier de la grille, l'interrupteur des caméras.
    const c = K.console;
    const desk = b.mat('#4a4f5a', 0.35);
    b.block(c.x - 0.35, c.x + 0.35, f, f + 0.85, c.z - 1.2, c.z + 1.2, desk);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 2.4), b.mat('#6b7280', 0.4));
    top.rotation.z = -0.25;
    top.position.set(c.x, f + 0.92, c.z);
    b.static(top);
    const led = (color: string, z: number) => {
      const m = new THREE.MeshBasicMaterial({ color });
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), m);
      s.layers.enable(GLOW_LAYER);
      this.b.add(s, c.x - 0.12, f + 0.98, z);
      return m;
    };
    this.grilleLed = led('#ff2a3d', c.z - 0.6);
    this.camLed = led('#ff2a3d', c.z + 0.6);
    // Un gros levier rouge (grille) et des rangées de boutons.
    b.block(c.x - 0.05, c.x + 0.05, f + 0.95, f + 1.3, c.z - 0.35, c.z - 0.29, b.mat('#2b2b33', 0.3), false);
    b.static(at(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), b.mat('#e63946', 0.5)), c.x, f + 1.33, c.z - 0.32));
    for (let k = 0; k < 6; k++) {
      b.static(at(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.06), b.mat(['#ffe066', '#2ec4b6', '#ff8c42'][k % 3], 0.5)), c.x + 0.05, f + 0.96, c.z + 0.05 + k * 0.1));
    }
    this.plate('GRILLE', '#fff3d1', '#2a1838', 0.34, 0.08, c.x - 0.2, f + 0.86, c.z - 0.6, -Math.PI / 2);
    this.plate('CAMÉRAS', '#fff3d1', '#2a1838', 0.34, 0.08, c.x - 0.2, f + 0.86, c.z + 0.6, -Math.PI / 2);
    // Le fauteuil du chef.
    const chair = b.mat('#7a1f3d', 0.35);
    b.block(c.x - 1.25, c.x - 0.8, f + 0.42, f + 0.52, c.z + 1.3, c.z + 1.75, chair, false);
    b.block(c.x - 1.3, c.x - 1.22, f + 0.52, f + 1.1, c.z + 1.3, c.z + 1.75, chair, false);
  }

  /* ------------------------------------------------------------------ */
  /* La salle de comptage                                                */
  /* ------------------------------------------------------------------ */

  private buildCountingTables(): void {
    const { b } = this;
    const f = K.floor;
    const felt = b.mat('#2f6b4f', 0.35);
    const wood = b.mat('#5b3a29', 0.35);
    const machine = b.mat('#c9c2ad', 0.4);
    const bill = b.mat('#8fc98a', 0.4);
    for (const t of K.tables) {
      b.block(t.x - 0.55, t.x + 0.55, f, f + 0.82, t.z0, t.z1, wood);
      b.block(t.x - 0.6, t.x + 0.6, f + 0.82, f + 0.88, t.z0 - 0.05, t.z1 + 0.05, felt, false);
      // Compteuses de billets et petites piles, le long de la table.
      for (let z = t.z0 + 0.8; z < t.z1 - 0.5; z += 2.0) {
        b.block(t.x - 0.2, t.x + 0.2, f + 0.88, f + 1.12, z - 0.18, z + 0.18, machine, false);
        b.block(t.x - 0.12, t.x + 0.12, f + 1.12, f + 1.16, z - 0.1, z + 0.1, bill, false);
      }
      // Les chaises des comptables, de chaque côté.
      for (const s of [-1, 1]) {
        for (let z = t.z0 + 1.0; z < t.z1 - 0.5; z += 2.0) {
          b.block(t.x + s * 0.95 - 0.2, t.x + s * 0.95 + 0.2, f + 0.42, f + 0.48, z - 0.2, z + 0.2, b.mat('#7a1f3d', 0.35), false);
        }
      }
    }
    // Les jetons : deux mallettes de plaques colorées sur la table ouest.
    const jetons = new THREE.Group();
    const t0 = K.tables[0];
    const colors = ['#e63946', '#2ec4b6', '#ffe066', '#1c1630', '#ff8fb4'];
    for (let k = 0; k < 2; k++) {
      const z = -9.3 + k * 0.9;
      jetons.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.7), b.mat('#2b2b33', 0.3)), 0, 0.04, z));
      for (let r = 0; r < 5; r++) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 10), b.mat(colors[r], 0.45));
        stack.rotation.x = Math.PI / 2;
        stack.position.set(-0.18 + r * 0.09, 0.13, z);
        jetons.add(stack);
      }
    }
    this.b.add(jetons, t0.x + 0.2, f + 0.88, 0);
    this.own.set('jetons', { item: jetons, taken: false });
    // Les liasses comptées : des piles bien rangées sur la table est.
    const liasses = new THREE.Group();
    const t1 = K.tables[1];
    for (let k = 0; k < 6; k++) {
      const h = 0.1 + (k % 3) * 0.05;
      liasses.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.2, h, 0.1), bill), (k % 2) * 0.24, h / 2, -9.4 + Math.floor(k / 2) * 0.3));
    }
    this.b.add(liasses, t1.x - 0.3, f + 0.88, 0);
    this.own.set('liasses', { item: liasses, taken: false });
    // Une horloge, sur le mur nord.
    this.plate('LUNDI : FOURGON 7 H', '#fff3d1', '#7a1f3d', 1.4, 0.24, 242, f + 2.6, K.z0 + K.wall + 0.01, 0);
  }

  /** Les trois chariots de la recette, chargés de sacs de toile marqués « RF ». */
  private buildCarts(): void {
    const { b } = this;
    const f = K.floor;
    const recette = new THREE.Group();
    const steel = b.mat('#9aa3a8', 0.4);
    const sack = b.mat('#d8c9a0', 0.4);
    const tag = new THREE.MeshBasicMaterial({ map: textTexture('RF', '#7a1f3d', '#d8c9a0', 64, 64) });
    for (const x of K.carts.xs) {
      const z = K.carts.z;
      b.block(x - 0.55, x + 0.55, f + 0.3, f + 0.36, z - 0.45, z + 0.45, steel);
      for (const [dx, dz] of [[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.4], [0.5, 0.4]]) {
        b.block(x + dx - 0.03, x + dx + 0.03, f + 0.06, f + 1.0, z + dz - 0.03, z + dz + 0.03, steel, false);
        b.static(at(new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), b.mat('#2b2b33', 0.3)), x + dx, f + 0.06, z + dz));
      }
      // Les sacs (ce qui part avec Johnny).
      for (let k = 0; k < 4; k++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), sack);
        s.scale.set(1, 1.15, 0.9);
        s.position.set(x - 0.24 + (k % 2) * 0.48, f + 0.62 + Math.floor(k / 2) * 0.32, z - 0.18 + (k % 2) * 0.3);
        recette.add(s);
        const t = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), tag);
        t.position.set(s.position.x, s.position.y, s.position.z + 0.23);
        recette.add(t);
      }
    }
    this.b.add(recette, 0, 0, 0);
    this.own.set('recette', { item: recette, taken: false });
  }

  private buildServiceDoor(): Door {
    const bd = K.backDoor;
    const h = bd.height - K.floor;
    const leaf = new THREE.Group();
    leaf.add(new THREE.Mesh(new THREE.BoxGeometry(bd.width - 0.04, h - 0.02, 0.08), this.b.mat('#2a1838', 0.35)));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bd.width - 0.3, 0.08, 0.08), this.b.mat('#c9a227', 0.45));
    bar.position.set(0, -0.1, -0.08);
    leaf.add(bar);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.06), this.b.mat('#c9a227', 0.45));
    knob.position.set(bd.width / 2 - 0.15, -0.1, 0.07);
    leaf.add(knob);
    const zc = K.z1 - K.wall / 2;
    return new Door(
      this.b.root, new THREE.Vector3(bd.x - bd.width / 2, K.floor, zc), bd.width, h, (Math.PI / 2) * 0.92, leaf,
      this.b.physics.addStaticBox({ x: bd.x, y: bd.height / 2, z: zc }, { x: bd.width / 2, y: bd.height / 2, z: 0.1 }),
    );
  }

  /* ------------------------------------------------------------------ */
  /* Le pupitre : grille et caméras                                      */
  /* ------------------------------------------------------------------ */

  private inside(p: THREE.Vector3): boolean {
    return p.x > K.x0 && p.x < K.x1 && p.z > K.z0 && p.z < K.z1;
  }

  private setGrille(open: boolean, instant = false): void {
    this.grilleOpen = open;
    this.grilleCollider.setEnabled(!open);
    this.grilleLed.color.set(open ? '#3ddc84' : '#ff2a3d');
    if (instant) {
      this.grilleY = open ? 2.2 : 0;
      this.grille.position.y = K.floor + this.grilleY;
    }
  }

  private setCameras(off: boolean): void {
    this.camerasOff = off;
    this.camLed.color.set(off ? '#3ddc84' : '#ff2a3d');
    // Les deux caméras de la salle de comptage (pas celle du vestiaire).
    this.stealth.disableCameras(new THREE.Vector3(242, 0, -10), 9, off ? 3600 : 0);
  }

  objective(): string | null {
    if (!this.heist.active()) return null;
    const { pos, driving } = this.heist.johnny();
    if (driving || !this.inside(pos) || this.grilleOpen) return null;
    return 'Ouvre la <b>grille</b> au <b>pupitre de la sécurité</b> (attends que Max parte au café).';
  }

  waypoint(): Waypoint | null {
    if (!this.heist.active() || this.grilleOpen) return null;
    const { pos } = this.heist.johnny();
    if (!this.inside(pos)) return null;
    return { x: K.console.x - 0.9, z: K.console.z, icon: '🎛️', label: 'Pupitre de la sécurité' };
  }

  /** Le pupitre (caméras, puis grille) et la grille fermée. */
  interaction(p: THREE.Vector3): ExtraInteraction | null {
    if (!this.heist.active()) return null;
    const c = K.console;
    if (Math.hypot(p.x - (c.x - 0.75), p.z - c.z) < 1.2) {
      if (!this.camerasOff) {
        return {
          id: 'cameras',
          label: 'Couper les <b>caméras</b> de la salle de comptage',
          hold: 1.0,
          run: () => {
            this.heist.crime(p.x, p.z);
            this.setCameras(true);
            this.heist.toast('📹 Caméras de la salle de comptage : <b>coupées</b>', 2400);
            this.heist.radio(['Les écrans de la salle de comptage sont noirs. Max croira à une panne. La grille, maintenant : le levier rouge.']);
          },
        };
      }
      if (!this.grilleOpen) {
        return {
          id: 'grille',
          label: 'Lever la <b>grille</b> de la salle de comptage',
          hold: 1.6,
          run: () => {
            this.heist.crime(p.x, p.z);
            this.setGrille(true);
            this.heist.toast('🔓 Grille de la salle de comptage : <b>levée</b>', 2400);
            this.heist.radio(['Ça grince, mais elle monte. La recette est sur les chariots, au fond. Attention à Lucky.']);
          },
        };
      }
    }
    const g = K.grilleWall;
    if (!this.grilleOpen && Math.hypot(p.x - (g.gate.x0 + g.gate.x1) / 2, p.z - (g.z + 0.6)) < 1.1 && p.z > g.z) {
      return {
        id: 'grille-fermee',
        label: '<b>Grille</b> de la salle de comptage : fermée',
        hold: 0,
        run: () => this.heist.radio(['Pas de serrure de ce côté : elle se lève depuis le pupitre, devant les écrans.']),
      };
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* MissionInterior                                                     */
  /* ------------------------------------------------------------------ */

  /** La salle de comptage n'ouvre jamais pour nous : veilleuses, toujours. */
  setOpen(open: boolean): void {
    this.b.setLevel(open);
  }

  isTaken(id: string): boolean {
    const o = this.own.get(id);
    return o ? o.taken : this.f.isTaken(id);
  }

  take(id: string): void {
    const o = this.own.get(id);
    if (!o) {
      this.f.take(id);
      return;
    }
    o.taken = true;
    o.item.visible = false;
  }

  isUnlocked(id: string): boolean {
    return this.f.isUnlocked(id);
  }

  unlock(id: string): void {
    this.f.unlock(id);
  }

  setAlarmCut(cut: boolean): void {
    this.f.setAlarmCut(cut);
  }

  reset(): void {
    this.f.reset();
    for (const o of this.own.values()) {
      o.taken = false;
      o.item.visible = true;
    }
    this.serviceDoor.set(false, true);
    this.setGrille(false, true);
    if (this.camerasOff) this.setCameras(false);
  }

  update(dt: number): void {
    this.time += dt;
    this.serviceDoor.update(dt);
    this.f.update(dt);
    // La grille monte (ou redescend) doucement.
    const goal = this.grilleOpen ? 2.2 : 0;
    if (this.grilleY !== goal) {
      this.grilleY += Math.sign(goal - this.grilleY) * Math.min(Math.abs(goal - this.grilleY), dt * 1.1);
      this.grille.position.y = K.floor + this.grilleY;
    }
    // Les écrans grésillent ; ceux des caméras coupées restent noirs.
    const k = Math.floor(this.time * 8);
    for (let i = 0; i < this.screens.length; i++) {
      const dead = this.camerasOff && i < 2;
      const v = dead ? 0.08 : 0.85 + ((k + i * 7) % 5) * 0.03;
      this.screens[i].color.setRGB(v, v, v);
    }
  }
}

/** Le hook `buildInterior` de la mission. */
export function buildCountingRoom(ctx: InteriorContext): MissionInterior {
  return new CountingRoom(ctx);
}
