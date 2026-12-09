import * as THREE from 'three';
import type { RAPIER, Physics } from '../core/Physics';
import { getToonGradient, toon } from '../core/Toon';
import { StaticBatcher } from '../core/StaticBatcher';
import { PALETTE } from '../data/palette';
import { ALARM_BOX, MAIN_SHOWCASE, SAFE, SHOP, SHOWCASES } from '../data/jewelry';
import { GLOW_LAYER } from '../world/NightLights';

/**
 * Le rez-de-chaussée de Diamond Row (jalon 5) : on y entre pour de vrai.
 *
 *   ruelle (nord)
 *   ┌──[porte de service]──────────────────────────────┐ z 2,5
 *   │ étagères      bureau                 [COFFRE]     │   arrière-boutique (privée)
 *   ├────────────────────────────────[personnel]───────┤ z 9
 *   │ vitrine          ◇ vitrine principale     │comptoir│
 *   │ vitrine                                    │vendeur │   boutique (publique de jour)
 *   │ vitrine                                    └───────┤
 *   └─────────────────────[porte]─────────────────────────┘ z 18
 *   rue (sud)        x -9 ………………………………………… x 5
 *
 * Le décor immobile est fusionné (StaticBatcher) ; les portes, le verre des vitrines, les
 * bijoux et la porte du coffre restent des objets à part car ils changent pendant la mission.
 * L'intérieur ne reçoit pas l'ombre du soleil (le bâtiment au-dessus le plongerait dans le
 * noir) : il est éclairé par ses propres matériaux lumineux, plus forts boutique ouverte.
 */

const C = {
  wallShop: '#7a2b44',
  wallBack: '#8d9483',
  trim: '#e0b040',
  wood: '#5b3a29',
  woodLight: '#8a5a3c',
  velvet: '#3d1830',
  ceiling: '#f3e6cc',
  concrete: '#a49c8e',
  steel: '#4f5d63',
  steelDark: '#2f3a40',
  glass: '#cdeeff',
};

/** Porte battante : un pivot sur le gond, un vantail, et un collider qu'on coupe quand elle est ouverte. */
class Door {
  readonly pivot = new THREE.Group();
  private angle = 0;
  private target = 0;
  isOpen = false;

  constructor(
    parent: THREE.Object3D,
    hinge: THREE.Vector3,
    width: number,
    height: number,
    private readonly openAngle: number,
    leaf: THREE.Object3D,
    private readonly collider: RAPIER.Collider,
  ) {
    this.pivot.position.copy(hinge);
    leaf.position.x += width / 2;
    leaf.position.y += height / 2;
    this.pivot.add(leaf);
    parent.add(this.pivot);
  }

  set(open: boolean, instant = false): void {
    this.isOpen = open;
    this.target = open ? this.openAngle : 0;
    this.collider.setEnabled(!open);
    if (instant) this.angle = this.target;
    this.pivot.rotation.y = this.angle;
  }

  update(dt: number): void {
    this.angle += (this.target - this.angle) * (1 - Math.exp(-7 * dt));
    this.pivot.rotation.y = this.angle;
  }
}

interface CaseParts {
  glass: THREE.Object3D;
  jewels: THREE.Object3D;
  taken: boolean;
}

export class JewelryInterior {
  readonly root = new THREE.Group();
  readonly frontDoor: Door;
  readonly backDoor: Door;
  private readonly cases = new Map<string, CaseParts>();
  private readonly safeDoor = new THREE.Group();
  private readonly safeLoot = new THREE.Group();
  private safeAngle = 0;
  private safeTarget = 0;
  private readonly diamond: THREE.Mesh;
  private readonly necklace = new THREE.Group();
  private readonly alarmLed: THREE.Mesh;
  private readonly glowMats: { mat: THREE.MeshToonMaterial; base: number }[] = [];
  private readonly matCache = new Map<string, THREE.MeshToonMaterial>();
  private readonly lampMat = new THREE.MeshBasicMaterial({ color: '#fff1c8' });
  private readonly batcher = new StaticBatcher();
  private time = 0;

