import * as THREE from 'three';
import { toon, toonTextured } from '../core/Toon';
import { asphaltTexture, tileTexture } from '../core/CanvasTextures';
import { StaticBatcher } from '../core/StaticBatcher';
import type { Physics } from '../core/Physics';
import { PALETTE } from '../data/palette';
import { BUILDINGS, CLEAR_ZONES, LAYOUT, PARKED_CAR_COLORS } from '../data/downtown';
import { buildBuilding, type BuildContext } from './Buildings';
import { WindowCollector } from './Windows';
import {
  addPalms, addStreetLamps, createBarricade, createBench, createCrate, createDumpster,
  createHydrant, createMailbox, createTrafficLight, createTrashCan, type Placement,
} from './Props';
import { createVintageCar, CAR_HALF_EXTENTS } from '../vehicles/VintageCarModel';

/** Rectangle au sol (coordonnées monde). */
interface Rect { x0: number; x1: number; z0: number; z1: number }

let seed = 2024;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/**
 * Assemble le centre-ville : sol, rues, trottoirs, marquages, bâtiments, mobilier urbain,
 * voitures garées et horizon de gratte-ciel.
 */
export class City {
  readonly animated: ((dt: number, time: number) => void)[] = [];
  private readonly batcher = new StaticBatcher();
  /** Îlots surélevés (trottoirs) : tout le reste est de la chaussée. */
  private readonly blocks: Rect[];

  constructor(private readonly scene: THREE.Scene, private readonly physics: Physics) {
    const { blockHalfX: bx, blockHalfZ: bz, roadWidth: rw, boundX: X, boundZ: Z } = LAYOUT;
    const ox = bx + rw; // bord extérieur des rues est/ouest (48)
    const oz = bz + rw; // bord extérieur des rues nord/sud (36)
    this.blocks = [
      { x0: -bx, x1: bx, z0: -bz, z1: bz }, // pâté central
      { x0: -bx, x1: bx, z0: -Z, z1: -oz }, // nord
      { x0: -bx, x1: bx, z0: oz, z1: Z }, // sud
      { x0: -X, x1: -ox, z0: -bz, z1: bz }, // ouest
      { x0: ox, x1: X, z0: -bz, z1: bz }, // est
      { x0: ox, x1: X, z0: -Z, z1: -oz }, // coins
      { x0: -X, x1: -ox, z0: -Z, z1: -oz },
      { x0: ox, x1: X, z0: oz, z1: Z },
      { x0: -X, x1: -ox, z0: oz, z1: Z },
    ];

    this.buildGround();
    this.buildSidewalks();
    this.buildRoadMarkings();
    this.buildBuildings();
    this.buildStreetFurniture();
    this.buildAlley();
    this.buildParkedCars();
    this.buildBarricadesAndBounds();
    this.buildSkyline();
    this.batcher.build(scene);
  }

  update(dt: number, time: number): void {
    for (const fn of this.animated) fn(dt, time);
  }

  /* ------------------------------------------------------------------ */

