// Tous les modèles 3D du prototype, construits en code à partir de formes simples.
// Ils seront remplacés plus tard par de vrais modèles cartoon (Meshy).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- caches (évite de recréer géométries et matériaux à chaque objet) ----------
const geoCache = new Map();
function cached(key, make) { let g = geoCache.get(key); if (!g) { g = make(); geoCache.set(key, g); } return g; }
export const G = {
  box: (w, h, d) => cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
  sph: (r, ws = 16, hs = 12) => cached(`s${r},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs)),
  cyl: (rt, rb, h, s = 16) => cached(`c${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)),
  cone: (r, h, s = 12) => cached(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s)),
  cap: (r, l) => cached(`p${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 6, 12)),
  tor: (r, t, rs = 8, ts = 20, arc = Math.PI * 2) => cached(`t${r},${t},${rs},${ts},${arc}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc)),
  plane: (w, h) => cached(`pl${w},${h}`, () => new THREE.PlaneGeometry(w, h)),
  circle: (r, s = 24) => cached(`ci${r},${s}`, () => new THREE.CircleGeometry(r, s)),
};

const matCache = new Map();
// Matière brillante (personnages, véhicules, objets).
export function M(color, opts = {}) {
  const key = 'S' + color + JSON.stringify(opts);
  let m = matCache.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.05, ...opts }); matCache.set(key, m); }
  return m;
}
// Matière mate et économique (décors).
export function L(color, opts = {}) {
  const key = 'L' + color + JSON.stringify(opts);
  let m = matCache.get(key);
  if (!m) { m = new THREE.MeshLambertMaterial({ color, ...opts }); matCache.set(key, m); }
  return m;
}
const texMatCache = new Map();
function TM(key, makeTex, opts = {}) {
  let m = texMatCache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ map: makeTex(), ...opts });
    if (opts.emissive) m.emissiveMap = m.map; // les néons brillent avec leurs propres couleurs
    texMatCache.set(key, m);
  }
  return m;
}

function mesh(geo, mat, x = 0, y = 0, z = 0, parent = null, shadow = false) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (shadow) m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}

// Fusionne les maillages immobiles d'un groupe, matière par matière, pour réduire
// fortement le nombre d'appels de dessin (indispensable sur iPhone).
// Les objets marqués userData.dyn (qui bougent seuls) sont laissés tels quels.
const _inv = new THREE.Matrix4(), _m = new THREE.Matrix4();
export function bake(group) {
  group.updateMatrixWorld(true);
  _inv.copy(group.matrixWorld).invert();
  const buckets = new Map(), used = [];
  const walk = (obj) => {
    for (const c of obj.children) {
      if (c.userData.dyn) continue;
      if (c.isMesh && !Array.isArray(c.material)) {
        let b = buckets.get(c.material);
        if (!b) { b = { geos: [], cast: false, recv: false }; buckets.set(c.material, b); }
        const g = c.geometry.clone();
        g.applyMatrix4(_m.multiplyMatrices(_inv, c.matrixWorld));
        b.geos.push(g); b.cast ||= c.castShadow; b.recv ||= c.receiveShadow;
        used.push(c);
      }
      walk(c);
    }
  };
  walk(group);
  for (const c of used) c.parent.remove(c);
  for (const [mat, b] of buckets) {
    let geos = b.geos;
    if (geos.length === 1) { const m = new THREE.Mesh(geos[0], mat); m.userData.merged = true; m.castShadow = b.cast; m.receiveShadow = b.recv; group.add(m); continue; }
    if (geos.some((g) => !g.index)) geos = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat);
    m.userData.merged = true; m.castShadow = b.cast; m.receiveShadow = b.recv;
    group.add(m);
  }
  return group;
}
export function disposeBaked(group) {
  group.traverse((o) => { if (o.userData.merged) o.geometry.dispose(); });
}

// ---------- textures dessinées sur canvas ----------
function canvasTex(w, h, draw, repeat = null) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

function facadeTex(base, win, trim, cols, rows, shop) {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    // léger crépi
    for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    const top = 30, bottom = shop ? 110 : 30;
    const cw = w / cols, rh = (h - top - bottom) / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = c * cw + cw * 0.22, y = top + r * rh + rh * 0.18, ww = cw * 0.56, hh = rh * 0.62;
      g.fillStyle = trim; g.fillRect(x - 4, y - 4, ww + 8, hh + 10);
      g.fillStyle = Math.random() < 0.25 ? '#ffe9a8' : win; g.fillRect(x, y, ww, hh);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x + 3, y + 3, ww * 0.3, hh * 0.5);
      g.fillStyle = trim; g.fillRect(x + ww / 2 - 2, y, 4, hh);
    }
    if (shop) {
      g.fillStyle = trim; g.fillRect(0, h - bottom, w, 8);
      g.fillStyle = '#2b3240'; g.fillRect(w * 0.08, h - bottom + 22, w * 0.5, bottom - 22);
      g.fillStyle = '#8fd3ff'; g.fillRect(w * 0.1, h - bottom + 26, w * 0.46, bottom - 40);
      g.fillStyle = '#5b3a29'; g.fillRect(w * 0.68, h - bottom + 22, w * 0.22, bottom - 22);
    }
  });
}

function stripes(c1, c2, n = 6) {
  return canvasTex(128, 32, (g, w, h) => {
    g.fillStyle = c1; g.fillRect(0, 0, w, h);
    g.fillStyle = c2;
    for (let i = -2; i < n + 2; i++) { g.beginPath(); g.moveTo(i * w / n, h); g.lineTo(i * w / n + h, 0); g.lineTo(i * w / n + h + w / n / 2, 0); g.lineTo(i * w / n + w / n / 2, h); g.fill(); }
  });
}

export function roadMaterial(kind) {
  return TM('road' + kind, () => canvasTex(256, 256, (g, w, h) => {
    if (kind === 'jungle') {
      g.fillStyle = '#b98a55'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 400; i++) { g.fillStyle = Math.random() < 0.5 ? '#a37643' : '#c99d65'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(0,0,0,0.1)'; g.fillRect(w / 3 - 3, 0, 6, h); g.fillRect(2 * w / 3 - 3, 0, 6, h);
      return;
    }
    g.fillStyle = kind === 'retro' ? '#3a3a44' : '#5b6070'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    if (kind === 'geneve') {
      // rails de tram dans chaque couloir
      g.fillStyle = '#9aa0ad';
      for (let l = 0; l < 3; l++) { const cx = (l + 0.5) * w / 3; g.fillRect(cx - 22, 0, 5, h); g.fillRect(cx + 17, 0, 5, h); }
      g.fillStyle = '#e8e8e8';
      for (let y = 0; y < h; y += 64) { g.fillRect(w / 3 - 2, y, 4, 32); g.fillRect(2 * w / 3 - 2, y, 4, 32); }
    } else {
      g.fillStyle = '#ffd23f';
      for (let y = 0; y < h; y += 64) { g.fillRect(w / 3 - 3, y, 6, 36); g.fillRect(2 * w / 3 - 3, y, 6, 36); }
    }
  }, [1, 1]));
}

