import * as THREE from 'three';
import type { Physics } from '../core/Physics';
import { toon } from '../core/Toon';
import { Builder, textTexture } from '../heists/InteriorKit';
import { CASINO, SLOTS, WHEEL_ORDER, isRed, type SlotSymbol } from '../data/casino';
import { PALETTE } from '../data/palette';
import { symbolImage } from './symbols';

/**
 * La salle de jeu du Royal Flamingo (jalon 10), au rez-de-chaussée du casino.
 *
 *  - peau extérieure du rez-de-chaussée (rose flamant, comme le reste du bâtiment), murs
 *    tendus de velours bordeaux, lambris et cimaise dorée, moquette à motifs, plafond à caissons ;
 *  - 20 machines à sous en deux rangées, leur lumière qui clignote, des joueurs qui tirent le levier ;
 *  - la roulette (le cylindre tourne), la table de cartes, le bar, la caisse grillagée, la grande
 *    roue de la fortune, et la porte « Privé » de la salle de comptage, gardée par un vigile.
 *
 * Comme les autres intérieurs, rien ne reçoit l'ombre du soleil : les matériaux ont leur propre
 * lumière (`Builder`), et la salle reste éclairée jour et nuit.
 */

const C = {
  velvet: '#5a1e45',
  velvetDark: '#3d1230',
  wood: '#5b3a29',
  woodDark: '#3a2419',
  gold: '#e8b931',
  ceiling: '#2a1838',
  felt: '#1f7a4d',
  outer: PALETTE.flamingo,
  cream: '#f6e7c8',
};

/** Personnage simple (croupiers, joueurs, barman, vigile) : on anime tronc, tête et bras. */
interface Figure {
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
}

interface FigureLook {
  suit: string;
  skin: string;
  hat?: string;
  hair?: string;
  dress?: boolean;
  seated?: boolean;
  shades?: boolean;
  bowtie?: boolean;
}

const SKINS = ['#f2c9a0', '#e0a679', '#c68642', '#8d5524', '#f6d3b3'];
const SUITS = ['#2b3a67', '#6b2d5c', '#2e6b4f', '#7a4b2a', '#3d3d4d', '#a33b3b', '#e8b931'];

export class CasinoInterior {
  private readonly b: Builder;
  private readonly rouletteWheel = new THREE.Group();
  private readonly fortune = new THREE.Group();
  private readonly blink: THREE.MeshBasicMaterial[] = [];
  private readonly players: { fig: Figure; phase: number; speed: number }[] = [];
  private readonly croupiers: Figure[] = [];
  private readonly lookers: { fig: Figure; phase: number }[] = [];
  private time = 0;
  /** La roulette du jeu (écran) tourne : le cylindre de la table tourne plus vite. */
  spinning = false;

  constructor(scene: THREE.Scene, physics: Physics) {
    this.b = new Builder(scene, physics, 'casino');
    this.buildShell();
    this.buildFront();
    this.buildSlots();
    this.buildRoulette();
    this.buildCards();
    this.buildBar();
    this.buildCage();
    this.buildBackWall();
    this.buildPillars();
    this.buildChandeliers();
    this.b.finish();
    this.b.setLevel(true);
  }

  /* ------------------------------------------------------------------ */
  /* Coque                                                               */
  /* ------------------------------------------------------------------ */

