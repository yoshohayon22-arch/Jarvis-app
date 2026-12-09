import * as THREE from 'three';
import type { RAPIER, Physics } from '../core/Physics';
import { getToonGradient } from '../core/Toon';
import { StaticBatcher } from '../core/StaticBatcher';
import { CLUB } from '../data/hideout';
import { HQ } from '../data/hq';
import type { UpgradeId } from '../data/progress';

/**
 * Le Moonlight Jazz (jalon 7) : le club, au rez-de-chaussée, et la planque derrière.
 *
 *  - le club (côté rue) : scène et trio de jazz qui joue en rythme, bar et barman, tables
 *    avec leurs lampes rouges, affiches. On le voit depuis la rue, à travers les vitres ;
 *  - la porte de la cave, au bout du bar, s'ouvre toute seule quand Johnny s'approche ;
 *  - la planque : tableau des plans (texture redessinée quand la partie change), magot qui
 *    grossit avec l'argent, garde-robe, canapé, ordinateur à bandes et radio de la police,
 *    et trois améliorations à acheter (juke-box, billard, néon « ACE »).
 *
 * Comme pour la bijouterie, rien ici ne reçoit l'ombre du soleil (le bâtiment au-dessus
 * plongerait tout dans le noir) : les matériaux ont leur propre lumière.
 */

const C = {
  clubWall: '#2b2456',
  clubLow: '#5a1e35',
  gold: '#e8b931',
  wood: '#5b3a29',
  woodDark: '#3a2419',
  woodLight: '#8a5a3c',
  floorClub: '#4a2a22',
  ceiling: '#1d1838',
  hideWall: '#6b4434',
  hideLow: '#4a3328',
  concrete: '#7f776c',
  cork: '#b8875a',
  felt: '#1f7a4d',
  outer: '#3b3f8f',
};

/** Personnage simple (musiciens, barman) : on anime tronc, tête et bras. */
interface Figure {
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
}

/** Ce que le tableau des plans affiche (dessiné dans une texture). */
export interface BoardInfo {
  cards: { title: string; district: string; state: 'done' | 'open' | 'locked'; count: number; note: string }[];
  clippings: { title: string; day: number }[];
  plan: string | null;
  suspicion: number;
  rank: string;
}

export class HideoutInterior {
  readonly root = new THREE.Group();
  private readonly batcher = new StaticBatcher();
  private readonly matCache = new Map<string, THREE.MeshToonMaterial>();
  private readonly glowMats: { mat: THREE.MeshToonMaterial; base: number }[] = [];
  // Porte de la cave.
  private readonly doorPivot = new THREE.Group();
  private readonly doorCollider: RAPIER.Collider;
  private doorAngle = 0;
  private doorOpen = false;
  // Animations.
  private readonly band: { fig: Figure; role: 'piano' | 'bass' | 'drums' | 'bar' }[] = [];
  private readonly reels: THREE.Object3D[] = [];
  private readonly blinkers: THREE.MeshBasicMaterial[] = [];
  private readonly cymbal = new THREE.Group();
  private time = 0;
  // Planque.
  private readonly stash = new THREE.Group();
  private readonly heart = new THREE.Group();
  private readonly upgrades = new Map<UpgradeId, THREE.Group>();
  private readonly upgradeColliders = new Map<UpgradeId, RAPIER.Collider>();
  private readonly jukeLights: THREE.MeshBasicMaterial[] = [];
  private readonly boardCanvas = document.createElement('canvas');
  private readonly boardTex: THREE.CanvasTexture;
  private stashKey = '';

