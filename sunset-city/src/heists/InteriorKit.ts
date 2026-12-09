import * as THREE from 'three';
import type { RAPIER, Physics } from '../core/Physics';
import { getToonGradient } from '../core/Toon';
import { StaticBatcher } from '../core/StaticBatcher';
import { GLOW_LAYER } from '../world/NightLights';

/**
 * Outils communs aux intérieurs de mission (jalon 8) : porte battante, verre, textures de
 * panneaux et un « maçon » qui empile des blocs fusionnés avec leurs collisions.
 *
 * Les intérieurs ne reçoivent pas l'ombre du soleil (le bâtiment au-dessus les plongerait dans
 * le noir) : leurs matériaux ont leur propre lumière, plus forte quand la boutique est ouverte.
 */

/** Porte battante : un pivot sur le gond, un vantail, et un collider qu'on coupe quand elle est ouverte. */
export class Door {
  readonly pivot = new THREE.Group();
  private angle = 0;
  private target = 0;
  isOpen = false;

  constructor(
    parent: THREE.Object3D,
    hinge: THREE.Vector3,
    width: number,
    height: number,
    private readonly openAngle: number,
    leaf: THREE.Object3D,
    private readonly collider: RAPIER.Collider,
  ) {
    this.pivot.position.copy(hinge);
    leaf.position.x += width / 2;
    leaf.position.y += height / 2;
    this.pivot.add(leaf);
    parent.add(this.pivot);
  }

  set(open: boolean, instant = false): void {
    this.isOpen = open;
    this.target = open ? this.openAngle : 0;
    this.collider.setEnabled(!open);
    if (instant) this.angle = this.target;
    this.pivot.rotation.y = this.angle;
  }

  update(dt: number): void {
    this.angle += (this.target - this.angle) * (1 - Math.exp(-7 * dt));
    this.pivot.rotation.y = this.angle;
  }
}

/**
 * Le maçon : matériaux lumineux (réglés ensemble selon ouvert / fermé), blocs immobiles
 * fusionnés à la fin (`finish`), objets libres. Tout est ajouté sous `root`.
 */
export class Builder {
  readonly root = new THREE.Group();
  /** Plafonniers : jaune chaud boutique ouverte, bleu nuit fermée. */
  readonly lampMat = new THREE.MeshBasicMaterial({ color: '#fff1c8' });
  private readonly glowMats: { mat: THREE.MeshToonMaterial; base: number }[] = [];
  private readonly matCache = new Map<string, THREE.MeshToonMaterial>();
  private readonly batcher = new StaticBatcher();

  constructor(scene: THREE.Scene, readonly physics: Physics, name: string) {
    this.root.name = name;
    scene.add(this.root);
  }

  /** Matériau d'intérieur : un toon qui a sa propre lumière. */
  mat(color: string, glow = 0.25, map?: THREE.Texture): THREE.MeshToonMaterial {
    const key = `${color}|${glow}|${map?.uuid ?? ''}`;
    let m = this.matCache.get(key);
    if (!m) {
      m = new THREE.MeshToonMaterial({ color, gradientMap: getToonGradient(), emissive: color, emissiveIntensity: glow });
      if (map) {
        m.map = map;
        m.emissiveMap = map;
        m.emissive.set('#ffffff');
      }
      this.matCache.set(key, m);
      this.glowMats.push({ mat: m, base: glow });
    }
    return m;
  }

  /** Boîte immobile du décor (fusionnée), avec ou sans collision. */
  block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, material: THREE.Material, collide = true): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.batcher.add(mesh);
    if (collide) this.physics.addStaticBox(mesh.position, { x: (x1 - x0) / 2, y: (y1 - y0) / 2, z: (z1 - z0) / 2 });
  }

  /** Objet immobile déjà construit (un groupe placé et tourné) : fusionné avec le reste. */
  static(obj: THREE.Object3D): void {
    this.batcher.add(obj);
  }

  /** Objet libre (pas fusionné) : ajouté tel quel. */
  add(obj: THREE.Object3D, x: number, y: number, z: number): THREE.Object3D {
    obj.position.set(x, y, z);
    this.root.add(obj);
    return obj;
  }

  /** Fusionne le décor immobile ; plus rien ne reçoit ni ne projette l'ombre du soleil. */
  finish(): void {
    this.batcher.build(this.root);
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.receiveShadow = false;
      m.castShadow = false;
    });
  }

  /** Lumière d'ambiance : forte boutique ouverte, veilleuses fermée. */
  setLevel(open: boolean): void {
    for (const g of this.glowMats) g.mat.emissiveIntensity = g.base * (open ? 1 : 0.4);
    this.lampMat.color.set(open ? '#fff1c8' : '#4a4660');
  }
}

/** Cloche de verre : boîte transparente, sans contour (calque des halos). */
export function glassBox(w: number, h: number, d: number, color = '#cdeeff'): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  m.layers.set(GLOW_LAYER);
  return m;
}

/** Damier deux couleurs (sol de boutique). */
export function checkerTexture(a = '#f3e6cc', b = '#2b2440'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = a;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = b;
  g.fillRect(0, 0, 32, 32);
  g.fillRect(32, 32, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Lames de parquet (sol de boutique chaleureux). */
export function parquetTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const tones = ['#9a6a45', '#8a5d3b', '#a87650', '#7f5535'];
  for (let i = 0; i < 4; i++) {
    g.fillStyle = tones[i];
    g.fillRect(0, i * 16, 64, 16);
    g.fillStyle = '#5b3a29';
    g.fillRect(0, i * 16 + 15, 64, 1);
    g.fillRect(((i * 23) % 48) + 8, i * 16, 1, 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Texte centré sur un fond (panneaux, étiquettes, affiches). */
export function textTexture(text: string, fg: string, bg: string, w: number, h: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = fg;
  g.lineWidth = h * 0.06;
  g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
  g.fillStyle = fg;
  g.font = `${Math.round(h * 0.42)}px Bungee, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + h * 0.03, w * 0.9);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
