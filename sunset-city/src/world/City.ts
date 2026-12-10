import * as THREE from 'three';
import { toon, toonTextured } from '../core/Toon';
import { asphaltTexture, tileTexture } from '../core/CanvasTextures';
import { StaticBatcher } from '../core/StaticBatcher';
import type { Physics } from '../core/Physics';
import { PALETTE } from '../data/palette';
import { BUILDINGS, CLEAR_ZONES, inBounds, LAYOUT, WELCOME_SIGNS } from '../data/downtown';
import { MISSIONS } from '../missions';
import { buildBuilding, type BuildContext, type BuildingDef } from './Buildings';
import { WindowCollector } from './Windows';
import { BulbChaser, buildWelcomeSign } from './StripBuildings';
import { SignAtlas } from './SignAtlas';
import { CityPlan, type Rect } from './CityPlan';
import { Villas } from './Villas';
import { Port } from './Port';
import { COAST, PORT } from '../data/port';
import { GANGWAY } from '../data/bateau';
import { GARAGE_OPEN } from '../data/hq';
import {
  createBulbGlows, createLightPools, HaloCollector, NeonCollector, NIGHT, registerNightBrightness,
} from './NightLights';
import {
  addPalms, addStreetLamps, createBench, createCrate, createDumpster,
  createHydrant, createMailbox, createTrafficLight, createTrashCan, type Placement,
} from './Props';

let seed = 2024;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/**
 * Assemble le centre-ville : sol, rues, trottoirs, marquages, bâtiments (faits main + générés),
 * mobilier urbain, voitures garées, éclairage de nuit et horizon de gratte-ciel.
 */
export class City {
  readonly animated: ((dt: number, time: number) => void)[] = [];
  readonly plan = new CityPlan();
  /** Tous les bâtiments de la ville (pour la carte). */
  readonly buildings: BuildingDef[];
  /**
   * Places de stationnement le long des trottoirs (rot = orientation de la voiture, avant vers +X
   * local). Les voitures elles-mêmes sont créées par `vehicles/Vehicles.ts` : on peut les voler.
   */
  readonly parkingSpots: { x: number; z: number; rot: number; colors?: [string, string] }[] = [];
  /** Palm Heights (jalon 11) : les villas et le domaine Montclair. */
  villas!: Villas;
  /** Le Port (jalon 14) : quai, hangars, conteneurs, grues, cargo. */
  port!: Port;
  private readonly batcher = new StaticBatcher();
  private skylineMaterial!: THREE.MeshBasicMaterial;

  constructor(private readonly scene: THREE.Scene, private readonly physics: Physics) {
    this.buildings = [...BUILDINGS, ...this.plan.generated];
    this.buildGround();
    this.buildSidewalks();
    this.buildRoadMarkings();
    this.buildBuildings();
    this.buildStreetFurniture();
    this.buildAlley();
    this.chooseParkingSpots();
    this.buildBounds();
    this.buildSkyline();
    this.batcher.build(scene);
  }

  update(dt: number, time: number): void {
    for (const fn of this.animated) fn(dt, time);
  }

  /** Teinte des gratte-ciel de l'horizon (suit l'heure de la journée). */
  setSkylineTint(color: THREE.Color): void {
    this.skylineMaterial.color.copy(color);
  }

  /* ------------------------------------------------------------------ */