  constructor(scene: THREE.Scene, private readonly physics: Physics) {
    this.root.name = 'moonlight-jazz';
    scene.add(this.root);
    this.boardCanvas.width = 1024;
    this.boardCanvas.height = 512;
    this.boardTex = new THREE.CanvasTexture(this.boardCanvas);
    this.boardTex.colorSpace = THREE.SRGBColorSpace;

    this.buildShell();
    this.buildClub();
    this.buildBand();
    this.doorCollider = this.buildSecretDoor();
    this.buildHideout();
    this.buildUpgrades();

    this.batcher.build(this.root);
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.receiveShadow = false;
      m.castShadow = false;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Outils de construction                                              */
  /* ------------------------------------------------------------------ */

  /** Matériau d'intérieur : un toon avec sa propre lumière. */
  private mat(color: string, glow = 0.3, map?: THREE.Texture): THREE.MeshToonMaterial {
    const key = `${color}|${glow}|${map?.uuid ?? ''}`;
    let m = this.matCache.get(key);
    if (!m) {
      m = new THREE.MeshToonMaterial({ color, gradientMap: getToonGradient(), emissive: color, emissiveIntensity: glow });
      if (map) {
        m.map = map;
        m.emissiveMap = map;
        m.emissive.set('#ffffff');
      }
      this.matCache.set(key, m);
      this.glowMats.push({ mat: m, base: glow });
    }
    return m;
  }

  /** Boîte immobile du décor (fusionnée), avec ou sans collision. */
  private block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, material: THREE.Material, collide = false): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    mesh.userData.noShadow = true;
    this.batcher.add(mesh);
    if (collide) this.collider(x0, x1, y0, y1, z0, z1);
  }

  private collider(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): RAPIER.Collider {
    return this.physics.addStaticBox(
      { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 },
      { x: (x1 - x0) / 2, y: (y1 - y0) / 2, z: (z1 - z0) / 2 },
    );
  }

  /** Objet immobile quelconque, fusionné avec le décor. */
  private fixed(obj: THREE.Object3D, x: number, y: number, z: number, rotY = 0): void {
    obj.position.set(x, y, z);
    obj.rotation.y = rotY;
    obj.traverse((o) => (o.userData.noShadow = true));
    this.root.add(obj);
    obj.updateMatrixWorld(true);
    this.batcher.add(obj);
    this.root.remove(obj);
  }

  /** Objet libre (animé ou changeant) : ajouté tel quel. */
  private add(obj: THREE.Object3D, x: number, y: number, z: number, rotY = 0): THREE.Object3D {
    obj.position.set(x, y, z);
    obj.rotation.y = rotY;
    this.root.add(obj);
    return obj;
  }

  private mesh(geo: THREE.BufferGeometry, color: string, glow = 0.3): THREE.Mesh {
    return new THREE.Mesh(geo, this.mat(color, glow));
  }

  /* ------------------------------------------------------------------ */
  /* Murs, sols, plafond                                                 */
  /* ------------------------------------------------------------------ */

  private buildShell(): void {
    const { x0, x1, z0, z1, wall: t, floor: f, ceiling: ceil, upper: top, partitionX: px } = CLUB;
    const outer = this.mat(C.outer, 0.15);
    const club = this.mat(C.clubWall, 0.35);
    const clubLow = this.mat(C.clubLow, 0.35);
    const hide = this.mat(C.hideWall, 0.35);
    const hideLow = this.mat(C.hideLow, 0.35);
    const gold = this.mat(C.gold, 0.45);
    const skin = 0.06;

    // --- Façade (est) : murs autour des vitres et de la porte ---------------------------------
    const fd = CLUB.frontDoor;
    const dl = fd.z - fd.width / 2;
    const dr = fd.z + fd.width / 2;
    const [wy0, wy1] = CLUB.windowY;
    const [[a0, a1], [b0, b1]] = CLUB.windows;
    for (const [m, xa, xb] of [[outer, x1 - skin, x1], [club, x1 - t, x1 - skin]] as const) {
      for (const [za, zb] of [[z0, dl], [dr, z1]]) {
        this.block(xa, xb, 0, wy0, za, zb, m);
        this.block(xa, xb, wy1, top, za, zb, m);
      }
      this.block(xa, xb, fd.height, top, dl, dr, m);
      for (const [za, zb] of [[z0, a0], [a1, dl], [dr, b0], [b1, z1]]) this.block(xa, xb, wy0, wy1, za, zb, m);
    }
    this.collider(x1 - t, x1, 0, top, z0, dl);
    this.collider(x1 - t, x1, 0, top, dr, z1);
    this.collider(x1 - t, x1, fd.height, top, dl, dr);
    // Rideaux de velours de part et d'autre des vitres (côté salle).
    for (const [za, zb] of [[a0, a1], [b0, b1]]) {
      for (const z of [za + 0.25, zb - 0.25]) this.block(x1 - t - 0.12, x1 - t, f, 3.7, z - 0.28, z + 0.28, clubLow);
      this.block(x1 - t - 0.1, x1 - t, 3.5, 3.9, za, zb, gold);
    }

    // --- Murs nord, sud et fond ---------------------------------------------------------------
    // Le mur sud de la planque est percé : la porte du QG (jalon 16), dans la tour voisine.
    const qd = HQ.innerDoor;
    for (const [za, zb] of [[z0, z0 + t], [z1 - t, z1]]) {
      this.block(px, x1 - t, 0, 1.2, za, zb, clubLow);
      this.block(px, x1 - t, 1.2, top, za, zb, club);
      if (za === z0) {
        this.block(x0, px, 0, 1.1, za, zb, hideLow);
        this.block(x0, px, 1.1, top, za, zb, hide);
        this.collider(x0, x1, 0, top, za, zb);
      } else {
        for (const [xa, xb] of [[x0, qd.x0], [qd.x1, px]]) {
          this.block(xa, xb, 0, 1.1, za, zb, hideLow);
          this.block(xa, xb, 1.1, top, za, zb, hide);
        }
        this.block(qd.x0, qd.x1, qd.height, top, za, zb, hide);
        // Chambranle doré : on voit tout de suite qu'il y a un passage.
        for (const x of [qd.x0 - 0.08, qd.x1]) this.block(x, x + 0.08, f, qd.height + 0.08, za - 0.04, za, gold);
        this.block(qd.x0 - 0.08, qd.x1 + 0.08, qd.height, qd.height + 0.08, za - 0.04, za, gold);
        this.collider(x0, qd.x0, 0, top, za, zb);
        this.collider(qd.x1, x1, 0, top, za, zb);
        this.collider(qd.x0, qd.x1, qd.height, top, za, zb);
      }
      // Cimaise dorée côté club.
      const zin = za === z0 ? z0 + t : z1 - t - 0.04;
      this.block(px, x1 - t, 1.2, 1.28, zin, zin + 0.04, gold);
    }
    this.block(x0, x0 + t, 0, 1.1, z0, z1, hideLow);
    this.block(x0, x0 + t, 1.1, top, z0, z1, hide);
    this.collider(x0, x0 + t, 0, top, z0, z1);

    // --- Cloison club / planque, avec la porte de la cave -------------------------------------
    const sd = CLUB.secretDoor;
    const sl = sd.z - sd.width / 2;
    const sr = sd.z + sd.width / 2;
    for (const [m, xa, xb] of [[hide, px - 0.12, px], [club, px, px + 0.12]] as const) {
      this.block(xa, xb, 0, ceil, z0 + t, sl, m);
      this.block(xa, xb, 0, ceil, sr, z1 - t, m);
      this.block(xa, xb, sd.height, ceil, sl, sr, m);
    }
    this.collider(px - 0.12, px + 0.12, 0, ceil, z0 + t, sl);
    this.collider(px - 0.12, px + 0.12, 0, ceil, sr, z1 - t);
    // Chambranle et plaque « PRIVÉ » côté club.
    this.block(px + 0.12, px + 0.16, 0, sd.height + 0.08, sl - 0.08, sl, gold);
    this.block(px + 0.12, px + 0.16, 0, sd.height + 0.08, sr, sr + 0.08, gold);
    this.block(px + 0.12, px + 0.16, sd.height, sd.height + 0.08, sl - 0.08, sr + 0.08, gold);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.26), new THREE.MeshBasicMaterial({ map: textTexture('PRIVÉ', '#1c1630', '#e8b931', 256, 64) }));
    this.add(plate, px + 0.17, sd.height + 0.32, sd.z, Math.PI / 2);

    // --- Sols et plafond ------------------------------------------------------------------------
    const planks = plankTexture();
    planks.repeat.set((x1 - px) / 2, (z1 - z0) / 2);
    const clubFloor = new THREE.Mesh(new THREE.PlaneGeometry(x1 - t - px, z1 - z0 - 2 * t).rotateX(-Math.PI / 2), this.mat('#ffffff', 0.25, planks));
    this.add(clubFloor, (px + x1 - t) / 2, f + 0.006, (z0 + z1) / 2);
    const hideFloor = new THREE.Mesh(new THREE.PlaneGeometry(px - x0 - t, z1 - z0 - 2 * t).rotateX(-Math.PI / 2), this.mat(C.concrete, 0.28));
    this.add(hideFloor, (x0 + t + px) / 2, f + 0.006, (z0 + z1) / 2);
    // Tapis persan sous le billard.
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.4).rotateX(-Math.PI / 2), this.mat('#ffffff', 0.3, rugTexture()));
    this.add(rug, -64.8, f + 0.012, -11.2);
    this.block(x0 + t, x1 - t, ceil, ceil + 0.05, z0 + t, z1 - t, this.mat(C.ceiling, 0.3));

    // Plafonniers : disques lumineux et abat-jour.
    const lamp = new THREE.MeshBasicMaterial({ color: '#ffe2a6' });
    const disc = new THREE.CircleGeometry(0.26, 18).rotateX(Math.PI / 2);
    for (const [x, z] of [[-55.5, -13.5], [-55.5, -8.5], [-58, -11], [-65.5, -14], [-65.5, -8], [-68, -11]]) {
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 0.3, 16, 1, true), this.mat(x < -61 ? '#2f5d4a' : C.gold, 0.4));
      shade.material.side = THREE.DoubleSide;
      this.fixed(shade, x, ceil - 0.75, z);
      this.block(x - 0.01, x + 0.01, ceil - 0.6, ceil, z - 0.01, z + 0.01, this.mat('#1c1630', 0.2));
      const bulb = new THREE.Mesh(disc, lamp);
      this.add(bulb, x, ceil - 0.89, z);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Le club                                                             */
  /* ------------------------------------------------------------------ */

  private buildClub(): void {
    const { floor: f, wall: t, z0, z1, x1 } = CLUB;
    const wood = this.mat(C.wood, 0.3);
    const woodDark = this.mat(C.woodDark, 0.3);
    const gold = this.mat(C.gold, 0.45);

    // --- Scène, avec sa rampe dorée et le rideau rouge derrière ---------------------------------
    const s = CLUB.stage;
    this.block(s.x0, s.x1, f, f + s.height, s.z0, s.z1, wood, true);
    this.block(s.x1 - 0.05, s.x1, f + s.height - 0.08, f + s.height, s.z0, s.z1, gold);
    this.block(CLUB.partitionX + 0.12, CLUB.partitionX + 0.2, f + s.height, 4.2, s.z0 - 0.4, s.z1 + 0.4, this.mat('#8c1c2c', 0.35));
    for (let z = s.z0 - 0.3; z < s.z1 + 0.4; z += 0.55) {
      this.block(CLUB.partitionX + 0.2, CLUB.partitionX + 0.28, f + s.height, 4.2, z, z + 0.18, this.mat('#a3283a', 0.35));
    }
    // Enseigne lumineuse « MOONLIGHT » au-dessus de la scène.
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.7), new THREE.MeshBasicMaterial({ map: neonTexture('MOONLIGHT', '#6fc3e8'), transparent: true }));
    this.add(sign, CLUB.partitionX + 0.32, 3.75, (s.z0 + s.z1) / 2, Math.PI / 2);

    // --- Bar et tabourets ------------------------------------------------------------------------
    const b = CLUB.bar;
    this.block(b.x0, b.x1, f, f + 1.05, b.z1 - 0.55, b.z1, woodDark, true);
    this.block(b.x0 - 0.05, b.x1 + 0.05, f + 1.05, f + 1.12, b.z1 - 0.62, b.z1 + 0.08, this.mat('#a8462f', 0.35));
    this.block(b.x0, b.x1, f + 0.2, f + 0.26, b.z1 + 0.0, b.z1 + 0.02, gold);
    // Étagères à bouteilles contre le mur, et miroir.
    this.block(b.x0 + 0.2, b.x1 - 0.2, 1.4, 3.1, z0 + t, z0 + t + 0.06, this.mat('#9fc7d8', 0.45));
    for (const y of [1.55, 2.2, 2.85]) {
      this.block(b.x0 + 0.1, b.x1 - 0.1, y - 0.05, y, z0 + t, z0 + t + 0.32, wood);
      for (let x = b.x0 + 0.35, i = 0; x < b.x1 - 0.3; x += 0.32, i++) {
        const color = ['#2e7d4f', '#8c2f39', '#d6a640', '#e8e2d0', '#5c3c8a'][(i + Math.round(y * 3)) % 5];
        const bottle = this.mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.32, 8), color, 0.5);
        this.fixed(bottle, x, y + 0.16, z0 + t + 0.16);
        const neck = this.mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.1, 6), color, 0.5);
        this.fixed(neck, x, y + 0.37, z0 + t + 0.16);
      }
    }
    for (let x = b.x0 + 0.6; x < b.x1 - 0.2; x += 1.15) this.stool(x, b.z1 + 0.5);

    // --- Tables rondes avec lampes rouges ----------------------------------------------------------
    for (const [x, z] of [[-55.6, -13.4], [-55.6, -7.6], [-57.4, -10.5], [-54.0, -5.6]] as const) {
      const top = this.mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 20), '#f3e6cc', 0.35);
      this.fixed(top, x, f + 0.78, z);
      const stem = this.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 8), '#2a2a32', 0.2);
      this.fixed(stem, x, f + 0.4, z);
      const foot = this.mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.04, 14), '#2a2a32', 0.2);
      this.fixed(foot, x, f + 0.02, z);
      const lampBase = this.mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.18, 8), C.gold, 0.4);
      this.fixed(lampBase, x, f + 0.9, z);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff5a5a' }));
      this.add(glow, x, f + 1.03, z);
      this.physics.addStaticCylinder({ x, y: 0.5, z }, 0.5, 0.58);
      for (const a of [0.6, 0.6 + Math.PI]) this.chair(x + Math.cos(a) * 0.95, z + Math.sin(a) * 0.95, Math.PI / 2 - a);
    }

    // --- Affiches de concerts au mur sud ---------------------------------------------------------
    const posters: [string, string, string][] = [
      ['DIZZY RAY', 'CE SOIR', '#e8364f'],
      ['THE SUNSET 3', 'SAMEDI', '#2e8a9e'],
      ['LADY MOON', 'VENDREDI', '#e8b931'],
    ];
    posters.forEach(([name, day, color], i) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.4), new THREE.MeshBasicMaterial({ map: posterTexture(name, day, color) }));
      this.add(p, -59.4 + i * 1.7, 2.3, z1 - t - 0.02, Math.PI);
      this.block(-59.4 + i * 1.7 - 0.56, -59.4 + i * 1.7 + 0.56, 1.54, 3.06, z1 - t - 0.02, z1 - t, gold);
    });
    // Porte-manteau et paillasson à l'entrée.
    this.block(x1 - t - 1.6, x1 - t - 0.2, CLUB.floor, CLUB.floor + 0.01, CLUB.frontDoor.z - 0.8, CLUB.frontDoor.z + 0.8, this.mat('#8c1c2c', 0.3));
  }

  private stool(x: number, z: number): void {
    const seat = this.mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.09, 14), '#c9283a', 0.4);
    this.fixed(seat, x, CLUB.floor + 0.78, z);
    const leg = this.mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.74, 6), '#c0c6cc', 0.3);
    this.fixed(leg, x, CLUB.floor + 0.37, z);
    const foot = this.mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 12), '#c0c6cc', 0.3);
    this.fixed(foot, x, CLUB.floor + 0.015, z);
  }

  private chair(x: number, z: number, rot: number): void {
    const g = new THREE.Group();
    const seat = this.mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), '#8c1c2c', 0.35);
    seat.position.y = 0.46;
    g.add(seat);
    const back = this.mesh(new THREE.BoxGeometry(0.42, 0.5, 0.05), C.woodDark, 0.3);
    back.position.set(0, 0.74, -0.2);
    g.add(back);
    for (const [lx, lz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) {
      const leg = this.mesh(new THREE.BoxGeometry(0.04, 0.46, 0.04), C.woodDark, 0.3);
      leg.position.set(lx, 0.23, lz);
      g.add(leg);
    }
    this.fixed(g, x, CLUB.floor, z, rot);
  }

  /* ------------------------------------------------------------------ */
  /* L'orchestre et le barman                                            */
  /* ------------------------------------------------------------------ */

  /** Silhouette cartoon : jambes, veste, tête ronde, chapeau facultatif. Regarde vers +Z. */
  private figure(suit: string, skin: string, hat: string | null, seated = false): Figure {
    const root = new THREE.Group();
    const legs = this.mat('#1c1630', 0.3);
    const suitM = this.mat(suit, 0.35);
    const skinM = this.mat(skin, 0.4);
    const hip = seated ? 0.5 : 0.86;
    for (const s of [-1, 1]) {
      if (seated) {
        const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.3, 4, 8).rotateX(Math.PI / 2), legs);
        thigh.position.set(s * 0.1, hip, 0.18);
        root.add(thigh);
        const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.34, 4, 8), legs);
        shin.position.set(s * 0.1, 0.25, 0.36);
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
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.36, 4, 10), suitM);
    body.position.y = 0.3;
    body.scale.set(1, 1, 0.75);
    torso.add(body);
    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.04), this.mat('#f3efe6', 0.4));
    shirt.position.set(0, 0.42, 0.15);
    torso.add(shirt);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.03), this.mat('#c9283a', 0.4));
    tie.position.set(0, 0.53, 0.17);
    torso.add(tie);
    const head = new THREE.Group();
    head.position.y = 0.72;
    torso.add(head);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), skinM);
    face.position.y = 0.1;
    head.add(face);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 4), this.mat('#1c1630', 0.2));
      eye.position.set(s * 0.05, 0.13, 0.13);
      head.add(eye);
    }
    if (hat) {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 16), this.mat(hat, 0.3));
      brim.position.y = 0.2;
      head.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.13, 14), this.mat(hat, 0.3));
      crown.position.y = 0.28;
      head.add(crown);
    }
    const arm = (s: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.25, 0.55, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.3, 4, 8), suitM);
      upper.position.y = -0.2;
      pivot.add(upper);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), skinM);
      hand.position.y = -0.42;
      pivot.add(hand);
      torso.add(pivot);
      return pivot;
    };
    return { root, torso, head, armL: arm(-1), armR: arm(1) };
  }

  private buildBand(): void {
    const s = CLUB.stage;
    const y = CLUB.floor + s.height;
    // Pianiste : piano droit contre le rideau, de profil pour la salle.
    const piano = new THREE.Group();
    const body = this.mesh(new THREE.BoxGeometry(1.5, 1.3, 0.6), '#1b1622', 0.3);
    body.position.y = 0.65;
    piano.add(body);
    const keys = this.mesh(new THREE.BoxGeometry(1.36, 0.05, 0.22), '#f5f1e6', 0.5);
    keys.position.set(0, 0.76, 0.38);
    piano.add(keys);
    const ledge = this.mesh(new THREE.BoxGeometry(1.4, 0.05, 0.28), '#1b1622', 0.3);
    ledge.position.set(0, 0.72, 0.36);
    piano.add(ledge);
    this.fixed(piano, -59.6, y, -13.15);
    this.collider(-60.35, -58.85, y, y + 1.3, -13.45, -12.85);
    const bench = this.mesh(new THREE.BoxGeometry(0.8, 0.08, 0.36), '#1b1622', 0.3);
    this.fixed(bench, -59.6, y + 0.46, -12.25);
    const pianist = this.figure('#e8e2d0', '#8d5a3b', null, true);
    this.add(pianist.root, -59.6, y, -12.25, Math.PI);
    this.band.push({ fig: pianist, role: 'piano' });

    // Contrebassiste.
    const bassist = this.figure('#7a2b44', '#f0c8a0', '#1c1630');
    this.add(bassist.root, -59.5, y, -9.9, Math.PI / 2);
    this.band.push({ fig: bassist, role: 'bass' });
    const bass = new THREE.Group();
    const caisse = this.mesh(new THREE.SphereGeometry(0.34, 14, 10), '#9a4f22', 0.4);
    caisse.scale.set(0.75, 1.25, 0.35);
    caisse.position.y = 0.6;
    bass.add(caisse);
    const neck = this.mesh(new THREE.BoxGeometry(0.06, 0.95, 0.05), '#2a1a12', 0.3);
    neck.position.y = 1.4;
    bass.add(neck);
    this.add(bass, -59.05, y, -9.65, Math.PI / 2 + 0.25);

    // Batteur.
    const drummer = this.figure('#2e5d8a', '#f0c8a0', '#e8b931', true);
    this.add(drummer.root, -60.3, y, -7.6, Math.PI / 2);
    this.band.push({ fig: drummer, role: 'drums' });
    const kick = this.mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.3, 18).rotateZ(Math.PI / 2), '#e8364f', 0.45);
    this.fixed(kick, -59.55, y + 0.34, -7.6);
    const skinMat = this.mesh(new THREE.CircleGeometry(0.3, 18), '#f3efe6', 0.5);
    this.fixed(skinMat, -59.39, y + 0.34, -7.6, Math.PI / 2);
    for (const [dz, h] of [[-0.42, 0.62], [0.4, 0.58]] as const) {
      const tom = this.mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.18, 14), '#e8364f', 0.45);
      this.fixed(tom, -59.7, y + h, -7.6 + dz);
    }
    this.cymbal.add(this.mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.015, 18), C.gold, 0.6));
    this.add(this.cymbal, -59.45, y + 1.05, -8.15);
    const stand = this.mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.05, 6), '#c0c6cc', 0.3);
    this.fixed(stand, -59.45, y + 0.52, -8.15);

    // Barman, derrière son comptoir, qui essuie un verre.
    const barman = this.figure('#f3efe6', '#e0b08a', null);
    this.add(barman.root, -56.3, CLUB.floor, -17.35, 0);
    this.band.push({ fig: barman, role: 'bar' });
  }

  /* ------------------------------------------------------------------ */
  /* Porte de la cave                                                    */
  /* ------------------------------------------------------------------ */

  private buildSecretDoor(): RAPIER.Collider {
    const sd = CLUB.secretDoor;
    const px = CLUB.partitionX;
    // Pivot sur le gond (côté nord), le vantail s'étend vers le sud (+Z) : rotation -π/2.
    this.doorPivot.position.set(px, CLUB.floor, sd.z - sd.width / 2);
    this.doorPivot.rotation.y = -Math.PI / 2;
    const leaf = new THREE.Group();
    const panel = this.mesh(new THREE.BoxGeometry(sd.width - 0.04, sd.height - CLUB.floor - 0.02, 0.08), C.woodDark, 0.35);
    leaf.add(panel);
    for (const y of [-0.55, 0.45]) {
      const inset = this.mesh(new THREE.BoxGeometry(sd.width - 0.34, 0.75, 0.1), C.wood, 0.35);
      inset.position.y = y;
      leaf.add(inset);
    }
    const knob = this.mesh(new THREE.SphereGeometry(0.05, 8, 6), C.gold, 0.5);
    knob.position.set(sd.width / 2 - 0.15, -0.15, 0.07);
    leaf.add(knob);
    leaf.position.set(sd.width / 2, (sd.height - CLUB.floor) / 2, 0);
    this.doorPivot.add(leaf);
    this.root.add(this.doorPivot);
    return this.physics.addStaticBox({ x: px, y: sd.height / 2, z: sd.z }, { x: 0.08, y: sd.height / 2, z: sd.width / 2 });
  }

  /* ------------------------------------------------------------------ */
  /* La planque                                                          */
  /* ------------------------------------------------------------------ */

  private buildHideout(): void {
    const { x0, z0, z1, wall: t, floor: f } = CLUB;
    const wood = this.mat(C.wood, 0.3);
    const woodDark = this.mat(C.woodDark, 0.3);
    const gold = this.mat(C.gold, 0.45);
    const metal = this.mat('#5b6770', 0.3);

    // --- Tableau des plans (mur du fond) : liège, cadre, texture redessinée --------------------
    const bx = x0 + t;
    this.block(bx, bx + 0.08, 0.95, 3.35, -13.45, -8.55, woodDark);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 2.3), this.mat('#ffffff', 0.55, this.boardTex));
    this.add(board, bx + 0.1, 2.15, -11, Math.PI / 2);
    // Lampe d'architecte au-dessus.
    this.block(bx, bx + 0.6, 3.55, 3.6, -11.04, -10.96, metal);
    const shade = this.mesh(new THREE.ConeGeometry(0.22, 0.25, 14, 1, true), '#2f5d4a', 0.4);
    (shade.material as THREE.Material).side = THREE.DoubleSide;
    this.fixed(shade, bx + 0.62, 3.48, -11);
    // Bureau devant le tableau, avec la machine à écrire.
    this.block(bx + 0.3, bx + 1.0, f, f + 0.76, -12.6, -12.0, wood, true);
    this.block(bx + 0.25, bx + 1.05, f + 0.76, f + 0.8, -12.65, -11.95, woodDark);
    this.block(bx + 0.45, bx + 0.85, f + 0.8, f + 0.95, -12.45, -12.15, this.mat('#2a2a32', 0.3));

    // --- Garde-robe (mur nord) ----------------------------------------------------------------------
    const wx = -66.4;
    this.block(wx - 0.95, wx + 0.95, f, f + 2.45, z0 + t, z0 + t + 0.65, woodDark, true);
    this.block(wx - 0.9, wx - 0.02, f + 0.1, f + 2.35, z0 + t + 0.65, z0 + t + 0.68, wood);
    this.block(wx + 0.02, wx + 0.9, f + 0.1, f + 2.35, z0 + t + 0.65, z0 + t + 0.68, wood);
    this.block(wx - 0.08, wx - 0.04, f + 1.0, f + 1.3, z0 + t + 0.68, z0 + t + 0.71, gold);
    this.block(wx + 0.04, wx + 0.08, f + 1.0, f + 1.3, z0 + t + 0.68, z0 + t + 0.71, gold);
    // Costumes qui dépassent sur le côté (portant ouvert).
    this.block(wx + 1.05, wx + 2.1, f + 1.9, f + 1.93, z0 + t + 0.3, z0 + t + 0.33, metal);
    ['#26305e', '#7a2b44', '#e8e2d0', '#2e5d4a'].forEach((c, i) => {
      const suit = this.mesh(new THREE.BoxGeometry(0.1, 0.95, 0.5), c, 0.35);
      this.fixed(suit, wx + 1.2 + i * 0.25, f + 1.4, z0 + t + 0.32);
    });

    // --- Ordinateur à bandes et radio de la police (mur nord, près de la cave) --------------------
    const cx = -63.2;
    this.block(cx - 0.75, cx + 0.75, f, f + 2.1, z0 + t, z0 + t + 0.6, this.mat('#c9c2ae', 0.35), true);
    this.block(cx - 0.7, cx + 0.7, f + 1.05, f + 1.1, z0 + t + 0.6, z0 + t + 0.85, this.mat('#9a937e', 0.3));
    for (const dx of [-0.35, 0.35]) {
      const reel = new THREE.Group();
      reel.add(this.mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 20).rotateX(Math.PI / 2), '#3a3346', 0.35));
      const hub = this.mesh(new THREE.BoxGeometry(0.36, 0.06, 0.05), '#c9c2ae', 0.4);
      reel.add(hub);
      this.add(reel, cx + dx, f + 1.6, z0 + t + 0.62);
      this.reels.push(reel);
    }
    for (let i = 0; i < 8; i++) {
      const m = new THREE.MeshBasicMaterial({ color: ['#ff4f5e', '#ffd23f', '#5fd67a'][i % 3] });
      this.blinkers.push(m);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), m);
      this.add(led, cx - 0.5 + i * 0.14, f + 0.85, z0 + t + 0.62);
    }
    // Poste de radio sur la tablette.
    this.block(cx - 0.3, cx + 0.3, f + 1.1, f + 1.35, z0 + t + 0.62, z0 + t + 0.82, this.mat('#7a2b44', 0.4));
    this.block(cx - 0.22, cx - 0.02, f + 1.14, f + 1.31, z0 + t + 0.82, z0 + t + 0.83, this.mat('#e8e2d0', 0.5));

    // --- Canapé (mur sud) ------------------------------------------------------------------------
    const sx = -66.8;
    const velvet = this.mat('#2e8a9e', 0.35);
    this.block(sx - 1.1, sx + 1.1, f, f + 0.45, z1 - t - 0.85, z1 - t, velvet, true);
    this.block(sx - 1.1, sx + 1.1, f + 0.45, f + 1.0, z1 - t - 0.25, z1 - t, velvet);
    for (const s of [-1, 1]) this.block(sx + s * 1.1 - 0.15, sx + s * 1.1 + 0.15, f, f + 0.7, z1 - t - 0.85, z1 - t, this.mat('#226a7a', 0.35));
    for (const dx of [-0.5, 0.5]) {
      const cushion = this.mesh(new THREE.BoxGeometry(0.85, 0.14, 0.55), '#3ba1b5', 0.4);
      this.fixed(cushion, sx + dx, f + 0.52, z1 - t - 0.5);
    }
    const pillow = this.mesh(new THREE.BoxGeometry(0.35, 0.3, 0.12), C.gold, 0.4);
    this.fixed(pillow, sx - 0.75, f + 0.75, z1 - t - 0.35, 0.25);

    // --- Magot (table au mur sud) : il grossit avec l'argent ---------------------------------------
    const mx = -63.2;
    this.block(mx - 0.7, mx + 0.7, f, f + 0.8, z1 - t - 0.75, z1 - t - 0.05, wood, true);
    this.block(mx - 0.75, mx + 0.75, f + 0.8, f + 0.85, z1 - t - 0.8, z1 - t, woodDark);
    this.stash.position.set(mx, f + 0.85, z1 - t - 0.42);
    this.root.add(this.stash);
    // Le Cœur de Sunset sous sa cloche (après la bijouterie).
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshToonMaterial({
      color: '#4fc3ff', emissive: '#4fc3ff', emissiveIntensity: 0.8, gradientMap: getToonGradient(),
    }));
    gem.scale.set(1, 1.3, 1);
    gem.position.y = 0.32;
    this.heart.add(gem);
    const cushion = this.mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.08, 14), '#8c1c2c', 0.35);
    cushion.position.y = 0.17;
    this.heart.add(cushion);
    const pedestal = this.mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 10), C.gold, 0.45);
    pedestal.position.y = 0.07;
    this.heart.add(pedestal);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({
      color: '#cdeeff', transparent: true, opacity: 0.25, depthWrite: false,
    }));
    dome.position.y = 0.2;
    dome.scale.y = 1.5;
    this.heart.add(dome);
    this.heart.position.set(mx + 0.45, f + 0.85, z1 - t - 0.42);
    this.heart.visible = false;
    this.root.add(this.heart);

    // --- Râtelier vide (le mur d'armes arrive plus tard), carte de la ville punaisée ---------------
    this.block(-61.3, -61.12, 1.3, 3.0, -9.5, -7.0, woodDark);
    const map = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.5), new THREE.MeshBasicMaterial({ map: cityMapTexture() }));
    this.add(map, -61.32, 2.15, -8.25, -Math.PI / 2);
  }

  /** Améliorations achetées : juke-box, billard, néon « ACE ». */
  private buildUpgrades(): void {
    const f = CLUB.floor;
    // Juke-box.
    const juke = new THREE.Group();
    const cab = this.mesh(new THREE.BoxGeometry(0.9, 1.25, 0.6), '#7a2b44', 0.4);
    cab.position.y = 0.62;
    juke.add(cab);
    const arch = this.mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 20, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), '#7a2b44', 0.4);
    arch.position.y = 1.25;
    juke.add(arch);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.MeshBasicMaterial({ color: ['#ff4f9a', '#ffd23f', '#4fc3ff'][i] });
      this.jukeLights.push(m);
      const tube = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 0.04), m);
      tube.position.set(-0.32 + i * 0.32, 0.75, 0.31);
      juke.add(tube);
    }
    const grill = this.mesh(new THREE.BoxGeometry(0.7, 0.35, 0.03), C.gold, 0.5);
    grill.position.set(0, 0.32, 0.31);
    juke.add(grill);
    this.upgradeGroup('jukebox', juke, -62.15, f, -16.95, 0, [-62.65, -61.65, f, f + 1.7, -17.3, -16.6]);

    // Billard.
    const pool = new THREE.Group();
    const frame = this.mesh(new THREE.BoxGeometry(2.6, 0.2, 1.45), C.woodDark, 0.35);
    frame.position.y = 0.78;
    pool.add(frame);
    const felt = this.mesh(new THREE.BoxGeometry(2.36, 0.02, 1.2), C.felt, 0.45);
    felt.position.y = 0.885;
    pool.add(felt);
    for (const [lx, lz] of [[-1.1, -0.55], [1.1, -0.55], [-1.1, 0.55], [1.1, 0.55]]) {
      const leg = this.mesh(new THREE.BoxGeometry(0.16, 0.7, 0.16), C.woodDark, 0.35);
      leg.position.set(lx, 0.35, lz);
      pool.add(leg);
    }
    const colors = ['#f3efe6', '#ffd23f', '#2e5d8a', '#e8364f', '#5c3c8a', '#ff8c42', '#2e7d4f', '#1c1630'];
    colors.forEach((c, i) => {
      const ball = this.mesh(new THREE.SphereGeometry(0.045, 10, 8), c, 0.5);
      const row = i === 0 ? 0 : Math.floor((i - 1) / 2) + 1;
      ball.position.set(i === 0 ? -0.7 : 0.3 + row * 0.08, 0.94, i === 0 ? 0 : ((i - 1) % 2 ? 0.05 : -0.05) * row);
      pool.add(ball);
    });
    const cue = this.mesh(new THREE.CylinderGeometry(0.012, 0.02, 1.4, 6).rotateZ(Math.PI / 2), '#d9b07a', 0.4);
    cue.position.set(-0.3, 0.92, 0.45);
    cue.rotation.y = 0.2;
    pool.add(cue);
    this.upgradeGroup('billard', pool, -64.8, f, -11.2, 0, [-66.1, -63.5, f, f + 0.9, -11.93, -10.48]);

    // Néon « ACE » au-dessus du tableau.
    const neon = new THREE.Group();
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.8), new THREE.MeshBasicMaterial({ map: neonTexture('★ ACE ★', '#ff4f9a'), transparent: true }));
    neon.add(plane);
    this.upgradeGroup('neon', neon, CLUB.x0 + CLUB.wall + 0.12, 3.95, -11, Math.PI / 2, null);
  }

  private upgradeGroup(id: UpgradeId, g: THREE.Group, x: number, y: number, z: number, rot: number, box: number[] | null): void {
    this.add(g, x, y, z, rot);
    g.visible = false;
    this.upgrades.set(id, g);
    if (box) {
      const c = this.collider(box[0], box[1], box[2], box[3], box[4], box[5]);
      c.setEnabled(false);
      this.upgradeColliders.set(id, c);
    }
  }

  /* ------------------------------------------------------------------ */
  /* État venu de la partie                                              */
  /* ------------------------------------------------------------------ */

  /** Affiche les améliorations achetées. */
  setUpgrades(owned: string[]): void {
    for (const [id, g] of this.upgrades) {
      const on = owned.includes(id);
      g.visible = on;
      this.upgradeColliders.get(id)?.setEnabled(on);
    }
  }

  /** Le magot : des liasses, puis des lingots, selon l'argent ; le Cœur de Sunset s'il a été volé. */
  setStash(money: number, heart: boolean): void {
    const bills = Math.min(12, Math.floor(money / 3000));
    const bars = Math.min(6, Math.floor(money / 40000));
    const key = `${bills}|${bars}|${heart}`;
    if (key === this.stashKey) return;
    this.stashKey = key;
    this.heart.visible = heart;
    this.stash.clear();
    const bill = this.mat('#7fae6a', 0.45);
    const band = this.mat('#f3efe6', 0.5);
    const gold = this.mat('#ffd23f', 0.6);
    // Liasses en piles de 3, sur la moitié gauche de la table.
    for (let i = 0; i < bills; i++) {
      const col = Math.floor(i / 3);
      const level = i % 3;
      const x = -0.5 + (col % 2) * 0.24;
      const z = -0.12 + Math.floor(col / 2) * 0.16 - 0.08;
      const stack = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.1), bill);
      stack.position.set(x, 0.03 + level * 0.062, z);
      this.stash.add(stack);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.065, 0.105), band);
      strap.position.copy(stack.position);
      this.stash.add(strap);
    }
    for (let i = 0; i < bars; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.08), gold);
      b.position.set(0.02 + (i % 3) * 0.06, 0.03 + Math.floor(i / 3) * 0.062, -0.1 + (i % 3) * 0.1);
      b.rotation.y = 0.2;
      this.stash.add(b);
    }
    // Une valise ouverte, toujours là, même vide.
    const suitcase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.3), this.mat('#6b3a22', 0.35));
    suitcase.position.set(0.18, 0.05, 0.12);
    this.stash.add(suitcase);
  }

  /** Redessine le tableau des plans (polaroïds, ficelles rouges, coupures de presse). */
  drawBoard(info: BoardInfo): void {
    drawBoardCanvas(this.boardCanvas, info);
    this.boardTex.needsUpdate = true;
  }

  /* ------------------------------------------------------------------ */
  /* Animation                                                           */
  /* ------------------------------------------------------------------ */

  /** `johnny` = position de Johnny (la porte de la cave s'ouvre devant lui), `bpm` = tempo de la musique. */
  update(dt: number, johnny: THREE.Vector3, bpm: number): void {
    this.time += dt;
    const near = Math.hypot(johnny.x - CLUB.partitionX, johnny.z - CLUB.secretDoor.z) < 2.3 && johnny.y < 3;
    if (near !== this.doorOpen) {
      this.doorOpen = near;
      this.doorCollider.setEnabled(!near);
    }
    // Le joueur est loin : on ne fait tourner que la porte (rien n'est visible).
    const d = Math.hypot(johnny.x - (CLUB.x0 + CLUB.x1) / 2, johnny.z - (CLUB.z0 + CLUB.z1) / 2);
    this.doorAngle += ((this.doorOpen ? -1.45 : 0) - this.doorAngle) * (1 - Math.exp(-6 * dt));
    this.doorPivot.rotation.y = -Math.PI / 2 + this.doorAngle;
    if (d > 70) return;

    const beat = (this.time * bpm) / 60;
    const ph = beat * Math.PI * 2;
    for (const { fig, role } of this.band) {
      const bob = Math.abs(Math.sin(ph / 2));
      fig.head.rotation.x = 0.12 * bob - 0.04;
      if (role === 'piano') {
        fig.torso.rotation.z = Math.sin(ph / 4) * 0.08;
        fig.armL.rotation.x = -1.15 + Math.sin(ph * 2) * 0.12;
        fig.armR.rotation.x = -1.15 + Math.sin(ph * 2 + 1.7) * 0.12;
        fig.armL.rotation.z = 0.15 + Math.sin(ph / 2) * 0.1;
        fig.armR.rotation.z = -0.15 + Math.sin(ph / 2 + 2) * 0.1;
      } else if (role === 'bass') {
        fig.torso.rotation.z = Math.sin(ph / 2) * 0.06;
        fig.armL.rotation.set(-2.3, 0, 0.25);
        fig.armR.rotation.set(-0.7 + Math.sin(ph) * 0.25, 0, -0.35);
      } else if (role === 'drums') {
        fig.armL.rotation.x = -0.9 + Math.max(0, Math.sin(ph)) * 0.6;
        fig.armR.rotation.x = -0.9 + Math.max(0, Math.sin(ph * 2 + 1)) * 0.6;
        fig.armL.rotation.z = 0.3;
        fig.armR.rotation.z = -0.3;
        fig.torso.rotation.x = 0.06 * bob;
      } else {
        // Le barman essuie un verre, en rond.
        fig.armR.rotation.set(-1.2 + Math.sin(this.time * 4) * 0.15, 0, -0.3 + Math.cos(this.time * 4) * 0.15);
        fig.armL.rotation.set(-1.1, 0, 0.35);
        fig.head.rotation.y = Math.sin(this.time * 0.4) * 0.5;
      }
    }
    this.cymbal.rotation.z = Math.sin(ph * 2) * 0.06;
    for (let i = 0; i < this.reels.length; i++) this.reels[i].rotation.z -= dt * (i ? 2.4 : 1.6);
    const tick = Math.floor(this.time * 3);
    this.blinkers.forEach((m, i) => m.color.setHSL(((i * 0.13 + (tick * 7 + i * 3) % 5) * 0.1) % 1, 0.9, (tick + i) % 3 ? 0.55 : 0.2));
    this.jukeLights.forEach((m, i) => m.color.setHSL((this.time * 0.15 + i * 0.33) % 1, 0.85, 0.6));
  }
}

