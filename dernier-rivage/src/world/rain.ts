import * as THREE from 'three/webgpu';

const COUNT = 2600, BOX = 26, HEIGHT = 18;

/** Pluie tropicale : des traits qui tombent dans un volume centré sur le joueur. */
export class Rain {
  readonly mesh: THREE.LineSegments;
  private pos = new Float32Array(COUNT * 6);
  private seeds = new Float32Array(COUNT * 3);

  constructor() {
    for (let i = 0; i < COUNT * 3; i++) this.seeds[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const mat = new THREE.LineBasicNodeMaterial({ color: 0xc8d6e0, transparent: true, opacity: 0.32, depthWrite: false });
    this.mesh = new THREE.LineSegments(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 6;
  }

  update(t: number, intensity: number, wind: number, cam: THREE.Vector3, light: number): void {
    this.mesh.visible = intensity > 0.03;
    if (!this.mesh.visible) return;
    const n = Math.floor(COUNT * Math.min(1, intensity));
    const speed = 21, slant = wind * 0.35, len = 0.7;
    for (let i = 0; i < n; i++) {
      const sx = this.seeds[i * 3], sy = this.seeds[i * 3 + 1], sz = this.seeds[i * 3 + 2];
      const fall = (sy * HEIGHT + t * speed * (0.8 + sx * 0.4)) % HEIGHT;
      const y = cam.y + HEIGHT * 0.6 - fall;
      // Les gouttes restent dans une boîte qui suit la caméra, sans jamais « sauter »
      const x = cam.x + ((((sx * BOX - cam.x + slant * fall) % BOX) + BOX) % BOX) - BOX / 2;
      const z = cam.z + ((((sz * BOX - cam.z) % BOX) + BOX) % BOX) - BOX / 2;
      const k = i * 6;
      this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
      this.pos[k + 3] = x + slant * len; this.pos[k + 4] = y + len; this.pos[k + 5] = z;
    }
    this.mesh.geometry.setDrawRange(0, n * 2);
    this.mesh.geometry.getAttribute('position').needsUpdate = true;
    (this.mesh.material as THREE.LineBasicNodeMaterial).opacity = 0.12 + 0.24 * light;
  }
}
