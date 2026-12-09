import * as THREE from 'three';
import { toon } from '../core/Toon';
import { DEPOT as D } from '../data/entrepot';
import { Builder, Door, textTexture } from '../heists/InteriorKit';
import { Furnishing } from '../heists/Furnishing';
import type { ExtraInteraction, InteriorContext, MissionInterior } from './types';

/**
 * L'intérieur de l'entrepôt n° 7 des Moretti (jalon 17), branché par `buildInterior` dans
 * `entrepot.ts`. `Port.ts` pose la coque (murs de tôle creux, voûte, portes roulantes) ; ici :
 *  - le doublage des murs, le sol de béton peint, le faux plafond, les poutres et les suspensions ;
 *  - la cage grillagée (sa porte et son cadenas), le bureau vitré, les rangées de caisses, le chariot ;
 *  - la caisse « OLIO D'OLIVA » (la cible) et la valise de montres, faites sur mesure ;
 *  - le reste du mobilier (`mission.props`) et le coffre (`mission.loot`), par l'ameublement partagé.
 */

/** Les butins construits ici (les autres passent par `Furnishing`). */
const OWN = new Set(['olio', 'montres']);

/** Une ouverture dans un mur : de `a` à `b` le long du mur, de `y0` à `y1` au-dessus du sol. */
interface Hole {
  a: number;
  b: number;
  y0: number;
  y1: number;
}

/** Petit générateur pseudo-aléatoire (décor identique d'une partie à l'autre). */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Grillage en losanges, transparent entre les fils. */
function chainLinkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#c9cfd4';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(64, 64);
  g.moveTo(64, 0);
  g.lineTo(0, 64);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Béton du sol : dalles avec joints et quelques taches. */
function concreteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#9b978d';
  g.fillRect(0, 0, 128, 128);
  const rnd = seeded(7);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(70,66,60,0.10)' : 'rgba(255,255,255,0.06)';
    g.beginPath();
    g.arc(rnd() * 128, rnd() * 128, 4 + rnd() * 12, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#7d796f';
  g.fillRect(0, 0, 128, 2);
  g.fillRect(0, 0, 2, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class DepotInterior implements MissionInterior {
  readonly serviceDoor: Door;
  /** La porte de la cage, fermée par un cadenas. */
  private readonly gate: Door;
  private readonly padlock: THREE.Object3D;
  private readonly b: Builder;
  private readonly f: Furnishing;
  /** Les butins faits ici : ce qui disparaît quand on les prend. */
  private readonly own = new Map<string, { item: THREE.Object3D; taken: boolean }>();
  private readonly cageMat: THREE.MeshBasicMaterial;

  constructor({ scene, physics, mission }: InteriorContext) {
    this.b = new Builder(scene, physics, 'interieur-entrepot');
    this.f = new Furnishing(this.b, D.floor);
    const tex = chainLinkTexture();
    this.cageMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
    this.buildShell();
    this.buildOffice();
    const cage = this.buildCage();
    this.gate = cage.door;
    this.padlock = cage.padlock;
    this.buildStacks();
    this.buildForklift(80.6, 120.6);
    this.serviceDoor = this.buildServiceDoor();
    this.buildCrate();
    this.buildWatches();
    for (const p of mission.props ?? []) this.f.prop(p);
    for (const l of mission.loot) if (!OWN.has(l.id)) this.f.add(l);
    // Le boîtier d'alarme, sur la tôle côté quai (face au sud).
    this.f.alarmBox(mission.alarm!, 0);
    this.b.finish();
    this.serviceDoor.set(false, true);
    this.gate.set(false, true);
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

  /** Cloison le long de X (épaisseur de z0 à z1) : face nord `north`, face sud `south`. */
  private wallX(z0: number, z1: number, x0: number, x1: number, y1: number, north: THREE.Material, south: THREE.Material, holes: Hole[] = []): void {
    const zm = (z0 + z1) / 2;
    this.slabs(x0, x1, D.floor, y1, holes, (a, c, ya, yb) => {
      this.b.block(a, c, ya, yb, z0, zm, north, false);
      this.b.block(a, c, ya, yb, zm, z1, south, false);
      this.b.physics.addStaticBox({ x: (a + c) / 2, y: (ya + yb) / 2, z: zm }, { x: (c - a) / 2, y: (yb - ya) / 2, z: (z1 - z0) / 2 });
    });
  }

  /** Cloison le long de Z (épaisseur de x0 à x1) : face ouest `west`, face est `east`. */
  private wallZ(x0: number, x1: number, z0: number, z1: number, y1: number, west: THREE.Material, east: THREE.Material, holes: Hole[] = []): void {
    const xm = (x0 + x1) / 2;
    this.slabs(z0, z1, D.floor, y1, holes, (a, c, ya, yb) => {
      this.b.block(x0, xm, ya, yb, a, c, west, false);
      this.b.block(xm, x1, ya, yb, a, c, east, false);
      this.b.physics.addStaticBox({ x: xm, y: (ya + yb) / 2, z: (a + c) / 2 }, { x: (x1 - x0) / 2, y: (yb - ya) / 2, z: (c - a) / 2 });
    });
  }

  /** Doublage, sol, plafond, poutres, fenêtres hautes et suspensions. */
  private buildShell(): void {
    const { b } = this;
    const t = D.wall;
    const ix0 = D.x0 + t;
    const ix1 = D.x1 - t;
    const iz0 = D.z0 + t;
    const iz1 = D.z1 - t;
    const top = D.ceiling;
    const lining = b.mat('#7d8b66', 0.45);
    const band = b.mat('#d9c79a', 0.35);
    const roller = b.mat('#8b8e86', 0.3);
    const steel = b.mat('#3a3f48', 0.3);
    // Le doublage (sans collision : la tôle de `Port.ts` arrête déjà tout).
    const sd = D.serviceDoor;
    const door: Hole = { a: sd.x - sd.width / 2, b: sd.x + sd.width / 2, y0: D.floor, y1: D.floor + sd.height };
    this.slabs(ix0, ix1, D.floor, top, [], (a, c, ya, yb) => b.block(a, c, ya, yb, iz0, iz0 + 0.02, lining, false));
    this.slabs(ix0, ix1, D.floor, top, [door], (a, c, ya, yb) => b.block(a, c, ya, yb, iz1 - 0.02, iz1, lining, false));
    b.block(ix0, ix0 + 0.02, D.floor, top, iz0, iz1, lining, false);
    b.block(ix1 - 0.02, ix1, D.floor, top, iz0, iz1, lining, false);
    // Bande crème à hauteur d'homme, tout autour.
    b.block(ix0, ix1, D.floor + 1.0, D.floor + 1.2, iz0 + 0.02, iz0 + 0.04, band, false);
    b.block(ix0, door.a, D.floor + 1.0, D.floor + 1.2, iz1 - 0.04, iz1 - 0.02, band, false);
    b.block(door.b, ix1, D.floor + 1.0, D.floor + 1.2, iz1 - 0.04, iz1 - 0.02, band, false);
    b.block(ix0 + 0.02, ix0 + 0.04, D.floor + 1.0, D.floor + 1.2, iz0, iz1, band, false);
    b.block(ix1 - 0.04, ix1 - 0.02, D.floor + 1.0, D.floor + 1.2, iz0, iz1, band, false);
    // Les portes roulantes et la porte de service nord, vues de dedans (fermées, verrouillées).
    const cx = (D.x0 + D.x1) / 2;
    const w = D.x1 - D.x0;
    for (const [x, z] of [[cx + w * 0.18, iz0 + 0.05], [cx - w * 0.18, iz1 - 0.05]] as const) {
      b.block(x - 4, x + 4, D.floor, D.floor + 5.85, z - 0.03, z + 0.03, roller, false);
      for (let y = 0.4; y < 5.8; y += 0.45) b.block(x - 4, x + 4, D.floor + y, D.floor + y + 0.06, z - 0.05, z + 0.05, steel, false);
      b.block(x - 4.2, x + 4.2, D.floor + 5.85, D.floor + 6.3, z - 0.15, z + 0.15, steel, false);
    }
    b.block(cx - w * 0.3 - 0.55, cx - w * 0.3 + 0.55, D.floor, D.floor + 2.2, iz0 + 0.02, iz0 + 0.08, b.mat('#3a3540', 0.3), false);
    // Fenêtres hautes (elles laissent passer le clair de lune).
    const pane = b.mat('#5a7aa6', 0.7);
    // (Mêmes places que les fenêtres de `Port.ts` : pas au-dessus des portes roulantes.)
    for (const [z, doorX] of [[iz0 + 0.05, cx + w * 0.18], [iz1 - 0.05, cx - w * 0.18]] as const) {
      for (let k = -2; k <= 2; k++) {
        const wx = cx + k * (w / 6);
        if (Math.abs(wx - doorX) < 4.8) continue;
        b.block(wx - 0.8, wx + 0.8, 7.45, 8.25, z - 0.03, z + 0.03, pane, false);
      }
    }
    // Sol de béton (une dalle physique sous tout le hangar) et lignes jaunes des allées.
    const conc = concreteTexture();
    conc.repeat.set((ix1 - ix0) / 4, (iz1 - iz0) / 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ix1 - ix0, iz1 - iz0).rotateX(-Math.PI / 2), b.mat('#ffffff', 0.25, conc));
    b.add(floor, (ix0 + ix1) / 2, D.floor + 0.003, (iz0 + iz1) / 2);
    b.physics.addStaticBox({ x: (D.x0 + D.x1) / 2, y: (0.15 + D.floor) / 2, z: (D.z0 + D.z1) / 2 }, { x: w / 2, y: (D.floor - 0.15) / 2, z: (D.z1 - D.z0) / 2 });
    const paint = b.mat('#e8b931', 0.35);
    const yl = D.floor + 0.006;
    b.block(ix0 + 0.6, ix1 - 0.6, D.floor, yl, 115.9, 116.05, paint, false);
    b.block(ix0 + 0.6, ix1 - 0.6, D.floor, yl, 123.9, 124.05, paint, false);
    b.block(77.4, 77.55, D.floor, yl, 116, 124, paint, false);
    // Hachures devant la porte de service.
    for (let i = 0; i < 5; i++) {
      const x = sd.x - 0.9 + i * 0.45;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.004, 1.2), paint);
      m.position.set(x, yl, iz1 - 0.8);
      m.rotation.y = 0.6;
      b.static(m);
    }
    // Faux plafond, fermes d'acier et suspensions.
    b.block(ix0, ix1, top, top + 0.05, iz0, iz1, b.mat('#606b52', 0.4), false);
    for (let x = D.x0 + 5; x < D.x1 - 1; x += 5) {
      b.block(x - 0.12, x + 0.12, top - 0.5, top, iz0, iz1, steel, false);
      b.block(x - 0.05, x + 0.05, top - 1.4, top - 0.5, (iz0 + iz1) / 2 - 0.05, (iz0 + iz1) / 2 + 0.05, steel, false);
    }
    b.block(ix0, ix1, top - 0.3, top, (iz0 + iz1) / 2 - 0.1, (iz0 + iz1) / 2 + 0.1, steel, false);
    const shade = b.mat('#2b5f4a', 0.3);
    const cone = new THREE.ConeGeometry(0.45, 0.4, 14, 1, true);
    const disc = new THREE.CircleGeometry(0.38, 16).rotateX(Math.PI / 2);
    for (const x of [61, 68, 75, 82]) {
      for (const z of [112, 120]) {
        if (x === 82 && z === 112) continue;
        const y = 6.4;
        b.block(x - 0.015, x + 0.015, y + 0.2, top, z - 0.015, z + 0.015, steel, false);
        const c = new THREE.Mesh(cone, shade);
        c.position.set(x, y, z);
        b.static(c);
        b.add(new THREE.Mesh(disc, b.lampMat), x, y - 0.19, z);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Le bureau des Moretti                                               */
  /* ------------------------------------------------------------------ */

  private buildOffice(): void {
    const { b } = this;
    const o = D.office;
    const outside = b.mat('#d9c79a', 0.3);
    const inside = b.mat('#8a5a3c', 0.28);
    const h = D.floor + o.height;
    const door: Hole = { a: o.door.x0, b: o.door.x1, y0: D.floor, y1: D.floor + 2.3 };
    const win: Hole = { a: 82.4, b: 84.8, y0: D.floor + 1.1, y1: D.floor + 2.3 };
    // Cloison sud (porte et fenêtre) et cloison ouest.
    this.wallX(o.z1 - 0.15, o.z1, o.x0, o.x1, h, inside, outside, [door, win]);
    this.wallZ(o.x0, o.x0 + 0.15, o.z0, o.z1 - 0.15, h, outside, inside);
    // Vitre de la fenêtre (elle n'arrête pas les regards, mais on ne passe pas).
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(win.b - win.a, win.y1 - win.y0, 0.04),
      new THREE.MeshBasicMaterial({ color: '#cdeeff', transparent: true, opacity: 0.25, depthWrite: false }),
    );
    b.add(glass, (win.a + win.b) / 2, (win.y0 + win.y1) / 2, o.z1 - 0.075);
    // Chapeau de la cloison et encadrement de la porte.
    const trim = b.mat('#2b2b33', 0.3);
    b.block(o.x0 - 0.04, o.x1, h, h + 0.08, o.z1 - 0.19, o.z1 + 0.04, trim, false);
    b.block(o.x0 - 0.04, o.x0 + 0.19, h, h + 0.08, o.z0, o.z1, trim, false);
    for (const x of [o.door.x0 - 0.08, o.door.x1]) b.block(x, x + 0.08, D.floor, D.floor + 2.38, o.z1 - 0.19, o.z1 + 0.04, trim, false);
    b.block(o.door.x0 - 0.08, o.door.x1 + 0.08, D.floor + 2.3, D.floor + 2.38, o.z1 - 0.19, o.z1 + 0.04, trim, false);
    // Plaque sur la porte.
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.32), new THREE.MeshBasicMaterial({ map: textTexture('BUREAU', '#2b2b33', '#e8b931', 256, 64) }));
    b.add(plate, (o.door.x0 + o.door.x1) / 2, D.floor + 2.62, o.z1 + 0.05);
    // Linoléum du bureau.
    const lino = new THREE.Mesh(new THREE.PlaneGeometry(o.x1 - o.x0 - 0.15, o.z1 - o.z0 - 0.15).rotateX(-Math.PI / 2), b.mat('#7a2b2b', 0.25));
    b.add(lino, (o.x0 + 0.15 + o.x1) / 2, D.floor + 0.006, (o.z0 + o.z1 - 0.15) / 2);
    // Une chaise derrière la table, et le calendrier « OLIO MORETTI » (affiche) au mur.
    const chair = b.mat('#2b2440', 0.3);
    b.block(81.5, 82.1, D.floor, D.floor + 0.5, 109.3, 109.9, chair);
    b.block(81.5, 82.1, D.floor + 0.5, D.floor + 1.1, 109.25, 109.35, chair, false);
  }

  /* ------------------------------------------------------------------ */
  /* La cage grillagée                                                   */
  /* ------------------------------------------------------------------ */

  /** Un pan de grillage de (x0, z0) à (x1, z1), avec son cadre et sa collision. */
  private fence(x0: number, z0: number, x1: number, z1: number): void {
    const { b } = this;
    const c = D.cage;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const tex = (this.cageMat.map as THREE.Texture).clone();
    tex.needsUpdate = true;
    tex.repeat.set(len / 0.35, c.height / 0.35);
    const mat = this.cageMat.clone();
    mat.map = tex;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, c.height), mat);
    panel.rotation.y = Math.atan2(z1 - z0, x1 - x0) * -1;
    b.add(panel, (x0 + x1) / 2, D.floor + c.height / 2, (z0 + z1) / 2);
    const steel = b.mat('#5b6168', 0.3);
    const lo = Math.min(x0, x1);
    const hi = Math.max(x0, x1);
    const zl = Math.min(z0, z1);
    const zh = Math.max(z0, z1);
    // Cadre haut et bas, poteaux aux bouts.
    for (const y of [D.floor + 0.05, D.floor + c.height - 0.05]) b.block(lo - 0.04, hi + 0.04, y - 0.04, y + 0.04, zl - 0.04, zh + 0.04, steel, false);
    for (const [px, pz] of [[x0, z0], [x1, z1]]) b.block(px - 0.06, px + 0.06, D.floor, D.floor + c.height, pz - 0.06, pz + 0.06, steel, false);
    b.physics.addStaticBox({ x: (x0 + x1) / 2, y: D.floor + c.height / 2, z: (z0 + z1) / 2 }, { x: (hi - lo) / 2 + 0.05, y: c.height / 2, z: (zh - zl) / 2 + 0.05 });
  }

  private buildCage(): { door: Door; padlock: THREE.Object3D } {
    const c = D.cage;
    // Côté est et côté sud (de part et d'autre de la porte).
    this.fence(c.x1, c.z0, c.x1, c.z1);
    this.fence(c.x0, c.z1, c.gate.x0, c.z1);
    this.fence(c.gate.x1, c.z1, c.x1, c.z1);
    // Panneau « PRIVÉ » sur le grillage.
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.36), new THREE.MeshBasicMaterial({ map: textTexture('PRIVATO', '#ffffff', '#c8243a', 256, 92) }));
    this.b.add(sign, c.x1 - 0.9, D.floor + 1.6, c.z1 + 0.03);
    // La porte : un cadre d'acier garni de grillage ; elle s'ouvre vers l'intérieur de la cage.
    const gw = c.gate.x1 - c.gate.x0;
    const gh = 2.3;
    const leaf = new THREE.Group();
    const tex = (this.cageMat.map as THREE.Texture).clone();
    tex.needsUpdate = true;
    tex.repeat.set(gw / 0.35, gh / 0.35);
    const mat = this.cageMat.clone();
    mat.map = tex;
    leaf.add(new THREE.Mesh(new THREE.PlaneGeometry(gw - 0.08, gh - 0.08), mat));
    const steel = toon('#5b6168');
    for (const [w, h, x, y] of [[gw, 0.06, 0, gh / 2 - 0.03], [gw, 0.06, 0, -gh / 2 + 0.03], [0.06, gh, -gw / 2 + 0.03, 0], [0.06, gh, gw / 2 - 0.03, 0]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), steel);
      bar.position.set(x, y, 0);
      leaf.add(bar);
    }
    // Chaîne et gros cadenas, côté entrepôt (+Z).
    const lock = new THREE.Group();
    lock.position.set(gw / 2 - 0.1, -0.05, 0.07);
    lock.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.07), toon('#c9a227')));
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 6, 12, Math.PI), toon('#9aa3a8'));
    shackle.position.y = 0.09;
    lock.add(shackle);
    const chain = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.04), toon('#9aa3a8'));
    chain.position.set(0.06, 0.25, -0.02);
    lock.add(chain);
    leaf.add(lock);
    const door = new Door(
      this.b.root, new THREE.Vector3(c.gate.x0, D.floor, c.z1), gw, gh, (Math.PI / 2) * 0.9, leaf,
      this.b.physics.addStaticBox({ x: (c.gate.x0 + c.gate.x1) / 2, y: D.floor + gh / 2, z: c.z1 }, { x: gw / 2, y: gh / 2, z: 0.08 }),
    );
    // Au-dessus de la porte, le grillage continue jusqu'en haut.
    this.b.block(c.gate.x0, c.gate.x1, D.floor + gh, D.floor + gh + 0.06, c.z1 - 0.04, c.z1 + 0.04, this.b.mat('#5b6168', 0.3), false);
    const topTex = (this.cageMat.map as THREE.Texture).clone();
    topTex.needsUpdate = true;
    topTex.repeat.set(gw / 0.35, (c.height - gh) / 0.35);
    const topMat = this.cageMat.clone();
    topMat.map = topTex;
    const top = new THREE.Mesh(new THREE.PlaneGeometry(gw, c.height - gh), topMat);
    this.b.add(top, (c.gate.x0 + c.gate.x1) / 2, D.floor + (gh + c.height) / 2, c.z1);
    // Le toit grillagé de la cage (on n'escalade pas) : on voit à travers.
    const roofTex = (this.cageMat.map as THREE.Texture).clone();
    roofTex.needsUpdate = true;
    roofTex.repeat.set((c.x1 - c.x0) / 0.35, (c.z1 - c.z0) / 0.35);
    const roofMat = this.cageMat.clone();
    roofMat.map = roofTex;
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(c.x1 - c.x0, c.z1 - c.z0).rotateX(-Math.PI / 2), roofMat);
    this.b.add(roof, (c.x0 + c.x1) / 2, D.floor + c.height, (c.z0 + c.z1) / 2);
    return { door, padlock: lock };
  }

  /* ------------------------------------------------------------------ */
  /* Caisses, chariot, butin sur mesure                                  */
  /* ------------------------------------------------------------------ */

  /** Une caisse de bois (lattes et pochoir « OLIO ») posée à (x, y, z). */
  private woodCrate(x: number, y: number, z: number, s: number, tone: string, stencil: THREE.Material | null, rot = 0): void {
    const { b } = this;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rot;
    const wood = b.mat(tone, 0.28);
    const dark = b.mat('#5b3a29', 0.28);
    const body = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), wood);
    body.position.y = s / 2;
    g.add(body);
    // Lattes de renfort sur les quatre faces.
    for (const k of [-1, 1]) {
      for (const [w, d, px, pz] of [[s + 0.02, 0.08, 0, k * (s / 2)], [0.08, s + 0.02, k * (s / 2), 0]]) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), dark);
        slat.position.set(px, k > 0 ? s - 0.08 : 0.08, pz);
        g.add(slat);
      }
    }
    if (stencil) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.8, s * 0.32), stencil);
      p.position.set(0, s * 0.55, s / 2 + 0.012);
      g.add(p);
    }
    b.static(g);
  }

  /** Les rangées de caisses : deux ou trois de haut, une collision par rangée. */
  private buildStacks(): void {
    const rnd = seeded(17);
    const stencil = new THREE.MeshBasicMaterial({ map: textTexture('OLIO', '#2b2b33', '#c49a64', 256, 96) });
    const tones = ['#b98a55', '#a87650', '#c49a64', '#9a6a45'];
    for (const s of D.stacks) {
      const size = 1.45;
      const n = Math.floor((s.x1 - s.x0) / (size + 0.05));
      let tallest = 0;
      for (let i = 0; i < n; i++) {
        for (const zz of [s.z0 + size / 2 + 0.02, s.z1 - size / 2 - 0.02]) {
          const high = 1 + Math.floor(rnd() * 2.2);
          tallest = Math.max(tallest, high);
          for (let k = 0; k < high; k++) {
            const x = s.x0 + size / 2 + 0.03 + i * (size + 0.05) + (rnd() - 0.5) * 0.08;
            this.woodCrate(x, D.floor + k * size, zz, size, tones[Math.floor(rnd() * tones.length)], zz > (s.z0 + s.z1) / 2 ? stencil : null, (rnd() - 0.5) * 0.08);
          }
        }
      }
      // Palettes sous les caisses.
      this.b.block(s.x0, s.x1, D.floor, D.floor + 0.12, s.z0, s.z1, this.b.mat('#8f6a42', 0.25), false);
      this.b.physics.addStaticBox(
        { x: (s.x0 + s.x1) / 2, y: D.floor + (tallest * size) / 2, z: (s.z0 + s.z1) / 2 },
        { x: (s.x1 - s.x0) / 2, y: (tallest * size) / 2, z: (s.z1 - s.z0) / 2 },
      );
    }
  }

  /** Le chariot élévateur, garé dans l'allée est (fourches baissées). */
  private buildForklift(x: number, z: number): void {
    const { b } = this;
    const g = new THREE.Group();
    g.position.set(x, D.floor, z);
    g.rotation.y = Math.PI;
    const yellow = b.mat('#e8b931', 0.3);
    const dark = b.mat('#2b2b33', 0.3);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(px, py, pz);
      g.add(mesh);
    };
    add(new THREE.BoxGeometry(1.2, 0.9, 2.0), yellow, 0, 0.75, 0);
    add(new THREE.BoxGeometry(1.1, 0.5, 0.6), dark, 0, 0.6, -1.0);
    add(new THREE.BoxGeometry(0.5, 0.5, 0.5), dark, 0, 1.45, -0.2);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.06, 2.0, 0.06), dark, s * 0.55, 2.0, -0.2);
      add(new THREE.BoxGeometry(0.06, 2.0, 0.06), dark, s * 0.55, 2.0, 0.6);
      add(new THREE.BoxGeometry(0.1, 2.6, 0.12), dark, s * 0.4, 1.3, 1.05);
      add(new THREE.BoxGeometry(0.12, 0.06, 1.1), b.mat('#9aa3a8', 0.3), s * 0.3, 0.06, 1.6);
      for (const wz of [-0.6, 0.6]) add(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 14).rotateZ(Math.PI / 2), dark, s * 0.62, 0.3, wz);
    }
    add(new THREE.BoxGeometry(1.2, 0.06, 1.0), dark, 0, 3.0, 0.2);
    b.static(g);
    b.physics.addStaticBox({ x, y: D.floor + 0.9, z: z - 0.25 }, { x: 0.7, y: 0.9, z: 1.6 });
  }

  /** La cible : une caisse ouverte « OLIO D'OLIVA » sur sa palette, les lingots dedans. */
  private buildCrate(): void {
    const { b } = this;
    const { x, z } = D.crate;
    const wood = b.mat('#c49a64', 0.3);
    const dark = b.mat('#5b3a29', 0.3);
    const w = 1.5;
    const h = 0.9;
    const d = 1.0;
    const y = D.floor + 0.14;
    b.block(x - w / 2 - 0.05, x + w / 2 + 0.05, D.floor, y, z - d / 2 - 0.05, z + d / 2 + 0.05, b.mat('#8f6a42', 0.25), false);
    // Les quatre côtés et le fond (la caisse est ouverte), le couvercle posé contre.
    b.block(x - w / 2, x + w / 2, y, y + 0.06, z - d / 2, z + d / 2, wood, false);
    b.block(x - w / 2, x + w / 2, y, y + h, z - d / 2, z - d / 2 + 0.06, wood, false);
    b.block(x - w / 2, x + w / 2, y, y + h, z + d / 2 - 0.06, z + d / 2, wood, false);
    b.block(x - w / 2, x - w / 2 + 0.06, y, y + h, z - d / 2, z + d / 2, wood, false);
    b.block(x + w / 2 - 0.06, x + w / 2, y, y + h, z - d / 2, z + d / 2, wood, false);
    for (const yy of [y + 0.1, y + h - 0.1]) b.block(x - w / 2 - 0.02, x + w / 2 + 0.02, yy - 0.05, yy + 0.05, z + d / 2, z + d / 2 + 0.03, dark, false);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), wood);
    lid.position.set(x + w / 2 + 0.35, y + d / 2 - 0.05, z + 0.2);
    lid.rotation.z = 1.25;
    b.static(lid);
    b.physics.addStaticBox({ x, y: y + h / 2, z }, { x: w / 2, y: h / 2, z: d / 2 });
    // Le pochoir, face à la porte de la cage.
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.34), new THREE.MeshBasicMaterial({ map: textTexture('OLIO D\'OLIVA', '#2b5f4a', '#c49a64', 512, 128) }));
    b.add(label, x, y + h * 0.55, z + d / 2 + 0.035);
    // Les lingots : fausses bouteilles de paille dessus, l'or dessous.
    const item = new THREE.Group();
    const gold = new THREE.MeshToonMaterial({ color: '#f2c14e', emissive: '#c9a227', emissiveIntensity: 0.55 });
    const bar = new THREE.BoxGeometry(0.28, 0.1, 0.14);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        for (let k = 0; k < 2; k++) {
          const m = new THREE.Mesh(bar, gold);
          m.position.set(-0.48 + col * 0.32, 0.05 + k * 0.1, -0.3 + row * 0.3);
          m.rotation.y = k * 0.06;
          item.add(m);
        }
      }
    }
    const straw = new THREE.MeshToonMaterial({ color: '#e7d08a', emissive: '#e7d08a', emissiveIntensity: 0.3 });
    for (const [px, pz] of [[-0.5, 0.32], [0.45, -0.3], [0.5, 0.3]]) {
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.42, 10), straw);
      bottle.position.set(px, 0.32, pz);
      bottle.rotation.z = 0.5;
      item.add(bottle);
    }
    b.add(item, x, y + h - 0.32, z);
    this.own.set('olio', { item, taken: false });
  }

  /** La valise de montres, sur une caisse près des portes roulantes. */
  private buildWatches(): void {
    const { b } = this;
    const x = 71.2;
    const z = 111.2;
    this.woodCrate(x, D.floor, z, 1.0, '#a87650', null);
    b.physics.addStaticBox({ x, y: D.floor + 0.5, z }, { x: 0.5, y: 0.5, z: 0.5 });
    const leather = b.mat('#3d1830', 0.3);
    const top = D.floor + 1.0;
    b.block(x - 0.4, x + 0.4, top, top + 0.1, z - 0.25, z + 0.25, leather, false);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.06), leather);
    lid.position.set(x, top + 0.3, z - 0.28);
    lid.rotation.x = -0.25;
    b.static(lid);
    const item = new THREE.Group();
    const gold = new THREE.MeshToonMaterial({ color: '#f2c14e', emissive: '#c9a227', emissiveIntensity: 0.5 });
    const face = new THREE.MeshBasicMaterial({ color: '#f6f0e4' });
    for (let i = 0; i < 6; i++) {
      const px = -0.27 + (i % 3) * 0.27;
      const pz = i < 3 ? -0.08 : 0.1;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 16).rotateX(Math.PI / 2), gold);
      ring.position.set(px, 0.02, pz);
      item.add(ring);
      const dial = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16).rotateX(-Math.PI / 2), face);
      dial.position.set(px, 0.025, pz);
      item.add(dial);
    }
    b.add(item, x, top + 0.1, z);
    this.own.set('montres', { item, taken: false });
  }

  /** La porte de service, côté quai : acier gris, barre antipanique, s'ouvre vers l'intérieur. */
  private buildServiceDoor(): Door {
    const sd = D.serviceDoor;
    const h = sd.height;
    const leaf = new THREE.Group();
    leaf.add(new THREE.Mesh(new THREE.BoxGeometry(sd.width - 0.04, h - 0.02, 0.08), this.b.mat('#3a3540', 0.3)));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(sd.width - 0.3, 0.08, 0.08), this.b.mat('#9aa3a8', 0.35));
    bar.position.set(0, -0.1, -0.08);
    leaf.add(bar);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.06), this.b.mat('#9aa3a8', 0.35));
    knob.position.set(sd.width / 2 - 0.15, -0.1, 0.07);
    leaf.add(knob);
    const zc = D.z1 - D.wall / 2;
    return new Door(
      this.b.root, new THREE.Vector3(sd.x - sd.width / 2, D.floor, zc), sd.width, h, (Math.PI / 2) * 0.92, leaf,
      this.b.physics.addStaticBox({ x: sd.x, y: D.floor + h / 2, z: zc }, { x: sd.width / 2, y: h / 2, z: 0.1 }),
    );
  }

  /* ------------------------------------------------------------------ */
  /* MissionInterior                                                     */
  /* ------------------------------------------------------------------ */

  /** L'entrepôt n'ouvre jamais au public : veilleuses, toujours. */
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
    this.gate.set(false, true);
    this.padlock.visible = true;
  }

  update(dt: number): void {
    this.serviceDoor.update(dt);
    this.gate.update(dt);
    this.f.update(dt);
  }

  /** La porte de la cage : on coupe le cadenas de l'entrepôt, ou on l'ouvre de dedans. */
  interaction(p: THREE.Vector3): ExtraInteraction | null {
    if (this.gate.isOpen) return null;
    const c = D.cage;
    const gx = (c.gate.x0 + c.gate.x1) / 2;
    if (Math.abs(p.x - gx) > 1.1) return null;
    const open = () => {
      this.padlock.visible = false;
      this.gate.set(true);
    };
    if (p.z > c.z1 && p.z - c.z1 < 1.8) return { id: 'cage', label: 'Couper le <b>cadenas</b> de la cage', hold: 1.8, run: open };
    if (p.z < c.z1 && c.z1 - p.z < 1.8) return { id: 'cage-in', label: 'Ouvrir la <b>cage</b>', hold: 0, run: open };
    return null;
  }
}

/** Le hook `buildInterior` de la mission. */
export function buildDepotInterior(ctx: InteriorContext): MissionInterior {
  return new DepotInterior(ctx);
}