  private buildShell(): void {
    const b = this.b;
    const { x0, x1, z0, z1, outerX1, wall: t, floor: f, ceiling: H } = CASINO;
    // Peau extérieure du rez-de-chaussée : elle prend le soleil comme le reste du bâtiment.
    const skin = toon(C.outer);
    const base = toon(new THREE.Color(C.outer).multiplyScalar(0.75));
    b.block(x0, outerX1, 0, H, z0, z0 + 0.1, skin);
    b.block(x0, outerX1, 0, H, z1 - 0.1, z1, skin);
    b.block(outerX1 - 0.1, outerX1, 0, H, z0, z1, skin);
    for (const [za, zb] of [[z0 - 0.06, z0 + 0.1], [z1 - 0.1, z1 + 0.06]]) b.block(x0, outerX1, 0, 0.5, za, zb, base, false);
    b.block(outerX1 - 0.1, outerX1 + 0.06, 0, 0.5, z0, z1, base, false);

    // Moquette du casino (motifs) et tapis rouge de l'entrée à la caisse.
    const carpet = carpetTexture();
    carpet.repeat.set((x1 - x0) / 3, (z1 - z0) / 3);
    // (La moquette est posée un peu au-dessus du sol du pâté, sinon les dalles du trottoir la cachent.)
    const c = f + 0.01;
    b.block(x0, x1, 0, f, z0, z1, b.mat('#7a1f3d', 0.3));
    b.block(x0, x1, f, c, z0, z1, b.mat('#ffffff', 0.35, carpet), false);
    b.block(x0 + t, CASINO.cage.x0 - 0.4, c, c + 0.012, -1.3, 1.3, b.mat('#b3243b', 0.35), false);
    for (const s of [-1, 1]) b.block(x0 + t, CASINO.cage.x0 - 0.4, c, c + 0.016, s * 1.3 - 0.06, s * 1.3 + 0.06, b.mat(C.gold, 0.4), false);

    // Plafond à caissons.
    b.block(x0, x1, H - 0.1, H, z0, z1, b.mat(C.ceiling, 0.3), false);
    const beam = b.mat('#4a2a50', 0.3);
    for (let x = x0 + 3; x < x1 - 1; x += 3.6) b.block(x - 0.15, x + 0.15, H - 0.45, H - 0.1, z0, z1, beam, false);
    for (let z = z0 + 4; z < z1 - 1; z += 4) b.block(x0, x1, H - 0.4, H - 0.1, z - 0.15, z + 0.15, beam, false);

    // Murs : velours, lambris de bois et cimaise dorée.
    const velvet = b.mat(C.velvet, 0.3);
    const wood = b.mat(C.wood, 0.3);
    const gold = b.mat(C.gold, 0.45);
    const walls: [number, number, number, number][] = [
      [x0, x1, z0 + 0.1, z0 + t], // nord
      [x0, x1, z1 - t, z1 - 0.1], // sud
      [x1 - t, x1, z0, z1], // fond
    ];
    for (const [a0, a1, c0, c1] of walls) b.block(a0, a1, f, H - 0.1, c0, c1, velvet);
    // Lambris (devant le velours, côté salle).
    b.block(x0 + t, x1 - t, f, 1.2, z0 + t, z0 + t + 0.05, wood, false);
    b.block(x0 + t, x1 - t, f, 1.2, z1 - t - 0.05, z1 - t, wood, false);
    b.block(x1 - t - 0.05, x1 - t, f, 1.2, z0 + t, z1 - t, wood, false);
    b.block(x0 + t, x1 - t, 1.2, 1.28, z0 + t, z0 + t + 0.08, gold, false);
    b.block(x0 + t, x1 - t, 1.2, 1.28, z1 - t - 0.08, z1 - t, gold, false);
    b.block(x1 - t - 0.08, x1 - t, 1.2, 1.28, z0 + t, z1 - t, gold, false);
    // Frise dorée sous le plafond.
    b.block(x0 + t, x1 - t, H - 0.7, H - 0.55, z0 + t, z0 + t + 0.06, gold, false);
    b.block(x0 + t, x1 - t, H - 0.7, H - 0.55, z1 - t - 0.06, z1 - t, gold, false);

    // Appliques murales (lumières chaudes) sur les murs nord et sud.
    const lamp = new THREE.MeshBasicMaterial({ color: '#ffe2a6' });
    for (let x = x0 + 3.5; x < x1 - 2; x += 4.5) {
      for (const [z, dz] of [[z0 + t, 1], [z1 - t, -1]] as const) {
        const g = new THREE.Group();
        g.add(mesh(new THREE.BoxGeometry(0.3, 0.06, 0.12), b.mat(C.gold, 0.5), 0, 0, 0.06 * dz));
        const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 0.26, 12), lamp);
        shade.position.set(0, 0.18, 0.16 * dz);
        g.add(shade);
        g.position.set(x, 3.6, z);
        b.static(g);
      }
    }
  }

  /** Mur de façade : vitré à l'entrée (la baie de `addStripFront`), plein ailleurs. */
  private buildFront(): void {
    const b = this.b;
    const { x0, z0, z1, wall: t, floor: f, ceiling: H, glass, door } = CASINO;
    const velvet = b.mat(C.velvet, 0.3);
    const gold = b.mat(C.gold, 0.45);
    const edge = glass.half + 0.4;
    b.block(x0, x0 + t, f, H - 0.1, z0, -edge, velvet);
    b.block(x0, x0 + t, f, H - 0.1, edge, z1, velvet);
    b.block(x0, x0 + t, glass.top - 0.2, H - 0.1, -edge, edge, velvet);
    b.block(x0 + t, x0 + t + 0.05, glass.top - 0.3, glass.top - 0.2, -edge, edge, gold, false);
    // La baie vitrée (vue de dedans) : collisions de part et d'autre de la porte.
    const physics = b.physics;
    for (const s of [-1, 1]) {
      const za = s * door.width / 2;
      const zb = s * glass.half;
      physics.addStaticBox({ x: x0 + 0.05, y: glass.top / 2, z: (za + zb) / 2 }, { x: 0.2, y: glass.top / 2, z: Math.abs(zb - za) / 2 });
    }
    // Paillasson doré à l'entrée.
    b.block(x0 + t, x0 + t + 1.4, f + 0.01, f + 0.035, -door.width / 2, door.width / 2, b.mat('#8c1c2c', 0.35), false);
    // Pupitre du portier, à droite en entrant.
    const desk = new THREE.Group();
    desk.add(mesh(new THREE.BoxGeometry(0.6, 1.1, 0.5), b.mat(C.woodDark, 0.3), 0, 0.55, 0));
    desk.add(mesh(new THREE.BoxGeometry(0.66, 0.06, 0.56), b.mat(C.gold, 0.45), 0, 1.12, 0));
    desk.position.set(x0 + 1.6, f, 3.2);
    b.static(desk);
    physics.addStaticBox({ x: x0 + 1.6, y: 0.6, z: 3.2 }, { x: 0.3, y: 0.6, z: 0.25 });
    const doorman = this.figure({ suit: '#b3243b', skin: SKINS[2], hat: '#b3243b', bowtie: true });
    this.b.add(doorman.root, x0 + 2.2, f, 3.2).rotation.y = -Math.PI / 2;
    this.lookers.push({ fig: doorman, phase: 0.3 });
  }

  /* ------------------------------------------------------------------ */
  /* Machines à sous                                                     */
  /* ------------------------------------------------------------------ */

  private buildSlots(): void {
    const b = this.b;
    const f = CASINO.floor;
    const colors = ['#c9283a', '#2ec4b6', '#e8b931', '#7b4fd6'];
    for (let i = 0; i < 4; i++) this.blink.push(new THREE.MeshBasicMaterial({ color: '#ffe066' }));
    const screens = [
      screenTexture(['sept', 'sept', 'sept']),
      screenTexture(['cerise', 'etoile', 'cerise']),
      screenTexture(['flamant', 'diamant', 'cloche']),
    ];
    const screenMats = screens.map((tx) => new THREE.MeshBasicMaterial({ map: tx }));
    const chrome = b.mat('#d7dde8', 0.45);
    const dark = b.mat('#1c1630', 0.25);
    const red = b.mat('#e63946', 0.45);
    const seat = b.mat('#b3243b', 0.35);

    SLOTS.forEach((s, i) => {
      const body = b.mat(colors[i % colors.length], 0.35);
      const g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(0.8, 0.8, 0.64), body, 0, 0.4, 0));
      g.add(mesh(new THREE.BoxGeometry(0.82, 0.08, 0.7), chrome, 0, 0.82, 0.02));
      g.add(mesh(new THREE.BoxGeometry(0.78, 0.98, 0.46), body, 0, 1.34, -0.09));
      g.add(mesh(new THREE.BoxGeometry(0.66, 0.5, 0.04), dark, 0, 1.44, 0.15));
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.4), screenMats[i % screenMats.length]);
      screen.position.set(0, 1.44, 0.175);
      g.add(screen);
      g.add(mesh(new THREE.BoxGeometry(0.6, 0.1, 0.16), chrome, 0, 0.95, 0.27)); // tablette des boutons
      for (const bx of [-0.18, 0, 0.18]) g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), red, bx, 1.01, 0.28));
      g.add(mesh(new THREE.BoxGeometry(0.8, 0.22, 0.48), chrome, 0, 1.94, -0.09)); // fronton
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.blink[i % 4]);
      dome.position.set(0, 2.05, -0.09);
      g.add(dome);
      // Le levier, à droite.
      g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8), chrome, 0.46, 1.32, -0.02));
      g.add(mesh(new THREE.SphereGeometry(0.075, 10, 8), red, 0.46, 1.62, -0.02));
      g.add(mesh(new THREE.BoxGeometry(0.06, 0.12, 0.12), chrome, 0.42, 1.06, -0.02));
      // Le tabouret.
      g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 14), seat, 0, 0.7, 0.62));
      g.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.62, 8), chrome, 0, 0.35, 0.62));
      g.add(mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.03, 12), chrome, 0, 0.015, 0.62));
      g.position.set(s.x, f, s.z);
      g.rotation.y = s.rot;
      b.static(g);
      // Un joueur sur un tabouret sur trois environ.
      if (i % 3 === 1 || i === 6) {
        const fig = this.figure({ suit: SUITS[i % SUITS.length], skin: SKINS[i % SKINS.length], seated: true,
          dress: i % 2 === 0, hair: i % 2 === 0 ? ['#3a2419', '#e8b931', '#b3243b'][i % 3] : undefined, hat: i % 2 ? '#3d3d4d' : undefined });
        const p = new THREE.Vector3(0, 0, 0.55).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.rot);
        const r = this.b.add(fig.root, s.x + p.x, f, s.z + p.z);
        r.rotation.y = s.rot + Math.PI;
        this.players.push({ fig, phase: i * 1.7, speed: 0.7 + (i % 4) * 0.12 });
      }
    });
    // Collisions : un bloc par rangée.
    const xs = SLOTS.map((s) => s.x);
    const xa = Math.min(...xs) - 0.45;
    const xb = Math.max(...xs) + 0.45;
    for (const z of [CASINO.z0 + 0.75, CASINO.z1 - 0.75]) {
      b.physics.addStaticBox({ x: (xa + xb) / 2, y: 1.1, z }, { x: (xb - xa) / 2, y: 1.1, z: 0.36 });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Tables                                                              */
  /* ------------------------------------------------------------------ */

  private table(x: number, z: number, r: number, half: boolean): void {
    const b = this.b;
    const f = CASINO.floor;
    const theta = half ? Math.PI : Math.PI * 2;
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(r, r, 0.08, 32, 1, false, -Math.PI / 2, theta), b.mat(C.felt, 0.4), 0, 0.9, 0));
    g.add(mesh(new THREE.TorusGeometry(r, 0.09, 8, 32, theta)
      .rotateX(Math.PI / 2), b.mat(C.wood, 0.35), 0, 0.95, 0));
    g.add(mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.6, 0.85, 16, 1, false, -Math.PI / 2, theta), b.mat(C.woodDark, 0.3), 0, 0.45, 0));
    if (half) g.add(mesh(new THREE.BoxGeometry(r * 2, 0.2, 0.12), b.mat(C.wood, 0.35), 0, 0.95, 0));
    g.position.set(x, f, z);
    // La partie arrondie est tournée vers l'entrée (vers -x).
    g.rotation.y = half ? -Math.PI / 2 : 0;
    b.static(g);
    b.physics.addStaticCylinder({ x, y: 0.55, z }, 0.55, r + 0.05);
  }

  private buildRoulette(): void {
    const { x, z, r } = CASINO.roulette;
    const f = CASINO.floor;
    this.table(x, z, r, false);
    // Le cylindre de la roulette, au centre de la table.
    const w = this.rouletteWheel;
    w.add(mesh(new THREE.CylinderGeometry(0.62, 0.55, 0.16, 32), this.b.mat(C.wood, 0.4), 0, 0, 0));
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.02, 37), [
      this.b.mat('#3a2419', 0.3), new THREE.MeshBasicMaterial({ map: wheelTexture() }), this.b.mat('#3a2419', 0.3),
    ]);
    disc.position.y = 0.08;
    w.add(disc);
    w.add(mesh(new THREE.ConeGeometry(0.08, 0.2, 8), this.b.mat(C.gold, 0.55), 0, 0.18, 0));
    for (let i = 0; i < 4; i++) {
      const arm = mesh(new THREE.BoxGeometry(0.3, 0.02, 0.02), this.b.mat(C.gold, 0.55), 0, 0.14, 0);
      arm.rotation.y = (i * Math.PI) / 2;
      arm.geometry.translate(0.15, 0, 0);
      w.add(arm);
    }
    this.b.add(w, x, f + 1.02, z);
    // Jetons sur le tapis.
    this.chips(x - 0.6, z + 0.7, 5);
    this.chips(x - 0.9, z - 0.4, 3);
    // Le croupier, de l'autre côté (vers le fond), et trois joueurs debout.
    const croupier = this.figure({ suit: '#1c1630', skin: SKINS[0], bowtie: true });
    this.b.add(croupier.root, x + r + 0.45, f, z).rotation.y = -Math.PI / 2;
    this.croupiers.push(croupier);
    const around: [number, number, number][] = [[-r - 0.5, 0, Math.PI / 2], [-0.6, r + 0.45, Math.PI], [-0.6, -r - 0.45, 0]];
    around.forEach(([dx, dz, rot], i) => {
      if (i === 0) return; // la place face au croupier reste libre : c'est celle de Johnny
      const fig = this.figure({ suit: SUITS[(i * 3 + 1) % SUITS.length], skin: SKINS[(i + 2) % SKINS.length], dress: i === 1,
        hair: i === 1 ? '#e8b931' : undefined, hat: i === 2 ? '#7a4b2a' : undefined });
      this.b.add(fig.root, x + dx, f, z + dz).rotation.y = rot;
      this.lookers.push({ fig, phase: i * 2.1 });
    });
  }

  private buildCards(): void {
    const { x, z, r } = CASINO.cards;
    const f = CASINO.floor;
    this.table(x, z, r, true);
    // Cartes et jetons devant chaque place.
    const cardMat = this.b.mat('#fdf8ec', 0.5);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 2 + ((i + 0.5) / 4) * Math.PI;
      const cx = x + Math.cos(a) * r * 0.65;
      const cz = z + Math.sin(a) * r * 0.65;
      for (let k = 0; k < 2; k++) {
        const c = mesh(new THREE.BoxGeometry(0.12, 0.005, 0.17), cardMat, cx + k * 0.05, f + 0.945 + k * 0.004, cz);
        c.rotation.y = a + k * 0.2;
        this.b.static(c);
      }
      // Tabourets et joueurs (trois places prises).
      const sx = x + Math.cos(a) * (r + 0.5);
      const sz = z + Math.sin(a) * (r + 0.5);
      const stool = new THREE.Group();
      stool.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 14), this.b.mat('#b3243b', 0.35), 0, 0.7, 0));
      stool.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.62, 8), this.b.mat('#d7dde8', 0.45), 0, 0.35, 0));
      stool.position.set(sx, f, sz);
      this.b.static(stool);
      if (i !== 2) {
        const fig = this.figure({ suit: SUITS[(i + 4) % SUITS.length], skin: SKINS[(i + 1) % SKINS.length], seated: true,
          dress: i === 0, hair: i === 0 ? '#b3243b' : undefined, hat: i === 3 ? '#2b3a67' : undefined });
        const root = this.b.add(fig.root, x + Math.cos(a) * (r + 0.42), f, z + Math.sin(a) * (r + 0.42));
        root.rotation.y = Math.atan2(x - root.position.x, z - root.position.z);
        this.lookers.push({ fig, phase: i * 1.3 });
      }
    }
    this.chips(x - 0.3, z, 6);
    // Le sabot et le croupier, du côté droit de la table (vers le fond).
    this.b.static(mesh(new THREE.BoxGeometry(0.22, 0.14, 0.3), this.b.mat('#8c1c2c', 0.4), x - 0.3, f + 1.0, z - 0.5));
    const dealer = this.figure({ suit: '#1c1630', skin: SKINS[3], bowtie: true });
    this.b.add(dealer.root, x + 0.55, f, z).rotation.y = -Math.PI / 2;
    this.croupiers.push(dealer);
  }

  /** Une petite pile de jetons de couleur. */
  private chips(x: number, z: number, n: number): void {
    const colors = ['#e63946', '#2ec4b6', '#1c1630', '#f6e7c8', '#7b4fd6'];
    for (let i = 0; i < n; i++) {
      this.b.static(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.025, 14), this.b.mat(colors[i % colors.length], 0.4), x, CASINO.floor + 0.955 + i * 0.026, z));
    }
  }

  /* ------------------------------------------------------------------ */
  /* Bar, caisse, mur du fond                                            */
  /* ------------------------------------------------------------------ */

  private buildBar(): void {
    const b = this.b;
    const f = CASINO.floor;
    const { x0, x1, z0, z1 } = CASINO.bar;
    b.block(x0, x1, f, f + 1.05, z0 + 0.3, z1, b.mat(C.woodDark, 0.3));
    b.block(x0 - 0.12, x1 + 0.05, f + 1.05, f + 1.13, z0 + 0.3, z1 + 0.1, b.mat(C.gold, 0.45), false);
    b.block(x0 - 0.02, x0, f + 0.2, f + 0.95, z0 + 0.3, z1, b.mat('#8c1c2c', 0.35), false);
    // Étagère à bouteilles contre le mur du fond.
    const back = CASINO.x1 - CASINO.wall;
    b.block(back - 0.35, back, f, f + 2.6, z0 + 0.3, z1 - 0.5, b.mat(C.wood, 0.3));
    const glass = ['#5fd67a', '#e8b931', '#ff8fb8', '#4fc3ff', '#c9283a'];
    for (const y of [1.25, 1.85, 2.45]) {
      for (let z = z0 + 0.6, i = 0; z < z1 - 0.7; z += 0.32, i++) {
        const bottle = new THREE.Group();
        bottle.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.26, 8), new THREE.MeshBasicMaterial({ color: glass[(i + Math.round(y * 10)) % glass.length] }), 0, 0.13, 0));
        bottle.add(mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.1, 6), b.mat('#1c1630', 0.3), 0, 0.31, 0));
        bottle.position.set(back - 0.2, f + y - 0.55, z);
        b.static(bottle);
      }
    }
    // Tabourets côté salle et le barman.
    for (let z = z0 + 1.0; z < z1; z += 1.2) {
      const stool = new THREE.Group();
      stool.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 14), b.mat('#b3243b', 0.35), 0, 0.78, 0));
      stool.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.7, 8), b.mat('#d7dde8', 0.45), 0, 0.39, 0));
      stool.position.set(x0 - 0.55, f, z);
      b.static(stool);
    }
    const barman = this.figure({ suit: '#f3efe6', skin: SKINS[1], bowtie: true });
    this.b.add(barman.root, x1 + 0.6, f, (z0 + z1) / 2).rotation.y = -Math.PI / 2;
    this.croupiers.push(barman);
    // Enseigne néon au-dessus du bar.
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.7), new THREE.MeshBasicMaterial({ map: textTexture('COCKTAILS', '#ff4f9a', '#1c1630', 512, 112) }));
    sign.position.set(back - 0.4, 3.5, (z0 + z1) / 2);
    sign.rotation.y = -Math.PI / 2;
    b.static(sign);
  }

  private buildCage(): void {
    const b = this.b;
    const f = CASINO.floor;
    const { x0, z0, z1 } = CASINO.cage;
    const back = CASINO.x1 - CASINO.wall;
    // Comptoir et grille dorée jusqu'à 2,7 m.
    b.block(x0, x0 + 0.6, f, f + 1.1, z0, z1, b.mat(C.woodDark, 0.3));
    b.block(x0 - 0.06, x0 + 0.66, f + 1.1, f + 1.17, z0, z1, b.mat(C.gold, 0.45), false);
    for (const z of [z0, z1]) b.block(x0, back, f, 2.9, z - 0.08, z + 0.08, b.mat(C.woodDark, 0.3));
    const bars = b.mat(C.gold, 0.5);
    for (let z = z0 + 0.15; z < z1; z += 0.22) {
      b.static(mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 6), bars, x0 + 0.3, f + 1.92, z));
    }
    b.block(x0, x0 + 0.6, 2.67, 2.9, z0, z1, b.mat(C.woodDark, 0.3));
    b.physics.addStaticBox({ x: x0 + 0.3, y: 1.6, z: (z0 + z1) / 2 }, { x: 0.3, y: 1.6, z: (z1 - z0) / 2 });
    // Guichets : trois ouvertures et leur lampe verte.
    for (const z of [-2.6, 0, 2.6]) {
      b.static(mesh(new THREE.BoxGeometry(0.05, 0.4, 0.7), new THREE.MeshBasicMaterial({ color: '#1c1630' }), x0 - 0.01, f + 1.45, z));
      b.static(mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: '#5fd67a' }), x0 + 0.3, 2.95, z));
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.8), new THREE.MeshBasicMaterial({ map: textTexture('CAISSE', '#e8b931', '#1c1630', 512, 100) }));
    sign.position.set(x0 - 0.02, 3.4, 0);
    sign.rotation.y = -Math.PI / 2;
    b.static(sign);
    // Piles de billets derrière la grille, et la caissière.
    for (const z of [-3.8, -1.2, 1.4, 3.6]) {
      b.static(mesh(new THREE.BoxGeometry(0.3, 0.2, 0.16), b.mat('#5fd67a', 0.45), back - 0.6, f + 1.0, z));
    }
    b.block(back - 0.9, back, f, f + 0.9, z0 + 0.2, z1 - 0.2, b.mat(C.wood, 0.3), false);
    const cashier = this.figure({ suit: '#2e6b4f', skin: SKINS[4], dress: true, hair: '#3a2419' });
    this.b.add(cashier.root, x0 + 1.15, f, 0).rotation.y = -Math.PI / 2;
    this.lookers.push({ fig: cashier, phase: 1.1 });
  }

  private buildBackWall(): void {
    const b = this.b;
    const f = CASINO.floor;
    const back = CASINO.x1 - CASINO.wall;
    // La porte de la salle de comptage : épaisse, cloutée, « Privé ».
    const { z, width } = CASINO.privateDoor;
    b.block(back - 0.12, back, f, f + 2.6, z - width / 2 - 0.15, z + width / 2 + 0.15, b.mat(C.gold, 0.45), false);
    b.block(back - 0.16, back - 0.04, f, f + 2.45, z - width / 2, z + width / 2, b.mat('#3d3d4d', 0.3), false);
    for (let y = 0.5; y < 2.4; y += 0.45) {
      for (const dz of [-0.45, 0, 0.45]) b.static(mesh(new THREE.SphereGeometry(0.035, 6, 4), b.mat(C.gold, 0.5), back - 0.17, f + y, z + dz));
    }
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.26), new THREE.MeshBasicMaterial({ map: textTexture('PRIVÉ', '#1c1630', '#e8b931', 256, 64) }));
    plate.position.set(back - 0.18, f + 1.75, z);
    plate.rotation.y = -Math.PI / 2;
    b.static(plate);
    const guard = this.figure({ suit: '#1c1630', skin: SKINS[3], shades: true });
    this.b.add(guard.root, back - 1.0, f, z + 1.2).rotation.y = -Math.PI / 2;
    this.lookers.push({ fig: guard, phase: 2.4 });
    b.physics.addStaticBox({ x: back - 1.0, y: 0.9, z: z + 1.2 }, { x: 0.25, y: 0.9, z: 0.25 });

    // La grande roue de la fortune.
    const { x: wx, z: wz } = CASINO.wheel;
    const wheel = this.fortune;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.12, 24), [
      b.mat(C.gold, 0.5), new THREE.MeshBasicMaterial({ map: fortuneTexture() }), b.mat(C.gold, 0.5),
    ]);
    disc.rotation.z = Math.PI / 2;
    wheel.add(disc);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      wheel.add(mesh(new THREE.SphereGeometry(0.045, 6, 4), this.blink[i % 4], -0.08, Math.sin(a) * 1.55, Math.cos(a) * 1.55));
    }
    this.b.add(wheel, wx, 3.0, wz);
    b.static(mesh(new THREE.ConeGeometry(0.16, 0.4, 3), b.mat('#e63946', 0.45), wx - 0.1, 4.7, wz));
    b.block(wx + 0.1, wx + 0.5, f, 3.0, wz - 0.12, wz + 0.12, b.mat(C.gold, 0.45));
    b.block(wx - 0.4, wx + 0.5, f, f + 0.5, wz - 1.2, wz + 1.2, b.mat('#8c1c2c', 0.35));

    // Néon « ROYAL FLAMINGO » au-dessus de la caisse.
    const neon = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.1), new THREE.MeshBasicMaterial({ map: textTexture('ROYAL FLAMINGO', '#ff4f9a', '#2a1838', 1024, 160) }));
    neon.position.set(back - 0.02, 4.6, 0);
    neon.rotation.y = -Math.PI / 2;
    b.static(neon);
  }

  private buildPillars(): void {
    const b = this.b;
    const f = CASINO.floor;
    const H = CASINO.ceiling;
    for (const [x, z] of CASINO.pillars) {
      const g = new THREE.Group();
      g.add(mesh(new THREE.CylinderGeometry(0.34, 0.34, H - f - 0.1, 16), b.mat('#ff8fb8', 0.35), 0, (H - f) / 2, 0));
      for (const y of [0.15, H - f - 0.5]) g.add(mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.3, 16), b.mat(C.gold, 0.45), 0, y, 0));
      for (const y of [1.2, 2.4]) g.add(mesh(new THREE.TorusGeometry(0.35, 0.03, 6, 20).rotateX(Math.PI / 2), b.mat(C.gold, 0.5), 0, y, 0));
      g.position.set(x, f, z);
      b.static(g);
      b.physics.addStaticCylinder({ x, y: H / 2, z }, H / 2, 0.46);
    }
  }

  private buildChandeliers(): void {
    const b = this.b;
    const H = CASINO.ceiling;
    const crystal = new THREE.MeshBasicMaterial({ color: '#fff4d6' });
    const gold = b.mat(C.gold, 0.55);
    for (const [x, z] of CASINO.chandeliers) {
      const g = new THREE.Group();
      g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6), gold, 0, -0.5, 0));
      g.add(mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 24).rotateX(Math.PI / 2), gold, 0, -1.15, 0));
      g.add(mesh(new THREE.TorusGeometry(0.45, 0.04, 6, 20).rotateX(Math.PI / 2), gold, 0, -1.4, 0));
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.add(mesh(new THREE.ConeGeometry(0.06, 0.28, 6).rotateX(Math.PI), crystal, Math.cos(a) * 0.75, -1.32, Math.sin(a) * 0.75));
        g.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), crystal, Math.cos(a) * 0.75, -1.08, Math.sin(a) * 0.75));
      }
      g.add(mesh(new THREE.ConeGeometry(0.22, 0.5, 10).rotateX(Math.PI), crystal, 0, -1.6, 0));
      g.position.set(x, H - 0.1, z);
      b.static(g);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Personnages                                                         */
  /* ------------------------------------------------------------------ */

  private figure(l: FigureLook): Figure {
    const b = this.b;
    const root = new THREE.Group();
    const legs = b.mat('#1c1630', 0.3);
    const suitM = b.mat(l.suit, 0.35);
    const skinM = b.mat(l.skin, 0.4);
    const hip = l.seated ? 0.78 : 0.86;
    for (const s of [-1, 1]) {
      if (l.seated) {
        const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.3, 4, 8).rotateX(Math.PI / 2), legs);
        thigh.position.set(s * 0.1, hip, 0.18);
        root.add(thigh);
        const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.5, 4, 8), legs);
        shin.position.set(s * 0.1, 0.45, 0.36);
        root.add(shin);
      } else {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.7, 4, 8), legs);
        leg.position.set(s * 0.1, 0.43, 0);
        root.add(leg);
      }
    }
    const torso = new THREE.Group();
    torso.position.y = hip;
    root.add(torso);
    if (l.dress) {
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 0.5, 14), suitM);
      skirt.position.y = l.seated ? 0.05 : -0.12;
      torso.add(skirt);
    }
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.36, 4, 10), suitM);
    body.position.y = 0.3;
    body.scale.set(1, 1, 0.75);
    torso.add(body);
    if (!l.dress) {
      torso.add(mesh(new THREE.BoxGeometry(0.12, 0.26, 0.04), b.mat('#f3efe6', 0.4), 0, 0.42, 0.15));
      torso.add(mesh(l.bowtie ? new THREE.BoxGeometry(0.16, 0.06, 0.03) : new THREE.BoxGeometry(0.05, 0.2, 0.03), b.mat(l.bowtie ? '#c9283a' : '#1c1630', 0.4), 0, l.bowtie ? 0.53 : 0.44, 0.17));
    }
    const head = new THREE.Group();
    head.position.y = 0.72;
    torso.add(head);
    head.add(mesh(new THREE.SphereGeometry(0.14, 14, 10), skinM, 0, 0.1, 0));
    for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.017, 6, 4), b.mat('#1c1630', 0.2), s * 0.05, 0.13, 0.13));
    if (l.shades) head.add(mesh(new THREE.BoxGeometry(0.22, 0.05, 0.03), b.mat('#1c1630', 0.2), 0, 0.13, 0.135));
    if (l.hair) {
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), b.mat(l.hair, 0.35));
      hair.position.set(0, 0.2, -0.02);
      hair.scale.set(1, 1.15, 1);
      head.add(hair);
    }
    if (l.hat) {
      head.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 16), b.mat(l.hat, 0.3), 0, 0.2, 0));
      head.add(mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.13, 14), b.mat(l.hat, 0.3), 0, 0.28, 0));
    }
    const arm = (s: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.25, 0.55, 0);
      pivot.add(mesh(new THREE.CapsuleGeometry(0.06, 0.3, 4, 8), suitM, 0, -0.2, 0));
      pivot.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), skinM, 0, -0.42, 0));
      torso.add(pivot);
      return pivot;
    };
    return { root, torso, head, armL: arm(-1), armR: arm(1) };
  }

  /* ------------------------------------------------------------------ */
  /* Animation                                                           */
  /* ------------------------------------------------------------------ */

  update(dt: number, near: boolean): void {
    this.time += dt;
    const t = this.time;
    // Les lumières des machines clignotent en permanence (on les voit de la rue).
    const hues = [0.14, 0.95, 0.5, 0.08];
    this.blink.forEach((m, i) => {
      const on = Math.sin(t * 5 + i * 1.6) > -0.2;
      m.color.setHSL(hues[i], 0.9, on ? 0.62 : 0.28);
    });
    if (!near) return;
    // Roulette et grande roue.
    this.rouletteWheel.rotation.y += dt * (this.spinning ? 7 : 0.8);
    this.fortune.rotation.x += dt * 0.25;
    // Les joueurs tirent le levier de temps en temps.
    for (const p of this.players) {
      const c = (t * p.speed + p.phase) % 4;
      const pull = c < 0.5 ? Math.sin((c / 0.5) * Math.PI) : 0;
      p.fig.armR.rotation.x = -1.2 + pull * 0.9;
      p.fig.armL.rotation.x = -0.6;
      p.fig.head.rotation.x = c > 0.5 && c < 2.2 ? -0.1 : 0.05;
    }
    // Croupiers et barman : geste de la main, la tête qui balaie la table.
    this.croupiers.forEach((f, i) => {
      f.armR.rotation.x = -0.5 - Math.max(0, Math.sin(t * 1.3 + i)) * 0.7;
      f.armL.rotation.x = -0.4;
      f.head.rotation.y = Math.sin(t * 0.6 + i * 2) * 0.45;
    });
    for (const l of this.lookers) {
      l.fig.head.rotation.y = Math.sin(t * 0.4 + l.phase) * 0.5;
      l.fig.torso.rotation.z = Math.sin(t * 0.9 + l.phase) * 0.02;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Outils                                                              */
/* ------------------------------------------------------------------ */

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Moquette de casino : fond bordeaux, losanges dorés et petits cercles turquoise. */
function carpetTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#7a1f3d';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#e8b931';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(64, 6);
    g.lineTo(122, 64);
    g.lineTo(64, 122);
    g.lineTo(6, 64);
    g.closePath();
    g.stroke();
    g.fillStyle = '#2ec4b6';
    for (const [x, y] of [[0, 0], [128, 0], [0, 128], [128, 128], [64, 64]]) {
      g.beginPath();
      g.arc(x, y, 11, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ff8fb8';
    for (const [x, y] of [[64, 0], [0, 64], [128, 64], [64, 128]]) {
      g.beginPath();
      g.arc(x, y, 6, 0, Math.PI * 2);
      g.fill();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

/** Écran d'une machine : trois fenêtres avec leur symbole (redessiné quand les images arrivent). */
function screenTexture(symbols: SlotSymbol[]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 128;
  const g = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    g.fillStyle = '#1c1630';
    g.fillRect(0, 0, 192, 128);
    symbols.forEach((s, i) => {
      g.fillStyle = '#fdf8ec';
      g.fillRect(8 + i * 61, 14, 54, 86);
      const img = symbolImage(s);
      if (img.complete && img.naturalWidth) g.drawImage(img, 10 + i * 61, 30, 50, 50);
    });
    g.fillStyle = '#e8b931';
    g.fillRect(0, 108, 192, 20);
    g.fillStyle = '#1c1630';
    g.font = '14px Bungee, sans-serif';
    g.textAlign = 'center';
    g.fillText('ROYAL FLAMINGO', 96, 123);
    tex.needsUpdate = true;
  };
  draw();
  for (const s of symbols) symbolImage(s).addEventListener('load', draw);
  return tex;
}

/** Le cylindre de la roulette, vu de dessus : 37 cases rouges, noires et le zéro vert. */
function wheelTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g) => {
    const n = WHEEL_ORDER.length;
    g.fillStyle = '#3a2419';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      const num = WHEEL_ORDER[i];
      g.fillStyle = num === 0 ? '#1f9a5a' : isRed(num) ? '#d0312d' : '#1c1630';
      g.beginPath();
      g.moveTo(128, 128);
      g.arc(128, 128, 126, a0, a1);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#8a5a3c';
    g.beginPath();
    g.arc(128, 128, 70, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#e8b931';
    g.lineWidth = 4;
    g.stroke();
  });
}

/** La roue de la fortune : 12 quartiers de couleur et leurs gains. */
function fortuneTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g) => {
    const colors = ['#ff4f9a', '#ffd23f', '#2ec4b6', '#7b4fd6', '#ff8c42', '#5fd67a'];
    const prizes = ['5', '10', '20', '50', '★', '2'];
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      const a1 = ((i + 1) / 12) * Math.PI * 2;
      g.fillStyle = colors[i % colors.length];
      g.beginPath();
      g.moveTo(128, 128);
      g.arc(128, 128, 126, a0, a1);
      g.closePath();
      g.fill();
      g.strokeStyle = '#1c1630';
      g.lineWidth = 3;
      g.stroke();
      g.save();
      g.translate(128, 128);
      g.rotate((a0 + a1) / 2);
      g.fillStyle = '#1c1630';
      g.font = '22px Bungee, sans-serif';
      g.textAlign = 'center';
      g.fillText(prizes[i % prizes.length], 92, 8);
      g.restore();
    }
    g.fillStyle = '#e8b931';
    g.beginPath();
    g.arc(128, 128, 18, 0, Math.PI * 2);
    g.fill();
  });
}
