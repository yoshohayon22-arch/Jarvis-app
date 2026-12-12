import * as THREE from 'three/webgpu';
import type { ItemId } from '../core/config';
import type { BoltMood, BoltState } from '../core/state';

const MOOD_COLOR: Record<BoltMood, number> = { content: 0x4fd8ff, curieux: 0x7dffb0, inquiet: 0xffb347, triste: 0x5a6cff, alerte: 0xff4a3a };

const std = (color: number, roughness: number, metalness = 0, flat = false) => new THREE.MeshStandardNodeMaterial({ color, roughness, metalness, flatShading: flat });
function add(g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; m.receiveShadow = true;
  g.add(m);
  return m;
}

interface Model { root: THREE.Group; parts: Record<string, THREE.Group>; head: THREE.Group; eye: THREE.MeshStandardNodeMaterial; wheels: THREE.Mesh[] }

/** Bolt, bricolé : un fût jaune de matériel marin, une tête basse à gros objectif, deux jambes à roues, une batterie sanglée dans le dos. */
function buildModel(): Model {
  const root = new THREE.Group(), parts: Record<string, THREE.Group> = {}, wheels: THREE.Mesh[] = [];
  const part = (id: string) => { const g = new THREE.Group(); parts[id] = g; root.add(g); return g; };
  const shell = std(0xd29a1c, 0.6, 0.1), blue = std(0x33373b, 0.6, 0.3), metal = std(0x8e949a, 0.35, 0.8), dark = std(0x2a2c2f, 0.7, 0.3), rubber = std(0x1b1b1c, 0.95), rust = std(0x8a4b2a, 0.9, 0.2);

  const ch = part('boltChassis');
  add(ch, new THREE.CylinderGeometry(0.2, 0.21, 0.4, 20), shell, 0, 0.42, 0);
  add(ch, new THREE.CylinderGeometry(0.212, 0.212, 0.05, 20), blue, 0, 0.56, 0);
  add(ch, new THREE.CylinderGeometry(0.214, 0.2, 0.05, 20), metal, 0, 0.215, 0);
  add(ch, new THREE.BoxGeometry(0.12, 0.14, 0.02), blue, 0, 0.4, 0.2);
  add(ch, new THREE.BoxGeometry(0.07, 0.05, 0.02), rust, -0.1, 0.33, 0.185).rotation.y = -0.5;
  add(ch, new THREE.CylinderGeometry(0.012, 0.012, 0.56, 6), metal, 0, 0.47, 0, 0, Math.PI / 2); // axe des jambes

  const ro = part('boltRoues');
  for (const sx of [-1, 1]) {
    add(ro, new THREE.BoxGeometry(0.055, 0.36, 0.11), shell, sx * 0.265, 0.3, 0.01, 0.12);
    add(ro, new THREE.BoxGeometry(0.07, 0.09, 0.2), blue, sx * 0.265, 0.13, 0.03);
    const wm = add(ro, new THREE.CylinderGeometry(0.095, 0.095, 0.06, 14), rubber, sx * 0.3, 0.095, 0.03, 0, Math.PI / 2);
    add(ro, new THREE.CylinderGeometry(0.04, 0.04, 0.065, 8), metal, sx * 0.3, 0.095, 0.03, 0, Math.PI / 2);
    wheels.push(wm);
  }
  add(ro, new THREE.CylinderGeometry(0.014, 0.014, 0.14, 6), metal, 0, 0.14, -0.17, -0.35);
  wheels.push(add(ro, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), rubber, 0, 0.05, -0.2, 0, Math.PI / 2));

  const ba = part('boltBatterie');
  add(ba, new THREE.BoxGeometry(0.2, 0.17, 0.09), dark, 0, 0.42, -0.235);
  add(ba, new THREE.BoxGeometry(0.205, 0.03, 0.095), std(0xd9b22e, 0.6), 0, 0.46, -0.235);
  add(ba, new THREE.TorusGeometry(0.035, 0.008, 6, 12), metal, 0.13, 0.42, -0.24, 0, 0).rotation.y = Math.PI / 2; // manivelle de la dynamo
  add(ba, new THREE.CylinderGeometry(0.008, 0.008, 0.05, 5), metal, 0.155, 0.455, -0.24, 0, Math.PI / 2);

  const headPart = part('boltTete');
  const head = new THREE.Group();
  head.position.y = 0.62;
  headPart.add(head);
  add(head, new THREE.SphereGeometry(0.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), metal).scale.y = 0.62;
  add(head, new THREE.CylinderGeometry(0.202, 0.202, 0.025, 20), blue, 0, 0.01, 0);
  add(head, new THREE.CylinderGeometry(0.068, 0.075, 0.07, 16), dark, 0, 0.062, 0.165, Math.PI / 2 - 0.12);
  const eye = new THREE.MeshStandardNodeMaterial({ color: 0x05080a, roughness: 0.2, emissive: MOOD_COLOR.content, emissiveIntensity: 0 });
  add(head, new THREE.CylinderGeometry(0.052, 0.052, 0.012, 16), eye, 0, 0.066, 0.2, Math.PI / 2 - 0.12);
  add(head, new THREE.CylinderGeometry(0.004, 0.006, 0.2, 5), metal, 0.1, 0.19, -0.06);
  add(head, new THREE.SphereGeometry(0.014, 8, 6), std(0xc23b22, 0.5), 0.1, 0.295, -0.06);

  const pa = part('boltPanneau');
  add(pa, new THREE.CylinderGeometry(0.008, 0.008, 0.16, 5), metal, 0, 0.6, -0.2, -0.5);
  add(pa, new THREE.BoxGeometry(0.36, 0.014, 0.25), std(0x10224a, 0.25, 0.6), 0, 0.685, -0.27, 0.55);
  add(pa, new THREE.BoxGeometry(0.375, 0.02, 0.012), metal, 0, 0.75, -0.165, 0.55);
  add(pa, new THREE.BoxGeometry(0.375, 0.02, 0.012), metal, 0, 0.62, -0.375, 0.55);

  return { root, parts, head, eye, wheels };
}