  constructor(scene: THREE.Scene, private readonly physics: Physics) {
    this.root.name = 'interieur-diamond-row';
    scene.add(this.root);
    this.buildShell();
    this.buildShop();
    this.buildBackRoom();

    // --- Portes ---------------------------------------------------------------------------
    const fd = SHOP.frontDoor;
    const fz = SHOP.z1 - SHOP.wall / 2;
    this.frontDoor = new Door(
      this.root,
      new THREE.Vector3(fd.x - fd.width / 2, SHOP.floor, fz),
      fd.width, fd.height - SHOP.floor, Math.PI / 2 * 0.92,
      this.glassDoorLeaf(fd.width, fd.height - SHOP.floor),
      physics.addStaticBox({ x: fd.x, y: fd.height / 2, z: fz }, { x: fd.width / 2, y: fd.height / 2, z: 0.1 }),
    );
    const bd = SHOP.backDoor;
    const bz = SHOP.z0 + SHOP.wall / 2;
    this.backDoor = new Door(
      this.root,
      new THREE.Vector3(bd.x - bd.width / 2, SHOP.floor, bz),
      bd.width, bd.height - SHOP.floor, -Math.PI / 2 * 0.92,
      this.steelDoorLeaf(bd.width, bd.height - SHOP.floor),
      physics.addStaticBox({ x: bd.x, y: bd.height / 2, z: bz }, { x: bd.width / 2, y: bd.height / 2, z: 0.1 }),
    );
    this.frontDoor.set(false, true);
    this.backDoor.set(false, true);

    // --- Butin ----------------------------------------------------------------------------
    for (const c of SHOWCASES) this.buildShowcase(c.id, c.x, c.z);
    this.buildMainShowcase();
    this.diamond = this.buildSafe();

    // --- Boîtier d'alarme et sonnerie (côté ruelle) ----------------------------------------
    this.alarmLed = this.buildAlarmBox();

    this.batcher.build(this.root);
    // Rien ici ne reçoit l'ombre du soleil (voir plus haut) ni n'en projette.
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.receiveShadow = false;
      m.castShadow = false;
    });
    this.setOpen(true);
  }

  /* ------------------------------------------------------------------ */
  /* Outils de construction                                              */
  /* ------------------------------------------------------------------ */

  /** Matériau d'intérieur : un toon qui a sa propre lumière (réglée selon ouvert / fermé). */
  private mat(color: string, glow = 0.25, map?: THREE.Texture): THREE.MeshToonMaterial {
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
  private block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, material: THREE.Material, collide = true): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    mesh.userData.noShadow = true;
    this.batcher.add(mesh);
    if (collide) {
      this.physics.addStaticBox(mesh.position, { x: (x1 - x0) / 2, y: (y1 - y0) / 2, z: (z1 - z0) / 2 });
    }
  }

  /** Objet libre (pas fusionné) : ajouté tel quel à l'intérieur. */
  private add(obj: THREE.Object3D, x: number, y: number, z: number): THREE.Object3D {
    obj.position.set(x, y, z);
    this.root.add(obj);
    return obj;
  }

  /* ------------------------------------------------------------------ */
  /* Murs, sols, plafond                                                 */
  /* ------------------------------------------------------------------ */

  private buildShell(): void {
    const { x0, x1, z0, z1, wall: t, floor: f, ceiling: ceil, upper: top, partitionZ: pz } = SHOP;
    const outer = toon(PALETTE.cream);
    const shop = this.mat(C.wallShop, 0.3);
    const back = this.mat(C.wallBack, 0.3);
    const skin = 0.06;

    // --- Façade (sud) : un mur autour des vitrines et de la porte ------------------------------
    const fd = SHOP.frontDoor;
    const dl = fd.x - fd.width / 2;
    const dr = fd.x + fd.width / 2;
    const [wy0, wy1] = SHOP.windowY;
    const [[a0, a1], [b0, b1]] = SHOP.windows;
    for (const [m, za, zb] of [[outer, z1 - skin, z1], [shop, z1 - t, z1 - skin]] as const) {
      // Bandeaux bas et haut (avec la porte au milieu), trumeaux entre les baies.
      for (const [xa, xb] of [[x0, dl], [dr, x1]]) {
        this.block(xa, xb, 0, wy0, za, zb, m, false);
        this.block(xa, xb, wy1, top, za, zb, m, false);
      }
      this.block(dl, dr, fd.height, top, za, zb, m, false);
      for (const [xa, xb] of [[x0, a0], [a1, dl], [dr, b0], [b1, x1]]) this.block(xa, xb, wy0, wy1, za, zb, m, false);
    }
    // Collisions de la façade : deux pans pleins et le linteau.
    this.physics.addStaticBox({ x: (x0 + dl) / 2, y: top / 2, z: z1 - t / 2 }, { x: (dl - x0) / 2, y: top / 2, z: t / 2 });
    this.physics.addStaticBox({ x: (dr + x1) / 2, y: top / 2, z: z1 - t / 2 }, { x: (x1 - dr) / 2, y: top / 2, z: t / 2 });
    this.physics.addStaticBox({ x: fd.x, y: (fd.height + top) / 2, z: z1 - t / 2 }, { x: fd.width / 2, y: (top - fd.height) / 2, z: t / 2 });
    // Présentoirs derrière les vitrines (velours et bijoux de décor).
    const velvet = this.mat(C.velvet, 0.25);
    const gold = this.mat(C.trim, 0.35);
    for (const [xa, xb] of SHOP.windows) {
      this.block(xa, xb, 0, wy0, z1 - t - 0.55, z1 - t, this.mat(C.wood, 0.25));
      this.block(xa, xb, wy0, wy0 + 0.04, z1 - t - 0.55, z1 - t, velvet, false);
      for (let x = xa + 0.6; x < xb - 0.3; x += 1.1) {
        this.block(x - 0.12, x + 0.12, wy0 + 0.04, wy0 + 0.42, z1 - t - 0.35, z1 - t - 0.25, velvet, false);
        this.block(x - 0.07, x + 0.07, wy0 + 0.3, wy0 + 0.34, z1 - t - 0.25, z1 - t - 0.23, gold, false);
      }
    }

    // --- Arrière (nord, côté ruelle) avec la porte de service ---------------------------------
    const bd = SHOP.backDoor;
    const bl = bd.x - bd.width / 2;
    const br = bd.x + bd.width / 2;
    for (const [m, za, zb] of [[outer, z0, z0 + skin], [back, z0 + skin, z0 + t]] as const) {
      this.block(x0, bl, 0, top, za, zb, m, false);
      this.block(br, x1, 0, top, za, zb, m, false);
      this.block(bl, br, bd.height, top, za, zb, m, false);
    }
    this.physics.addStaticBox({ x: (x0 + bl) / 2, y: top / 2, z: z0 + t / 2 }, { x: (bl - x0) / 2, y: top / 2, z: t / 2 });
    this.physics.addStaticBox({ x: (br + x1) / 2, y: top / 2, z: z0 + t / 2 }, { x: (x1 - br) / 2, y: top / 2, z: t / 2 });
    this.physics.addStaticBox({ x: bd.x, y: (bd.height + top) / 2, z: z0 + t / 2 }, { x: bd.width / 2, y: (top - bd.height) / 2, z: t / 2 });
    // Encadrement de la porte de service, côté ruelle, et soubassement sombre.
    const dark = toon('#6b5a4a');
    this.block(bl - 0.12, bl, 0, bd.height + 0.12, z0 - 0.05, z0, dark, false);
    this.block(br, br + 0.12, 0, bd.height + 0.12, z0 - 0.05, z0, dark, false);
    this.block(bl - 0.12, br + 0.12, bd.height, bd.height + 0.12, z0 - 0.05, z0, dark, false);
    this.block(x0, bl - 0.12, 0, 0.5, z0 - 0.06, z0, dark, false);
    this.block(br + 0.12, x1, 0, 0.5, z0 - 0.06, z0, dark, false);

    // --- Murs latéraux (mitoyens) -------------------------------------------------------------
    for (const [xa, xb] of [[x0, x0 + t], [x1 - t, x1]]) {
      this.block(xa, xb, 0, top, pz, z1 - t, shop, false);
      this.block(xa, xb, 0, top, z0 + t, pz, back, false);
      this.physics.addStaticBox({ x: (xa + xb) / 2, y: top / 2, z: (z0 + z1) / 2 }, { x: (xb - xa) / 2, y: top / 2, z: (z1 - z0) / 2 });
    }

    // --- Cloison boutique / arrière-boutique, avec le passage du personnel ---------------------
    const sd = SHOP.staffDoor;
    const sl = sd.x - sd.width / 2;
    const sr = sd.x + sd.width / 2;
    const doorH = 2.6;
    for (const [m, za, zb] of [[back, pz - 0.1, pz], [shop, pz, pz + 0.1]] as const) {
      this.block(x0 + t, sl, 0, ceil, za, zb, m, false);
      this.block(sr, x1 - t, 0, ceil, za, zb, m, false);
      this.block(sl, sr, doorH, ceil, za, zb, m, false);
    }
    this.physics.addStaticBox({ x: (x0 + t + sl) / 2, y: ceil / 2, z: pz }, { x: (sl - x0 - t) / 2, y: ceil / 2, z: 0.1 });
    this.physics.addStaticBox({ x: (sr + x1 - t) / 2, y: ceil / 2, z: pz }, { x: (x1 - t - sr) / 2, y: ceil / 2, z: 0.1 });
    // Chambranle doré et panneau « Réservé au personnel ».
    this.block(sl - 0.08, sl, 0, doorH + 0.08, pz + 0.1, pz + 0.14, gold, false);
    this.block(sr, sr + 0.08, 0, doorH + 0.08, pz + 0.1, pz + 0.14, gold, false);
    this.block(sl - 0.08, sr + 0.08, doorH, doorH + 0.08, pz + 0.1, pz + 0.14, gold, false);
    const staff = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.38), new THREE.MeshBasicMaterial({ map: textTexture('RÉSERVÉ AU PERSONNEL', '#ffe9a8', '#2d2366', 512, 128) }));
    this.add(staff, sd.x, doorH + 0.45, pz + 0.12);

    // --- Sols et plafond ------------------------------------------------------------------------
    const checker = checkerTexture();
    checker.repeat.set((x1 - x0) / 1.2, (z1 - pz) / 1.2);
    const shopFloor = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 2 * t, z1 - t - pz).rotateX(-Math.PI / 2), this.mat('#ffffff', 0.22, checker));
    this.add(shopFloor, (x0 + x1) / 2, f + 0.006, (pz + z1 - t) / 2);
    const backFloor = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 2 * t, pz - z0 - t).rotateX(-Math.PI / 2), this.mat(C.concrete, 0.22));
    this.add(backFloor, (x0 + x1) / 2, f + 0.006, (z0 + t + pz) / 2);
    // Tapis rond sous la vitrine principale.
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.6, 32).rotateX(-Math.PI / 2), this.mat('#2d2366', 0.25));
    this.add(rug, MAIN_SHOWCASE.x, f + 0.012, MAIN_SHOWCASE.z);
    const rugRim = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.6, 40).rotateX(-Math.PI / 2), this.mat(C.trim, 0.35));
    this.add(rugRim, MAIN_SHOWCASE.x, f + 0.014, MAIN_SHOWCASE.z);
    this.block(x0 + t, x1 - t, ceil, ceil + 0.05, z0 + t, z1 - t, this.mat(C.ceiling, 0.35), false);
    // Moulures dorées en haut des murs de la boutique, plinthes sombres.
    this.block(x0 + t, x0 + t + 0.06, ceil - 0.18, ceil, pz + 0.1, z1 - t, gold, false);
    this.block(x1 - t - 0.06, x1 - t, ceil - 0.18, ceil, pz + 0.1, z1 - t, gold, false);
    this.block(x0 + t, x1 - t, ceil - 0.18, ceil, pz + 0.1, pz + 0.16, gold, false);
    this.block(x0 + t, x0 + t + 0.05, f, f + 0.16, pz + 0.1, z1 - t, this.mat(C.wood, 0.25), false);
    this.block(x1 - t - 0.05, x1 - t, f, f + 0.16, pz + 0.1, z1 - t, this.mat(C.wood, 0.25), false);

    // Plafonniers : des disques lumineux (plus forts boutique ouverte).
    const disc = new THREE.CircleGeometry(0.32, 20).rotateX(Math.PI / 2);
    for (const [x, z] of [[-6, 11.5], [-6, 15.5], [-0.5, 11.5], [-0.5, 15.5], [3, 13], [-5, 5.5], [1, 5.5]]) {
      const lamp = new THREE.Mesh(disc, this.lampMat);
      this.add(lamp, x, ceil - 0.01, z);
      this.block(x - 0.38, x + 0.38, ceil - 0.06, ceil, z - 0.38, z + 0.38, gold, false);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Boutique                                                            */
  /* ------------------------------------------------------------------ */

  private buildShop(): void {
    const { floor: f, wall: t, x1, z1 } = SHOP;
    const wood = this.mat(C.wood, 0.25);
    const gold = this.mat(C.trim, 0.35);
    const top = this.mat('#efe0bd', 0.3);
    // Comptoir du vendeur (est) et son retour jusqu'au mur.
    const c = SHOP.counter;
    this.block(c.x - 0.28, c.x + 0.28, f, f + 1.0, c.z0, c.z1, wood);
    this.block(c.x - 0.34, c.x + 0.34, f + 1.0, f + 1.06, c.z0 - 0.05, c.z1 + 0.05, top, false);
    this.block(c.x - 0.28, x1 - t, f, f + 1.0, c.z1, c.z1 + 0.5, wood);
    this.block(c.x - 0.34, x1 - t, f + 1.0, f + 1.06, c.z1 - 0.05, c.z1 + 0.55, top, false);
    this.block(c.x - 0.3, c.x - 0.28, f + 0.2, f + 0.26, c.z0, c.z1, gold, false);
    // Caisse enregistreuse.
    this.block(c.x - 0.22, c.x + 0.22, f + 1.06, f + 1.36, 12.0, 12.45, this.mat('#c9b38a', 0.3), false);
    this.block(c.x - 0.18, c.x + 0.18, f + 1.36, f + 1.5, 12.05, 12.2, this.mat('#3a3346', 0.3), false);

    // Grand miroir doré derrière le comptoir et logo de la maison.
    this.block(x1 - t - 0.06, x1 - t, 1.4, 3.6, 11.0, 15.4, gold, false);
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.9), new THREE.MeshBasicMaterial({ map: logoTexture() }));
    logo.rotation.y = -Math.PI / 2;
    this.add(logo, x1 - t - 0.07, 2.5, 13.2);

    // Cadres sur le mur ouest (au-dessus des vitrines).
    for (const z of [11.5, 15]) {
      this.block(SHOP.x0 + t, SHOP.x0 + t + 0.05, 2.2, 3.4, z - 0.7, z + 0.7, gold, false);
      this.block(SHOP.x0 + t + 0.05, SHOP.x0 + t + 0.07, 2.3, 3.3, z - 0.6, z + 0.6, this.mat(z > 13 ? '#3f6e8c' : '#b0466a', 0.3), false);
    }
    // Plantes en pot de chaque côté de l'entrée.
    for (const x of [-4.2, 0.4]) {
      this.block(x - 0.25, x + 0.25, f, f + 0.55, z1 - t - 0.75, z1 - t - 0.25, this.mat('#c96b3c', 0.25));
      const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), this.mat('#3e8f5a', 0.25));
      leaves.position.set(x, f + 0.95, z1 - t - 0.5);
      leaves.scale.set(1, 1.3, 1);
      leaves.userData.noShadow = true;
      this.batcher.add(leaves);
    }
  }

  /** Petite vitrine contre le mur ouest : meuble, velours, cloche de verre, bijoux. */
  private buildShowcase(id: string, x: number, z: number): void {
    const f = SHOP.floor;
    const hw = 0.6;
    const hd = 0.85;
    this.block(x - hw, x + hw, f, f + 0.9, z - hd, z + hd, this.mat(C.wood, 0.25));
    this.block(x - hw, x + hw, f + 0.9, f + 0.93, z - hd, z + hd, this.mat(C.velvet, 0.3), false);
    this.block(x - hw - 0.02, x + hw + 0.02, f + 0.86, f + 0.9, z - hd - 0.02, z + hd + 0.02, this.mat(C.trim, 0.35), false);
    // Collision jusqu'en haut de la cloche de verre.
    this.physics.addStaticBox({ x, y: f + 0.72, z }, { x: hw, y: 0.72, z: hd });
    const glass = glassBox(hw * 2 - 0.06, 0.48, hd * 2 - 0.06);
    this.add(glass, x, f + 0.93 + 0.24, z);
    const jewels = new THREE.Group();
    const gem = ['#7ff0ff', '#ff6fa8', '#9dff8a', '#ffe08a'];
    for (let i = 0; i < 5; i++) {
      const jz = z - hd + 0.3 + i * 0.3;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 6, 14), new THREE.MeshBasicMaterial({ color: '#ffd45a' }));
      ring.position.set(x + (i % 2 ? 0.18 : -0.18), f + 1.0, jz);
      ring.rotation.x = -0.6;
      const stone = new THREE.Mesh(new THREE.OctahedronGeometry(0.04), new THREE.MeshBasicMaterial({ color: gem[i % gem.length] }));
      stone.position.set(ring.position.x, f + 1.07, jz - 0.02);
      jewels.add(ring, stone);
    }
    this.root.add(jewels);
    this.cases.set(id, { glass, jewels, taken: false });
  }

  /** Vitrine principale au milieu de la boutique : colonne, cloche, buste et la Rivière de Saphirs. */
  private buildMainShowcase(): void {
    const { x, z } = MAIN_SHOWCASE;
    const f = SHOP.floor;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 1.0, 24), this.mat('#f2ece0', 0.3));
    col.position.set(x, f + 0.5, z);
    col.userData.noShadow = true;
    this.batcher.add(col);
    const ringTop = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.06, 24), this.mat(C.trim, 0.35));
    ringTop.position.set(x, f + 1.0, z);
    this.batcher.add(ringTop);
    this.physics.addStaticCylinder({ x, y: f + 0.85, z }, 0.85, 0.58);
    const glass = glassBox(0.9, 0.75, 0.9);
    this.add(glass, x, f + 1.03 + 0.375, z);
    // Buste de velours qui porte le collier.
    const jewels = new THREE.Group();
    const bust = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 0.45, 16), this.mat(C.velvet, 0.3));
    bust.position.set(x, f + 1.26, z);
    jewels.add(bust);
    const necklace = this.necklace;
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.012, 6, 28), new THREE.MeshBasicMaterial({ color: '#ffd45a' }));
    chain.rotation.x = Math.PI / 2 - 0.35;
    necklace.add(chain);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.15 + (0.7 * i) / 8);
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(i === 4 ? 0.05 : 0.03), new THREE.MeshBasicMaterial({ color: i === 4 ? '#3d7bff' : '#6fa8ff' }));
      s.position.set(Math.cos(a) * 0.14, -Math.sin(a) * 0.14 * Math.sin(0.35) - 0.02, Math.sin(a) * 0.14 * Math.cos(0.35));
      necklace.add(s);
    }
    necklace.position.set(x, f + 1.4, z);
    jewels.add(necklace);
    this.root.add(jewels);
    this.cases.set(MAIN_SHOWCASE.id, { glass, jewels, taken: false });
    // Spot au plafond (anneau doré) au-dessus.
    this.block(x - 0.25, x + 0.25, SHOP.ceiling - 0.2, SHOP.ceiling, z - 0.25, z + 0.25, this.mat(C.trim, 0.35), false);
  }

  /* ------------------------------------------------------------------ */
  /* Arrière-boutique                                                    */
  /* ------------------------------------------------------------------ */

  private buildBackRoom(): void {
    const { floor: f, x0, wall: t, z0 } = SHOP;
    const wood = this.mat(C.woodLight, 0.25);
    // Étagères contre le mur ouest, chargées de cartons.
    const sx = x0 + t;
    this.block(sx, sx + 0.55, f, f + 2.3, 4.0, 8.2, this.mat(C.steelDark, 0.25));
    for (const y of [0.6, 1.25, 1.9]) {
      this.block(sx + 0.55, sx + 0.6, f + y, f + y + 0.04, 4.0, 8.2, this.mat(C.steel, 0.3), false);
      for (let z = 4.3; z < 7.9; z += 0.85) this.block(sx + 0.08, sx + 0.5, f + y + 0.04, f + y + 0.44, z, z + 0.6, this.mat('#c9a06a', 0.3), false);
    }
    // Bureau, chaise, lampe et papiers.
    this.block(-2.6, -0.8, f, f + 0.78, 5.0, 5.85, wood);
    this.block(-2.65, -0.75, f + 0.78, f + 0.83, 4.95, 5.9, this.mat(C.wood, 0.25), false);
    this.block(-1.95, -1.45, f, f + 0.5, 6.1, 6.6, this.mat('#3a3346', 0.25));
    this.block(-1.95, -1.45, f + 0.5, f + 1.1, 6.55, 6.65, this.mat('#3a3346', 0.25), false);
    this.block(-2.4, -2.0, f + 0.83, f + 0.86, 5.2, 5.5, this.mat('#fff6df', 0.4), false);
    this.block(-1.15, -1.05, f + 0.83, f + 1.25, 5.3, 5.4, this.mat(C.trim, 0.35), false);
    // Caisses de livraison près de la porte de service.
    this.block(-4.6, -3.7, f, f + 0.9, 3.0, 3.9, this.mat('#b5834f', 0.3));
    this.block(-4.45, -3.85, f + 0.9, f + 1.5, 3.15, 3.75, this.mat('#b5834f', 0.3));
    // Porte-manteau avec la veste du garde de nuit.
    this.block(-8.3, -8.2, f, f + 1.9, 8.2, 8.3, this.mat(C.steelDark, 0.3), false);
    this.block(-8.45, -8.05, f + 1.1, f + 1.75, 8.12, 8.38, this.mat('#56708f', 0.3), false);
    // Un plan de la boutique punaisé au mur (clin d'œil au repérage).
    const plan = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), this.mat('#f4efe6', 0.4));
    this.add(plan, -1.7, 2.2, z0 + t + 0.01);
  }

  /** Le coffre (et ce qu'il contient). Renvoie le diamant, qui tourne sur lui-même. */
  private buildSafe(): THREE.Mesh {
    const { x } = SAFE;
    const f = SHOP.floor;
    const w = 1.3;
    const h = 1.8;
    const d = 0.95;
    const back = SHOP.z0 + SHOP.wall;
    const front = back + d;
    const steel = this.mat(C.steel, 0.3);
    // Caisson (ouvert à l'avant : la porte est un objet à part).
    this.block(x - w / 2, x + w / 2, f, f + 0.12, back, front, steel, false);
    this.block(x - w / 2, x + w / 2, f + h - 0.12, f + h, back, front, steel, false);
    this.block(x - w / 2, x - w / 2 + 0.12, f, f + h, back, front, steel, false);
    this.block(x + w / 2 - 0.12, x + w / 2, f, f + h, back, front, steel, false);
    this.block(x - w / 2, x + w / 2, f, f + h, back, back + 0.1, steel, false);
    this.block(x - w / 2 + 0.12, x + w / 2 - 0.12, f + 0.8, f + 0.84, back + 0.1, front - 0.05, this.mat(C.steelDark, 0.3), false);
    this.physics.addStaticBox({ x, y: f + h / 2, z: (back + front) / 2 }, { x: w / 2, y: h / 2, z: d / 2 });
    // Socle et plaque « MOSLER ».
    this.block(x - w / 2 - 0.05, x + w / 2 + 0.05, f, f + 0.08, back, front + 0.08, this.mat(C.steelDark, 0.3), false);

    // Porte : gond à gauche (vu de face), molette, poignée à trois branches.
    this.safeDoor.position.set(x - w / 2, f, front);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), steel);
    leaf.position.set(w / 2, h / 2, 0.06);
    this.safeDoor.add(leaf);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, h - 0.3, 0.02), this.mat(C.steelDark, 0.3));
    plate.position.set(w / 2, h / 2, 0.13);
    this.safeDoor.add(plate);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 24).rotateX(Math.PI / 2), this.mat('#d9dde6', 0.4));
    dial.position.set(w / 2, h * 0.62, 0.17);
    this.safeDoor.add(dial);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12).rotateX(Math.PI / 2), this.mat(C.trim, 0.4));
    knob.position.set(w / 2, h * 0.62, 0.22);
    this.safeDoor.add(knob);
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 8), this.mat('#d9dde6', 0.4));
      spoke.rotation.z = (i * Math.PI * 2) / 3;
      spoke.position.set(w / 2, h * 0.36, 0.2);
      this.safeDoor.add(spoke);
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.15), new THREE.MeshBasicMaterial({ map: textTexture('MOSLER', '#e0b040', '#2f3a40', 256, 64) }));
    label.position.set(w / 2, h * 0.85, 0.141);
    this.safeDoor.add(label);
    this.root.add(this.safeDoor);

    // Contenu : lingots, liasses et le Cœur de Sunset.
    const goldBar = new THREE.MeshBasicMaterial({ color: '#ffcc3d' });
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.14), goldBar);
      bar.position.set(x - 0.3 + i * 0.3, f + 0.19, back + 0.45);
      this.safeLoot.add(bar);
    }
    for (let i = 0; i < 2; i++) {
      const cash = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: '#8fd18a' }));
      cash.position.set(x - 0.2 + i * 0.4, f + 0.9, back + 0.45);
      this.safeLoot.add(cash);
    }
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: '#ff9ad5' }));
    diamond.scale.set(1, 1.3, 1);
    diamond.position.set(x, f + 1.25, back + 0.45);
    this.safeLoot.add(diamond);
    this.root.add(this.safeLoot);
    return diamond;
  }

  /** Boîtier d'alarme gris sur le mur de la ruelle, sonnerie rouge au-dessus. Renvoie son voyant. */
  private buildAlarmBox(): THREE.Mesh {
    const { x, y, z } = ALARM_BOX;
    const g = new THREE.Group();
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.65, 0.14), toon('#9aa3a8'));
    g.add(boxMesh);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.58, 0.02), toon('#b8c0c4'));
    lid.position.z = -0.08;
    g.add(lid);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.12), new THREE.MeshBasicMaterial({ map: textTexture('ALARME', '#ffffff', '#c8243a', 256, 84) }));
    tag.position.set(0, 0.18, -0.092);
    tag.rotation.y = Math.PI;
    g.add(tag);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2a3d' }));
    led.position.set(0.15, -0.2, -0.095);
    g.add(led);
    // Gaine qui monte vers la sonnerie.
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 8), toon('#6b7276'));
    conduit.position.set(0, 0.82, 0);
    g.add(conduit);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon('#d8283f'));
    bell.rotation.x = -Math.PI / 2;
    bell.position.set(0, 1.45, -0.02);
    g.add(bell);
    g.position.set(x, y, z);
    this.root.add(g);
    return led;
  }

  /** Vantail vitré de la porte d'entrée (centré sur l'origine, le gond est ajouté par `Door`). */
  private glassDoorLeaf(width: number, height: number): THREE.Group {
    const g = new THREE.Group();
    const frame = this.mat('#2d2366', 0.3);
    for (const [w, h, x, y] of [[width, 0.12, 0, height / 2 - 0.06], [width, 0.3, 0, -height / 2 + 0.15], [0.1, height, -width / 2 + 0.05, 0], [0.1, height, width / 2 - 0.05, 0]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), frame);
      m.position.set(x, y, 0);
      g.add(m);
    }
    const pane = glassBox(width - 0.2, height - 0.42, 0.03);
    pane.position.y = 0.09;
    g.add(pane);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.06), this.mat(C.trim, 0.4));
    handle.position.set(width / 2 - 0.2, 0, 0.07);
    g.add(handle);
    return g;
  }

  /** Vantail métallique de la porte de service. */
  private steelDoorLeaf(width: number, height: number): THREE.Group {
    const g = new THREE.Group();
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, height - 0.02, 0.08), toon('#6f7e74'));
    g.add(leaf);
    for (const y of [-height * 0.3, height * 0.3]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.06, 0.1), toon('#59675e'));
      rib.position.y = y;
      g.add(rib);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.16), toon('#d9dde6'));
    bar.position.set(width / 2 - 0.22, 0, 0);
    g.add(bar);
    return g;
  }

  /* ------------------------------------------------------------------ */
  /* Pendant la mission                                                  */
  /* ------------------------------------------------------------------ */

  /** Boutique ouverte (porte ouverte, lumières fortes) ou fermée (porte fermée, veilleuses). */
  setOpen(open: boolean): void {
    this.frontDoor.set(open, true);
    for (const g of this.glowMats) g.mat.emissiveIntensity = g.base * (open ? 1 : 0.4);
    this.lampMat.color.set(open ? '#fff1c8' : '#4a4660');
  }

  /** Une vitrine a-t-elle déjà été vidée ? */
  isTaken(id: string): boolean {
    return this.cases.get(id)?.taken ?? true;
  }

  /** Vide une vitrine (verre découpé, bijoux dans la poche de Johnny). */
  takeCase(id: string): void {
    const c = this.cases.get(id);
    if (!c) return;
    c.taken = true;
    c.glass.visible = false;
    c.jewels.visible = false;
  }

  get safeOpen(): boolean {
    return this.safeTarget !== 0;
  }

  get safeEmpty(): boolean {
    return !this.safeLoot.visible;
  }

  openSafe(): void {
    this.safeTarget = -Math.PI * 0.62;
  }

  emptySafe(): void {
    this.safeLoot.visible = false;
  }

  /** Voyant du boîtier : rouge = alarme branchée, éteint = fils coupés. */
  setAlarmCut(cut: boolean): void {
    (this.alarmLed.material as THREE.MeshBasicMaterial).color.set(cut ? '#3a2a2e' : '#ff2a3d');
  }

  /** Remet tout en place (nouvelle tentative). */
  reset(): void {
    for (const c of this.cases.values()) {
      c.taken = false;
      c.glass.visible = true;
      c.jewels.visible = true;
    }
    this.safeTarget = 0;
    this.safeAngle = 0;
    this.safeDoor.rotation.y = 0;
    this.safeLoot.visible = true;
    this.backDoor.set(false, true);
    this.setAlarmCut(false);
  }

  update(dt: number): void {
    this.time += dt;
    this.frontDoor.update(dt);
    this.backDoor.update(dt);
    this.safeAngle += (this.safeTarget - this.safeAngle) * (1 - Math.exp(-3 * dt));
    this.safeDoor.rotation.y = this.safeAngle;
    this.diamond.rotation.y = this.time * 1.2;
    this.necklace.rotation.y = Math.sin(this.time * 0.7) * 0.25;
  }
}