  private buildGround(): void {
    const tex = asphaltTexture(PALETTE.asphalt, '#8d8093');
    // Jalon 14 : le sol s'arrête à la côte (au-delà, c'est la mer, construite par `Port`).
    const size = 1600;
    const depth = COAST + 800;
    const geo = new THREE.PlaneGeometry(size, depth).rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (size / 10), uv.getY(i) * (depth / 10));
    const ground = new THREE.Mesh(geo, toonTextured(tex));
    ground.position.z = COAST - depth / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.physics.addStaticBox({ x: 0, y: -0.5, z: COAST - depth / 2 }, { x: 800, y: 0.5, z: depth / 2 });
  }

  private buildSidewalks(): void {
    const mat = toonTextured(tileTexture(PALETTE.sidewalk, PALETTE.sidewalkLine, 2));
    const h = LAYOUT.curbHeight;
    for (const b of this.plan.blocks) {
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
      this.batcher.add(curb);
      this.physics.addStaticBox({ x: m.position.x, y: h / 2, z: m.position.z }, { x: w / 2, y: h / 2, z: d / 2 });
    }
  }

  /** Lignes jaunes centrales et passages piétons, en instanciation. */
  private buildRoadMarkings(): void {
    const { roadWidth: rw, ring } = LAYOUT;
    const { roadXs, roadZs } = this.plan;
    const dashes: THREE.Matrix4[] = [];
    const stripes: THREE.Matrix4[] = [];
    const mk = (x: number, z: number, sx: number, sz: number) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, 0.012, z), new THREE.Quaternion(), new THREE.Vector3(sx, 1, sz));

    for (const z of roadZs) {
      for (let x = ring.x0 + 3; x < ring.x1 - 3; x += 6) {
        if (roadXs.some((rx) => Math.abs(x - rx) < rw / 2 + 4)) continue;
        dashes.push(mk(x, z, 3, 0.22));
      }
    }
    for (const x of roadXs) {
      for (let z = ring.z0 + 3; z < ring.z1 - 3; z += 6) {
        if (roadZs.some((rz) => Math.abs(z - rz) < rw / 2 + 4)) continue;
        dashes.push(mk(x, z, 0.22, 3));
      }
    }
    // Passages piétons sur chaque branche de chaque carrefour.
    const o = rw / 2 + 1.8;
    for (const { x: cx, z: cz, arms } of this.plan.intersections) {
      for (let k = -rw / 2 + 1; k <= rw / 2 - 1; k += 1.2) {
        if (arms.n) stripes.push(mk(cx + k, cz - o, 0.55, 2.4));
        if (arms.s) stripes.push(mk(cx + k, cz + o, 0.55, 2.4));
        if (arms.e) stripes.push(mk(cx + o, cz + k, 2.4, 0.55));
        if (arms.w) stripes.push(mk(cx - o, cz + k, 2.4, 0.55));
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
    const signs = new SignAtlas();
    const neon = new NeonCollector();
    const halos = new HaloCollector();
    const footprints: Rect[] = this.buildings;
    const ctx: BuildContext = {
      scene: this.scene,
      batcher: this.batcher,
      physics: this.physics,
      windows,
      signs,
      neon,
      halos,
      bulbs: new BulbChaser(),
      animated: this.animated,
      isOpen: (p) => {
        // L'arrière des façades extérieures donne sur le vide : pas de fenêtres.
        if (!inBounds(p.x, p.z, 0.5)) return false;
        return !footprints.some((b) => p.x > b.x0 - 0.2 && p.x < b.x1 + 0.2 && p.z > b.z0 - 0.2 && p.z < b.z1 + 0.2);
      },
    };
    for (const def of this.buildings) buildBuilding(def, ctx);
    // Palm Heights (jalon 11) : villas, piscines, haies et le domaine Montclair.
    this.villas = new Villas(ctx, this.plan);
    // Le Port (jalon 14), au sud du boulevard.
    this.port = new Port(ctx);
    // Le Strip (jalon 9) : le panneau de bienvenue, à chaque bout du boulevard des casinos.
    for (const w of WELCOME_SIGNS) buildWelcomeSign(ctx, w.x, w.z, w.rot);
    ctx.bulbs.build(this.scene, this.animated);
    windows.build(this.scene);
    signs.finish();
    neon.build(this.scene);
    halos.build(this.scene);
  }

  /** Lampadaires, palmiers et petits objets le long de chaque bordure de trottoir. */
  private buildStreetFurniture(): void {
    const lamps: Placement[] = [];
    const palms: Placement[] = [];
    const smalls: (() => THREE.Group)[] = [createHydrant, createBench, createTrashCan, createMailbox];
    const y = LAYOUT.curbHeight;
    const clear = [...CLEAR_ZONES, ...this.villas.clear];
    const isBlocked = (x: number, z: number) => clear.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);

    for (const b of this.plan.blocks) {
      const edges: { a: THREE.Vector3; b: THREE.Vector3; n: THREE.Vector3 }[] = [
        { a: new THREE.Vector3(b.x0, 0, b.z1), b: new THREE.Vector3(b.x1, 0, b.z1), n: new THREE.Vector3(0, 0, 1) },
        { a: new THREE.Vector3(b.x0, 0, b.z0), b: new THREE.Vector3(b.x1, 0, b.z0), n: new THREE.Vector3(0, 0, -1) },
        { a: new THREE.Vector3(b.x1, 0, b.z0), b: new THREE.Vector3(b.x1, 0, b.z1), n: new THREE.Vector3(1, 0, 0) },
        { a: new THREE.Vector3(b.x0, 0, b.z0), b: new THREE.Vector3(b.x0, 0, b.z1), n: new THREE.Vector3(-1, 0, 0) },
      ];
      for (const e of edges) {
        const len = e.a.distanceTo(e.b);
        const dir = e.b.clone().sub(e.a).normalize();
        const rotY = Math.atan2(e.n.x, e.n.z);
        let k = 0;
        for (let t = 4; t < len - 3; t += 7, k++) {
          const p = e.a.clone().addScaledVector(dir, t).addScaledVector(e.n, -0.75);
          // Seulement les bordures qui donnent sur une rue, à l'intérieur de la zone jouable.
          if (!this.plan.isRoad(p.x + e.n.x * 2.5, p.z + e.n.z * 2.5)) continue;
          if (isBlocked(p.x, p.z)) continue;
          if (!inBounds(p.x, p.z, -1)) continue;
          if (k % 2 === 0) lamps.push({ x: p.x, z: p.z, rotY, y });
          else palms.push({ x: p.x - e.n.x * 0.3, z: p.z - e.n.z * 0.3, y });
          // De temps en temps, un petit objet entre deux lampadaires.
          if (rnd() < 0.3 && t + 3.5 < len - 3) {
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
    const bulbs = addStreetLamps(this.scene, this.physics, lamps);
    registerNightBrightness(bulbs.material as THREE.MeshBasicMaterial, 0.85, 1.7);
    addPalms(this.scene, this.physics, palms);

    // Éclairage de nuit des lampadaires : halo autour de l'ampoule + flaque de lumière au sol.
    const bulbPos: THREE.Vector3[] = [];
    const poolPos: THREE.Vector3[] = [];
    for (const l of lamps) {
      const r = l.rotY ?? 0;
      const local = new THREE.Vector3(0, 5.3, 1.1).applyAxisAngle(new THREE.Vector3(0, 1, 0), r);
      bulbPos.push(new THREE.Vector3(l.x + local.x, y + local.y, l.z + local.z));
      poolPos.push(new THREE.Vector3(l.x + local.x * 1.6, 0.17, l.z + local.z * 1.6));
    }
    createBulbGlows(this.scene, bulbPos, '#ffd98a', 2.4);
    createLightPools(this.scene, poolPos, '#ffc46b', 4.6);

    // Feux tricolores : deux par carrefour, aux angles opposés.
    const o = LAYOUT.roadWidth / 2 + 0.8;
    for (const c of this.plan.intersections) {
      const armCount = Object.values(c.arms).filter(Boolean).length;
      if (armCount < 3) continue;
      for (const [sx, sz] of [[1, 1], [-1, -1]]) {
        const x = c.x + sx * o;
        const z = c.z + sz * o;
        if (this.plan.isRoad(x, z) || isBlocked(x, z)) continue;
        if (!inBounds(x, z, -1)) continue;
        const light = createTrafficLight();
        light.position.set(x, y, z);
        light.rotation.y = Math.atan2(-sx, -sz);
        this.batcher.add(light);
        this.physics.addStaticCylinder({ x, y: 2, z }, 2, 0.15);
      }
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

  /**
   * Places des voitures garées le long des trottoirs : quelques places choisies à la main autour
   * de la bijouterie, puis des places tirées au hasard dans le reste de la ville.
   */
  private chooseParkingSpots(): void {
    const { blockHalfX: bx, blockHalfZ: bz, roadWidth: rw } = LAYOUT;
    const lane = 1.35; // distance entre la bordure et le centre de la voiture
    const spots: { x: number; z: number; rot: number }[] = [
      { x: -20, z: bz + lane, rot: 0 }, { x: 12, z: bz + lane, rot: 0 }, { x: 25, z: bz + lane, rot: 0 },
      { x: -25, z: bz + rw - lane, rot: Math.PI }, { x: 17, z: bz + rw - lane, rot: Math.PI },
      { x: -16, z: -bz - lane, rot: Math.PI }, { x: 6, z: -bz - lane, rot: Math.PI },
      { x: 22, z: -bz - rw + lane, rot: 0 },
      { x: bx + lane, z: -9, rot: -Math.PI / 2 }, { x: bx + lane, z: 11, rot: -Math.PI / 2 },
      { x: -bx - lane, z: -13, rot: Math.PI / 2 }, { x: -bx - rw + lane, z: 7, rot: -Math.PI / 2 },
    ];
    // La camionnette de Tony se gare devant la cible du moment (jalon 8) : pas de voiture garée sur ses places.
    // Jalon 13 : ni sur les arrêts d'un véhicule de mission (le fourgon s'y range le long du trottoir).
    // Pas de voiture garée devant la porte du garage du QG (jalon 16), ni près des camionnettes.
    const nearVan = (x: number, z: number) => (Math.abs(x - GARAGE_OPEN.x) < 9 && Math.abs(z - GARAGE_OPEN.z) < 7)
      || MISSIONS.some(({ contact: { van }, plan }) =>
        Math.hypot(van.x - x, van.z - z) < 7 || !!plan?.stops?.some((st) => Math.hypot(st.x - x, st.z - z) < 18));
    for (let i = spots.length - 1; i >= 0; i--) if (nearVan(spots[i].x, spots[i].z)) spots.splice(i, 1);
    // Places générées : le long d'une rue, loin des carrefours et des autres voitures.
    const { roadXs, roadZs } = this.plan;
    const farFromCrossings = (x: number, z: number) =>
      this.plan.intersections.every((c) => Math.abs(x - c.x) > rw / 2 + 6 || Math.abs(z - c.z) > rw / 2 + 6);
    const free = (x: number, z: number) => !nearVan(x, z) && spots.every((s) => Math.hypot(s.x - x, s.z - z) > 7);
    let tries = 0;
    while (spots.length < 56 && tries++ < 900) {
      const alongX = rnd() < 0.55;
      const side = rnd() < 0.5 ? -1 : 1;
      if (alongX) {
        const z = roadZs[Math.floor(rnd() * roadZs.length)] + side * (rw / 2 - lane);
        const x = LAYOUT.ring.x0 + 8 + rnd() * (LAYOUT.ring.x1 - LAYOUT.ring.x0 - 16);
        if (!this.plan.isRoad(x, z) || !farFromCrossings(x, z) || !free(x, z)) continue;
        spots.push({ x, z, rot: side > 0 ? 0 : Math.PI });
      } else {
        const x = roadXs[Math.floor(rnd() * roadXs.length)] + side * (rw / 2 - lane);
        const z = LAYOUT.ring.z0 + 8 + rnd() * (LAYOUT.ring.z1 - LAYOUT.ring.z0 - 16);
        if (!this.plan.isRoad(x, z) || !farFromCrossings(x, z) || !free(x, z)) continue;
        spots.push({ x, z, rot: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
      }
    }
    // On se gare dans le sens de la circulation (à droite) : on corrige l'orientation de chaque place.
    for (const s of spots) {
      const alongX = Math.abs(Math.sin(s.rot)) < 0.5;
      if (alongX) {
        const axis = roadZs.reduce((a, b) => (Math.abs(b - s.z) < Math.abs(a - s.z) ? b : a));
        s.rot = s.z > axis ? 0 : Math.PI;
      } else {
        const axis = roadXs.reduce((a, b) => (Math.abs(b - s.x) < Math.abs(a - s.x) ? b : a));
        s.rot = s.x > axis ? Math.PI / 2 : -Math.PI / 2;
      }
    }
    this.parkingSpots.push(...spots);
    // Les voitures de luxe dans les allées de Palm Heights (jalon 11).
    this.parkingSpots.push(...this.villas.parking);
    // Les berlines des Moretti et quelques voitures dans le port (jalon 14).
    this.parkingSpots.push(...this.port.parking);
  }

  /** Murs invisibles le long des façades extérieures (la ville est close par le boulevard). */
  private buildBounds(): void {
    const { x0, x1, z0, z1 } = LAYOUT.bound;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const hx = (x1 - x0) / 2;
    const hz = (z1 - z0) / 2;
    for (const x of [x0 - 0.5, x1 + 0.5]) this.physics.addStaticBox({ x, y: 10, z: cz }, { x: 0.5, y: 20, z: hz + 1 });
    this.physics.addStaticBox({ x: cx, y: 10, z: z0 - 0.5 }, { x: hx + 1, y: 20, z: 0.5 });
    // Au sud, le mur s'ouvre sur le port (jalon 14), lui-même fermé par le bord de ses quais.
    const wall = (ax: number, az: number, bx: number, bz: number) => this.physics.addStaticBox(
      { x: (ax + bx) / 2, y: 10, z: (az + bz) / 2 }, { x: Math.abs(bx - ax) / 2 + 0.5, y: 20, z: Math.abs(bz - az) / 2 + 0.5 });
    wall(x0 - 1, z1 + 0.5, PORT.x0 - 0.5, z1 + 0.5);
    wall(PORT.x1 + 0.5, z1 + 0.5, x1 + 1, z1 + 0.5);
    wall(PORT.x0 - 0.5, z1, PORT.x0 - 0.5, PORT.z1 + 0.5);
    wall(PORT.x1 + 0.5, z1, PORT.x1 + 0.5, PORT.z1 + 0.5);
    // Le bord du quai, avec une brèche au pied de la passerelle du cargo de l'or (jalon 19) :
    // le cargo la rebouche lui-même quand il n'est pas à quai (voir `missions/bateau.decor.ts`).
    const g0 = GANGWAY.x - GANGWAY.width / 2;
    const g1 = GANGWAY.x + GANGWAY.width / 2;
    for (const [a, b] of [[PORT.x0 - 0.5, g0], [g1, PORT.x1 + 0.5]]) {
      this.physics.addStaticBox({ x: (a + b) / 2, y: 10, z: PORT.z1 + 0.5 }, { x: (b - a) / 2, y: 20, z: 0.5 });
    }
  }

  /**
   * Silhouettes de gratte-ciel à l'horizon : la ville continue au-delà. La nuit, leurs fenêtres
   * s'allument (grille de fenêtres calculée dans le shader, sans texture).
   */
  private buildSkyline(): void {
    const count = 90;
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uNight = NIGHT;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;\nvarying float vSide;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vWorld = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          vSide = 1.0 - step(0.5, abs(normal.y));`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying vec3 vWorld;\nvarying float vSide;')
        .replace('#include <opaque_fragment>', `
          {
            vec2 cell = vec2((vWorld.x + vWorld.z) / 3.2, vWorld.y / 3.6);
            vec2 f = fract(cell);
            float win = step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.8);
            float h = fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453);
            float lit = win * step(0.62, h) * vSide * step(4.0, vWorld.y);
            outgoingLight = mix(outgoingLight, vec3(1.0, 0.8, 0.45), lit * uNight * 0.9);
          }
          #include <opaque_fragment>`);
    };
    const inst = new THREE.InstancedMesh(geo, mat, count);
    let placed = 0;
    // Le centre de la ville (elle s'étend plus à l'est depuis le jalon 9).
    const ox = (LAYOUT.ring.x0 + LAYOUT.ring.x1) / 2;
    const near = (x: number, z: number) =>
      x > LAYOUT.ring.x0 - 50 && x < LAYOUT.ring.x1 + 50 && z > LAYOUT.ring.z0 - 50 && z < LAYOUT.ring.z1 + 50;
    while (placed < count) {
      const a = rnd() * Math.PI * 2;
      const r = 200 + rnd() * 150;
      const x = ox + Math.cos(a) * (r + 80);
      const z = Math.sin(a) * r;
      // Au sud, c'est la mer (jalon 14) : l'horizon y reste dégagé.
      if (near(x, z) || z > 20) continue;
      const w = 14 + rnd() * 20;
      const h = 25 + rnd() * 70 * (r < 270 ? 1 : 0.75);
      inst.setMatrixAt(placed, new THREE.Matrix4().compose(
        new THREE.Vector3(x, 0, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd()),
        new THREE.Vector3(w, h, w * (0.6 + rnd() * 0.6)),
      ));
      // Plus c'est loin, plus c'est pâle (perspective atmosphérique) ; la teinte vient de l'heure.
      const k = 0.78 + rnd() * 0.12 + ((r - 200) / 150) * 0.25;
      inst.setColorAt(placed, new THREE.Color(k, k, k));
      placed++;
    }
    inst.computeBoundingSphere();
    this.skylineMaterial = mat;
    this.scene.add(inst);
  }
}