function textTex(text, fg, bg, w = 256, h = 64, font = 'bold 40px sans-serif', glow = false) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (glow) { g.shadowColor = fg; g.shadowBlur = 16; }
    g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 2);
  });
}

function clockTex(rim = '#f3c64a') {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = rim; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill();
    g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(128, 128, 110, 0, 7); g.fill();
    g.fillStyle = '#333';
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.save(); g.translate(128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92); g.rotate(a); g.fillRect(-4, -12, 8, 24); g.restore(); }
    g.lineCap = 'round'; g.strokeStyle = '#222'; g.lineWidth = 10;
    g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 60); g.stroke();
    g.lineWidth = 7; g.beginPath(); g.moveTo(128, 128); g.lineTo(180, 150); g.stroke();
    g.fillStyle = '#c0392b'; g.beginPath(); g.arc(128, 128, 10, 0, 7); g.fill();
  });
}

function iconTex(kind) {
  return canvasTex(128, 128, (g) => {
    g.translate(64, 64);
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 10; g.lineJoin = 'round'; g.lineCap = 'round';
    if (kind === 'x2') {
      g.font = 'bold 64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('x2', 0, 4);
    } else if (kind === 'superjump') {
      g.beginPath(); g.moveTo(-26, 34); g.lineTo(26, 22); g.lineTo(-26, 10); g.lineTo(26, -2); g.stroke();
      g.beginPath(); g.moveTo(0, -48); g.lineTo(-24, -20); g.lineTo(24, -20); g.closePath(); g.fill();
    } else {
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(0, 10);
        g.quadraticCurveTo(s * 30, -40, s * 56, -30); g.quadraticCurveTo(s * 40, -10, s * 50, 0);
        g.quadraticCurveTo(s * 34, 8, s * 42, 20); g.quadraticCurveTo(s * 20, 22, 0, 20); g.fill();
      }
    }
  });
}

// ---------- personnages ----------
export const CHARACTERS = {
  lou: {
    price: 0,
    skins: [
      { price: 0, skin: '#f2c19c', hair: '#3b2a20', top: '#ffd23f', bottom: '#2d6cdf', shoes: '#ffffff', wheels: '#ff4f7b', accent: '#e8423f' },
      { price: 400, skin: '#f2c19c', hair: '#3b2a20', top: '#2ee6a6', bottom: '#222831', shoes: '#ffd23f', wheels: '#2ee6a6', accent: '#7c4dff' },
      { price: 800, skin: '#f2c19c', hair: '#3b2a20', top: '#ff7a1a', bottom: '#5b5bd6', shoes: '#111', wheels: '#ffd23f', accent: '#00b4d8' },
    ],
  },
  sami: {
    price: 1000,
    skins: [
      { price: 0, skin: '#8d5a3b', hair: '#1c1410', top: '#8e5cf7', bottom: '#3a3f4b', shoes: '#ff5d8f', wheels: '#ffd23f', accent: '#2ee6a6' },
      { price: 400, skin: '#8d5a3b', hair: '#1c1410', top: '#ff4f7b', bottom: '#f5f5f5', shoes: '#222', wheels: '#00b4d8', accent: '#ffd23f' },
      { price: 800, skin: '#8d5a3b', hair: '#1c1410', top: '#00b4d8', bottom: '#ffb703', shoes: '#fff', wheels: '#ff4f7b', accent: '#ff7a1a' },
    ],
  },
  jade: {
    price: 2500,
    skins: [
      { price: 0, skin: '#ffd9b8', hair: '#d94f2b', top: '#ff6fb5', bottom: '#4a90e2', shoes: '#fff', wheels: '#7cff6b', accent: '#ffd23f' },
      { price: 400, skin: '#ffd9b8', hair: '#d94f2b', top: '#222', bottom: '#e8423f', shoes: '#ffd23f', wheels: '#ffd23f', accent: '#ff6fb5' },
      { price: 800, skin: '#ffd9b8', hair: '#d94f2b', top: '#ffffff', bottom: '#7c4dff', shoes: '#7c4dff', wheels: '#ff7a1a', accent: '#2ee6a6' },
    ],
  },
};

