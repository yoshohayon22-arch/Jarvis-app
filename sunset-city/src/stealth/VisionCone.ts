import * as THREE from 'three';
import { RAPIER, type Physics } from '../core/Physics';
import { GLOW_LAYER } from '../world/NightLights';

/**
 * Cône de vision dessiné au sol : un éventail translucide qui s'arrête sur les obstacles
 * (bennes, caisses, murs, voitures) grâce à quelques rayons Rapier. On voit donc
 * exactement où se cacher : l'« ombre » d'une caisse dans le cône est une cachette.
 *
 * Couleur selon l'état : crème (calme), jaune (« ? » soupçon), rouge (« ! » alerte).
 * Il est sur le calque des halos : pas de contour cartoon, pas d'ombre portée.
 */

const RAYS = 22;
/** Groupes ignorés par les rayons : piétons (0x0002) et gardes (0x0008). */
const SIGHT_GROUPS = (0xffff << 16) | (0xffff & ~0x000a);

export const CONE_COLORS = {
  calm: new THREE.Color('#fff1c9'),
  suspicious: new THREE.Color('#ffd23f'),
  alert: new THREE.Color('#ff3b4f'),
};

const vertexShader = /* glsl */ `
  attribute float aFade;
  varying float vFade;
  void main() {
    vFade = aFade;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vFade;
  void main() {
    // Plus dense près du garde, qui s'efface vers le bout du cône.
    gl_FragColor = vec4(uColor, uOpacity * (0.35 + 0.65 * vFade));
  }`;

export class VisionCone {
  readonly mesh: THREE.Mesh;
  private readonly geo: THREE.BufferGeometry;
  private readonly pos: THREE.BufferAttribute;
  private readonly mat: THREE.ShaderMaterial;
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  /** Distance libre dans chaque direction (rayons). */
  private readonly reach = new Float32Array(RAYS + 1);
  private refresh = 0;
  private color = CONE_COLORS.calm.clone();
  /** Visibilité voulue (0 = caché, 1 = visible) : fondu doux. */
  private shown = 0;
  target = 1;

  constructor(scene: THREE.Scene, private readonly physics: Physics, private readonly floor: number) {
    this.geo = new THREE.BufferGeometry();
    // Centre + RAYS+1 points sur l'arc ; triangles en éventail.
    const count = RAYS + 2;
    this.pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.pos.setUsage(THREE.DynamicDrawUsage);
    const fade = new Float32Array(count);
    fade[0] = 1;
    const index: number[] = [];
    for (let i = 0; i < RAYS; i++) index.push(0, i + 1, i + 2);
    this.geo.setAttribute('position', this.pos);
    this.geo.setAttribute('aFade', new THREE.BufferAttribute(fade, 1));
    this.geo.setIndex(index);
    this.mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { uColor: { value: this.color }, uOpacity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.layers.set(GLOW_LAYER);
    scene.add(this.mesh);
  }

  /**
   * Met à jour l'éventail : origine (au sol), direction (angle « personnage » : 0 = +Z),
   * demi-angle et portée. `rayHeight` = hauteur des rayons qui coupent le cône.
   */
  update(dt: number, x: number, z: number, facing: number, halfFov: number, range: number,
    state: 'calm' | 'suspicious' | 'alert', rayHeight: number, exclude?: RAPIER.Collider): void {
    this.shown = THREE.MathUtils.damp(this.shown, this.target, 6, dt);
    this.mesh.visible = this.shown > 0.01;
    this.color.lerp(CONE_COLORS[state], 1 - Math.exp(-8 * dt));
    const opacity = state === 'alert' ? 0.42 : state === 'suspicious' ? 0.36 : 0.26;
    this.mat.uniforms.uOpacity.value = opacity * this.shown;
    if (!this.mesh.visible) return;

    // Les rayons ne sont relancés que 12 fois par seconde (ça suffit à l'œil).
    this.refresh -= dt;
    const recast = this.refresh <= 0;
    if (recast) this.refresh = 1 / 12;
    const y = this.floor + 0.03;
    const arr = this.pos.array as Float32Array;
    arr[0] = x;
    arr[1] = y;
    arr[2] = z;
    for (let i = 0; i <= RAYS; i++) {
      const a = facing - halfFov + (2 * halfFov * i) / RAYS;
      const dx = Math.sin(a);
      const dz = Math.cos(a);
      if (recast) {
        this.ray.origin = { x, y: this.floor + rayHeight, z };
        this.ray.dir = { x: dx, y: 0, z: dz };
        const hit = this.physics.world.castRay(this.ray, range, true, undefined, SIGHT_GROUPS, exclude);
        this.reach[i] = hit ? Math.max(0.3, hit.timeOfImpact) : range;
      }
      const r = this.reach[i];
      arr[(i + 1) * 3] = x + dx * r;
      arr[(i + 1) * 3 + 1] = y;
      arr[(i + 1) * 3 + 2] = z + dz * r;
    }
    this.pos.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}

export { SIGHT_GROUPS };