/* ------------------------------------------------------------------ */
/* Petits outils                                                       */
/* ------------------------------------------------------------------ */

/** Cloche de verre : boîte transparente, sans contour (calque des halos). */
function glassBox(w: number, h: number, d: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ color: C.glass, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  m.layers.set(GLOW_LAYER);
  return m;
}

/** Damier noir et crème du sol de la boutique. */
function checkerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f3e6cc';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#2b2440';
  g.fillRect(0, 0, 32, 32);
  g.fillRect(32, 32, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Texte centré sur un fond (panneaux, étiquettes). */
function textTexture(text: string, fg: string, bg: string, w: number, h: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = fg;
  g.lineWidth = h * 0.06;
  g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
  g.fillStyle = fg;
  g.font = `${Math.round(h * 0.42)}px Bungee, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + h * 0.03, w * 0.9);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Plaque « Diamond Row — joaillier depuis 1931 » derrière le comptoir. */
function logoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 244;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2d2366';
  g.fillRect(0, 0, 512, 244);
  g.strokeStyle = '#e0b040';
  g.lineWidth = 8;
  g.strokeRect(12, 12, 488, 220);
  g.fillStyle = '#7ff0ff';
  g.beginPath();
  g.moveTo(256, 34);
  g.lineTo(296, 74);
  g.lineTo(256, 124);
  g.lineTo(216, 74);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffe08a';
  g.textAlign = 'center';
  g.font = '52px Bungee, sans-serif';
  g.fillText('DIAMOND ROW', 256, 178);
  g.font = '22px Righteous, sans-serif';
  g.fillText('JOAILLIER DEPUIS 1931', 256, 214);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
