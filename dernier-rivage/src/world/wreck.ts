import * as THREE from 'three/webgpu';
import { CONFIG, type ItemId } from '../core/config';
import { LANDMARKS, type Island } from './island';

/** Où repose chaque pièce de Bolt autour de l'épave (repère de la coque : x en travers, z le long). */
const PART_SPOTS: Record<string, [number, number, number]> = {
  boltChassis: [2.7, 1.2, 0.4], boltRoues: [-2.9, 3.4, 1.9], boltBatterie: [2.5, -3.6, 2.6], boltTete: [-2.7, -1.6, 4.1], boltPanneau: [3.6, -0.6, 5.2],
};
const HEADING = 0.65;

export interface WreckPart { id: ItemId; x: number; y: number; z: number; mesh: THREE.Object3D }

/**
 * L'épave du voilier, couchée sur le flanc au fond du lagon. Le mât dépasse encore de l'eau :
 * c'est le repère visible depuis la plage. Les pièces de Bolt sont éparpillées autour de la coque.
 */
export class Wreck {
  readonly group = new THREE.Group();
  readonly parts: WreckPart[] = [];
  readonly x = LANDMARKS.epave.x; readonly z = LANDMARKS.epave.z;

  constructor(island: Island, makePart: (id: ItemId) => THREE.Object3D) {
    const ground = island.heightAt(this.x, this.z);
    const hullMat = new THREE.MeshStandardNodeMaterial({ color: 0xb7c2b0, roughness: 0.8, side: THREE.DoubleSide });
    const keelMat = new THREE.MeshStandardNodeMaterial({ color: 0x5a2f25, roughness: 0.9 });
    const deckMat = new THREE.MeshStandardNodeMaterial({ color: 0x6b5a45, roughness: 0.9, side: THREE.DoubleSide });
    const alu = new THREE.MeshStandardNodeMaterial({ color: 0x9aa3a8, roughness: 0.45, metalness: 0.7 });
    const boat = new THREE.Group();
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; boat.add(o); return o; };

    // Coque : demi-ellipsoïde effilé, pont, rouf, quille, mât et bôme
    const hull = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    hull.scale(1.5, 1.25, 5.2);
    mesh(hull, hullMat);
    const band = new THREE.SphereGeometry(1.01, 28, 6, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32);
    band.scale(1.5, 1.25, 5.2);
    mesh(band, keelMat);
    const deck = new THREE.CircleGeometry(1, 28);
    deck.rotateX(-Math.PI / 2); deck.scale(1.48, 1, 5.15);
    mesh(deck, deckMat, 0, -0.02, 0);
    mesh(new THREE.BoxGeometry(1.7, 0.55, 3.2), hullMat, 0, 0.27, -0.4);
    mesh(new THREE.BoxGeometry(1.2, 0.06, 0.9), new THREE.MeshStandardNodeMaterial({ color: 0x0c1418, roughness: 0.3 }), 0, 0.56, -0.9); // capot arraché : la cale est ouverte
    mesh(new THREE.BoxGeometry(0.14, 1.5, 2.4), keelMat, 0, -1.9, 0.2);
    mesh(new THREE.CylinderGeometry(0.08, 0.1, 12, 8), alu, 0, 6, 1.2);
    const boom = mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.6, 6), alu, 0, 1.3, -0.6);
    boom.rotation.x = Math.PI / 2 + 0.12;
    const stay = mesh(new THREE.CylinderGeometry(0.008, 0.008, 12.6, 4), alu, 0, 6, 3.1);
    stay.rotation.x = -0.31;
    // Un lambeau de voile encore accroché au mât
    const sail = new THREE.PlaneGeometry(2.4, 4.6, 4, 6);
    const sp = sail.getAttribute('position');
    for (let i = 0; i < sp.count; i++) sp.setZ(i, Math.sin(sp.getY(i) * 2.1) * 0.18 + Math.sin(sp.getX(i) * 3) * 0.12);
    sail.computeVertexNormals();
    const sm = mesh(sail, new THREE.MeshStandardNodeMaterial({ color: 0xd9d4c2, roughness: 0.95, side: THREE.DoubleSide }), 0.02, 9.4, 0.05);
    sm.rotation.y = Math.PI / 2;

    // Couchée sur tribord, à demi enfouie dans le sable
    boat.rotation.set(0, 0, -0.95);
    const holder = new THREE.Group();
    holder.add(boat);
    holder.position.set(this.x, ground + 0.95, this.z);
    holder.rotation.y = HEADING;
    this.group.add(holder);

    // Débris sur le fond : caisses et planches
    const crate = new THREE.MeshStandardNodeMaterial({ color: 0x5d4a33, roughness: 0.95 });
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + 0.5, d = 3 + (i % 4) * 1.6, x = this.x + Math.cos(a) * d, z = this.z + Math.sin(a) * d;
      const c = new THREE.Mesh(i % 3 ? new THREE.BoxGeometry(0.5 + (i % 2) * 0.3, 0.4, 0.5) : new THREE.BoxGeometry(1.8, 0.05, 0.22), crate);
      c.position.set(x, island.heightAt(x, z) + 0.15, z); c.rotation.set(i * 0.3, i * 1.1, i * 0.2); c.castShadow = true; c.receiveShadow = true;
      this.group.add(c);
    }

    const sin = Math.sin(HEADING), cos = Math.cos(HEADING);
    for (const id of CONFIG.bolt.parts as readonly ItemId[]) {
      const [lx, lz, rot] = PART_SPOTS[id];
      const x = this.x + lx * cos + lz * sin, z = this.z - lx * sin + lz * cos, y = island.heightAt(x, z) + 0.04;
      const m = makePart(id);
      m.position.set(x, y, z); m.rotation.set(id === 'boltPanneau' ? 0 : 0.5, rot, id === 'boltChassis' ? Math.PI / 2 - 0.2 : 0.25);
      if (id === 'boltChassis') m.position.y += 0.2;
      this.group.add(m);
      this.parts.push({ id, x, y: y + 0.2, z, mesh: m });
    }
  }

  /** Cache les pièces déjà remontées. */
  update(found: readonly string[]): void { for (const p of this.parts) p.mesh.visible = !found.includes(p.id); }

  /** La pièce visée, à portée de main. */
  partAt(eye: THREE.Vector3, fwd: THREE.Vector3, reach: number, found: readonly string[]): WreckPart | null {
    let best: WreckPart | null = null, bd = reach;
    for (const p of this.parts) {
      if (found.includes(p.id)) continue;
      const dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z, d = Math.hypot(dx, dy, dz);
      if (d > bd || (dx * fwd.x + dy * fwd.y + dz * fwd.z) / Math.max(d, 0.01) < 0.35) continue;
      bd = d; best = p;
    }
    return best;
  }
}
