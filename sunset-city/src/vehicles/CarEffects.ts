import * as THREE from 'three';
import { getToonGradient } from '../core/Toon';
import { GLOW_LAYER, NIGHT } from '../world/NightLights';

/**
 * Effets visuels des voitures :
 *  - bouffées de fumée cartoon (gris foncé pour un moteur abîmé, blanc pour les pneus qui
 *    patinent) : des boules toon qui gonflent puis se dégonflent, sans transparence ;
 *  - faisceaux des phares, visibles la nuit (cônes additifs en dégradé, calque des halos).
 *
 * Toute la fumée de la ville est UN seul maillage instancié (un appel de dessin).
 */
const MAX_PUFFS = 160;

interface Puff {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  spin: number;
}

export class CarSmoke {
  private mesh: THREE.InstancedMesh;
  private puffs: Puff[] = [];
  private next = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private zero = new THREE.Matrix4().makeScale(0, 0, 0);
  private color = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.IcosahedronGeometry(0.5, 1);
    const mat = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: getToonGradient() });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PUFFS);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    for (let i = 0; i < MAX_PUFFS; i++) {
      this.mesh.setMatrixAt(i, this.zero);
      this.mesh.setColorAt(i, this.color.set('#ffffff'));
      this.puffs.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), age: 1, life: 1, size: 0, spin: 0 });
    }
    scene.add(this.mesh);
  }

  /** Une bouffée de fumée. `dark` : fumée de moteur (grise) ; sinon fumée de pneus (blanche). */
  emit(pos: THREE.Vector3, vel: THREE.Vector3, size: number, dark: boolean): void {
    const i = this.next;
    this.next = (this.next + 1) % MAX_PUFFS;
    const p = this.puffs[i];
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.age = 0;
    p.life = dark ? 1.4 : 0.9;
    p.size = size;
    p.spin = Math.random() * Math.PI;
    this.mesh.setColorAt(i, this.color.set(dark ? '#5d5a66' : '#f4efe6'));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number): void {
    for (let i = 0; i < MAX_PUFFS; i++) {
      const p = this.puffs[i];
      if (p.age >= p.life) continue;
      p.age += dt;
      if (p.age >= p.life) {
        this.mesh.setMatrixAt(i, this.zero);
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.exp(-1.5 * dt));
      p.vel.y += 0.6 * dt;
      // Gonfle vite, puis se dégonfle : silhouette de « nuage de BD ».
      const k = p.age / p.life;
      const scale = p.size * Math.sin(Math.min(1, k * 1.15) * Math.PI) * (0.6 + k);
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.spin + k);
      this.m.compose(p.pos, this.q, this.s.setScalar(Math.max(0.001, scale)));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ */
/* Faisceaux des phares                                                 */
/* ------------------------------------------------------------------ */

let beamGeometry: THREE.BufferGeometry | null = null;
let beamMaterial: THREE.MeshBasicMaterial | null = null;

/** Cône de lumière en dégradé (lumineux au phare, noir — donc invisible en additif — au bout). */
function beam(): { geo: THREE.BufferGeometry; mat: THREE.MeshBasicMaterial } {
  if (!beamGeometry) {
    const length = 11;
    const geo = new THREE.ConeGeometry(2.4, length, 20, 1, true);
    // Pointe au phare, ouverture vers l'avant (+X), légèrement plongeante.
    geo.translate(0, -length / 2, 0).rotateZ(Math.PI / 2).rotateZ(-0.06);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color('#ffe7a8');
    for (let i = 0; i < pos.count; i++) {
      const k = Math.max(0, 1 - pos.getX(i) / length) ** 1.6 * 0.22;
      colors.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    beamGeometry = geo;
  }
  if (!beamMaterial) {
    beamMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, fog: false, opacity: 0,
    });
  }
  return { geo: beamGeometry, mat: beamMaterial };
}

/** Ajoute un faisceau à chaque phare (il disparaît avec le phare s'il casse). */
export function addHeadlightBeams(lamps: THREE.Mesh[]): void {
  const { geo, mat } = beam();
  for (const lamp of lamps) {
    const b = new THREE.Mesh(geo, mat);
    b.layers.set(GLOW_LAYER);
    b.frustumCulled = true;
    lamp.add(b);
  }
}

/** La nuit tombe : les faisceaux apparaissent. */
export function updateHeadlightBeams(): void {
  if (beamMaterial) beamMaterial.opacity = THREE.MathUtils.smoothstep(NIGHT.value, 0.25, 0.75);
}
