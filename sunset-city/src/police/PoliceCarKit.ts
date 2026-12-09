import * as THREE from 'three';
import { getToonGradient } from '../core/Toon';
import { GLOW_LAYER, NIGHT } from '../world/NightLights';
import { POLICE_COLORS } from '../data/police';
import type { CarParts } from '../vehicles/VintageCarModel';

/**
 * Habillage des voitures de police (jalon 6), posé sur une voiture vintage ordinaire :
 *  - voiture de patrouille : caisse noire, toit et portières blancs, étoile dorée sur les
 *    portières, rampe de gyrophares rouge / bleu sur le toit ;
 *  - voiture banalisée de Harlow : beige, un seul gyrophare rouge posé côté conducteur.
 *
 * Les gyrophares clignotent (double éclat rouge puis bleu, comme dans les films) seulement en
 * poursuite. Leur halo est un petit soleil additif sur le calque lumineux (sans contour cartoon),
 * plus fort la nuit. Aucune vraie lumière : ça ne coûte presque rien.
 */

let haloTexture: THREE.CanvasTexture | null = null;

/** Disque flou blanc (teinté par le matériau). */
function halo(): THREE.CanvasTexture {
  if (haloTexture) return haloTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  haloTexture = new THREE.CanvasTexture(c);
  return haloTexture;
}

const toonMat = (color: string) => new THREE.MeshToonMaterial({ color, gradientMap: getToonGradient() });

interface Flasher {
  mat: THREE.MeshToonMaterial;
  glow: THREE.SpriteMaterial;
  color: THREE.Color;
  /** Phase dans le cycle (0 = rouge, 0,5 = bleu). */
  phase: number;
}

export class PoliceCarKit {
  private flashers: Flasher[] = [];
  private on = false;
  private t = Math.random() * 2;

  constructor(parts: CarParts, readonly harlow: boolean) {
    const tilt = parts.tilt;
    if (!harlow) {
      // Portières blanches et étoile dorée (de chaque côté).
      const door = toonMat(POLICE_COLORS.door);
      const gold = toonMat('#e0b040');
      for (const side of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.34, 0.04), door);
        panel.position.set(-0.35, 0.74, side * 0.955);
        tilt.add(panel);
        const star = new THREE.Mesh(starGeometry(), gold);
        star.position.set(-0.3, 0.74, side * 0.985);
        star.rotation.y = side > 0 ? 0 : Math.PI;
        tilt.add(star);
      }
      // Rampe de gyrophares.
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 1.25), toonMat('#c9ced8'));
      base.position.set(-0.35, 1.645, 0);
      tilt.add(base);
      this.dome(tilt, -0.35, 1.72, -0.36, '#ff2a3d', 0);
      this.dome(tilt, -0.35, 1.72, 0.36, '#2f6bff', 0.5);
    } else {
      // Harlow : un gyrophare amovible posé sur le toit, côté conducteur.
      this.dome(tilt, 0.15, 1.68, -0.45, '#ff2a3d', 0);
    }
  }

  private dome(parent: THREE.Object3D, x: number, y: number, z: number, color: string, phase: number): void {
    const mat = new THREE.MeshToonMaterial({
      color, gradientMap: getToonGradient(), emissive: color, emissiveIntensity: 0.15,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.2, 1.3), mat);
    dome.position.set(x, y - 0.04, z);
    parent.add(dome);
    const glow = new THREE.SpriteMaterial({
      map: halo(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false,
    });
    const sprite = new THREE.Sprite(glow);
    sprite.scale.setScalar(2.6);
    sprite.position.set(x, y + 0.05, z);
    sprite.layers.set(GLOW_LAYER);
    parent.add(sprite);
    this.flashers.push({ mat, glow, color: new THREE.Color(color), phase });
  }

  /** Gyrophares allumés (poursuite) ou éteints (patrouille tranquille). */
  setFlashing(on: boolean): void {
    this.on = on;
  }

  update(dt: number): void {
    this.t += dt;
    const night = NIGHT.value;
    for (const f of this.flashers) {
      let k = 0;
      if (this.on) {
        // Cycle de 0,8 s : deux éclats brefs pour une couleur, puis deux pour l'autre.
        const p = (this.t / 0.8 + f.phase) % 1;
        k = (p < 0.12 || (p > 0.2 && p < 0.32)) ? 1 : 0;
        if (this.harlow) k = Math.sin(this.t * 9) > 0.2 ? 1 : 0;
      }
      f.mat.emissiveIntensity = 0.15 + k * 2.2;
      f.glow.opacity = k * (0.45 + night * 0.55);
    }
  }
}

/** Étoile à cinq branches, plate (insigne de la police). */
function starGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.15 : 0.065;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
}
