// Définition des mondes : ambiance, couleurs, musique, objets à ramasser et décors.
import * as THREE from 'three';
import * as B from './builders.js';

export const WORLDS = {
  geneve: {
    price: 0, music: 'electro',
    sky: ['#4fb3ff', '#bfe6ff'], fog: '#cfeaff', fogNear: 60, fogFar: 230,
    hemi: ['#ffffff', '#7aa37a'], sun: '#fff4dd', side: '#9aa3ad', grass: '#7cc576',
    collect: ['watch', 'choco'], heavy: 'tram', oncoming: 'car', rampColor: '#c9cbd4',
    preview: '#3d9bff',
  },
  retro: {
    price: 1500, music: 'funk',
    sky: ['#ff6f91', '#ffc75f'], fog: '#ffb88c', fogNear: 55, fogFar: 210,
    hemi: ['#ffe0c2', '#8a5a7a'], sun: '#ffd0a0', side: '#c9b8a6', grass: '#e9c46a',
    collect: ['vinyl', 'token'], heavy: 'truck', oncoming: 'retrocar', rampColor: '#e9c46a',
    preview: '#ff6f91',
  },
  jungle: {
    price: 3000, music: 'orchestral',
    sky: ['#3fb8a8', '#d4f5c4'], fog: '#b8e6b0', fogNear: 40, fogFar: 170,
    hemi: ['#f0ffe0', '#355e2a'], sun: '#fff1c4', side: '#5a8f3a', grass: '#4f9a3a',
    collect: ['fruit', 'fruit', 'idol'], heavy: 'stone', oncoming: 'boulder', rampColor: '#8e8a76',
    preview: '#2fa36b',
  },
};

export function skyTexture(top, bottom) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, top); grd.addColorStop(0.75, bottom); grd.addColorStop(1, bottom);
  g.fillStyle = grd; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Décors d'un tronçon de piste [s0, s1] (la piste avance vers -z : z = -s).