  private buildGround(): void {
    const tex = asphaltTexture(PALETTE.asphalt, '#8d8093');
    const size = 1200;
    const geo = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (size / 10), uv.getY(i) * (size / 10));
    const ground = new THREE.Mesh(geo, toonTextured(tex));
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.physics.addStaticBox({ x: 0, y: -0.5, z: 0 }, { x: 600, y: 0.5, z: 600 });
  }

  private buildSidewalks(): void {
    const mat = toonTextured(tileTexture(PALETTE.sidewalk, PALETTE.sidewalkLine, 2));
    const h = LAYOUT.curbHeight;
    for (const b of this.blocks) {
      const w = b.x1 - b.x0;
      const d = b.z1 - b.z0;
      const geo = new THREE.BoxGeometry(w, h, d);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 2.5), uv.getY(i) * (d / 2.5));
      const m = new THREE.Mesh(geo, mat);
      m.position.set((b.x0 + b.x1) / 2, h / 2, (b.z0 + b.z1) / 2);
      this.batcher.add(m);
      // Bordure de trottoir légèrement plus claire.
      const curb = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.02, d + 0.1), toon('#d8c8a8'));
      curb.position.copy(m.position).setY(h / 2 - 0.01);
      curb.scale.set(1, 1, 1);
      this.batcher.add(curb);
      this.physics.addStaticBox({ x: m.position.x, y: h / 2, z: m.position.z }, { x: w / 2, y: h / 2, z: d / 2 });
    }
  }

  /** Lignes jaunes centrales et passages piétons, en instanciation. */
  private buildRoadMarkings(): void {
    const { blockHalfX: bx, blockHalfZ: bz, roadWidth: rw, boundX: X, boundZ: Z } = LAYOUT;
    const roadZ = [-(bz + rw / 2), bz + rw / 2]; // centre des rues E-O
    const roadX = [-(bx + rw / 2), bx + rw / 2]; // centre des rues N-S
    const dashes: THREE.Matrix4[] = [];
    const stripes: THREE.Matrix4[] = [];
    const mk = (x: number, z: number, sx: number, sz: number) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, 0.012, z), new THREE.Quaternion(), new THREE.Vector3(sx, 1, sz));

    for (const z of roadZ) {
      for (let x = -X + 2; x < X - 2; x += 6) {
        if (roadX.some((rx) => Math.abs(x - rx) < rw / 2 + 4)) continue;
        dashes.push(mk(x, z, 3, 0.22));
      }
    }
    for (const x of roadX) {
      for (let z = -Z + 2; z < Z - 2; z += 6) {
        if (roadZ.some((rz) => Math.abs(z - rz) < rw / 2 + 4)) continue;
        dashes.push(mk(x, z, 0.22, 3));
      }
    }
    // Passages piétons sur les 4 côtés de chaque carrefour.
    for (const cx of roadX) {
      for (const cz of roadZ) {
        for (const side of [-1, 1]) {
          for (let k = -rw / 2 + 1; k <= rw / 2 - 1; k += 1.2) {
            stripes.push(mk(cx + side * (rw / 2 + 1.8), cz + k, 2.4, 0.55)); // traverse la rue E-O
            stripes.push(mk(cx + k, cz + side * (rw / 2 + 1.8), 0.55, 2.4)); // traverse la rue N-S
          }
        }
      }
    }
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (const [list, color] of [[dashes, PALETTE.laneYellow], [stripes, PALETTE.laneWhite]] as const) {
      const inst = new THREE.InstancedMesh(plane, toon(color), list.length);
      list.forEach((m, i) => inst.setMatrixAt(i, m));
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
      this.scene.add(inst);
    }
  }

  private buildBuildings(): void {
    const windows = new WindowCollector();
    const footprints = BUILDINGS.map((b) => b);
    const ctx: BuildContext = {
      scene: this.scene,
      batcher: this.batcher,
      physics: this.physics,
      windows,
      animated: this.animated,
      isOpen: (p) => {
        if (Math.abs(p.x) > LAYOUT.boundX - 0.5 || Math.abs(p.z) > LAYOUT.boundZ - 0.5) return false;
        return !footprints.some((b) => p.x > b.x0 - 0.2 && p.x < b.x1 + 0.2 && p.z > b.z0 - 0.2 && p.z < b.z1 + 0.2);
      },
    };
    for (const def of BUILDINGS) buildBuilding(def, ctx);
    windows.build(this.scene);
  }

  /** Lampadaires, palmiers et petits objets le long de chaque bordure de trottoir. */
  private buildStreetFurniture(): void {
    const lamps: Placement[] = [];
    const palms: Placement[] = [];
    const smalls: (() => THREE.Group)[] = [createHydrant, createBench, createTrashCan, createMailbox];
    const y = LAYOUT.curbHeight;
    const isBlocked = (x: number, z: number) => CLEAR_ZONES.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);
    const isRoad = (x: number, z: number) =>
      Math.abs(x) < LAYOUT.boundX && Math.abs(z) < LAYOUT.boundZ &&
      !this.blocks.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);

    for (const b of this.blocks) {
      // [début, fin, normale vers la rue]
      const edges: { a: THREE.Vector3; b: THREE.Vector3; n: THREE.Vector3 }[] = [
        { a: new THREE.Vector3(b.x0, 0, b.z1), b: new THREE.Vector3(b.x1, 0, b.z1), n: new THREE.Vector3(0, 0, 1) },
        { a: new THREE.Vector3(b.x0, 0, b.z0), b: new THREE.Vector3(b.x1, 0, b.z0), n: new THREE.Vector3(0, 0, -1) },
        { a: new THREE.Vector3(b.x1, 0, b.z0), b: new THREE.Vector3(b.x1, 0, b.z1), n: new THREE.Vector3(1, 0, 0) },
        { a: new THREE.Vector3(b.x0, 0, b.z0), b: new THREE.Vector3(b.x0, 0, b.z1), n: new THREE.Vector3(-1, 0, 0) },
      ];
      for (const e of edges) {
        const mid = e.a.clone().add(e.b).multiplyScalar(0.5).addScaledVector(e.n, 2);
        if (!isRoad(mid.x, mid.z)) continue;
        const len = e.a.distanceTo(e.b);
        const dir = e.b.clone().sub(e.a).normalize();
        const rotY = Math.atan2(e.n.x, e.n.z);
        let k = 0;
        for (let t = 4; t < len - 3; t += 7, k++) {
          const p = e.a.clone().addScaledVector(dir, t).addScaledVector(e.n, -0.75);
          if (isBlocked(p.x, p.z)) continue;
          if (Math.abs(p.x) > LAYOUT.boundX - 1 || Math.abs(p.z) > LAYOUT.boundZ - 1) continue;
          if (k % 2 === 0) lamps.push({ x: p.x, z: p.z, rotY, y });
          else palms.push({ x: p.x - e.n.x * 0.3, z: p.z - e.n.z * 0.3, y });
          // De temps en temps, un petit objet entre deux lampadaires.
          if (rnd() < 0.35 && t + 3.5 < len - 3) {
            const q = e.a.clone().addScaledVector(dir, t + 3.5).addScaledVector(e.n, -1.0);
            if (isBlocked(q.x, q.z)) continue;
            const make = smalls[Math.floor(rnd() * smalls.length)];
            const obj = make();
            obj.position.set(q.x, y, q.z);
            obj.rotation.y = rotY + (make === createBench ? Math.PI : 0);
            this.batcher.add(obj);
            this.physics.addStaticBox({ x: q.x, y: 0.6, z: q.z }, { x: make === createBench ? 0.9 : 0.3, y: 0.5, z: 0.3 }, rotY);
          }
        }
      }
    }
    addStreetLamps(this.scene, this.physics, lamps);
    addPalms(this.scene, this.physics, palms);

    // Feux tricolores aux angles du pâté central.
    const { blockHalfX: bx, blockHalfZ: bz } = LAYOUT;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const light = createTrafficLight();
      light.position.set(sx * (bx - 0.8), y, sz * (bz - 0.8));
      light.rotation.y = Math.atan2(sx, sz);
      this.batcher.add(light);
      this.physics.addStaticCylinder({ x: light.position.x, y: 2, z: light.position.z }, 2, 0.15);
    }
  }

  /** La ruelle entre les deux rangées : bennes, caisses… (l'entrée discrète de la bijouterie). */
  private buildAlley(): void {
    const y = LAYOUT.curbHeight;
    const items: [THREE.Group, number, number, number, THREE.Vector3][] = [
      [createDumpster(), -14, -1.3, 0, new THREE.Vector3(1.05, 0.75, 0.65)],
      [createDumpster(), 9, 1.4, Math.PI, new THREE.Vector3(1.05, 0.75, 0.65)],
      [createCrate(1.0), -3.5, 1.6, 0.3, new THREE.Vector3(0.55, 0.5, 0.55)],
      [createCrate(0.8), -2.3, 1.9, -0.2, new THREE.Vector3(0.45, 0.4, 0.45)],
      [createCrate(0.9), 20, -1.7, 0.5, new THREE.Vector3(0.5, 0.45, 0.5)],
      [createTrashCan(), -24, 1.8, 0, new THREE.Vector3(0.32, 0.5, 0.32)],
    ];
    for (const [obj, x, z, r, half] of items) {
      obj.position.set(x, y, z);
      obj.rotation.y = r;
      this.batcher.add(obj);
      this.physics.addStaticBox({ x, y: y + half.y, z }, half, r);
    }
  }

  private buildParkedCars(): void {
    const { blockHalfX: bx, blockHalfZ: bz, roadWidth: rw } = LAYOUT;
    const lane = 1.35; // distance entre la bordure et le centre de la voiture
    const spots: { x: number; z: number; rot: number }[] = [
      // Rue sud
      { x: -20, z: bz + lane, rot: 0 }, { x: 12, z: bz + lane, rot: 0 }, { x: 25, z: bz + lane, rot: 0 },
      { x: -25, z: bz + rw - lane, rot: Math.PI }, { x: 17, z: bz + rw - lane, rot: Math.PI },
      // Rue nord
      { x: -16, z: -bz - lane, rot: Math.PI }, { x: 6, z: -bz - lane, rot: Math.PI },
      { x: 22, z: -bz - rw + lane, rot: 0 },
      // Rues est et ouest
      { x: bx + lane, z: -9, rot: -Math.PI / 2 }, { x: bx + lane, z: 11, rot: -Math.PI / 2 },
      { x: -bx - lane, z: -13, rot: Math.PI / 2 }, { x: -bx - rw + lane, z: 7, rot: -Math.PI / 2 },
    ];
    spots.forEach((s, i) => {
      const [body, roof] = PARKED_CAR_COLORS[i % PARKED_CAR_COLORS.length];
      const car = createVintageCar(body, roof);
      car.root.position.set(s.x, 0, s.z);
      car.root.rotation.y = s.rot;
      this.batcher.add(car.root);
      this.physics.addStaticBox({ x: s.x, y: CAR_HALF_EXTENTS.y, z: s.z }, CAR_HALF_EXTENTS, s.rot);
    });
  }

  /** Barrières de travaux au bout des rues + murs invisibles autour de la zone jouable. */
  private buildBarricadesAndBounds(): void {
    const { blockHalfX: bx, blockHalfZ: bz, roadWidth: rw, boundX: X, boundZ: Z } = LAYOUT;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const ns = createBarricade(rw);
        ns.position.set(sx * (bx + rw / 2), 0, sz * (Z - 0.8));
        this.batcher.add(ns);
        const ew = createBarricade(rw);
        ew.position.set(sx * (X - 0.8), 0, sz * (bz + rw / 2));
        ew.rotation.y = Math.PI / 2;
        this.batcher.add(ew);
      }
    }
    for (const s of [-1, 1]) {
      this.physics.addStaticBox({ x: s * (X + 0.5), y: 10, z: 0 }, { x: 0.5, y: 20, z: Z + 1 });
      this.physics.addStaticBox({ x: 0, y: 10, z: s * (Z + 0.5) }, { x: X + 1, y: 20, z: 0.5 });
    }
  }

  /** Silhouettes de gratte-ciel à l'horizon : la ville continue au-delà (jalon 2). */
  private buildSkyline(): void {
    const count = 70;
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const colors = ['#c76a9a', '#b25c8e', '#d9829f', '#a4568a', '#e39aa8'];
    let placed = 0;
    while (placed < count) {
      const a = rnd() * Math.PI * 2;
      const r = 140 + rnd() * 150;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (Math.abs(x) < LAYOUT.boundX + 20 && Math.abs(z) < LAYOUT.boundZ + 20) continue;
      const w = 12 + rnd() * 18;
      const h = 18 + rnd() * 60 * (r < 200 ? 1 : 0.7);
      inst.setMatrixAt(placed, new THREE.Matrix4().compose(
        new THREE.Vector3(x, 0, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd()),
        new THREE.Vector3(w, h, w * (0.6 + rnd() * 0.6)),
      ));
      // Plus c'est loin, plus c'est pâle (perspective atmosphérique).
      const c = new THREE.Color(colors[placed % colors.length]).lerp(new THREE.Color(PALETTE.skyHorizon), (r - 140) / 300);
      inst.setColorAt(placed, c);
      placed++;
    }
    inst.computeBoundingSphere();
    this.scene.add(inst);
  }
}