export function buildCharacter(id, skinIndex = 0) {
  const p = CHARACTERS[id].skins[skinIndex] || CHARACTERS[id].skins[0];
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body); // pivot aux hanches pour se pencher / s'accroupir
  body.position.y = 0.82;
  const sh = true;

  // jambes + rollers
  const mkLeg = (side) => {
    const leg = new THREE.Group(); leg.position.set(side * 0.15, 0, 0); body.add(leg);
    mesh(G.cap(0.1, 0.42), M(p.bottom), 0, -0.3, 0, leg, sh);
    if (id === 'jade') mesh(G.sph(0.11), M(p.accent), 0, -0.32, -0.07, leg);
    const foot = new THREE.Group(); foot.position.set(0, -0.62, -0.04); leg.add(foot);
    mesh(G.box(0.22, 0.2, 0.36), M(p.shoes), 0, 0, 0, foot, sh);
    mesh(G.box(0.08, 0.05, 0.38), M('#9aa3b5', { metalness: 0.6, roughness: 0.3 }), 0, -0.12, 0, foot);
    for (const z of [-0.14, -0.05, 0.05, 0.14]) {
      const w = mesh(G.cyl(0.055, 0.055, 0.06, 12), M(p.wheels), 0, -0.17, z, foot);
      w.rotation.z = Math.PI / 2;
    }
    return leg;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  // buste
  const torso = mesh(G.cap(0.24, 0.32), M(p.top), 0, 0.32, 0, body, sh);
  torso.scale.set(1, 1, 0.82);
  mesh(G.box(0.3, 0.06, 0.02), M(p.accent), 0, 0.36, -0.2, body); // bande sur le sweat
  if (id === 'sami') mesh(G.box(0.32, 0.3, 0.12), M(p.accent), 0, 0.32, 0.22, body); // petit sac à dos

  const mkArm = (side) => {
    const arm = new THREE.Group(); arm.position.set(side * 0.3, 0.55, 0); body.add(arm);
    mesh(G.cap(0.075, 0.3), M(p.top), 0, -0.2, 0, arm, sh);
    mesh(G.sph(0.08), M(p.skin), 0, -0.42, 0, arm);
    arm.rotation.z = side * 0.25;
    return arm;
  };
  const armL = mkArm(-1), armR = mkArm(1);

  // tête (grosse, style cartoon)
  const head = new THREE.Group(); head.position.y = 0.92; body.add(head);
  mesh(G.sph(0.28, 20, 16), M(p.skin), 0, 0, 0, head, sh);
  for (const s of [-1, 1]) {
    mesh(G.sph(0.075), M('#ffffff'), s * 0.1, 0.03, -0.24, head);
    mesh(G.sph(0.04), M('#1a1a1a'), s * 0.1, 0.03, -0.31, head);
    mesh(G.sph(0.06), M(p.skin), s * 0.28, 0, 0, head); // oreilles
  }
  const smile = mesh(G.tor(0.07, 0.015, 6, 12, Math.PI), M('#7a2b2b'), 0, -0.1, -0.25, head);
  smile.rotation.z = Math.PI;

  if (id === 'lou') {
    // casquette à l'envers
    const capTop = mesh(G.sph(0.3, 16, 8), M(p.accent), 0, 0.06, 0, head);
    capTop.scale.set(1, 0.65, 1);
    mesh(G.box(0.26, 0.03, 0.22), M(p.accent), 0, 0.06, 0.32, head);
    mesh(G.sph(0.29, 16, 10), M(p.hair), 0, -0.02, 0.04, head).scale.set(1, 0.8, 1);
  } else if (id === 'sami') {
    const puff = mesh(G.sph(0.34, 16, 12), M(p.hair), 0, 0.14, 0.04, head); puff.scale.set(1.05, 0.85, 1);
    const band = mesh(G.tor(0.31, 0.035, 8, 24, Math.PI), M('#222'), 0, 0.02, 0, head); band.rotation.y = Math.PI / 2;
    for (const s of [-1, 1]) mesh(G.cyl(0.1, 0.1, 0.08, 16), M(p.accent), s * 0.31, 0, 0, head).rotation.z = Math.PI / 2;
  } else {
    mesh(G.sph(0.3, 16, 12), M(p.hair), 0, 0.06, 0.03, head).scale.set(1, 0.85, 1);
    mesh(G.sph(0.14), M(p.hair), 0, 0.22, 0.25, head);
    mesh(G.tor(0.08, 0.025), M(p.accent), 0, 0.22, 0.17, head);
    // casque de protection léger
    const helm = mesh(G.sph(0.31, 16, 8, ), M(p.accent), 0, 0.1, 0, head); helm.scale.set(1, 0.55, 1.02);
  }

  root.userData = { body, legL, legR, armL, armR, head };
  return root;
}

// ---------- la créature : Tictac, monstre-horloge ----------
export function buildCreature() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body); body.position.y = 1.5;
  const purple = M('#6a2fd6'), dark = M('#3d1a80');
  const torso = mesh(G.sph(1.15, 24, 18), purple, 0, 0, 0, body, true); torso.scale.set(1, 1.08, 0.9);
  // cadran d'horloge sur le ventre
  const face = mesh(G.circle(0.72, 32), new THREE.MeshStandardMaterial({ map: clockTex(), roughness: 0.4 }), 0, -0.05, -1.03, body);
  face.rotation.y = Math.PI;
  // yeux, sourcils, bouche
  for (const s of [-1, 1]) {
    mesh(G.sph(0.32), M('#ffffff'), s * 0.42, 0.78, -0.72, body);
    mesh(G.sph(0.15), M('#ff3b3b', { emissive: '#ff1a1a', emissiveIntensity: 0.6 }), s * 0.42, 0.78, -1.0, body);
    const brow = mesh(G.box(0.45, 0.1, 0.12), dark, s * 0.42, 1.12, -0.85, body); brow.rotation.z = -s * 0.35;
    const horn = mesh(G.cone(0.18, 0.55), M('#ffd23f'), s * 0.65, 1.25, 0, body); horn.rotation.z = -s * 0.5;
  }
  const mouth = mesh(G.box(0.9, 0.16, 0.1), M('#2b0b4d'), 0, 0.42, -1.0, body);
  for (let i = -3; i <= 3; i++) mesh(G.cone(0.06, 0.14, 4), M('#ffffff'), i * 0.12, 0.38, -1.06, body).rotation.x = Math.PI;
  // clé de remontoir dans le dos
  const key = new THREE.Group(); key.position.set(0, 0.2, 1.05); body.add(key);
  mesh(G.cyl(0.08, 0.08, 0.5), M('#ffd23f', { metalness: 0.7, roughness: 0.25 }), 0, 0, 0.2, key).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) mesh(G.tor(0.22, 0.07), M('#ffd23f', { metalness: 0.7, roughness: 0.25 }), s * 0.28, 0, 0.45, key);
  // balancier en guise de queue
  const tail = new THREE.Group(); tail.position.set(0, -0.6, 0.85); body.add(tail);
  mesh(G.cyl(0.04, 0.04, 0.9), M('#c9a227'), 0, -0.45, 0, tail);
  mesh(G.cyl(0.25, 0.25, 0.08, 20), M('#ffd23f', { metalness: 0.7, roughness: 0.25 }), 0, -0.95, 0, tail).rotation.x = Math.PI / 2;
  // bras et jambes
  const limbs = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 1.05, 0.2, 0); body.add(arm);
    mesh(G.cap(0.18, 0.6), purple, 0, -0.45, 0, arm);
    for (let f = -1; f <= 1; f++) mesh(G.cone(0.07, 0.25, 6), M('#ffffff'), f * 0.1, -0.95, -0.05, arm).rotation.x = Math.PI;
    const leg = new THREE.Group(); leg.position.set(s * 0.5, -0.95, 0); body.add(leg);
    mesh(G.cap(0.22, 0.3), dark, 0, -0.25, 0, leg);
    mesh(G.box(0.45, 0.2, 0.6), dark, 0, -0.55, -0.1, leg);
    limbs.push(arm, leg);
  }
  root.userData = { body, key, tail, armL: limbs[0], legL: limbs[1], armR: limbs[2], legR: limbs[3] };
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return root;
}