// Renvoie un groupe et la liste des éléments animés (passants, néons…).
export function buildScenery(worldId, s0, s1, flags = {}) {
  const w = WORLDS[worldId];
  const g = new THREE.Group();
  const anim = [];
  const len = s1 - s0, zc = -(s0 + s1) / 2;

  // route
  const road = new THREE.Mesh(B.G.plane(8, len), B.roadMaterial(worldId));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0, zc); road.receiveShadow = true;
  road.material.map.repeat.set(1, len / 8);
  g.add(road);

  // trottoirs / bas-côtés
  const sideMat = B.L(w.side);
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(B.G.box(4, 0.25, len), sideMat);
    sw.position.set(s * 6, 0.12, zc); sw.receiveShadow = true; g.add(sw);
    const gr = new THREE.Mesh(B.G.plane(60, len), B.L(w.grass));
    gr.rotation.x = -Math.PI / 2; gr.position.set(s * 38, -0.02, zc); g.add(gr);
  }

  const lakeRight = worldId === 'geneve' && flags.lake;

  if (worldId === 'jungle') {
    for (const s of [-1, 1]) {
      for (let z = s0; z < s1; z += 7 + Math.random() * 6) {
        const tr = B.buildTree('jungle', 0.8 + Math.random() * 0.6);
        tr.position.set(s * (9 + Math.random() * 14), 0, -z); g.add(tr);
      }
      for (let z = s0; z < s1; z += 4 + Math.random() * 4) {
        const f = B.buildFern(); f.position.set(s * (4.6 + Math.random() * 3), 0.2, -z); f.scale.setScalar(0.7 + Math.random() * 0.6); g.add(f);
      }
    }
    if (Math.random() < 0.35) {
      const t = B.buildTemple(); const s = Math.random() < 0.5 ? -1 : 1;
      t.position.set(s * (40 + Math.random() * 20), 0, zc); t.rotation.y = s * Math.PI / 2; g.add(t);
    }
    // piliers de pierre au bord du chemin
    for (let z = s0 + 4; z < s1; z += 14) for (const s of [-1, 1]) {
      const p = new THREE.Mesh(B.G.box(0.9, 3 + Math.random() * 2, 0.9), B.L('#9c9a8c'));
      p.position.set(s * 4.6, 1.5, -z); g.add(p);
    }
  } else {
    for (const s of [-1, 1]) {
      if (s === 1 && lakeRight) {
        // quai du lac : eau, rambarde, bateaux, horloge fleurie
        const water = new THREE.Mesh(B.G.plane(400, len), B.M('#2a8fd6', { roughness: 0.15, metalness: 0.2 }));
        water.rotation.x = -Math.PI / 2; water.position.set(208, -0.3, zc); g.add(water);
        const rail = B.buildRailing(len); rail.position.set(7.8, 0.25, zc); g.add(rail);
        for (let i = 0; i < 2; i++) if (Math.random() < 0.6) {
          const b = B.buildBoat(); b.position.set(20 + Math.random() * 60, -0.2, -(s0 + Math.random() * len)); g.add(b);
          b.userData.dyn = true; anim.push({ type: 'boat', obj: b, ph: Math.random() * 6 });
        }
        if (flags.flowerClock) {
          const fc = B.buildFlowerClock(); fc.position.set(13, 0, zc); fc.rotation.y = -Math.PI / 2; g.add(fc);
          // le quai est prolongé pour poser l'horloge
          const quay = new THREE.Mesh(B.G.box(8, 0.3, 10), B.L('#7cc576')); quay.position.set(13, 0, zc); g.add(quay);
          fc.userData.hands.userData.dyn = true; anim.push({ type: 'clock', obj: fc.userData.hands });
        }
        continue;
      }
      // rangée d'immeubles
      let z = s0;
      while (z < s1) {
        const bw = 7 + Math.random() * 5, bh = (worldId === 'retro' ? 6 : 11) + Math.random() * (worldId === 'retro' ? 8 : 9), bd = 8;
        const b = B.buildBuilding(worldId, bw, bh, bd);
        b.rotation.y = s * Math.PI / 2;
        b.position.set(s * (8 + bd / 2 + Math.random() * 0.6), 0, -(z + bw / 2));
        g.add(b);
        if (b.userData.sign) anim.push({ type: 'neon', obj: b.userData.sign, ph: Math.random() * 6 });
        z += bw + 0.3;
      }
      if (worldId === 'retro' && Math.random() < 0.25) {
        const d = B.buildDiner(); d.position.set(s * 30, 0, zc); d.rotation.y = -s * Math.PI / 2; g.add(d);
        anim.push({ type: 'neon', obj: d.children.find((c) => c.userData.neon), ph: 0 });
      }
    }
    // lampadaires, arbres/palmiers, passants
    for (let z = s0 + 3; z < s1; z += 12) for (const s of [-1, 1]) {
      const l = B.buildLamp(worldId); l.position.set(s * 4.5, 0.25, -z); l.rotation.y = s > 0 ? 0 : Math.PI; g.add(l);
    }
    for (let z = s0 + 8; z < s1; z += 12) for (const s of [-1, 1]) {
      if (s === 1 && lakeRight) continue;
      if (Math.random() < 0.6) { const t = B.buildTree(worldId, 0.8 + Math.random() * 0.4); t.position.set(s * 6.8, 0.25, -z); g.add(t); }
    }
    for (let i = 0; i < 3; i++) {
      const p = B.bake(B.buildPedestrian()); const s = Math.random() < 0.5 ? -1 : 1;
      const dir = Math.random() < 0.5 ? -1 : 1;
      p.position.set(s * (5 + Math.random() * 1.8), 0.25, -(s0 + Math.random() * len));
      p.rotation.y = dir > 0 ? Math.PI : 0;
      p.userData.dyn = true; g.add(p); anim.push({ type: 'ped', obj: p, dir, ph: Math.random() * 6 });
    }
  }
  B.bake(g);
  return { group: g, anim };
}
