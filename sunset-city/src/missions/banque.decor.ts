import * as THREE from 'three';
import { toon } from '../core/Toon';
import { PALETTE } from '../data/palette';
import { BANK as K } from '../data/banque';
import { Builder, Door, checkerTexture, parquetTexture, textTexture } from '../heists/InteriorKit';
import { Furnishing } from '../heists/Furnishing';
import { GLOW_LAYER } from '../world/NightLights';
import type { ExtraInteraction, HeistActions, InteriorContext, MissionInterior } from './types';
import type { Stealth } from '../stealth/Stealth';

/**
 * L'intérieur de la Bank of Sunset City (jalon 18), branché par `buildInterior` dans
 * `banque.ts`. Le bâtiment de `downtown.ts` est creux au rez-de-chaussée : on pose ici
 *  - les quatre murs (façade de grès dehors, marbre, boiseries ou béton dedans), sols et plafonds ;
 *  - le hall, les guichets vitrés, l'espace des employés, le couloir, le bureau du directeur ;
 *  - la chambre forte : murs épais, porte ronde (combinaison ou perceuse), lingots, coffrets, liasses ;
 *  - les lasers devant la porte ronde, et leur boîtier dans le bureau du directeur.
 * Le petit coffre du directeur et le mobilier courant passent par l'ameublement partagé.
 */

/** Les butins construits ici (les autres passent par `Furnishing`). */
const OWN = new Set(['lingots', 'coffrets', 'liasses']);

const NORTH = Math.PI;

/** Une ouverture dans un mur : de `a` à `b` le long du mur, de `y0` à `y1`. */
interface Hole {
  a: number;
  b: number;
  y0: number;
  y1: number;
}

