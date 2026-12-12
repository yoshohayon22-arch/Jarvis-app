import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG, type ItemId } from '../core/config';
import type { GameState } from '../core/state';
import type { ItemSpot } from './vegetation';

function geometryFor(type: ItemId): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, rz = 0, s: [number, number, number] = [1, 1, 1]) => {
    g.scale(...s); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); parts.push(g);
  };
  if (type === 'coco') put(new THREE.SphereGeometry(0.13, 12, 9), 0, 0.03, 0, 0, 0, [1, 1.15, 1]);
  else if (type === 'mangue') put(new THREE.SphereGeometry(0.07, 10, 8), 0, 0.03, 0, 0.3, 0, [0.85, 1.15, 0.85]);
  else if (type === 'banane') for (let i = 0; i < 6; i++) put(new THREE.CapsuleGeometry(0.02, 0.13, 3, 6), (i - 2.5) * 0.034, -0.06, Math.abs(i - 2.5) * -0.012, 0.25, (i - 2.5) * 0.1);
  else if (type === 'baies') for (let i = 0; i < 8; i++) put(new THREE.SphereGeometry(0.022, 6, 5), Math.cos(i * 2.4) * 0.05, (i % 3) * 0.03, Math.sin(i * 2.4) * 0.05);
  else if (type === 'bois') { put(new THREE.CylinderGeometry(0.028, 0.04, 0.9, 6), 0, 0.02, 0, 0, Math.PI / 2); put(new THREE.CylinderGeometry(0.012, 0.02, 0.3, 5), 0.12, 0.06, 0.08, 1.1, 0.6); }
  else put(new THREE.IcosahedronGeometry(0.1, 0), 0, 0.03, 0, 0.4, 0.2, [1.25, 0.6, 0.9]);
  return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => { p.deleteAttribute('uv'); return p; }))!;
}

const LOOK: Record<ItemId, { color: number; rough: number; flat?: boolean }> = {
  coco: { color: 0x5b4026, rough: 0.95 }, mangue: { color: 0xd98a2b, rough: 0.55 }, banane: { color: 0xe2c23a, rough: 0.6 },
  baies: { color: 0xa8172b, rough: 0.35 }, bois: { color: 0x6b5237, rough: 0.95 }, silex: { color: 0x34373c, rough: 0.5, flat: true },
};

/** Tout ce qui se ramasse sur l'île. Les objets pris réapparaissent après quelques jours. */
export class Items {
  readonly group = new THREE.Group();
  private byType = new Map<ItemId, { mesh: THREE.InstancedMesh; spots: ItemSpot[] }>();
  private grid = new Map<number, ItemSpot[]>();
  private index = new Map<string, number>();
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler();
  private checkTimer = 0;

  constructor(spots: ItemSpot[], private state: GameState) {
    const key = (x: number, z: number) => Math.floor(x / 8) * 4096 + Math.floor(z / 8);
    for (const type of Object.keys(CONFIG.items) as ItemId[]) {
      const list = spots.filter((s) => s.type === type);
      if (!list.length) continue;
      const look = LOOK[type];
      const mat = new THREE.MeshStandardNodeMaterial({ color: look.color, roughness: look.rough, metalness: 0, flatShading: !!look.flat });
      const mesh = new THREE.InstancedMesh(geometryFor(type), mat, list.length);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      list.forEach((s, i) => this.index.set(s.id, i));
      this.byType.set(type, { mesh, spots: list });
      this.group.add(mesh);
    }
    for (const s of spots) { const k = key(s.x, s.z); (this.grid.get(k) ?? this.grid.set(k, []).get(k)!).push(s); }
    this.refresh();
  }

  setState(state: GameState): void { this.state = state; this.refresh(); }
  private available(s: ItemSpot): boolean { const t = this.state.collected[s.id]; return t === undefined || this.state.time >= t; }

  private place(s: ItemSpot, visible: boolean): void {
    const entry = this.byType.get(s.type)!, sc = visible ? 1 : 0;
    this.e.set(0, s.rot, 0);
    this.m.compose(new THREE.Vector3(s.x, s.y, s.z), this.q.setFromEuler(this.e), new THREE.Vector3(sc, sc, sc));
    entry.mesh.setMatrixAt(this.index.get(s.id)!, this.m);
    entry.mesh.instanceMatrix.needsUpdate = true;
  }

  refresh(): void {
    for (const [id, t] of Object.entries(this.state.collected)) if (this.state.time >= t) delete this.state.collected[id];
    for (const e of this.byType.values()) for (const s of e.spots) this.place(s, this.available(s));
  }

  /** Objet visé le plus proche, dans le champ de vision et à portée de bras. */
  nearest(eye: THREE.Vector3, fwd: THREE.Vector3, reach: number): ItemSpot | null {
    let best: ItemSpot | null = null, score = Infinity;
    const cx = Math.floor(eye.x / 8), cz = Math.floor(eye.z / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const s of this.grid.get((cx + i) * 4096 + cz + j) ?? []) {
        if (!this.available(s)) continue;
        const dx = s.x - eye.x, dy = s.y - eye.y, dz = s.z - eye.z, d = Math.hypot(dx, dy, dz);
        if (d > reach) continue;
        const align = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / Math.max(d, 0.01);
        if (align < 0.55) continue;
        const sc = d * (1.6 - align);
        if (sc < score) { score = sc; best = s; }
      }
    }
    return best;
  }

  collect(s: ItemSpot): void {
    this.state.collected[s.id] = this.state.time + CONFIG.respawnDays[s.type];
    this.place(s, false);
  }

  update(dt: number): void {
    if ((this.checkTimer += dt) > 20) { this.checkTimer = 0; this.refresh(); }
  }
}
