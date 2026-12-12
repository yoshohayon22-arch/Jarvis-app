import * as THREE from 'three/webgpu';
import type { FireState } from '../core/state';

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

interface Puff { sprite: THREE.Sprite; mat: THREE.SpriteNodeMaterial; age: number; life: number; vx: number; vz: number; smoke: boolean }
interface Visual { group: THREE.Group; light: THREE.PointLight; puffs: Puff[]; ember: THREE.Mesh; heat: number; food: THREE.Mesh[] }

/** Flammes, fumée et lumière des feux de camp. */
export class FireFx {
  readonly group = new THREE.Group();
  private visuals = new Map<number, Visual>();
  private tex = glowTexture();
  private stone = new THREE.MeshStandardNodeMaterial({ color: 0x5b5a57, roughness: 0.95, flatShading: true });
  private log = new THREE.MeshStandardNodeMaterial({ color: 0x3b2a1b, roughness: 0.95 });

  private create(f: FireState): Visual {
    const group = new THREE.Group();
    group.position.set(f.x, f.y, f.z);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13 + (i % 3) * 0.025, 0), this.stone);
      s.position.set(Math.cos(a) * 0.5, 0.05, Math.sin(a) * 0.5); s.rotation.set(i, i * 2, i * 3); s.scale.y = 0.7; s.castShadow = true;
      group.add(s);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4, l = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.7, 6), this.log);
      l.position.set(Math.cos(a) * 0.14, 0.24, Math.sin(a) * 0.14); l.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); l.castShadow = true;
      group.add(l);
    }
    const ember = new THREE.Mesh(new THREE.CircleGeometry(0.3, 12), new THREE.MeshBasicNodeMaterial({ color: 0xff4a10, transparent: true, opacity: 0 }));
    ember.rotation.x = -Math.PI / 2; ember.position.y = 0.04;
    const light = new THREE.PointLight(0xff8a3c, 0, 22, 1.6);
    light.position.y = 0.7;
    group.add(ember, light);
    const puffs: Puff[] = [];
    for (let i = 0; i < 26; i++) {
      const smoke = i >= 16;
      const mat = new THREE.SpriteNodeMaterial({ map: this.tex, transparent: true, depthWrite: false, blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending, opacity: 0 });
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = 7;
      group.add(sprite);
      puffs.push({ sprite, mat, age: Math.random() * 2, life: smoke ? 3.5 + Math.random() * 2 : 0.5 + Math.random() * 0.5, vx: 0, vz: 0, smoke });
    }
    // Ce qui cuit : posé sur les pierres, au bord des flammes
    const food: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const a = 0.9 + i * 2.1, m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshStandardNodeMaterial({ color: 0x8a6a45, roughness: 0.8 }));
      m.position.set(Math.cos(a) * 0.33, 0.16, Math.sin(a) * 0.33); m.scale.set(1.2, 0.7, 1); m.visible = false; m.castShadow = true;
      food.push(m); group.add(m);
    }
    this.group.add(group);
    return { group, light, puffs, ember, heat: f.lit ? 1 : 0, food };
  }

  update(fires: FireState[], dt: number, t: number, wind: number, daylight: number): void {
    const seen = new Set<number>();
    for (const f of fires) {
      seen.add(f.id);
      let v = this.visuals.get(f.id);
      if (!v) this.visuals.set(f.id, (v = this.create(f)));
      v.heat += ((f.lit ? Math.min(1, 0.45 + f.fuel / 240) : 0) - v.heat) * Math.min(1, dt * 1.5);
      const flick = 0.82 + 0.1 * Math.sin(t * 11 + f.id) + 0.08 * Math.sin(t * 23.7 + f.id * 2);
      v.light.intensity = v.heat * flick * 34;
      (v.ember.material as THREE.MeshBasicNodeMaterial).opacity = v.heat * 0.9;
      v.food.forEach((m, i) => {
        const c = f.cook?.[i];
        m.visible = !!c;
        if (c) { const k = Math.min(1.6, c.t / 60); (m.material as THREE.MeshStandardNodeMaterial).color.setRGB(0.55 - k * 0.3, 0.42 - k * 0.24, 0.27 - k * 0.15); }
      });
      for (const p of v.puffs) {
        p.age += dt;
        if (p.age > p.life) {
          p.age = 0; p.vx = (Math.random() - 0.5) * 0.25; p.vz = (Math.random() - 0.5) * 0.25;
          p.sprite.position.set((Math.random() - 0.5) * 0.3, p.smoke ? 0.9 : 0.12, (Math.random() - 0.5) * 0.3);
        }
        const k = p.age / p.life;
        if (p.smoke) {
          p.sprite.position.x += (p.vx + wind * 0.5) * dt; p.sprite.position.z += p.vz * dt; p.sprite.position.y += 0.9 * dt;
          p.sprite.scale.setScalar(0.5 + k * 1.9);
          const g = 0.2 + 0.25 * daylight;
          p.mat.color.setRGB(g, g, g);
          p.mat.opacity = v.heat * 0.28 * Math.sin(Math.PI * k);
        } else {
          p.sprite.position.x += p.vx * dt; p.sprite.position.z += p.vz * dt; p.sprite.position.y += (1.1 + v.heat * 0.7) * dt;
          p.sprite.scale.setScalar((0.55 - k * 0.38) * (0.6 + v.heat * 0.6));
          p.mat.color.setRGB(1, 0.72 - k * 0.5, 0.22 - k * 0.2);
          p.mat.opacity = v.heat * (1 - k) * 0.9;
        }
      }
    }
    for (const [id, v] of this.visuals) if (!seen.has(id)) { this.group.remove(v.group); this.visuals.delete(id); }
  }

  clear(): void { for (const v of this.visuals.values()) this.group.remove(v.group); this.visuals.clear(); }
}