/** Le mur des coffrets des clients : une grille de petites portes numérotées. */
function depositTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#5d646b';
  g.fillRect(0, 0, 256, 256);
  let n = 101;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const x = col * 32 + 2;
      const y = row * 32 + 2;
      g.fillStyle = '#9aa3a8';
      g.fillRect(x, y, 28, 28);
      g.fillStyle = '#7d868c';
      g.fillRect(x + 2, y + 22, 24, 4);
      // Serrure et numéro.
      g.fillStyle = '#c9a227';
      g.beginPath();
      g.arc(x + 20, y + 13, 3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#2b2b33';
      g.font = 'bold 8px sans-serif';
      g.fillText(String(n++), x + 3, y + 10);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Une horloge de hall (cadran crème, aiguilles sur 11 h 50). */
function clockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c9a227';
  g.beginPath();
  g.arc(64, 64, 62, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff7e0';
  g.beginPath();
  g.arc(64, 64, 54, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#2b2b33';
  g.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.lineWidth = i % 3 === 0 ? 5 : 2;
    g.beginPath();
    g.moveTo(64 + Math.sin(a) * 44, 64 - Math.cos(a) * 44);
    g.lineTo(64 + Math.sin(a) * 50, 64 - Math.cos(a) * 50);
    g.stroke();
  }
  for (const [a, l, w] of [[-0.17, 28, 6], [Math.PI * 1.67, 42, 3]] as const) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(64, 64);
    g.lineTo(64 + Math.sin(a) * l, 64 - Math.cos(a) * l);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BankInterior implements MissionInterior {
  readonly serviceDoor: Door;
  private readonly b: Builder;
  private readonly f: Furnishing;
  private readonly heist: HeistActions;
  private readonly stealth: Stealth;
  /** Les butins faits ici : ce qui disparaît quand on les prend. */
  private readonly own = new Map<string, { item: THREE.Object3D; taken: boolean }>();
  /** La porte ronde de la chambre forte. */
  private readonly vaultDoor: Door;
  private readonly wheel: THREE.Object3D;
  /** Les lasers : rayons, lueur au sol, et le boîtier qui les commande. */
  private readonly lasers = new THREE.Group();
  private readonly laserMat = new THREE.MeshBasicMaterial({ color: '#ff2a3d', transparent: true, opacity: 0.85, depthWrite: false });
  private readonly glowMat = new THREE.MeshBasicMaterial({ color: '#ff2a3d', transparent: true, opacity: 0.12, depthWrite: false });
  private readonly breakerLed: THREE.Mesh;
  private readonly lever: THREE.Object3D;

  /** État du casse : lasers allumés, alarme des lasers partie, combinaison connue. */
  private lasersOn = true;
  private tripped = false;
  private codeKnown = false;
  private time = 0;
  private flash = 0;

  constructor({ scene, physics, mission, heist, stealth }: InteriorContext) {
    this.heist = heist;
    this.stealth = stealth;
    this.b = new Builder(scene, physics, 'interieur-banque');
    this.f = new Furnishing(this.b, K.floor);
    this.buildShell();
    this.buildRooms();
    this.buildCounters();
    this.buildHall();
    const vault = this.buildVaultDoor();
    this.vaultDoor = vault.door;
    this.wheel = vault.wheel;
    this.buildVault();
    this.buildLasers();
    const breaker = this.buildBreaker();
    this.breakerLed = breaker.led;
    this.lever = breaker.lever;
    this.serviceDoor = this.buildServiceDoor();
    for (const p of mission.props ?? []) this.f.prop(p);
    for (const l of mission.loot) if (!OWN.has(l.id)) this.f.add(l);
    // Le boîtier d'alarme, sur le mur de la ruelle (face au nord).
    this.f.alarmBox(mission.alarm!, Math.PI);
    this.b.finish();
    this.serviceDoor.set(false, true);
    this.vaultDoor.set(false, true);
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

  /** Mur le long de Z (épaisseur de x0 à x1) : face ouest `west`, face est `east`. */
  private wallZ(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, west: THREE.Material, east: THREE.Material, holes: Hole[] = []): void {
    const xm = (x0 + x1) / 2;
    this.slabs(z0, z1, y0, y1, holes, (a, c, ya, yb) => {
      this.b.block(x0, xm, ya, yb, a, c, west, false);
      this.b.block(xm, x1, ya, yb, a, c, east, false);
      this.b.physics.addStaticBox({ x: xm, y: (ya + yb) / 2, z: (a + c) / 2 }, { x: (x1 - x0) / 2, y: (yb - ya) / 2, z: (c - a) / 2 });
    });
  }

  /** Une plaque de texte (face vers +Z, puis tournée de `rot`). */
  private plate(text: string, fg: string, bg: string, w: number, h: number, x: number, y: number, z: number, rot: number): void {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(text, fg, bg, 512, Math.round((512 * h) / w)) }));
    m.rotation.y = rot;
    this.b.add(m, x, y, z);
  }

  /** Les quatre murs extérieurs, les sols, le plafond et les plafonniers. */
  private buildShell(): void {
    const { b } = this;
    const t = K.wall;
    const f = K.floor;
    const top = K.upper;
    const ix0 = K.x0 + t;
    const ix1 = K.x1 - t;
    const iz0 = K.z0 + t;
    const iz1 = K.z1 - t;
    const outer = b.mat(PALETTE.sand, 0.3);
    const plinth = b.mat('#a88a5f', 0.3);
    const cream = b.mat('#efe0bd', 0.42);
    const corridor = b.mat('#b9b4a6', 0.42);
    const panel = b.mat('#7a4a2e', 0.4);
    const concrete = b.mat('#7d848b', 0.4);

    // --- Mur nord (ruelle) : béton côté chambre forte, porte de service sur le couloir ---------
    const bd = K.backDoor;
    const door: Hole = { a: bd.x - bd.width / 2, b: bd.x + bd.width / 2, y0: 0, y1: bd.height };
    this.wallX(K.z0, iz0, K.x0, K.vault.x1 + K.vault.wall, 0, top, outer, concrete);
    this.wallX(K.z0, iz0, K.vault.x1 + K.vault.wall, K.office.x0 + K.office.wall, 0, top, outer, corridor, [door]);
    this.wallX(K.z0, iz0, K.office.x0 + K.office.wall, K.x1, 0, top, outer, panel);
    // Encadrement sombre de la porte, soubassement, petit auvent et plaque.
    const dark = toon('#6b5a4a');
    b.block(door.a - 0.12, door.a, 0, bd.height + 0.12, K.z0 - 0.05, K.z0, dark, false);
    b.block(door.b, door.b + 0.12, 0, bd.height + 0.12, K.z0 - 0.05, K.z0, dark, false);
    b.block(door.a - 0.12, door.b + 0.12, bd.height, bd.height + 0.12, K.z0 - 0.05, K.z0, dark, false);
    b.block(door.a - 0.4, door.b + 0.4, bd.height + 0.35, bd.height + 0.45, K.z0 - 0.7, K.z0, toon('#3a6b5a'), false);
    b.block(K.x0, door.a - 0.12, 0, 0.5, K.z0 - 0.06, K.z0, plinth, false);
    b.block(door.b + 0.12, K.x1, 0, 0.5, K.z0 - 0.06, K.z0, plinth, false);
    this.plate('LIVRAISONS', '#fff7e0', '#3a6b5a', 0.9, 0.22, bd.x, bd.height + 0.25, K.z0 - 0.06, Math.PI);

    // --- Murs est et ouest -----------------------------------------------------------------------
    const pz = K.partition.z;
    this.wallZ(K.x0, ix0, K.z0, K.vault.z1, 0, top, outer, concrete);
    this.wallZ(K.x0, ix0, K.vault.z1, K.z1, 0, top, outer, cream);
    this.wallZ(ix1, K.x1, K.z0, pz, 0, top, panel, outer);
    this.wallZ(ix1, K.x1, pz, K.z1, 0, top, cream, outer);
    b.block(K.x1, K.x1 + 0.06, 0, 0.5, K.z0, K.z1, plinth, false);
    // Fenêtres à barreaux sur le flanc est (fausses : vitres sombres et grilles).
    const pane = b.mat('#3d4f7a', 0.6);
    const iron = b.mat('#2b2b33', 0.3);
    for (const zc of [13.2, 16.2]) {
      b.block(K.x1, K.x1 + 0.03, 1.2, 3.6, zc - 0.9, zc + 0.9, pane, false);
      b.block(K.x1, K.x1 + 0.08, 1.1, 1.2, zc - 1.0, zc + 1.0, plinth, false);
      for (let k = -2; k <= 2; k++) b.block(K.x1 + 0.03, K.x1 + 0.07, 1.2, 3.6, zc + k * 0.36 - 0.02, zc + k * 0.36 + 0.02, iron, false);
      b.block(ix1 - 0.03, ix1, 1.2, 3.6, zc - 0.9, zc + 0.9, pane, false);
    }

    // --- Façade (rue) : mur plein, grande porte fermée, deux hautes fenêtres -------------------
    this.wallX(iz1, K.z1, K.x0, K.x1, 0, top, cream, outer);
    const wood = b.mat('#5b3a29', 0.35);
    const brass = b.mat(PALETTE.mustard, 0.45);
    const fd = K.frontDoor;
    const fl = fd.x - fd.width / 2;
    const fr = fd.x + fd.width / 2;
    b.block(fl - 0.12, fr + 0.12, f, f + fd.height + 0.12, iz1 - 0.1, iz1, wood, false);
    b.block(fd.x - 0.02, fd.x + 0.02, f, f + fd.height, iz1 - 0.13, iz1 - 0.1, brass, false);
    for (const s of [-1, 1]) {
      b.block(fd.x + s * 0.18 - 0.03, fd.x + s * 0.18 + 0.03, f + 1.3, f + 1.9, iz1 - 0.16, iz1 - 0.1, brass, false);
      for (const y of [0.6, 2.4]) b.block(Math.min(fd.x + s * 0.2, fd.x + s * 1.3), Math.max(fd.x + s * 0.2, fd.x + s * 1.3), f + y, f + y + 1.2, iz1 - 0.12, iz1 - 0.1, b.mat('#4a2e20', 0.35), false);
    }
    this.plate('FERMÉ', '#fff7e0', '#8a1f2e', 0.8, 0.26, fd.x, f + 2.1, iz1 - 0.14, NORTH);
    for (const xc of [16.68, 25.32]) {
      b.block(xc - 1.2, xc + 1.2, 1.0, 3.6, K.z1, K.z1 + 0.03, pane, false);
      b.block(xc - 1.3, xc + 1.3, 0.9, 1.0, K.z1, K.z1 + 0.1, plinth, false);
      b.block(xc - 1.2, xc + 1.2, 1.0, 3.6, iz1 - 0.03, iz1, pane, false);
      for (let k = -2; k <= 2; k++) b.block(xc + k * 0.45 - 0.02, xc + k * 0.45 + 0.02, 1.0, 3.6, iz1 - 0.07, iz1 - 0.03, brass, false);
    }
    b.block(K.x0, K.x1, 0, 0.5, K.z1, K.z1 + 0.06, plinth, false);

    // --- Sols -----------------------------------------------------------------------------------
    const marble = checkerTexture('#efe6d6', '#6b2b3a');
    marble.repeat.set((ix1 - ix0) / 1.6, (iz1 - K.counter.z0) / 1.6);
    const floor = (x0: number, x1: number, z0: number, z1: number, m: THREE.Material, dy = 0.006) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), m);
      b.add(mesh, (x0 + x1) / 2, f + dy, (z0 + z1) / 2);
    };
    floor(ix0, ix1, K.counter.z0, iz1, b.mat('#ffffff', 0.35, marble));
    floor(ix0, ix1, pz + 0.1, K.counter.z0, b.mat('#4a5a7a', 0.35));
    floor(K.vault.x1 + K.vault.wall, K.office.x0, iz0, pz - 0.1, b.mat('#8d8a80', 0.35));
    const parquet = parquetTexture();
    parquet.repeat.set((ix1 - K.office.x0) / 1.5, (pz - iz0) / 1.5);
    floor(K.office.x0 + K.office.wall, ix1, iz0, pz - 0.1, b.mat('#ffffff', 0.32, parquet));
    floor(ix0, K.vault.x1, iz0, K.vault.z1, b.mat('#6c737b', 0.38));
    // Les plaques rivetées du sol de la chambre forte.
    const seam = b.mat('#4f565d', 0.35);
    for (let x = ix0 + 1.2; x < K.vault.x1; x += 1.2) b.block(x - 0.02, x + 0.02, f, f + 0.012, iz0, K.vault.z1, seam, false);
    for (let z = iz0 + 1.2; z < K.vault.z1; z += 1.2) b.block(ix0, K.vault.x1, f, f + 0.012, z - 0.02, z + 0.02, seam, false);

    // --- Plafond, moulures du hall, plafonniers -----------------------------------------------
    b.block(ix0, ix1, K.ceiling, K.ceiling + 0.05, iz0, iz1, b.mat('#f3ead6', 0.4), false);
    const gold = b.mat('#c9a227', 0.45);
    b.block(ix0, ix0 + 0.06, K.ceiling - 0.2, K.ceiling, K.counter.z1, iz1, gold, false);
    b.block(ix1 - 0.06, ix1, K.ceiling - 0.2, K.ceiling, K.counter.z1, iz1, gold, false);
    b.block(ix0, ix1, K.ceiling - 0.2, K.ceiling, iz1 - 0.06, iz1, gold, false);
    const disc = new THREE.CircleGeometry(0.3, 18).rotateX(Math.PI / 2);
    for (const [x, z] of [[21.7, 5.2], [27, 5.4], [15.6, 5.2], [15.5, 9.6], [21, 9.6], [26.5, 9.6], [21, 14.6]]) {
      b.add(new THREE.Mesh(disc, b.lampMat), x, K.ceiling - 0.01, z);
      b.block(x - 0.36, x + 0.36, K.ceiling - 0.05, K.ceiling, z - 0.36, z + 0.36, gold, false);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Cloisons : chambre forte, couloir, bureau, espace des employés      */
  /* ------------------------------------------------------------------ */

  private buildRooms(): void {
    const { b } = this;
    const f = K.floor;
    const ceil = K.ceiling;
    const v = K.vault;
    const concrete = b.mat('#7d848b', 0.4);
    const corridor = b.mat('#b9b4a6', 0.42);
    const staff = b.mat('#d9cfae', 0.42);
    const panel = b.mat('#7a4a2e', 0.4);
    const pz = K.partition.z;
    const vx = v.x1 + v.wall;

    // Le mur est de la chambre forte (40 cm de béton), percé pour la porte ronde.
    const vd: Hole = { a: v.door.z0, b: v.door.z1, y0: f, y1: f + v.door.height };
    this.wallZ(v.x1, vx, K.z0 + K.wall, v.z1, f, ceil, concrete, corridor, [vd]);
    // Son mur sud, jusqu'à la cloison des employés.
    this.wallX(v.z1, pz + 0.1, K.x0 + K.wall, vx, f, ceil, concrete, staff);
    // La cloison du couloir et du bureau (côté employés), avec la porte du couloir.
    const pd: Hole = { a: K.partition.door.x0, b: K.partition.door.x1, y0: f, y1: f + 2.4 };
    this.wallX(pz - 0.1, pz + 0.1, vx, K.office.x0 + K.office.wall, f, ceil, corridor, staff, [pd]);
    this.wallX(pz - 0.1, pz + 0.1, K.office.x0 + K.office.wall, K.x1 - K.wall, f, ceil, panel, staff);
    // La cloison du bureau du directeur, avec sa porte (ouverte, la nuit).
    const od: Hole = { a: K.office.door.z0, b: K.office.door.z1, y0: f, y1: f + 2.3 };
    this.wallZ(K.office.x0, K.office.x0 + K.office.wall, K.z0 + K.wall, pz - 0.1, f, ceil, corridor, panel, [od]);

    // Chambranles de laiton et plaques.
    const brass = b.mat(PALETTE.mustard, 0.45);
    for (const x of [pd.a - 0.08, pd.b]) b.block(x, x + 0.08, f, f + 2.48, pz + 0.1, pz + 0.14, brass, false);
    b.block(pd.a - 0.08, pd.b + 0.08, f + 2.4, f + 2.48, pz + 0.1, pz + 0.14, brass, false);
    this.plate('PERSONNEL AUTORISÉ', '#fff7e0', '#2d2366', 1.5, 0.3, (pd.a + pd.b) / 2, f + 2.75, pz + 0.15, 0);
    for (const z of [od.a - 0.08, od.b]) b.block(K.office.x0 - 0.04, K.office.x0, f, f + 2.38, z, z + 0.08, brass, false);
    b.block(K.office.x0 - 0.04, K.office.x0, f + 2.3, f + 2.38, od.a - 0.08, od.b + 0.08, brass, false);
    this.plate('DIRECTION', '#2b2b33', '#e8c76a', 1.0, 0.24, K.office.x0 - 0.05, f + 2.62, (od.a + od.b) / 2, -Math.PI / 2);
    this.plate('CHAMBRE FORTE', '#fff7e0', '#4f5d63', 1.6, 0.3, vx + 0.02, f + 2.95, (v.door.z0 + v.door.z1) / 2, Math.PI / 2);

    // Boiseries du bureau (lambris bas) et fauteuil du directeur.
    const dark = b.mat('#4a2e20', 0.35);
    b.block(K.office.x0 + K.office.wall, K.x1 - K.wall, f, f + 1.0, K.z0 + K.wall, K.z0 + K.wall + 0.03, dark, false);
    b.block(K.x1 - K.wall - 0.03, K.x1 - K.wall, f, f + 1.0, K.z0 + K.wall, pz - 0.1, dark, false);
    const leather = b.mat('#3d1830', 0.35);
    b.block(K.desk.x - 0.35, K.desk.x + 0.35, f, f + 0.5, K.desk.z - 1.05, K.desk.z - 0.45, leather);
    b.block(K.desk.x - 0.35, K.desk.x + 0.35, f + 0.5, f + 1.35, K.desk.z - 1.1, K.desk.z - 0.98, leather, false);

    // L'espace des employés : chaises, classeurs, et le panneau de la direction.
    const chair = b.mat('#2b2440', 0.35);
    for (const x of [14.6, 17.6, 24.2]) {
      b.block(x - 0.25, x + 0.25, f, f + 0.48, 8.55, 9.05, chair, false);
      b.block(x - 0.25, x + 0.25, f + 0.48, f + 1.0, 8.5, 8.58, chair, false);
    }
    const grey = b.mat('#8b939c', 0.38);
    for (const x of [19.9, 20.45]) {
      b.block(x - 0.25, x + 0.25, f, f + 1.4, pz + 0.1, pz + 0.65, grey);
      for (const y of [0.35, 0.8, 1.2]) b.block(x - 0.08, x + 0.08, f + y, f + y + 0.04, pz + 0.65, pz + 0.68, brass, false);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Les guichets                                                        */
  /* ------------------------------------------------------------------ */

  private buildCounters(): void {
    const { b } = this;
    const f = K.floor;
    const c = K.counter;
    const wood = b.mat('#5b3a29', 0.35);
    const marbleTop = b.mat('#efe6d6', 0.42);
    const brass = b.mat(PALETTE.mustard, 0.45);
    const zc = (c.z0 + c.z1) / 2;
    const glass = new THREE.MeshBasicMaterial({ color: '#cdeeff', transparent: true, opacity: 0.22, depthWrite: false });
    const runs: [number, number][] = [[K.x0 + K.wall, c.gate.x0], [c.gate.x1, K.x1 - K.wall]];
    for (const [x0, x1] of runs) {
      b.block(x0, x1, f, f + 1.05, c.z0, c.z1, wood, false);
      b.block(x0, x1, f + 1.05, f + 1.11, c.z0 - 0.06, c.z1 + 0.06, marbleTop, false);
      b.block(x0, x1, f + 0.15, f + 0.2, c.z1, c.z1 + 0.02, brass, false);
      // Les vitres et leurs montants de laiton, jusqu'au bandeau.
      const pane = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 1.3, 0.03), glass);
      pane.layers.set(GLOW_LAYER);
      b.add(pane, (x0 + x1) / 2, f + 1.76, zc);
      for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 1.5))) {
        b.block(x - 0.03, x + 0.03, f + 1.11, f + 2.45, zc - 0.03, zc + 0.03, brass, false);
      }
      b.block(x0, x1, f + 2.41, f + 2.8, zc - 0.1, zc + 0.1, wood, false);
      // Collision jusqu'au bandeau : on ne saute pas par-dessus.
      b.physics.addStaticBox({ x: (x0 + x1) / 2, y: f + 1.4, z: zc }, { x: (x1 - x0) / 2, y: 1.4, z: (c.z1 - c.z0) / 2 });
    }
    // Les trois caisses (hygiaphone, plaque) et le portillon du personnel.
    for (const [i, x] of [[1, 15.2], [2, 19.6], [3, 24.0]] as const) {
      this.plate(`CAISSE ${i}`, '#fff7e0', '#2b5f4a', 1.0, 0.26, x, f + 2.6, c.z1 + 0.11, 0);
      b.block(x - 0.2, x + 0.2, f + 1.11, f + 1.16, zc - 0.3, zc + 0.3, brass, false);
      b.block(x - 0.25, x + 0.25, f + 0.9, f + 1.05, c.z0 - 0.4, c.z0, b.mat('#3a3346', 0.35), false);
    }
    for (const x of [c.gate.x0, c.gate.x1]) b.block(x - 0.05, x + 0.05, f, f + 2.8, c.z0, c.z1, brass, false);
    b.block(c.gate.x0, c.gate.x1, f + 2.41, f + 2.8, zc - 0.1, zc + 0.1, wood, false);
    // Les tabourets des caissiers.
    const stool = b.mat('#2b2440', 0.35);
    for (const x of [15.2, 19.6, 24.0]) b.block(x - 0.2, x + 0.2, f, f + 0.7, c.z0 - 0.9, c.z0 - 0.5, stool, false);
  }

  /* ------------------------------------------------------------------ */
  /* Le hall                                                             */
  /* ------------------------------------------------------------------ */

  private buildHall(): void {
    const { b } = this;
    const f = K.floor;
    const brass = b.mat(PALETTE.mustard, 0.45);
    const velvet = b.mat('#8a1f2e', 0.4);
    // Les poteaux et cordons de velours devant les guichets.
    const z = 12.7;
    const posts = [14.0, 16.4, 18.8, 21.2, 23.6, 26.0];
    for (const x of posts) {
      b.block(x - 0.05, x + 0.05, f, f + 0.95, z - 0.05, z + 0.05, brass, false);
      b.block(x - 0.15, x + 0.15, f, f + 0.04, z - 0.15, z + 0.15, brass, false);
    }
    for (let i = 0; i < posts.length - 1; i++) {
      if (i === 2) continue;
      b.block(posts[i] + 0.05, posts[i + 1] - 0.05, f + 0.78, f + 0.84, z - 0.025, z + 0.025, velvet, false);
    }
    // L'horloge du hall et l'enseigne de la banque au-dessus des guichets.
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.45, 32), new THREE.MeshBasicMaterial({ map: clockTexture() }));
    clock.rotation.y = -Math.PI / 2;
    this.b.add(clock, K.x1 - K.wall - 0.02, f + 3.3, 14.6);
    this.plate('BANK OF SUNSET CITY', '#b8860b', '#fff7e0', 4.2, 0.4, 21, f + 3.3, K.counter.z1 + 0.11, 0);
    // Un tapis rouge de la porte aux guichets.
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.4).rotateX(-Math.PI / 2), velvet);
    this.b.add(rug, K.frontDoor.x, f + 0.012, 15.3);
    // Un pupitre pour remplir les bordereaux.
    const wood = b.mat('#5b3a29', 0.35);
    b.block(20.3, 21.7, f, f + 1.0, 14.3, 14.9, wood);
    b.block(20.2, 21.8, f + 1.0, f + 1.06, 14.2, 15.0, b.mat('#efe6d6', 0.42), false);
  }

  /* ------------------------------------------------------------------ */
  /* La porte ronde                                                      */
  /* ------------------------------------------------------------------ */

  private buildVaultDoor(): { door: Door; wheel: THREE.Object3D } {
    const { b } = this;
    const v = K.vault;
    const f = K.floor;
    const r = 1.25;
    const cy = f + v.door.height / 2;
    const cz = (v.door.z0 + v.door.z1) / 2;
    const face = v.x1 + v.wall;
    const steel = b.mat('#a7b0b6', 0.4);
    const dark = b.mat('#5d646b', 0.38);
    const brass = b.mat(PALETTE.mustard, 0.5);

    // Le vantail : un disque épais, ses verrous, le volant et la molette.
    const leaf = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      leaf.add(mesh);
      return mesh;
    };
    add(new THREE.CylinderGeometry(r, r, 0.36, 40).rotateX(Math.PI / 2), steel, 0, 0, 0.18);
    add(new THREE.TorusGeometry(r - 0.12, 0.05, 8, 40), dark, 0, 0, 0.37);
    add(new THREE.TorusGeometry(0.55, 0.04, 8, 32), dark, 0, 0, 0.37);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 10).rotateX(Math.PI / 2), brass, Math.cos(a) * (r - 0.28), Math.sin(a) * (r - 0.28), 0.38);
    }
    const wheel = new THREE.Group();
    wheel.position.set(0, -0.1, 0.46);
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 8, 28), brass));
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.04, 0.04), brass);
      spoke.rotation.z = (i / 3) * Math.PI;
      wheel.add(spoke);
    }
    wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 12).rotateX(Math.PI / 2), brass));
    leaf.add(wheel);
    const dial = add(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 20).rotateX(Math.PI / 2), b.mat('#2b2b33', 0.4), 0, 0.62, 0.4);
    dial.add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, 0.02), brass)).position.set(0, 0.06, 0.04);

    // Le cadre : un gond (repère tourné : le vantail s'étend le long de -Z) au bord sud du disque.
    const frame = new THREE.Group();
    frame.position.set(face, cy - r, cz + r);
    frame.rotation.y = Math.PI / 2;
    this.b.root.add(frame);
    const door = new Door(
      frame, new THREE.Vector3(0, 0, 0), 2 * r, 2 * r, (-Math.PI / 2) * 0.95, leaf,
      b.physics.addStaticBox({ x: v.x1 + v.wall / 2, y: cy, z: cz }, { x: v.wall / 2 + 0.1, y: v.door.height / 2, z: (v.door.z1 - v.door.z0) / 2 }),
    );
    // L'anneau d'acier autour du trou, sur le mur du couloir, et la charnière.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.06, 0.1, 10, 40).rotateY(Math.PI / 2), dark);
    ring.position.set(face + 0.03, cy, cz);
    b.static(ring);
    b.block(face, face + 0.25, cy - 0.5, cy + 0.5, cz + r - 0.05, cz + r + 0.12, dark, false);
    // Côté chambre forte, un simple cadre d'acier.
    b.block(v.x1 - 0.06, v.x1, f, f + v.door.height + 0.12, v.door.z0 - 0.12, v.door.z0, dark, false);
    b.block(v.x1 - 0.06, v.x1, f, f + v.door.height + 0.12, v.door.z1, v.door.z1 + 0.12, dark, false);
    b.block(v.x1 - 0.06, v.x1, f + v.door.height, f + v.door.height + 0.12, v.door.z0, v.door.z1, dark, false);
    return { door, wheel };
  }

  /* ------------------------------------------------------------------ */
  /* La chambre forte et son butin                                        */
  /* ------------------------------------------------------------------ */

  private buildVault(): void {
    const { b } = this;
    const f = K.floor;
    const v = K.vault;
    const steel = b.mat('#8b939c', 0.4);
    const dark = b.mat('#4f565d', 0.38);
    const goldMat = new THREE.MeshToonMaterial({ color: '#f2c14e', emissive: '#c9a227', emissiveIntensity: 0.6 });
    const bar = new THREE.BoxGeometry(0.3, 0.1, 0.15);

    // Le mur des coffrets des clients (ouest), d'un bout à l'autre.
    const tex = depositTexture();
    tex.repeat.set(4, 2.5);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.6), b.mat('#ffffff', 0.4, tex));
    wall.rotation.y = Math.PI / 2;
    b.add(wall, v.x0 + 0.36, f + 1.45, 5.2);
    b.block(v.x0, v.x0 + 0.35, f, f + 2.85, 3.0, 7.4, dark);
    b.block(v.x0 + 0.33, v.x0 + 0.4, f + 2.75, f + 2.85, 3.0, 7.4, steel, false);

    // Les coffrets ouverts, sur une table d'acier devant le mur (bijoux et billets).
    const table = { x: 13.35, z: 5.2 };
    b.block(table.x - 0.3, table.x + 0.3, f, f + 0.85, table.z - 0.75, table.z + 0.75, steel);
    const coffrets = new THREE.Group();
    const jewel = new THREE.MeshToonMaterial({ color: '#7ff0ff', emissive: '#2ec4b6', emissiveIntensity: 0.6 });
    const cash = new THREE.MeshToonMaterial({ color: '#9ccf8a', emissive: '#4f8a4a', emissiveIntensity: 0.4 });
    for (const [i, dz] of [[0, -0.48], [1, 0], [2, 0.48]] as const) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.4), toon('#9aa3a8'));
      box.position.set(0, 0.06, dz);
      coffrets.add(box);
      if (i === 1) {
        for (let k = 0; k < 3; k++) {
          const stack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.08), cash);
          stack.position.set(-0.04 + (k % 2) * 0.08, 0.13 + k * 0.05, dz + (k - 1) * 0.08);
          coffrets.add(stack);
        }
      } else {
        for (let k = 0; k < 4; k++) {
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), jewel);
          gem.position.set(-0.08 + (k % 2) * 0.16, 0.15, dz - 0.08 + Math.floor(k / 2) * 0.16);
          coffrets.add(gem);
        }
        const pearl = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 6, 16).rotateX(Math.PI / 2), toon('#f6f0e4'));
        pearl.position.set(0, 0.13, dz);
        coffrets.add(pearl);
      }
    }
    b.add(coffrets, table.x, f + 0.85, table.z);
    this.own.set('coffrets', { item: coffrets, taken: false });

    // Les liasses : une étagère d'acier contre le mur nord, garnie de billets sous film.
    const shelf = { x: 17.9, z: v.z0 + 0.3 };
    for (const sx of [-0.8, 0.8]) b.block(shelf.x + sx - 0.03, shelf.x + sx + 0.03, f, f + 2.0, shelf.z - 0.25, shelf.z + 0.25, steel, false);
    for (const y of [0.1, 0.75, 1.4, 1.98]) b.block(shelf.x - 0.82, shelf.x + 0.82, f + y, f + y + 0.04, shelf.z - 0.25, shelf.z + 0.25, steel, false);
    b.physics.addStaticBox({ x: shelf.x, y: f + 1.0, z: shelf.z }, { x: 0.82, y: 1.0, z: 0.25 });
    const liasses = new THREE.Group();
    const band = new THREE.MeshToonMaterial({ color: '#f6f0e4', emissive: '#f6f0e4', emissiveIntensity: 0.3 });
    for (const y of [0.14, 0.79, 1.44]) {
      for (let i = 0; i < 6; i++) {
        for (let k = 0; k < 2; k++) {
          const stack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.12), cash);
          stack.position.set(-0.65 + i * 0.26, y + 0.07 + k * 0.14, 0);
          liasses.add(stack);
          const strap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.145, 0.125), band);
          strap.position.copy(stack.position);
          liasses.add(strap);
        }
      }
    }
    b.add(liasses, shelf.x, f, shelf.z);
    this.own.set('liasses', { item: liasses, taken: false });

    // La cible : un chariot d'acier chargé de lingots, au milieu de la chambre forte.
    const cart = { x: 16.0, z: 5.2 };
    const cartG = new THREE.Group();
    cartG.position.set(cart.x, f, cart.z);
    const part = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      cartG.add(mesh);
    };
    part(new THREE.BoxGeometry(1.4, 0.06, 0.8), steel, 0, 0.6, 0);
    part(new THREE.BoxGeometry(1.4, 0.04, 0.8), steel, 0, 0.2, 0);
    for (const [x, z] of [[-0.66, -0.36], [0.66, -0.36], [-0.66, 0.36], [0.66, 0.36]]) {
      part(new THREE.BoxGeometry(0.05, 0.55, 0.05), dark, x, 0.38, z);
      part(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12).rotateZ(Math.PI / 2), dark, x, 0.07, z);
    }
    part(new THREE.BoxGeometry(0.05, 0.5, 0.8), dark, 0.72, 0.85, 0);
    part(new THREE.BoxGeometry(0.06, 0.06, 0.7), steel, 0.75, 1.1, 0);
    b.static(cartG);
    b.physics.addStaticBox({ x: cart.x, y: f + 0.5, z: cart.z }, { x: 0.72, y: 0.5, z: 0.42 });
    const lingots = new THREE.Group();
    // Une pyramide de lingots : 4 × 4, puis 3 × 3, puis 2 × 2.
    for (const [n, y] of [[4, 0], [3, 0.1], [2, 0.2]] as const) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const m = new THREE.Mesh(bar, goldMat);
          m.position.set((i - (n - 1) / 2) * 0.32, 0.05 + y, (j - (n - 1) / 2) * 0.17);
          m.rotation.y = (i + j) % 2 ? 0.03 : -0.03;
          lingots.add(m);
        }
      }
    }
    b.add(lingots, cart.x - 0.05, f + 0.63, cart.z);
    this.own.set('lingots', { item: lingots, taken: false });

    // Deux palettes de lingots scellées (décor : trop lourdes) et le gyrophare rouge.
    for (const pz of [3.4, 7.0]) {
      b.block(14.6, 15.6, f, f + 0.12, pz - 0.35, pz + 0.35, b.mat('#8f6a42', 0.3));
      b.block(14.65, 15.55, f + 0.12, f + 0.62, pz - 0.3, pz + 0.3, b.mat('#c9a227', 0.55));
      b.block(14.6, 15.6, f + 0.6, f + 0.66, pz - 0.35, pz + 0.35, b.mat('#2b2b33', 0.3), false);
      b.physics.addStaticBox({ x: 15.1, y: f + 0.33, z: pz }, { x: 0.5, y: 0.33, z: 0.35 });
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon('#d8283f'));
    beacon.rotation.x = Math.PI;
    b.add(beacon, 16, K.ceiling - 0.02, v.z0 + 0.1);
  }

  /* ------------------------------------------------------------------ */
  /* Les lasers et leur boîtier                                           */
  /* ------------------------------------------------------------------ */

  /** Un rayon de (x0, y0, z0) à (x1, y1, z1). */
  private beam(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
    const a = new THREE.Vector3(x0, y0, z0);
    const c = new THREE.Vector3(x1, y1, z1);
    const len = a.distanceTo(c);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, len), this.laserMat);
    m.position.copy(a).add(c).multiplyScalar(0.5);
    m.lookAt(c);
    m.layers.set(GLOW_LAYER);
    this.lasers.add(m);
  }

  private buildLasers(): void {
    const L = K.lasers;
    const f = K.floor;
    // Deux bornes de laiton côté couloir ; les émetteurs côté chambre forte sont dans le mur.
    const brass = toon(PALETTE.mustard);
    const red = new THREE.MeshBasicMaterial({ color: '#ff2a3d' });
    for (const z of [L.z0, L.z1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.85, 10), brass);
      post.position.set(L.x1, f + 0.925, z);
      this.b.root.add(post);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.06, 14), brass);
      foot.position.set(L.x1, f + 0.03, z);
      this.b.root.add(foot);
      for (const y of [0.4, 0.9, 1.4]) {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), red);
        eye.position.set(L.x0 + 0.02, f + y, z);
        this.b.root.add(eye);
      }
    }
    // Les rayons : deux rideaux le long du mur, un rideau entre les bornes, deux diagonales.
    for (const z of [L.z0, L.z1]) for (const y of [0.4, 0.9, 1.4]) this.beam(L.x0, f + y, z, L.x1, f + y, z);
    for (const y of [0.3, 0.75, 1.2, 1.65]) this.beam(L.x1, f + y, L.z0, L.x1, f + y, L.z1);
    this.beam(L.x0, f + 0.6, L.z0, L.x1, f + 1.2, L.z1);
    this.beam(L.x0, f + 1.1, L.z1, L.x1, f + 0.5, L.z0);
    // Une lueur rouge au sol : la zone à ne pas traverser.
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(L.x1 - L.x0, L.z1 - L.z0).rotateX(-Math.PI / 2), this.glowMat);
    glow.position.set((L.x0 + L.x1) / 2, f + 0.02, (L.z0 + L.z1) / 2);
    glow.layers.set(GLOW_LAYER);
    this.lasers.add(glow);
    this.b.root.add(this.lasers);
  }

  /** Le boîtier des lasers, sur le mur nord du bureau du directeur : levier et voyant. */
  private buildBreaker(): { led: THREE.Mesh; lever: THREE.Object3D } {
    const { x, z } = K.breaker;
    const g = new THREE.Group();
    g.position.set(x, K.floor + 1.5, z + 0.07);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.14), toon('#6b7276')));
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.12), new THREE.MeshBasicMaterial({ map: textTexture('LASERS', '#ffffff', '#c8243a', 256, 76) }));
    tag.position.set(0, 0.22, 0.072);
    g.add(tag);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2a3d' }));
    led.position.set(0.15, -0.22, 0.075);
    g.add(led);
    const lever = new THREE.Group();
    lever.position.set(-0.08, -0.05, 0.08);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), toon('#2b2b33'));
    arm.position.y = 0.11;
    lever.add(arm);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), toon('#d8283f'));
    knob.position.y = 0.23;
    lever.add(knob);
    g.add(lever);
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 8), toon('#6b7276'));
    conduit.position.set(0, 1.55, 0);
    g.add(conduit);
    this.b.root.add(g);
    return { led, lever };
  }

  /** La porte de service, côté ruelle : acier vert sombre, elle s'ouvre vers l'intérieur. */
  private buildServiceDoor(): Door {
    const bd = K.backDoor;
    const h = bd.height - K.floor;
    const leaf = new THREE.Group();
    leaf.add(new THREE.Mesh(new THREE.BoxGeometry(bd.width - 0.04, h - 0.02, 0.08), this.b.mat('#2f4a42', 0.35)));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bd.width - 0.3, 0.08, 0.08), this.b.mat('#9aa3a8', 0.4));
    bar.position.set(0, -0.1, 0.08);
    leaf.add(bar);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.06), this.b.mat('#9aa3a8', 0.4));
    knob.position.set(bd.width / 2 - 0.15, -0.1, -0.07);
    leaf.add(knob);
    const zc = K.z0 + K.wall / 2;
    return new Door(
      this.b.root, new THREE.Vector3(bd.x - bd.width / 2, K.floor, zc), bd.width, h, (-Math.PI / 2) * 0.92, leaf,
      this.b.physics.addStaticBox({ x: bd.x, y: bd.height / 2, z: zc }, { x: bd.width / 2, y: bd.height / 2, z: 0.1 }),
    );
  }

  /* ------------------------------------------------------------------ */
  /* Les lasers, la combinaison, la perceuse                             */
  /* ------------------------------------------------------------------ */

  private setLasers(on: boolean): void {
    this.lasersOn = on;
    this.lasers.visible = on;
    (this.breakerLed.material as THREE.MeshBasicMaterial).color.set(on ? '#ff2a3d' : '#3ddc84');
    this.lever.rotation.z = on ? 0 : -1.1;
  }

  /** Johnny est-il dans le champ des lasers ? */
  private inLasers(p: THREE.Vector3): boolean {
    const L = K.lasers;
    return p.x > L.x0 && p.x < L.x1 && p.z > L.z0 && p.z < L.z1 && p.y < K.floor + 2.2;
  }

  /** La porte ronde s'ouvre (combinaison ou perceuse) : les lasers s'éteignent avec elle. */
  private openVault(): void {
    this.vaultDoor.set(true);
    this.lasers.visible = false;
  }

  /** Johnny a coupé un rayon : l'alarme de la banque part. */
  private trip(p: THREE.Vector3): void {
    this.tripped = true;
    this.flash = 3;
    this.heist.alarm(p.x, p.z);
    this.heist.toast('🔴 <b>Lasers coupés !</b> L\'alarme de la banque se déclenche.', 3500);
    this.heist.radio(['Les lasers, Johnny ! Tout le quartier va rappliquer. Prends ce que tu peux et file !']);
  }

  /** Dans la banque (et pas dans la ruelle) ? */
  private inside(p: THREE.Vector3): boolean {
    return p.x > K.x0 && p.x < K.x1 && p.z > K.z0 + K.wall && p.z < K.z1;
  }

  /** L'objectif du moment, tant que la porte ronde est fermée et que Johnny est dans la banque. */
  objective(): string | null {
    const { pos, driving } = this.heist.johnny();
    if (driving || !this.inside(pos) || this.vaultDoor.isOpen) return null;
    if (this.codeKnown) return `Compose la combinaison <b>${K.code}</b> sur la <b>porte ronde</b> de la chambre forte.`;
    if (this.tripped) return 'L\'<b>alarme</b> sonne ! Perce la <b>porte ronde</b> en vitesse… ou file par la ruelle.';
    if (this.lasersOn) return 'Coupe les <b>lasers</b> (boîtier dans le <b>bureau du directeur</b>) avant d\'approcher la porte ronde.';
    return 'Trouve la <b>combinaison</b> dans le bureau du directeur… ou <b>perce</b> la porte ronde (bruyant).';
  }

  /** Les actions propres à la banque : boîtier des lasers, tiroir du directeur, porte ronde. */
  interaction(p: THREE.Vector3): ExtraInteraction | null {
    const near = (x: number, z: number, r: number) => Math.hypot(p.x - x, p.z - z) < r;
    // Le boîtier des lasers.
    if (this.lasersOn && !this.vaultDoor.isOpen && near(K.breaker.x, K.breaker.z + 0.7, 1.0)) {
      return {
        id: 'lasers',
        label: 'Couper les <b>lasers</b>',
        hold: 2.0,
        run: () => {
          this.setLasers(false);
          this.heist.toast('Lasers <b>coupés</b>.', 2200);
          this.heist.radio(['Le voyant est vert : plus de lasers. Maintenant, la porte ronde.']);
        },
      };
    }
    // Le tiroir du bureau du directeur.
    if (!this.codeKnown && !this.vaultDoor.isOpen && near(K.desk.x, K.desk.z + 0.85, 1.0)) {
      return {
        id: 'tiroir',
        label: 'Fouiller le <b>bureau du directeur</b>',
        hold: 1.5,
        run: () => {
          this.codeKnown = true;
          this.heist.toast(`📝 Sous le sous-main : <b>Combinaison ${K.code}</b>`, 4500);
          this.heist.radio([`${K.code}… Le vieux Pemberton note tout. Va composer ça sur la porte ronde.`]);
        },
      };
    }
    // La porte ronde, côté couloir.
    const v = K.vault;
    if (!this.vaultDoor.isOpen && p.x > v.x1 + v.wall && near(v.x1 + v.wall + 0.9, (v.door.z0 + v.door.z1) / 2, 1.2)) {
      if (this.codeKnown) {
        return { id: 'combinaison', label: 'Composer la <b>combinaison</b>', hold: 1.5, run: () => this.openVault() };
      }
      return {
        id: 'perceuse',
        label: '<b>Percer</b> la porte de la chambre forte (bruyant)',
        hold: 6.0,
        run: () => {
          this.openVault();
          // Le bruit de la perceuse : les gardiens viennent voir à la porte du couloir.
          this.stealth.distract('banque', 21.5, K.partition.z + 0.6, NORTH, 8);
          this.heist.toast('🔊 La perceuse a fait un boucan d\'enfer…', 3000);
          this.heist.radio(['Ça s\'est entendu jusqu\'au hall ! Les gardiens arrivent : prends l\'or et cache-toi.']);
        },
      };
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* MissionInterior                                                     */
  /* ------------------------------------------------------------------ */

  /** La banque n'ouvre jamais pour nous : veilleuses, toujours. */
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
    this.vaultDoor.set(false, true);
    this.wheel.rotation.z = 0;
    this.codeKnown = false;
    this.tripped = false;
    this.flash = 0;
    this.setLasers(true);
  }

  update(dt: number): void {
    this.time += dt;
    this.serviceDoor.update(dt);
    this.vaultDoor.update(dt);
    this.f.update(dt);
    // Le volant tourne pendant que la porte s'ouvre.
    if (this.vaultDoor.isOpen && this.wheel.rotation.z > -Math.PI * 2) this.wheel.rotation.z -= dt * 4;
    if (!this.lasersOn || !this.lasers.visible) return;
    // Les rayons frémissent ; ils clignotent fort après l'alarme.
    if (this.flash > 0) this.flash -= dt;
    this.laserMat.opacity = this.flash > 0 ? (Math.sin(this.time * 30) > 0 ? 1 : 0.2) : 0.75 + Math.sin(this.time * 9) * 0.1;
    this.glowMat.opacity = this.flash > 0 ? 0.3 : 0.1 + Math.sin(this.time * 3) * 0.03;
    if (this.tripped || !this.heist.active()) return;
    const { pos, driving } = this.heist.johnny();
    if (!driving && this.inLasers(pos)) this.trip(pos);
  }
}

/** Le hook `buildInterior` de la mission. */
export function buildBankInterior(ctx: InteriorContext): MissionInterior {
  return new BankInterior(ctx);
}