// ---------- obstacles ----------
const carColors = ['#ff4f7b', '#ffd23f', '#2ee6a6', '#00b4d8', '#ff7a1a', '#8e5cf7', '#ffffff'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function wheelSet(g, w, len, r = 0.38, y = 0.38) {
  const wm = M('#222'), hub = M('#d7dbe3', { metalness: 0.6 });
  for (const sx of [-1, 1]) for (const z of [-len / 2 + 0.8, len / 2 - 0.8]) {
    const wh = mesh(G.cyl(r, r, 0.3, 16), wm, sx * (w / 2 - 0.1), y, z, g); wh.rotation.z = Math.PI / 2;
    const hb = mesh(G.cyl(r * 0.5, r * 0.5, 0.32, 12), hub, sx * (w / 2 - 0.1), y, z, g); hb.rotation.z = Math.PI / 2;
  }
}

export function buildTram(len) {
  const g = new THREE.Group();
  const white = M('#f7f7f2'), red = M('#e63946'), glass = M('#20324d', { roughness: 0.1, metalness: 0.3 });
  mesh(G.box(2.1, 2.1, len), white, 0, 1.35, 0, g, true);
  mesh(G.box(2.12, 0.55, len - 0.2), red, 0, 0.55, 0, g);
  mesh(G.box(2.14, 0.75, len - 0.6), glass, 0, 1.65, 0, g);
  mesh(G.box(2.0, 0.12, len), M('#d9d9d0'), 0, 2.45, 0, g);
  mesh(G.box(1.9, 1.0, 0.05), glass, 0, 1.75, len / 2 + 0.01, g);
  mesh(G.box(1.9, 1.0, 0.05), glass, 0, 1.75, -len / 2 - 0.01, g);
  for (const z of [-len / 2 + 0.1, len / 2 - 0.1]) for (const s of [-0.6, 0.6]) mesh(G.sph(0.12), M('#fff6b0', { emissive: '#fff2a0', emissiveIntensity: 0.8 }), s, 0.8, z + Math.sign(z) * 0.06, g);
  // pantographe
  const pg = new THREE.Group(); pg.position.y = 2.5; g.add(pg);
  mesh(G.box(0.06, 0.9, 0.06), M('#555'), 0, 0.4, 0, pg).rotation.x = 0.5;
  mesh(G.box(1.0, 0.06, 0.1), M('#555'), 0, 0.85, -0.2, pg);
  for (let z = -len / 2 + 1.5; z < len / 2 - 1; z += 3.2) for (const s of [-1, 1]) mesh(G.box(0.04, 0.6, 1.4), M('#cfd3da'), s * 1.07, 1.05, z, g);
  return g;
}

export function buildCar(retro = false) {
  const g = new THREE.Group();
  const col = M(pick(carColors)), glass = M('#2a3d5c', { roughness: 0.1 }), chrome = M('#e8ecf2', { metalness: 0.8, roughness: 0.2 });
  if (retro) {
    mesh(G.box(1.9, 0.6, 4.2), col, 0, 0.65, 0, g, true);
    const cab = mesh(G.box(1.6, 0.55, 2.0), col, 0, 1.2, 0.2, g, true); cab.scale.set(1, 1, 1);
    mesh(G.box(1.62, 0.4, 1.7), glass, 0, 1.22, 0.2, g);
    mesh(G.box(1.95, 0.12, 4.3), chrome, 0, 0.42, 0, g);
    for (const s of [-1, 1]) { const fin = mesh(G.box(0.12, 0.35, 1.0), col, s * 0.85, 1.0, 1.7, g); fin.rotation.x = -0.3; }
    for (const s of [-0.6, 0.6]) mesh(G.sph(0.16), M('#fff6b0', { emissive: '#fff2a0', emissiveIntensity: 1 }), s, 0.7, -2.1, g);
  } else {
    const body = mesh(G.box(1.8, 0.7, 3.6), col, 0, 0.7, 0, g, true);
    body.scale.set(1, 1, 1);
    mesh(G.box(1.55, 0.6, 1.9), col, 0, 1.3, 0.2, g, true);
    mesh(G.box(1.57, 0.45, 1.6), glass, 0, 1.32, 0.2, g);
    for (const s of [-0.55, 0.55]) mesh(G.sph(0.14), M('#fff6b0', { emissive: '#fff2a0', emissiveIntensity: 1 }), s, 0.75, -1.8, g);
  }
  wheelSet(g, 1.85, retro ? 4.2 : 3.6, 0.36, 0.36);
  return g;
}

export function buildTruck(len) {
  const g = new THREE.Group();
  const col = M(pick(['#ff7a1a', '#00b4d8', '#e63946', '#2ee6a6']));
  mesh(G.box(2.1, 2.3, len - 2.2), M('#f2efe6'), 0, 1.55, 1.1, g, true);
  mesh(G.box(2.12, 0.4, len - 2.2), col, 0, 2.3, 1.1, g);
  mesh(G.box(2.0, 1.7, 2.2), col, 0, 1.15, -len / 2 + 1.1, g, true);
  mesh(G.box(1.9, 0.7, 0.05), M('#2a3d5c'), 0, 1.5, -len / 2 - 0.01, g);
  const t = new THREE.Mesh(G.plane(len - 2.6, 1.2), TM('truckSign', () => textTex('MILK SHAKES', '#e63946', '#f2efe6', 512, 128, 'bold 64px Georgia')));
  t.position.set(1.06, 1.6, 1.1); t.rotation.y = Math.PI / 2; g.add(t);
  const t2 = t.clone(); t2.position.x = -1.06; t2.rotation.y = -Math.PI / 2; g.add(t2);
  wheelSet(g, 2.0, len, 0.45, 0.45);
  return g;
}

export function buildStoneBlock(len, h = 2.5) {
  const g = new THREE.Group();
  const stone = L('#9c9a8c'), moss = L('#4f8a3a');
  const n = Math.max(1, Math.round(len / 2.5));
  for (let i = 0; i < n; i++) {
    const b = mesh(G.box(2.1, h, len / n - 0.05), i % 2 ? L('#8e8b7c') : stone, 0, h / 2, -len / 2 + (i + 0.5) * len / n, g, true);
    b.receiveShadow = true;
  }
  mesh(G.box(2.15, 0.15, len), moss, 0, h + 0.02, 0, g);
  mesh(G.box(0.3, 0.6, 0.3), M('#ffd23f', { metalness: 0.6, roughness: 0.3 }), 0, h + 0.4, len / 2 - 1, g); // petite idole
  for (let i = 0; i < 4; i++) { const v = mesh(G.cyl(0.04, 0.04, h * 0.8), L('#3f7d2c'), (Math.random() - 0.5) * 2.1, h * 0.55, (Math.random() - 0.5) * len, g); v.rotation.z = (Math.random() - 0.5) * 0.4; }
  return g;
}

export function buildRamp(len, h, color = '#c9cbd4') {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.lineTo(len, 0); shape.lineTo(len, h); shape.lineTo(0, 0);
  const geo = cached(`ramp${len},${h}`, () => {
    const e = new THREE.ExtrudeGeometry(shape, { depth: 2.0, bevelEnabled: false });
    e.translate(0, 0, -1.0); e.rotateY(Math.PI / 2); // la pente monte vers -z
    return e;
  });
  const m = mesh(geo, M(color), 0, 0, len / 2, g, true);
  m.receiveShadow = true;
  // bandes jaunes de signalisation
  mesh(G.box(2.02, 0.05, 0.3), M('#ffd23f'), 0, 0.03, len / 2 - 0.2, g);
  return g;
}

export function buildHurdle(world) {
  const g = new THREE.Group();
  if (world === 'jungle') {
    const log = mesh(G.cyl(0.42, 0.42, 2.2, 14), L('#7a4b28'), 0, 0.45, 0, g, true); log.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) mesh(G.circle(0.4, 14), L('#c99d65'), s * 1.11, 0.45, 0, g).rotation.y = s * Math.PI / 2;
    mesh(G.sph(0.25), L('#4f8a3a'), 0.4, 0.85, 0, g);
    return g;
  }
  const stripeMat = TM('stripes' + world, () => stripes(world === 'retro' ? '#ffd23f' : '#ffffff', world === 'retro' ? '#222' : '#e63946'));
  mesh(G.box(2.0, 0.32, 0.1), stripeMat, 0, 0.82, 0, g, true);
  mesh(G.box(2.0, 0.32, 0.1), stripeMat, 0, 0.42, 0, g, true);
  for (const s of [-0.9, 0.9]) {
    mesh(G.box(0.1, 1.0, 0.1), M('#dddddd'), s, 0.5, 0, g);
    mesh(G.box(0.12, 0.08, 0.6), M('#444'), s, 0.04, 0, g);
  }
  mesh(G.sph(0.08), M('#ff8800', { emissive: '#ff6600', emissiveIntensity: 1 }), -0.9, 1.08, 0, g);
  return g;
}

