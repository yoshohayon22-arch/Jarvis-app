// Génération de la piste infinie : obstacles, objets, power-ups et décors, par tronçons.
import * as THREE from 'three';
import * as B from './builders.js';
import { WORLDS, buildScenery } from './worlds.js';

export const LANE_X = [-2.4, 0, 2.4];
const SCENERY_LEN = 40;
const AHEAD = 230;
const BEHIND = 25;

const rnd = (a, b) => a + Math.random() * (b - a);
const ri = (a, b) => Math.floor(rnd(a, b + 1));
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Toutes les pièces d'un même type sont dessinées en un seul appel (InstancedMesh).
const COIN_CAP = 600;
const _mat4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _sc = new THREE.Vector3();
class CoinRenderer {
  constructor(parent, kinds) {
    this.parent = parent;
    this.kinds = {};
    for (const k of new Set(kinds)) {
      const g = B.bake(B.buildCollectible(k));
      const parts = g.children.filter((m) => m.isMesh).map((m) => {
        const im = new THREE.InstancedMesh(m.geometry, m.material, COIN_CAP);
        im.count = 0; im.frustumCulled = false; parent.add(im);
        return im;
      });
      this.kinds[k] = { parts, items: [] };
    }
  }
  add(p) { this.kinds[p.ck].items.push(p); }
  remove(p) { const a = this.kinds[p.ck].items, i = a.indexOf(p); if (i >= 0) a.splice(i, 1); }
  update() {
    for (const k in this.kinds) {
      const { parts, items } = this.kinds[k];
      const n = Math.min(items.length, COIN_CAP);
      for (let i = 0; i < n; i++) {
        const p = items[i];
        _q.setFromEuler(_e.set(0, p.rot, 0));
        _mat4.compose(_v.set(p.x, p.y, -p.s), _q, _sc.setScalar(p.scale));
        for (const im of parts) im.setMatrixAt(i, _mat4);
      }
      for (const im of parts) { im.count = n; im.instanceMatrix.needsUpdate = true; }
    }
  }
  dispose() { for (const k in this.kinds) for (const im of this.kinds[k].parts) { this.parent.remove(im); im.geometry.dispose(); im.dispose(); } }
}