/** Une pièce détachée, telle qu'on la trouve dans l'épave : couchée, recentrée sur elle-même. */
export function makePart(id: ItemId): THREE.Group {
  const m = buildModel(), g = new THREE.Group(), p = m.parts[id];
  const box = new THREE.Box3().setFromObject(p), c = box.getCenter(new THREE.Vector3());
  p.position.set(-c.x, -box.min.y, -c.z);
  g.add(p);
  return g;
}

/** Le corps de Bolt dans le monde : sur l'atelier pendant l'assemblage, puis vivant. */
export class BoltFx {
  readonly group = new THREE.Group();
  private model = buildModel();
  private lamp = new THREE.SpotLight(0xfff0d2, 0, 34, 0.55, 0.6, 1.4);
  private glow = new THREE.PointLight(0x4fd8ff, 0, 5, 2);
  private headYaw = 0; private roll = 0; private t = 0; private blink = 0;
  private color = new THREE.Color();

  // Balises du scan : de fines colonnes de lumière au-dessus de ce que Bolt a repéré
  private pings: THREE.InstancedMesh;
  private pingData: { x: number; y: number; z: number; color: number }[] = [];
  private pingLife = 0; private pingTotal = 1;
  private pingMat = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private sc = new THREE.Vector3();

  constructor() {
    this.group.add(this.model.root);
    this.lamp.position.set(0, 0.07, 0.22);
    this.lamp.target.position.set(0, -0.9, 6);
    this.model.head.add(this.lamp, this.lamp.target);
    this.glow.position.set(0, 0.12, 0.3);
    this.model.head.add(this.glow);
    const geo = new THREE.CylinderGeometry(0.05, 0.11, 1, 6, 1, true);
    geo.translate(0, 0.5, 0);
    this.pings = new THREE.InstancedMesh(geo, this.pingMat, 48);
    this.pings.count = 0; this.pings.frustumCulled = false;
    this.group.add(this.pings);
    this.model.root.visible = false;
  }

  /** Allume les balises du scan pour quelques secondes. */
  ping(list: { x: number; y: number; z: number; color: number }[], seconds: number): void {
    this.pingData = list.slice(0, 48);
    this.pingLife = this.pingTotal = seconds;
    this.pings.count = this.pingData.length;
    this.pingData.forEach((p, i) => this.pings.setColorAt(i, this.color.set(p.color)));
    if (this.pings.instanceColor) this.pings.instanceColor.needsUpdate = true;
  }