export function buildOverhead(world) {
  const g = new THREE.Group();
  if (world === 'jungle') {
    const br = mesh(G.cyl(0.25, 0.3, 2.6, 10), L('#6b4226'), 0, 1.75, 0, g, true); br.rotation.z = Math.PI / 2 + 0.08;
    for (let i = 0; i < 6; i++) mesh(G.cyl(0.03, 0.03, 0.8 + Math.random() * 0.4), L('#3f7d2c'), -1.1 + i * 0.45, 1.25, 0, g);
    for (let i = 0; i < 4; i++) mesh(G.sph(0.3), L('#4f8a3a'), -1 + i * 0.7, 1.95, 0, g);
    for (const s of [-1.25, 1.25]) mesh(G.cyl(0.18, 0.22, 2.4, 8), L('#6b4226'), s, 1.2, 0, g);
    return g;
  }
  const retro = world === 'retro';
  for (const s of [-1.15, 1.15]) mesh(G.cyl(0.07, 0.07, 2.6, 8), M('#cfd3da', { metalness: 0.5 }), s, 1.3, 0, g);
  const sign = retro
    ? TM('ovRetro', () => textTex('★ DINER ★', '#ff4fd8', '#1a0b2e', 512, 128, 'bold 72px Georgia', true), { emissive: '#ffffff', emissiveIntensity: 0.8 })
    : TM('ovGen', () => stripes('#ffd23f', '#222', 8));
  mesh(G.box(2.4, 0.9, 0.15), sign, 0, 1.75, 0, g, true);
  return g;
}

export function buildSmall(world) {
  const g = new THREE.Group();
  if (world === 'jungle') {
    // singe farceur assis
    const fur = M('#8a5a2b'), face = M('#e8c39e');
    mesh(G.sph(0.42), fur, 0, 0.45, 0, g, true);
    mesh(G.sph(0.3), fur, 0, 1.0, -0.05, g, true);
    mesh(G.sph(0.2), face, 0, 0.96, -0.22, g);
    for (const s of [-1, 1]) { mesh(G.sph(0.12), face, s * 0.3, 1.05, 0, g); mesh(G.sph(0.05), M('#111'), s * 0.08, 1.05, -0.35, g); }
    const tail = mesh(G.tor(0.3, 0.05, 6, 12, Math.PI * 1.4), fur, 0.3, 0.4, 0.3, g); tail.rotation.y = Math.PI / 2;
    mesh(G.cap(0.07, 0.15), M('#ffe135'), -0.3, 0.6, -0.25, g).rotation.z = 0.8; // banane
    return g;
  }
  if (world === 'retro') {
    // scooter
    const col = M(pick(['#7fd1c7', '#ff8fab', '#ffd23f']));
    mesh(G.box(0.5, 0.5, 1.5), col, 0, 0.55, 0, g, true);
    mesh(G.box(0.45, 0.15, 0.7), M('#5b3a29'), 0, 0.85, 0.2, g);
    mesh(G.box(0.08, 0.8, 0.08), M('#ddd'), 0, 1.0, -0.6, g).rotation.x = -0.25;
    mesh(G.box(0.7, 0.06, 0.06), M('#ddd'), 0, 1.4, -0.7, g);
    for (const z of [-0.6, 0.6]) mesh(G.cyl(0.25, 0.25, 0.15, 14), M('#222'), 0, 0.25, z, g).rotation.z = Math.PI / 2;
    return g;
  }
  // banc genevois en bois
  const wood = L('#a8693b'), iron = M('#2f3b45');
  for (const y of [0.5, 0.62]) mesh(G.box(1.8, 0.07, 0.18), wood, 0, y, y === 0.5 ? -0.12 : 0.08, g, true);
  for (const y of [0.85, 1.0]) mesh(G.box(1.8, 0.1, 0.05), wood, 0, y, 0.22, g, true);
  for (const s of [-0.8, 0.8]) { mesh(G.box(0.08, 0.5, 0.5), iron, s, 0.25, 0, g); mesh(G.box(0.08, 0.6, 0.06), iron, s, 0.75, 0.22, g); }
  return g;
}