export class Track {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.far = new THREE.Group(); // montagnes, jet d'eau : suivent le joueur
    scene.add(this.far);
  }

  reset(worldId) {
    this.world = worldId;
    this.W = WORLDS[worldId];
    for (const c of this.root.children) B.disposeBaked(c);
    if (this.coinR) this.coinR.dispose();
    this.root.clear();
    this.far.clear();
    this.obstacles = [];
    this.pickups = [];
    this.chunks = [];
    this.anim = [];
    this.zones = [];
    this.patternS = 45;
    this.sceneryS = -40;
    this.nextPower = rnd(350, 550);
    this.nextBonus = 1600;
    this.lakeLeft = 0; this.cityLeft = 2;
    this.lastPattern = '';
    this.coinR = new CoinRenderer(this.root, WORLDS[worldId].collect);
    this.far.add(B.bake(B.buildMountains(worldId)));
    if (worldId === 'geneve') {
      const jet = B.buildJetDEau(); jet.position.set(150, 0, -320); this.far.add(jet);
    }
    if (worldId === 'jungle') {
      for (const s of [-1, 1]) { const t = B.buildTemple(); t.scale.setScalar(2.2); t.position.set(s * 110, 0, -260); this.far.add(t); }
    }
  }

  // ---------- ajout d'éléments ----------
  addObstacle(o) {
    o.x = LANE_X[o.lane];
    o.prevS0 = o.s0;
    if (o.roll) o.roll.userData.dyn = true;
    B.bake(o.mesh);
    o.mesh.position.set(o.x, o.meshY || 0, -(o.s0 + o.s1) / 2);
    this.root.add(o.mesh);
    this.obstacles.push(o);
    return o;
  }

  hurdle(lane, s) { return this.addObstacle({ type: 'hurdle', lane, s0: s - 0.25, s1: s + 0.25, w: 2.0, bottom: 0, top: 1.05, mesh: B.buildHurdle(this.world) }); }
  overhead(lane, s) { return this.addObstacle({ type: 'overhead', lane, s0: s - 0.25, s1: s + 0.25, w: 2.3, bottom: 1.2, top: 2.3, mesh: B.buildOverhead(this.world) }); }
  small(lane, s) {
    const d = this.world === 'jungle' ? 0.9 : this.world === 'retro' ? 1.5 : 0.6;
    const o = this.addObstacle({ type: 'small', lane, s0: s - d / 2, s1: s + d / 2, w: 1.7, bottom: 0, top: this.world === 'retro' ? 1.2 : 1.1, mesh: B.buildSmall(this.world) });
    if (this.world === 'jungle') o.monkey = true;
    return o;
  }
  block(lane, s, len) {
    const top = this.world === 'retro' ? 2.7 : 2.5;
    const mesh = this.world === 'geneve' ? B.buildTram(len) : this.world === 'retro' ? B.buildTruck(len) : B.buildStoneBlock(len, top);
    return this.addObstacle({ type: 'block', lane, s0: s, s1: s + len, w: 2.1, bottom: 0, top, heavy: true, topable: true, mesh });
  }
  ramp(lane, s, len, h) {
    return this.addObstacle({ type: 'ramp', lane, s0: s, s1: s + len, w: 2.1, bottom: 0, top: h, ramp: true, mesh: B.buildRamp(len, h, this.W.rampColor) });
  }
  oncoming(lane, s) {
    if (this.world === 'jungle') {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(B.G.sph(0.85, 14, 10), B.L('#8d8a7a')); ball.position.y = 0.85; ball.castShadow = true; g.add(ball);
      const moss = new THREE.Mesh(B.G.sph(0.4, 8, 6), B.L('#4f8a3a')); moss.position.set(0.4, 1.4, 0); ball.add(moss);
      return this.addObstacle({ type: 'boulder', lane, s0: s - 0.85, s1: s + 0.85, w: 1.7, bottom: 0, top: 1.6, heavy: true, moving: 11, mesh: g, roll: ball });
    }
    const retro = this.world === 'retro';
    const len = retro ? 4.2 : 3.6;
    return this.addObstacle({ type: 'car', lane, s0: s, s1: s + len, w: 1.9, bottom: 0, top: retro ? 1.5 : 1.65, heavy: true, topable: true, moving: retro ? 8 : 10, mesh: B.buildCar(retro) });
  }
  rail(lane, s, len) { return this.addObstacle({ type: 'rail', lane, s0: s, s1: s + len, w: 0.5, bottom: 0, top: 0.98, rail: true, mesh: B.buildRail(len, this.world) }); }
  hole(lane, s, len) { return this.addObstacle({ type: 'hole', lane, s0: s, s1: s + len, w: 2.2, bottom: -5, top: 0, hole: true, mesh: B.buildHole(len, this.world) }); }
  dropper(lane, s) {
    const o = this.addObstacle({ type: 'dropper', lane, s0: s - 0.7, s1: s + 0.7, w: 1.9, bottom: 7, top: 8.2, drop: 'wait', vy: 0, mesh: B.buildDropper(this.world) });
    o.mesh.position.y = 7;
    const sh = new THREE.Mesh(B.G.circle(1.0, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.25, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.set(o.x, 0.03, -s); this.root.add(sh); o.shadow = sh;
    return o;
  }

  coin(lane, s, y = 0.75) {
    const c = this.W.collect;
    let kind = c[ri(0, c.length - 1)];
    const value = kind === 'idol' ? 5 : 1;
    const p = { kind: 'coin', ck: kind, value, lane, x: LANE_X[lane], s, y, rot: s * 0.3, scale: 1 };
    this.coinR.add(p); this.pickups.push(p);
    return p;
  }
  coinLine(lane, s, n, y = 0.75, step = 2.4) { for (let i = 0; i < n; i++) this.coin(lane, s + i * step, y); }
  coinArc(lane, sCenter, n = 7, h = 2.0, step = 1.6, base = 0.75) {
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      this.coin(lane, sCenter + (i - (n - 1) / 2) * step, base + Math.sin(u * Math.PI) * h);
    }
  }
  power(lane, s, kind) {
    const mesh = B.buildPowerUp(kind);
    const p = { kind: 'power', power: kind, lane, x: LANE_X[lane], s, y: 1.1, mesh };
    mesh.position.set(p.x, p.y, -s);
    this.root.add(mesh); this.pickups.push(p);
  }

  // Pièces en l'air pendant le Vol.
  skyCoins(s0, s1, y) {
    let lane = ri(0, 2);
    for (let s = s0; s < s1; s += 2.6) {
      if (Math.random() < 0.08) lane = Math.max(0, Math.min(2, lane + (Math.random() < 0.5 ? -1 : 1)));
      this.coin(lane, s, y);
    }
  }

  // ---------- motifs d'obstacles ----------
  generatePattern(speed) {
    const s = this.patternS;
    const d = Math.min(1, s / 6000);

    // zone bonus : que des objets, pas d'obstacles
    if (s >= this.nextBonus) {
      const len = 160;
      for (let l = 0; l < 3; l++) for (let k = 0; k < len; k += 2.2) this.coin(l, s + k, 0.75 + (l === 1 ? Math.sin(k / 8) * 0.8 + 0.8 : 0));
      this.zones.push({ s0: s - 10, s1: s + len + 5 });
      this.nextBonus += 2200;
      this.patternS = s + len + 30;
      return;
    }

    const list = [
      ['hurdleRow', 1.2], ['overRow', 1.0], ['blocks', 1.4], ['holes', 0.9 * Math.min(1, 0.3 + d * 2)],
      ['zigzag', 1.0], ['mixed', 0.6 + d], ['oncoming', 0.4 + d], ['rail', 0.8], ['dropper', 0.3 + d * 0.8],
      ['train', 0.2 + d * 1.2],
    ].filter(([n]) => n !== this.lastPattern && (s > 160 || ['hurdleRow', 'overRow', 'zigzag', 'mixed'].includes(n)));
    let total = list.reduce((a, [, w]) => a + w, 0), r = Math.random() * total, name = list[0][0];
    for (const [n, w] of list) { r -= w; if (r <= 0) { name = n; break; } }
    this.lastPattern = name;
    const len = this['p_' + name](s, d);

    // power-up de temps en temps, dans le trou entre deux motifs
    const gap = Math.max(16, Math.min(38, 14 + speed * 0.75 - d * 4));
    if (s > this.nextPower) {
      const kinds = ['superjump', 'fly', 'x2'];
      this.power(ri(0, 2), s + len + gap * 0.5, kinds[ri(0, 2)]);
      this.nextPower = s + rnd(600, 950);
    } else if (Math.random() < 0.5) {
      this.coinLine(ri(0, 2), s + len + 3, Math.max(2, Math.floor((gap - 6) / 2.4)));
    }
    this.patternS = s + len + gap;
  }

  p_hurdleRow(s) {
    const special = ri(0, 2);
    for (let l = 0; l < 3; l++) {
      if (l === special && Math.random() < 0.4) this.small(l, s); else this.hurdle(l, s);
    }
    this.coinArc(ri(0, 2), s, 7, 1.4);
    return 2;
  }
  p_overRow(s) {
    const alt = Math.random() < 0.4 ? ri(0, 2) : -1;
    for (let l = 0; l < 3; l++) l === alt ? this.hurdle(l, s) : this.overhead(l, s);
    const l = alt === 0 ? 2 : 0; this.coinLine(l, s - 5, 5, 0.55);
    return 2;
  }
  p_mixed(s) {
    const kinds = shuffle(['hurdle', 'overhead', Math.random() < 0.5 ? 'small' : 'hurdle']);
    kinds.forEach((k, l) => this[k](l, s));
    return 2;
  }
  p_blocks(s, d) {
    const len = ri(9, 15);
    const lanes = shuffle([0, 1, 2]);
    const nb = Math.random() < 0.35 + d * 0.4 ? 2 : 1;
    const rampLane = lanes[0];
    const top = this.world === 'retro' ? 2.7 : 2.5;
    this.ramp(rampLane, s, 6, top);
    this.block(rampLane, s + 6, len);
    this.coinLine(rampLane, s + 7, Math.floor(len / 2.4), top + 0.75);
    if (nb === 2) {
      this.block(lanes[1], s + 6 + ri(-1, 2), len);
      this.coinLine(lanes[2], s, 6);
    } else {
      this.coinLine(lanes[1], s + 2, 5);
      if (Math.random() < 0.5) this.hurdle(lanes[2], s + 6 + len / 2);
    }
    return 6 + len + 2;
  }
  p_train(s) {
    // trois couloirs bloqués : il faut prendre la rampe ou faire un double saut
    const len = ri(12, 18), rampLane = ri(0, 2);
    const top = this.world === 'retro' ? 2.7 : 2.5;
    this.ramp(rampLane, s, 6, top);
    for (let l = 0; l < 3; l++) this.block(l, s + 6, len);
    this.coinLine(rampLane, s - 4, 4);
    this.coinLine(rampLane, s + 7, Math.floor(len / 2.4), top + 0.75);
    return 6 + len + 3;
  }
  p_holes(s, d) {
    const len = rnd(3.5, 4.5 + d * 1.5);
    if (Math.random() < 0.35) {
      for (let l = 0; l < 3; l++) this.hole(l, s, len);
      this.coinArc(ri(0, 2), s + len / 2, 7, 1.6, 1.4);
    } else {
      const free = ri(0, 2);
      for (let l = 0; l < 3; l++) if (l !== free) this.hole(l, s, len);
      this.coinLine(free, s - 3, 4);
      if (d > 0.3 && Math.random() < 0.5) this.hurdle(free, s + len / 2);
    }
    return len + 2;
  }
  p_zigzag(s) {
    let lane = ri(0, 2);
    const n = ri(3, 5);
    for (let i = 0; i < n; i++) {
      this.small(lane, s + i * 10);
      const next = lane === 0 ? 1 : lane === 2 ? 1 : (Math.random() < 0.5 ? 0 : 2);
      this.coinLine(next, s + i * 10 - 3, 3, 0.75, 2);
      lane = next === 1 ? (Math.random() < 0.5 ? 0 : 2) : next;
    }
    return n * 10;
  }
  p_oncoming(s, d) {
    const lanes = shuffle([0, 1, 2]);
    const reserve = 42;
    this.oncoming(lanes[0], s + reserve);
    this.coinLine(lanes[1], s + 4, 8);
    if (d > 0.35 && Math.random() < 0.5) this.oncoming(lanes[2], s + reserve + 18);
    return reserve + 24;
  }
  p_rail(s) {
    const len = ri(12, 20), lane = ri(0, 2);
    this.rail(lane, s, len);
    this.coinLine(lane, s + 1, Math.floor(len / 2.2), 1.9, 2.2);
    for (let l = 0; l < 3; l++) if (l !== lane && Math.random() < 0.6) this.small(l, s + rnd(2, len - 2));
    return len + 2;
  }
  p_dropper(s) {
    const lanes = shuffle([0, 1, 2]);
    this.dropper(lanes[0], s);
    this.dropper(lanes[1], s + 14);
    this.coinLine(lanes[2], s - 4, 8);
    return 16;
  }

  // ---------- mise à jour ----------
  update(playerS, speed, dt, onDrop) {
    // décors
    while (this.sceneryS < playerS + AHEAD + 20) {
      let lake = false, flowerClock = false;
      if (this.world === 'geneve') {
        if (this.lakeLeft > 0) { lake = true; this.lakeLeft--; flowerClock = Math.random() < 0.12; }
        else if (this.cityLeft > 0) this.cityLeft--;
        else if (Math.random() < 0.5) { this.lakeLeft = ri(3, 6); } else this.cityLeft = ri(1, 3);
      }
      const { group, anim } = buildScenery(this.world, this.sceneryS, this.sceneryS + SCENERY_LEN, { lake, flowerClock });
      group.userData.s1 = this.sceneryS + SCENERY_LEN;
      this.root.add(group);
      this.chunks.push(group);
      for (const a of anim) { a.s1 = group.userData.s1; this.anim.push(a); }
      this.sceneryS += SCENERY_LEN;
    }
    while (this.patternS < playerS + AHEAD) this.generatePattern(speed);

    // nettoyage derrière le joueur
    const cut = playerS - BEHIND;
    this.chunks = this.chunks.filter((c) => { if (c.userData.s1 < cut - 20) { this.root.remove(c); B.disposeBaked(c); return false; } return true; });
    this.anim = this.anim.filter((a) => a.s1 >= cut - 20);
    this.obstacles = this.obstacles.filter((o) => {
      if (o.s1 < cut) { this.root.remove(o.mesh); B.disposeBaked(o.mesh); if (o.shadow) { this.root.remove(o.shadow); o.shadow.material.dispose(); } return false; }
      return true;
    });
    this.pickups = this.pickups.filter((p) => {
      if (p.s < cut || p.gone) { if (p.mesh) this.root.remove(p.mesh); else this.coinR.remove(p); return false; }
      return true;
    });
    this.zones = this.zones.filter((z) => z.s1 > cut);

    // obstacles mobiles et objets qui tombent
    for (const o of this.obstacles) {
      o.prevS0 = o.s0;
      if (o.moving && o.s0 - playerS < 95 && !o.knocked) {
        const dv = o.moving * dt;
        o.s0 -= dv; o.s1 -= dv;
        o.mesh.position.z = -(o.s0 + o.s1) / 2;
        if (o.roll) o.roll.rotation.x -= dv / 0.85;
      }
      if (o.drop === 'wait' && o.s0 - playerS < speed * 1.15 + 6) { o.drop = 'fall'; onDrop && onDrop(o); }
      if (o.drop === 'fall') {
        o.vy -= 30 * dt; o.bottom += o.vy * dt;
        if (o.bottom <= 0) { o.bottom = 0; o.drop = 'down'; o.landed = true; }
        o.top = o.bottom + 1.2;
        o.mesh.position.y = o.bottom;
        if (o.shadow) o.shadow.material.opacity = 0.25 + (1 - o.bottom / 7) * 0.4;
      }
      if (o.knocked) {
        o.kv.y -= 25 * dt;
        o.mesh.position.x += o.kv.x * dt; o.mesh.position.y += o.kv.y * dt; o.mesh.position.z += o.kv.z * dt;
        o.mesh.rotation.x += dt * 8; o.mesh.rotation.z += dt * 5;
      }
    }
  }

  inZone(s) { return this.zones.some((z) => s >= z.s0 && s <= z.s1); }
}