/* ------------------------------------------------------------------ */
/* Textures dessinées                                                   */
/* ------------------------------------------------------------------ */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function textTexture(text: string, fg: string, bg: string, w: number, h: number): THREE.CanvasTexture {
  const [c, g] = canvas(w, h);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = fg;
  g.lineWidth = h * 0.06;
  g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
  g.fillStyle = fg;
  g.font = `${Math.round(h * 0.5)}px Bungee, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + h * 0.04, w * 0.9);
  return tex(c);
}

/** Lettres de néon : un tube clair avec un halo coloré, sur fond transparent. */
function neonTexture(text: string, color: string): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 256);
  g.font = '150px Righteous, Bungee, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = color;
  for (const [blur, width] of [[40, 18], [18, 10]]) {
    g.shadowBlur = blur;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.strokeText(text, 512, 132, 980);
  }
  g.shadowBlur = 8;
  g.fillStyle = '#ffffff';
  g.fillText(text, 512, 132, 980);
  return tex(c);
}

/** Parquet de lames sombres. */
function plankTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  for (let i = 0; i < 8; i++) {
    const shade = 40 + ((i * 37) % 23);
    g.fillStyle = `rgb(${shade + 50}, ${shade + 18}, ${shade})`;
    g.fillRect(0, i * 32, 256, 32);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, i * 32, 256, 2);
    g.fillRect(((i * 97) % 200) + 20, i * 32, 2, 32);
  }
  return tex(c, true);
}

/** Tapis persan rouge et or. */
function rugTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 192);
  g.fillStyle = '#7a1e2c';
  g.fillRect(0, 0, 256, 192);
  g.strokeStyle = '#e8b931';
  g.lineWidth = 6;
  g.strokeRect(10, 10, 236, 172);
  g.lineWidth = 2;
  g.strokeRect(22, 22, 212, 148);
  g.fillStyle = '#1f3c6b';
  g.beginPath();
  g.moveTo(128, 46);
  g.lineTo(198, 96);
  g.lineTo(128, 146);
  g.lineTo(58, 96);
  g.closePath();
  g.fill();
  g.fillStyle = '#e8b931';
  g.beginPath();
  g.arc(128, 96, 16, 0, Math.PI * 2);
  g.fill();
  return tex(c);
}

/** Affiche de concert, style années 60. */
function posterTexture(name: string, day: string, color: string): THREE.CanvasTexture {
  const [c, g] = canvas(256, 358);
  g.fillStyle = '#f6e7c8';
  g.fillRect(0, 0, 256, 358);
  g.fillStyle = color;
  g.fillRect(14, 14, 228, 200);
  g.fillStyle = '#1c1630';
  // Silhouette de saxophoniste.
  g.beginPath();
  g.arc(128, 80, 26, 0, Math.PI * 2);
  g.fill();
  g.fillRect(100, 104, 56, 100);
  g.strokeStyle = '#e8b931';
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(150, 120);
  g.quadraticCurveTo(190, 170, 160, 196);
  g.stroke();
  g.fillStyle = '#1c1630';
  g.font = '34px Bungee, sans-serif';
  g.textAlign = 'center';
  g.fillText(name, 128, 262, 230);
  g.font = '26px Righteous, sans-serif';
  g.fillStyle = color;
  g.fillText(day, 128, 302);
  g.font = '16px Righteous, sans-serif';
  g.fillStyle = '#1c1630';
  g.fillText('MOONLIGHT JAZZ', 128, 334);
  return tex(c);
}

/** Plan de la ville punaisé, quelques cercles au crayon rouge. */
function cityMapTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(368, 240);
  g.fillStyle = '#efe4c8';
  g.fillRect(0, 0, 368, 240);
  g.strokeStyle = '#b8a888';
  g.lineWidth = 10;
  for (const x of [40, 130, 238, 328]) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 240);
    g.stroke();
  }
  for (const y of [30, 95, 150, 212]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(368, y);
    g.stroke();
  }
  g.strokeStyle = '#d0312d';
  g.lineWidth = 3;
  for (const [x, y, r] of [[185, 125, 18], [85, 60, 14], [285, 180, 16]]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = '#1c1630';
  g.font = '18px Bungee, sans-serif';
  g.fillText('SUNSET CITY', 12, 232);
  return tex(c);
}

/** Le tableau des plans : liège, polaroïds des coups, ficelles rouges, coupures de presse. */
function drawBoardCanvas(c: HTMLCanvasElement, info: BoardInfo): void {
  const g = c.getContext('2d')!;
  const W = c.width;
  const H = c.height;
  g.fillStyle = C.cork;
  g.fillRect(0, 0, W, H);
  // Grain du liège.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(90,50,20,0.25)' : 'rgba(255,230,190,0.2)';
    g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 3, 2 + rnd() * 2);
  }
  g.font = '34px Bungee, sans-serif';
  g.fillStyle = '#1c1630';
  g.textAlign = 'left';
  g.fillText('LE PROCHAIN COUP', 28, 50);
  g.font = '20px Righteous, sans-serif';
  g.fillText(info.rank, 30, 80);

  // Polaroïds des coups, reliés par une ficelle rouge.
  const n = info.cards.length;
  const pos = info.cards.map((_, i) => ({ x: 40 + i * ((W - 260) / Math.max(1, n - 1)) * 0.98, y: 110 + (i % 2) * 42 }));
  g.strokeStyle = '#d0312d';
  g.lineWidth = 3;
  g.beginPath();
  pos.forEach((p, i) => (i ? g.lineTo(p.x + 70, p.y + 8) : g.moveTo(p.x + 70, p.y + 8)));
  g.stroke();
  info.cards.forEach((card, i) => {
    const { x, y } = pos[i];
    g.save();
    g.translate(x + 70, y + 90);
    g.rotate(((i * 37) % 9 - 4) * 0.012);
    g.fillStyle = '#fbf6ea';
    g.fillRect(-70, -82, 140, 170);
    g.fillStyle = card.state === 'locked' ? '#4a4660' : card.state === 'done' ? '#2e5d4a' : '#2d2366';
    g.fillRect(-60, -72, 120, 110);
    g.fillStyle = card.state === 'locked' ? '#8d88a8' : '#ffd23f';
    g.font = '54px Bungee, sans-serif';
    g.textAlign = 'center';
    g.fillText(card.state === 'locked' ? '?' : i === 0 ? '◆' : '★', 0, -2);
    g.fillStyle = '#1c1630';
    g.font = '15px Righteous, sans-serif';
    g.fillText(card.title.replace(/^(Le |La )/, ''), 0, 56, 130);
    g.font = '13px Righteous, sans-serif';
    g.fillStyle = card.state === 'done' ? '#2e7d4f' : card.state === 'locked' ? '#8c2f39' : '#2d2366';
    g.fillText(card.note, 0, 76, 130);
    if (card.state === 'done') {
      g.rotate(-0.25);
      g.strokeStyle = '#d0312d';
      g.lineWidth = 4;
      g.strokeRect(-48, -44, 96, 34);
      g.fillStyle = '#d0312d';
      g.font = '22px Bungee, sans-serif';
      g.fillText(card.count > 1 ? `×${card.count}` : 'FAIT', 0, -19);
    }
    g.restore();
    // Punaise.
    g.fillStyle = '#d0312d';
    g.beginPath();
    g.arc(x + 70, y + 8, 7, 0, Math.PI * 2);
    g.fill();
  });

  // Coupures de presse, en bas.
  const clips = info.clippings.slice(-4);
  clips.forEach((cl, i) => {
    const x = 40 + i * 175;
    const y = 360;
    g.save();
    g.translate(x + 75, y + 55);
    g.rotate(((i * 53) % 7 - 3) * 0.02);
    g.fillStyle = '#ece3cf';
    g.fillRect(-75, -55, 150, 110);
    g.fillStyle = '#1c1630';
    g.font = '11px Righteous, sans-serif';
    g.textAlign = 'center';
    g.fillText('LA GAZETTE', 0, -38);
    g.font = '15px Bungee, sans-serif';
    wrap(g, cl.title, 0, -16, 136, 17);
    g.fillStyle = '#7a6a58';
    for (let l = 0; l < 3; l++) g.fillRect(-60, 22 + l * 9, 120 - l * 20, 4);
    g.font = '11px Righteous, sans-serif';
    g.fillStyle = '#1c1630';
    g.fillText(`Jour ${cl.day}`, 0, 52);
    g.restore();
  });

  // Plan en cours et soupçon de Harlow (fiche à droite).
  const fx = W - 210;
  g.save();
  g.translate(fx + 90, 370);
  g.rotate(0.03);
  g.fillStyle = '#fff7d6';
  g.fillRect(-90, -70, 180, 140);
  g.fillStyle = '#1c1630';
  g.font = '15px Bungee, sans-serif';
  g.textAlign = 'center';
  g.fillText('HARLOW', 0, -46);
  g.fillStyle = '#d8cfb8';
  g.fillRect(-70, -32, 140, 16);
  g.fillStyle = info.suspicion >= 60 ? '#d0312d' : info.suspicion >= 30 ? '#ff8c42' : '#2e7d4f';
  g.fillRect(-70, -32, 140 * Math.min(1, info.suspicion / 100), 16);
  g.fillStyle = '#1c1630';
  g.font = '13px Righteous, sans-serif';
  g.fillText(`Soupçon ${Math.round(info.suspicion)} %`, 0, 4);
  g.font = '14px Righteous, sans-serif';
  wrap(g, info.plan ? `Plan : ${info.plan}` : 'Aucun plan', 0, 32, 160, 16);
  g.restore();
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, line: number): void {
  const words = text.split(' ');
  let cur = '';
  let yy = y;
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (g.measureText(next).width > max && cur) {
      g.fillText(cur, x, yy);
      cur = w;
      yy += line;
    } else {
      cur = next;
    }
  }
  if (cur) g.fillText(cur, x, yy);
}
