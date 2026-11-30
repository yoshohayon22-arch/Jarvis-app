import * as THREE from 'three';
import { pbr } from '../core/textures';
import type { Terrain } from './terrain';
import { VILLAGE_SITES } from './terrain';
import type { Physics, Collider } from '../world/physics';
import { rng } from './noise';

// Les villages établis : chaque peuple a son style.
// Racines : huttes rondes de bois tressé et toits de feuilles, jardins lumineux, jeune arbre-lumière.
// Hauteurs : maisons de pierre, toits de planches, tour de guet, séchoirs à peaux.
// Eaux : maisons sur pilotis, toits en écailles, ponton et filets.
// Nomades : tentes, chariots et bannières autour d'un feu.

type Mat = THREE.Material;
const GLOW = { racines: 0x46ffc8, hauteurs: 0xff8a3a, eaux: 0x4fc8ff, nomades: 0xffc85a };

export class Villages {
  group = new THREE.Group();
  private colliders: Collider[] = [];
  private flames: THREE.Mesh[] = [];
  private lights: THREE.PointLight[] = [];
  private shown = false;
  constructor(private t: Terrain, private ph: Physics, res: '1k' | '2k') {
    const m = (id: string, rep: number, color = 0xffffff, side: THREE.Side = THREE.FrontSide) => {
      const s = pbr(id, res, rep);
      return new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.arm, aoMap: s.arm, color, roughness: 1, side });
    };
    const M = {
      bark: m('bark_willow_02', 2), leaves: m('forest_leaves_02', 2, 0xb8c89a), stone: m('cliff_side', 1, 0xc8c0b4), moss: m('mossy_rock', 1),
      plank: m('pine_bark', 1.5, 0xa08870), hide: m('brown_leather', 1, 0xffffff, THREE.DoubleSide), hessian: m('hessian_230', 2),
      scales: m('shell_floor_01', 2, 0xd8e2ea), linen: m('rough_linen', 2, 0xcfc2a4, THREE.DoubleSide), tent: m('fabric_leather_02', 2, 0xd8b890, THREE.DoubleSide),
      wood: new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.85 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x0b0a09, roughness: 1 }),
      darkIn: new THREE.MeshStandardMaterial({ color: 0x0b0a09, roughness: 1, side: THREE.BackSide }),
    };
    this.racines(M); this.hauteurs(M); this.eaux(M); this.nomades(M);
    this.group.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.castShadow = true; me.receiveShadow = true; } });
    this.setVisible(false);
  }

  // ---------- outils ----------
  private ground(x: number, z: number) { return this.t.heightAt(x, z); }
  private put(o: THREE.Object3D, x: number, z: number, ry = 0, sink = 0.15) {
    o.position.set(x, this.ground(x, z) - sink, z); o.rotation.y = ry; this.group.add(o); return o;
  }
  private block(x: number, z: number, w: number, d: number, h: number) {
    const y = this.ground(x, z);
    this.colliders.push(this.ph.add([x - w / 2, y - 1, z - d / 2], [x + w / 2, y + h, z + d / 2]));
  }
  private lantern(x: number, z: number, color: number, light: boolean) {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.7, 6), new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.9 }));
    post.position.y = 0.85; g.add(post);
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(color), emissiveIntensity: 2.4 }));
    orb.position.y = 1.78; g.add(orb);
    if (light) { const l = new THREE.PointLight(color, 0, 14, 1.6); l.position.y = 1.9; g.add(l); this.lights.push(l); }
    this.put(g, x, z, 0, 0.05);
  }
  private fire(x: number, z: number) {
    const g = new THREE.Group();
    const R = rng(Math.round(x * 13 + z));
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 + R() * 0.06, 0), new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: 1 })); s.position.set(Math.cos(a) * 0.6, 0.08, Math.sin(a) * 0.6); g.add(s); }
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 8, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.9, 0.25), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
    f.position.y = 0.4; g.add(f); this.flames.push(f);
    const l = new THREE.PointLight(0xff8a40, 0, 12, 1.8); l.position.y = 0.8; g.add(l); this.lights.push(l);
    this.put(g, x, z, 0, 0.05);
  }

  // ---------- Racines : clairière de la forêt ----------
  private racines(M: Record<string, Mat>) {
    const S = VILLAGE_SITES.racines, R = rng(11);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3, r = 8 + R() * 2.5;
      const x = S.x + Math.cos(a) * r, z = S.z + Math.sin(a) * r, k = 0.85 + R() * 0.35;
      const g = new THREE.Group();
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.35, 2.1, 22, 1, true, 0.5, Math.PI * 2 - 1.0), M.bark); wall.position.y = 1.05; g.add(wall);
      const inside = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.25, 2.1, 22, 1, true), M.darkIn); inside.position.y = 1.05; g.add(inside);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.0, 2.6, 22, 3), M.leaves); roof.position.y = 3.25; g.add(roof);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.09, 6, 30), M.wood); ring.rotation.x = Math.PI / 2; ring.position.y = 2.1; g.add(ring);
      g.scale.setScalar(k);
      this.put(g, x, z, -a + Math.PI / 2);
      this.block(x, z, 4 * k, 4 * k, 3);
    }
    // jardins lumineux
    for (let row = 0; row < 4; row++) for (let i = 0; i < 9; i++) {
      const x = S.x - 4 + i * 0.9, z = S.z + 3 + row * 1.1;
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4 + R() * 0.3, 5), new THREE.MeshStandardMaterial({ color: 0x2c5a2a, emissive: new THREE.Color(GLOW.racines), emissiveIntensity: 0.25 + R() * 0.4 }));
      p.position.y = 0.2; const g = new THREE.Group(); g.add(p); this.put(g, x, z, 0, 0.02);
    }
    // jeune arbre-lumière au centre
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 3.2, 8), M.bark); trunk.position.y = 1.6; tree.add(trunk);
    for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + R() * 0.35, 1), new THREE.MeshStandardMaterial({ color: 0x1d4a3a, emissive: new THREE.Color(GLOW.racines), emissiveIntensity: 0.55, roughness: 0.6 })); b.position.set((R() - 0.5) * 1.6, 3.1 + R() * 1.1, (R() - 0.5) * 1.6); tree.add(b); }
    this.put(tree, S.x - 1.5, S.z - 2.5);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; this.lantern(S.x + Math.cos(a) * 5, S.z + Math.sin(a) * 5, GLOW.racines, i % 2 === 0); }
  }

  // ---------- Hauteurs : pied des falaises ----------
  private hauteurs(M: Record<string, Mat>) {
    const S = VILLAGE_SITES.hauteurs, R = rng(23);
    const spots: [number, number, number][] = [[-8, -6, 0.2], [-9, 4, -0.3], [-2, 10, 1.2], [6, 8, 0.9], [9, -3, 1.6], [2, -10, -0.8]];
    for (const [dx, dz, ry] of spots) {
      const x = S.x + dx, z = S.z + dz, w = 3.2 + R() * 0.8, d = 3 + R() * 0.6, h = 2.1 + R() * 0.4;
      const g = new THREE.Group();
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.stone); wall.position.y = h / 2; g.add(wall);
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.6), M.dark); door.position.set(0, 0.8, d / 2 + 0.01); g.add(door);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, (w + 0.9) * 0.62, 1.4, 4, 1), M.plank); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, (d + 0.8) / (w + 0.9)); roof.position.y = h + 0.7; g.add(roof);
      this.put(g, x, z, ry, 0.25);
      this.block(x, z, Math.max(w, d) * 0.9, Math.max(w, d) * 0.9, h + 1);
    }
    // tour de guet
    const tw = new THREE.Group();
    for (const [lx, lz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 6, 6), M.wood); leg.position.set(lx, 3, lz); leg.rotation.z = -lx * 0.06; leg.rotation.x = lz * 0.06; tw.add(leg); }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 2.6), M.plank); deck.position.y = 6; tw.add(deck);
    const top = new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.4, 4), M.plank); top.position.y = 7.9; top.rotation.y = Math.PI / 4; tw.add(top);
    for (const [px, pz] of [[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 5), M.wood); p.position.set(px, 6.75, pz); tw.add(p); }
    this.put(tw, S.x + 12, S.z + 1);
    this.block(S.x + 12, S.z + 1, 2.4, 2.4, 6);
    // séchoirs à peaux
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2, 5), M.wood); p.position.set(s * 0.9, 1, 0); g.add(p); }
      const hide = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2, 4, 4), M.hide); hide.position.y = 1.3; g.add(hide);
      this.put(g, S.x - 3 + i * 2.4, S.z - 3, 0.3, 0.05);
    }
    this.fire(S.x, S.z + 1);
    for (let i = 0; i < 3; i++) this.lantern(S.x - 6 + i * 6, S.z + 5, GLOW.hauteurs, i === 1);
  }

  // ---------- Eaux : au bord de la rivière ----------
  private eaux(M: Record<string, Mat>) {
    const S = VILLAGE_SITES.eaux, R = rng(37);
    const spots: [number, number][] = [[-6, -7], [-9, 2], [-5, 10], [4, 9], [5, -6]];
    for (const [dx, dz] of spots) {
      const x = S.x + dx, z = S.z + dz;
      const g = new THREE.Group();
      const H = 1.3;
      for (const [px, pz] of [[-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7], [0, -1.7], [0, 1.7]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, H + 1.2, 6), M.wood); p.position.set(px, (H + 1.2) / 2 - 1.2, pz); g.add(p); }
      const floor = new THREE.Mesh(new THREE.BoxGeometry(4, 0.18, 4), M.plank); floor.position.y = H; g.add(floor);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 3.2), M.hessian); wall.position.y = H + 0.99; g.add(wall);
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.4), M.dark); door.position.set(0, H + 0.8, 1.61); g.add(door);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 4.2, 18, 1, false, 0, Math.PI), M.scales); roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2; roof.scale.set(1, 1, 0.55); roof.position.y = H + 1.85; g.add(roof);
      this.put(g, x, z, Math.atan2(S.x - x, S.z - z) + (R() - 0.5) * 0.4, 0);
      this.block(x, z, 3.6, 3.6, H + 3);
    }
    // ponton vers l'eau
    const pier = new THREE.Group();
    const L = 12;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.15, L), M.plank); deck.position.set(0, 0.9, -L / 2); pier.add(deck);
    for (let i = 0; i < 6; i++) for (const s of [-0.7, 0.7]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 3, 5), M.wood); p.position.set(s, -0.5, -i * 2.2); pier.add(p); }
    this.put(pier, S.x - 6, S.z + 4, -Math.PI / 2 + 0.25, 0);
    // filets qui sèchent, barques
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.9, 5), M.wood); p.position.set(s * 1.1, 0.95, 0); g.add(p); }
      const net = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4, 6, 4), M.linen); net.position.y = 1.15; (net.material as THREE.MeshStandardMaterial).transparent = true; (net.material as THREE.MeshStandardMaterial).opacity = 0.8; g.add(net);
      this.put(g, S.x + 1 + i * 2.8, S.z - 1, 0.6, 0.05);
    }
    for (let i = 0; i < 2; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.plank); b.scale.set(0.55, 0.35, 2.1);
      const g = new THREE.Group(); b.position.y = 0.35; g.add(b); this.put(g, S.x - 3 + i * 1.6, S.z + 6, 0.4 + i * 0.3, 0.05);
    }
    for (let i = 0; i < 4; i++) this.lantern(S.x - 4 + (i % 2) * 8, S.z - 3 + Math.floor(i / 2) * 9, GLOW.eaux, i % 3 === 0);
  }

  // ---------- Nomades : campement de caravane ----------
  private nomades(M: Record<string, Mat>) {
    const S = VILLAGE_SITES.nomades, R = rng(53);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.6, r = 6.5 + R() * 1.5;
      const x = S.x + Math.cos(a) * r, z = S.z + Math.sin(a) * r;
      const g = new THREE.Group();
      const tent = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.0, 7, 1, true), i % 2 ? M.tent : M.linen); tent.position.y = 1.5; g.add(tent);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.8, 5), M.wood); pole.position.y = 1.9; g.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), new THREE.MeshStandardMaterial({ color: [0xb0402a, 0x2a6ab0, 0xd8a030][i % 3], side: THREE.DoubleSide, roughness: 0.8 })); flag.position.set(0.3, 3.55, 0); g.add(flag);
      this.put(g, x, z, R() * 6, 0.05);
      this.block(x, z, 2.8, 2.8, 3);
    }
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 2.6), M.plank); box.position.y = 1.0; g.add(box);
      const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.6, 14, 1, true, -Math.PI / 2, Math.PI), M.linen); cover.rotation.x = Math.PI / 2; cover.position.y = 1.5; g.add(cover);
      for (const [wx, wz] of [[-0.85, -0.8], [0.85, -0.8], [-0.85, 0.8], [0.85, 0.8]]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 6, 16), M.wood); w.rotation.y = Math.PI / 2; w.position.set(wx, 0.45, wz); g.add(w); }
      const x = S.x + 10 + i * 3, z = S.z - 2 + i * 2.5;
      this.put(g, x, z, 0.4 + i * 0.2, 0.05);
      this.block(x, z, 2, 2.8, 2);
    }
    this.fire(S.x, S.z);
    this.lantern(S.x + 3, S.z - 3, GLOW.nomades, true);
  }

  setVisible(v: boolean) {
    this.shown = v; this.group.visible = v;
    for (const c of this.colliders) c.enabled = v;
  }
  update(t: number, night: number) {
    if (!this.shown) return;
    for (const f of this.flames) { f.scale.set(1 + Math.sin(t * 11 + f.id) * 0.08, 1 + Math.sin(t * 7.3 + f.id) * 0.15, 1); }
    for (const l of this.lights) l.intensity = 0.6 + night * 9;
  }
}