export function buildRail(len, world) {
  const g = new THREE.Group();
  const metal = world === 'jungle' ? L('#b5a26b') : M('#d7dbe3', { metalness: 0.8, roughness: 0.25 });
  const bar = mesh(G.cyl(0.07, 0.07, len, 10), metal, 0, 0.95, 0, g, true); bar.rotation.x = Math.PI / 2;
  for (let z = -len / 2 + 0.3; z <= len / 2; z += 2) mesh(G.cyl(0.05, 0.05, 0.95, 8), metal, 0, 0.475, z, g);
  return g;
}

export function buildHole(len, world) {
  const g = new THREE.Group();
  mesh(G.box(2.3, 0.04, len), L('#120d0a'), 0, 0.02, 0, g);
  const edge = world === 'jungle' ? L('#6b4a2b') : M('#ffd23f');
  for (const z of [-len / 2, len / 2]) mesh(G.box(2.3, 0.08, 0.15), edge, 0, 0.04, z, g);
  if (world !== 'jungle') for (const s of [-1.2, 1.2]) for (const z of [-len / 2, len / 2]) mesh(G.cone(0.15, 0.5, 8), M('#ff7a1a'), s, 0.25, z, g);
  return g;
}

export function buildDropper(world) {
  const g = new THREE.Group();
  if (world === 'jungle') {
    mesh(G.sph(0.65, 12, 10), L('#8d8a7a'), 0, 0.6, 0, g, true).scale.set(1.2, 0.9, 1);
    mesh(G.sph(0.3), L('#4f8a3a'), 0.3, 1.1, 0, g);
  } else if (world === 'retro') {
    mesh(G.box(2.0, 1.1, 0.2), TM('dropRetro', () => textTex('MOTEL', '#7cff6b', '#14213d', 256, 128, 'bold 64px Georgia', true), { emissive: '#ffffff', emissiveIntensity: 0.8 }), 0, 0.6, 0, g, true);
    mesh(G.box(2.1, 0.1, 0.25), M('#ff4fd8', { emissive: '#ff4fd8', emissiveIntensity: 0.8 }), 0, 1.18, 0, g);
  } else {
    // pot de fleurs tombé d'un balcon
    mesh(G.cyl(0.6, 0.45, 0.9, 14), L('#c4622d'), 0, 0.45, 0, g, true);
    for (let i = 0; i < 5; i++) mesh(G.sph(0.22), L(pick(['#ff4f7b', '#ffd23f', '#ffffff', '#e63946'])), Math.cos(i * 1.3) * 0.35, 1.0, Math.sin(i * 1.3) * 0.35, g);
    mesh(G.sph(0.45), L('#4f8a3a'), 0, 0.85, 0, g);
  }
  return g;
}

// ---------- objets à ramasser ----------
export function buildCollectible(kind) {
  const g = new THREE.Group();
  const gold = M('#ffc93c', { metalness: 0.75, roughness: 0.22, emissive: '#5a3c00', emissiveIntensity: 0.4 });
  switch (kind) {
    case 'watch': {
      const r = mesh(G.tor(0.3, 0.07, 10, 24), gold, 0, 0, 0, g);
      mesh(G.circle(0.28, 24), TM('clockSmall', () => clockTex('#ffc93c')), 0, 0, 0.01, g);
      const back = mesh(G.circle(0.28, 24), M('#fffaf0'), 0, 0, -0.01, g); back.rotation.y = Math.PI;
      mesh(G.box(0.18, 0.35, 0.06), M('#8a4b2b'), 0, 0.45, 0, g); mesh(G.box(0.18, 0.35, 0.06), M('#8a4b2b'), 0, -0.45, 0, g);
      r.userData.k = 1; break;
    }
    case 'choco':
      mesh(G.box(0.55, 0.36, 0.1), M('#5b2d14', { roughness: 0.5 }), 0, 0, 0, g);
      mesh(G.box(0.57, 0.18, 0.12), gold, 0, -0.1, 0, g);
      mesh(G.box(0.57, 0.05, 0.12), M('#e63946'), 0, 0.03, 0, g);
      break;
    case 'vinyl': {
      const d = mesh(G.cyl(0.38, 0.38, 0.04, 28), M('#151515', { roughness: 0.15, metalness: 0.3 }), 0, 0, 0, g); d.rotation.x = Math.PI / 2;
      const l = mesh(G.cyl(0.14, 0.14, 0.05, 20), M('#ff4f7b'), 0, 0, 0, g); l.rotation.x = Math.PI / 2;
      break;
    }
    case 'token': {
      const c = mesh(G.cyl(0.3, 0.3, 0.08, 24), gold, 0, 0, 0, g); c.rotation.x = Math.PI / 2;
      const s = mesh(G.cyl(0.18, 0.18, 0.1, 5), M('#e63946'), 0, 0, 0, g); s.rotation.x = Math.PI / 2;
      break;
    }
    case 'fruit':
      mesh(G.sph(0.28, 14, 10), M('#ff9f1c'), 0, 0, 0, g).scale.set(1, 1.15, 0.9);
      mesh(G.sph(0.14, 8, 6), M('#ff4f3b'), 0.12, 0.08, -0.1, g);
      mesh(G.cone(0.1, 0.25, 4), M('#3fae3a'), 0.05, 0.35, 0, g).rotation.z = -0.6;
      break;
    case 'idol':
      mesh(G.box(0.3, 0.45, 0.25), gold, 0, 0, 0, g);
      mesh(G.sph(0.18), gold, 0, 0.35, 0, g);
      for (const s of [-0.07, 0.07]) mesh(G.sph(0.04), M('#e63946', { emissive: '#ff0000', emissiveIntensity: 1 }), s, 0.38, -0.16, g);
      break;
    default: break;
  }
  return g;
}

export function buildPowerUp(kind) {
  const g = new THREE.Group();
  const col = { superjump: '#2ee6a6', fly: '#00b4d8', x2: '#ff4fd8' }[kind];
  const bubble = new THREE.Mesh(G.sph(0.55, 20, 16), new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.45, roughness: 0.1, emissive: col, emissiveIntensity: 0.4 }));
  g.add(bubble);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(kind), depthTest: true }));
  sp.scale.set(0.75, 0.75, 1); g.add(sp);
  return g;
}