  clear(): void { this.pingLife = 0; this.pings.count = 0; this.model.root.visible = false; }

  update(b: BoltState, dt: number, o: { lit: boolean; mood: BoltMood; moving: boolean; scanning: boolean; look: { x: number; z: number } | null; ground: (x: number, z: number) => number }): void {
    const m = this.model;
    this.t += dt;
    if (this.pingLife > 0) {
      this.pingLife -= dt;
      const k = Math.max(0, this.pingLife / this.pingTotal), pulse = 0.75 + 0.25 * Math.sin(this.t * 6);
      this.pingMat.opacity = Math.min(1, k * 3) * 0.55 * pulse;
      this.pingData.forEach((p, i) => { this.m4.compose(this.v.set(p.x, p.y, p.z), this.q.identity(), this.sc.set(1, 2.2 + Math.sin(this.t * 3 + i) * 0.3, 1)); this.pings.setMatrixAt(i, this.m4); });
      this.pings.instanceMatrix.needsUpdate = true;
      if (this.pingLife <= 0) this.pings.count = 0;
    }

    if (!b.active && !b.site) { m.root.visible = false; return; }
    m.root.visible = true;
    for (const [id, g] of Object.entries(m.parts)) g.visible = b.active || b.placed.includes(id as ItemId);
    if (!b.active) {
      const s = b.site!;
      m.root.position.set(s.x, s.y + (b.placed.includes('boltRoues') ? 0 : -0.19), s.z);
      m.root.rotation.set(0, s.rot, 0);
      m.eye.emissiveIntensity = b.strokes > 0 ? 0.4 + 0.4 * Math.sin(this.t * 9) : 0;
      this.lamp.intensity = 0; this.glow.intensity = 0;
      return;
    }
    const alive = b.energy > 0;
    // Le corps épouse la pente et tangue un peu en roulant
    const f = 0.25, sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
    const pitch = Math.atan2(o.ground(b.x - sin * f, b.z - cos * f) - o.ground(b.x + sin * f, b.z + cos * f), 2 * f);
    const bank = Math.atan2(o.ground(b.x + cos * f, b.z - sin * f) - o.ground(b.x - cos * f, b.z + sin * f), 2 * f);
    m.root.position.set(b.x, b.y + (o.moving ? Math.abs(Math.sin(this.t * 17)) * 0.008 : 0), b.z);
    m.root.rotation.set(THREE.MathUtils.clamp(pitch, -0.6, 0.6) + (o.moving ? Math.sin(this.t * 11) * 0.02 : 0), b.yaw, THREE.MathUtils.clamp(-bank, -0.6, 0.6), 'YXZ');
    if (o.moving) { this.roll += dt * 30; for (const w of m.wheels) w.rotation.x = this.roll; }
    // La tête suit le compagnon, ou balaie pendant un scan
    let want = 0;
    if (o.scanning) want = Math.sin(this.t * 5) * 1.2;
    else if (alive && o.look && !o.moving) want = THREE.MathUtils.clamp(Math.atan2(Math.sin(Math.atan2(o.look.x - b.x, o.look.z - b.z) - b.yaw), Math.cos(Math.atan2(o.look.x - b.x, o.look.z - b.z) - b.yaw)), -1.4, 1.4);
    else if (alive && o.mood === 'curieux') want = Math.sin(this.t * 1.3) * 0.7;
    this.headYaw += (want - this.headYaw) * Math.min(1, dt * 5);
    m.head.rotation.set(alive ? 0 : 0.25, this.headYaw, 0);

    if ((this.blink -= dt) < -0.12) this.blink = 2 + Math.random() * 4;
    const open = this.blink < 0 ? 0.15 : 1;
    this.color.set(MOOD_COLOR[o.mood]);
    m.eye.emissive.copy(this.color);
    m.eye.emissiveIntensity = alive ? (o.scanning ? 2.5 + Math.sin(this.t * 20) : 1.6) * open : 0;
    this.glow.color.copy(this.color);
    this.glow.intensity = alive ? 0.6 * open : 0;
    this.lamp.intensity += ((o.lit ? 260 : 0) - this.lamp.intensity) * Math.min(1, dt * 6);
  }
}