// ---------- décors ----------
const genFacades = [['#f3e6c8', '#3d5a80', '#ffffff'], ['#f6d6b8', '#2b4c6f', '#fff7ea'], ['#cfe3f0', '#34495e', '#ffffff'], ['#f7c6b9', '#3b4b5c', '#fff5ee'], ['#fff1a8', '#2d4059', '#ffffff'], ['#d8e8c8', '#2f4858', '#fbfbf2']];
const retroFacades = [['#c8553d', '#1d3557', '#f1faee'], ['#2a9d8f', '#14213d', '#fefae0'], ['#e9c46a', '#264653', '#ffffff'], ['#f28482', '#1b263b', '#fff']];

export function buildBuilding(world, w, h, d) {
  const g = new THREE.Group();
  const set = world === 'retro' ? retroFacades : genFacades;
  const [base, win, trim] = pick(set);
  const shop = Math.random() < 0.6;
  const cols = Math.max(2, Math.round(w / 2.6)), rows = Math.max(2, Math.round(h / 3.2));
  const key = `fac${world}${base}${cols}${rows}${shop}`;
  const fm = TM(key, () => facadeTex(base, win, trim, cols, rows, shop));
  mesh(G.box(w, h, d), fm, 0, h / 2, 0, g);
  if (world === 'retro') {
    mesh(G.box(w + 0.3, 0.5, d + 0.3), L(trim), 0, h + 0.25, 0, g);
    if (Math.random() < 0.5) {
      const txt = pick(['DINER', 'MOTEL', 'BOWLING', 'CINEMA', 'DISQUES', 'GARAGE']);
      const col = pick(['#ff4fd8', '#7cff6b', '#3ae2ff', '#ffd23f']);
      const s = mesh(G.box(1.2, 4, 0.3), TM('neonV' + txt + col, () => {
        const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
        x.fillStyle = '#1a0b2e'; x.fillRect(0, 0, 64, 256); x.fillStyle = col; x.shadowColor = col; x.shadowBlur = 12;
        x.font = 'bold 40px Georgia'; x.textAlign = 'center';
        [...txt].forEach((ch, i) => x.fillText(ch, 32, 40 + i * (220 / txt.length)));
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
      }, { emissive: '#ffffff', emissiveIntensity: 0.8 }), 0, h * 0.6, 0, g);
      s.userData.neon = true;
      g.userData.sign = s;
    }
  } else {
    // toit mansardé en ardoise
    const roof = mesh(G.box(w + 0.2, 1.6, d * 0.8), L('#4a5568'), 0, h + 0.6, 0, g);
    roof.scale.set(1, 1, 1);
    mesh(G.box(w + 0.4, 0.25, d + 0.3), L(trim), 0, h, 0, g);
    for (let i = 0; i < Math.floor(w / 3); i++) mesh(G.box(0.7, 0.8, 0.7), L('#5a6578'), -w / 2 + 1.5 + i * 3, h + 1.6, 0, g);
    if (shop && Math.random() < 0.7) {
      const aw = mesh(G.box(w * 0.85, 0.15, 1.4), TM('awn' + base, () => stripes(pick(['#e63946', '#2a9d8f', '#ffd23f', '#3d5a80']), '#ffffff', 8)), 0, 3.2, 0, g);
      aw.userData.awning = true;
      g.userData.awning = aw;
    }
  }
  return g;
}

export function buildTree(world, scale = 1) {
  const g = new THREE.Group();
  if (world === 'retro') {
    // palmier
    const trunk = mesh(G.cyl(0.18, 0.28, 6, 8), L('#a0773f'), 0, 3, 0, g); trunk.rotation.z = 0.1;
    for (let i = 0; i < 7; i++) {
      const leaf = mesh(G.box(0.4, 0.06, 2.6), L('#2d9d5a'), 0, 6, 0, g);
      leaf.rotation.y = i / 7 * Math.PI * 2; leaf.rotation.x = 0.5; leaf.translateZ(1.1);
    }
  } else if (world === 'jungle') {
    mesh(G.cyl(0.35, 0.55, 7, 8), L('#6b4226'), 0, 3.5, 0, g);
    const greens = ['#2f7d32', '#3fae3a', '#1f6b2a', '#4caf50'];
    for (let i = 0; i < 4; i++) mesh(G.sph(1.6 + Math.random(), 10, 8), L(pick(greens)), (Math.random() - 0.5) * 2, 6.5 + i * 0.6, (Math.random() - 0.5) * 2, g);
    for (let i = 0; i < 3; i++) mesh(G.cyl(0.04, 0.04, 4), L('#3f7d2c'), (Math.random() - 0.5) * 2.5, 4.5, (Math.random() - 0.5) * 2.5, g);
  } else {
    mesh(G.cyl(0.2, 0.3, 2.4, 8), L('#7a5236'), 0, 1.2, 0, g);
    mesh(G.sph(1.3, 12, 10), L(pick(['#4caf50', '#43a047', '#66bb6a'])), 0, 3.2, 0, g);
    mesh(G.sph(0.9, 10, 8), L('#57b85a'), 0.5, 3.9, 0.2, g);
  }
  g.scale.setScalar(scale);
  return g;
}

export function buildLamp(world) {
  const g = new THREE.Group();
  const col = world === 'retro' ? M('#1d3557') : M('#2f3b45');
  mesh(G.cyl(0.08, 0.12, 4.2, 8), col, 0, 2.1, 0, g);
  mesh(G.box(0.9, 0.08, 0.08), col, -0.4, 4.1, 0, g);
  mesh(G.sph(0.22), M('#fff6b0', { emissive: '#ffe680', emissiveIntensity: 1 }), -0.8, 3.95, 0, g);
  if (world === 'geneve' && Math.random() < 0.5) {
    // drapeau genevois (rouge et jaune)
    const f = mesh(G.box(0.03, 0.7, 1.0), TM('flagGE', () => canvasTex(64, 48, (x, w, h) => { x.fillStyle = '#ffd23f'; x.fillRect(0, 0, w / 2, h); x.fillStyle = '#e63946'; x.fillRect(w / 2, 0, w / 2, h); })), 0.05, 3.3, 0.5, g);
    f.userData.flag = true;
  }
  return g;
}

const pedColors = ['#e63946', '#ffd23f', '#2ee6a6', '#00b4d8', '#ff7a1a', '#8e5cf7', '#ff6fb5', '#f1faee'];
export function buildPedestrian() {
  const g = new THREE.Group();
  const top = M(pick(pedColors));
  mesh(G.cap(0.08, 0.5), M('#334'), -0.1, 0.4, 0, g);
  mesh(G.cap(0.08, 0.5), M('#334'), 0.1, 0.4, 0, g);
  mesh(G.cap(0.22, 0.4), top, 0, 1.1, 0, g);
  mesh(G.sph(0.2, 12, 10), M(pick(['#f2c19c', '#8d5a3b', '#ffd9b8', '#c68642'])), 0, 1.62, 0, g);
  if (Math.random() < 0.4) mesh(G.cyl(0.24, 0.24, 0.05, 12), M(pick(pedColors)), 0, 1.78, 0, g);
  return g;
}

export function buildFlowerClock() {
  // clin d'œil à l'horloge fleurie du Jardin anglais
  const g = new THREE.Group();
  const disc = mesh(G.cyl(3, 3.2, 0.4, 32), L('#3fae3a'), 0, 0.5, 0, g);
  disc.rotation.x = -0.35;
  const face = mesh(G.circle(2.8, 32), TM('flowerClock', () => canvasTex(256, 256, (x) => {
    x.fillStyle = '#4caf50'; x.beginPath(); x.arc(128, 128, 128, 0, 7); x.fill();
    for (let i = 0; i < 500; i++) { const a = Math.random() * 7, r = Math.random() * 120; x.fillStyle = pick(['#ff4f7b', '#ffd23f', '#ffffff', '#e63946', '#8e5cf7']); x.beginPath(); x.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 3, 0, 7); x.fill(); }
    x.fillStyle = '#fff'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.fillRect(124 + Math.sin(a) * 100, 124 - Math.cos(a) * 100, 8, 8); }
  })), 0, 0.72, 0.07, g);
  face.rotation.x = -Math.PI / 2 - 0.35;
  const hands = new THREE.Group(); hands.position.set(0, 0.9, 0.12); hands.rotation.x = -0.35; g.add(hands);
  const h1 = mesh(G.box(0.15, 0.05, 2.0), M('#222'), 0, 0, -0.9, hands); h1.userData.hand = true;
  const h2 = new THREE.Group(); hands.add(h2); mesh(G.box(0.15, 0.05, 1.4), M('#222'), 0.5, 0, -0.4, h2).rotation.y = 0.9;
  g.userData.hands = hands;
  return g;
}

export function buildJetDEau() {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 });
  mesh(G.cyl(0.8, 2.5, 60, 12), mat, 0, 30, 0, g);
  const top = mesh(G.sph(6, 12, 10), new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }), 3, 58, 0, g);
  top.scale.set(1.2, 0.8, 1);
  mesh(G.sph(4, 12, 10), new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 }), 7, 48, 0, g);
  return g;
}

export function buildMountains(world) {
  const g = new THREE.Group();
  const cols = world === 'jungle' ? ['#2e7d4f', '#357a5b', '#24624a'] : world === 'retro' ? ['#b5838d', '#9d6b7f', '#c08497'] : ['#7f9cc7', '#6f8fbf', '#8aa7d0'];
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    const h = 40 + Math.random() * 70, r = 50 + Math.random() * 40;
    const m = mesh(G.cone(r, h, 7), L(pick(cols), { fog: true }), side * (140 + Math.random() * 120), h / 2 - 5, -60 - Math.random() * 300, g);
    m.rotation.y = Math.random() * 3;
    if (world === 'geneve' && h > 70) {
      const cap = mesh(G.cone(r * 0.35, h * 0.35, 7), L('#ffffff'), 0, h * 0.33, 0, m);
      cap.rotation.y = 0;
    }
  }
  return g;
}

export function buildTemple() {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) mesh(G.box(16 - i * 3, 3, 16 - i * 3), L(i % 2 ? '#a19c86' : '#8e8a76'), 0, 1.5 + i * 3, 0, g);
  mesh(G.box(3, 3, 3), L('#6f6b5a'), 0, 16.5, 0, g);
  mesh(G.box(2.2, 4, 0.5), L('#2a2620'), 0, 2, 8.1, g);
  for (let i = 0; i < 6; i++) mesh(G.sph(1.5, 8, 6), L('#3fae3a'), (Math.random() - 0.5) * 12, 3 + Math.random() * 10, (Math.random() - 0.5) * 12, g);
  return g;
}

export function buildDiner() {
  const g = new THREE.Group();
  const body = mesh(G.cyl(3, 3, 14, 20, 1), M('#d7dbe3', { metalness: 0.7, roughness: 0.25 }), 0, 3, 0, g);
  body.rotation.x = Math.PI / 2; body.scale.set(1, 1, 0.8);
  mesh(G.box(14, 0.6, 0.2), M('#e63946'), 0, 2.2, 2.45, g);
  mesh(G.box(12, 1.4, 0.2), M('#8fd3ff', { emissive: '#4fa3d9', emissiveIntensity: 0.3 }), 0, 3.4, 2.4, g);
  const sign = mesh(G.box(6, 1.8, 0.3), TM('dinerSign', () => textTex("ROLLY'S", '#ff4fd8', '#14213d', 512, 160, 'bold italic 110px Georgia', true), { emissive: '#ffffff', emissiveIntensity: 0.8 }), 0, 7.2, 0, g);
  sign.userData.neon = true;
  mesh(G.box(0.3, 2, 0.3), M('#1d3557'), 0, 5.6, 0, g);
  return g;
}

export function buildFern() {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const l = mesh(G.cone(0.35, 1.8, 4), L(pick(['#2f7d32', '#3fae3a', '#4caf50'])), 0, 0.6, 0, g);
    l.rotation.z = 0.9; l.rotation.y = i; l.position.set(Math.cos(i) * 0.5, 0.5, Math.sin(i) * 0.5);
  }
  return g;
}

export function buildRailing(len, color = '#2f3b45') {
  const g = new THREE.Group();
  const m = M(color);
  mesh(G.box(0.08, 0.08, len), m, 0, 1.0, 0, g);
  mesh(G.box(0.06, 0.06, len), m, 0, 0.55, 0, g);
  for (let z = -len / 2; z <= len / 2; z += 2) mesh(G.box(0.08, 1.0, 0.08), m, 0, 0.5, z, g);
  return g;
}

export function buildBoat() {
  const g = new THREE.Group();
  mesh(G.box(1.5, 0.6, 5), M('#ffffff'), 0, 0.3, 0, g);
  mesh(G.cyl(0.05, 0.05, 6), M('#ccc'), 0, 3.3, 0, g);
  const sail = mesh(G.cone(1.4, 5.5, 3), M(pick(['#ffffff', '#ffd23f', '#e63946', '#00b4d8'])), 0, 3.3, 0.6, g);
  sail.scale.set(0.1, 1, 1);
  return g;
}
