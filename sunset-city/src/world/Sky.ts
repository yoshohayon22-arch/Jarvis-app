import * as THREE from 'three';
import { PALETTE } from '../data/palette';

/**
 * Ciel dégradé « coucher de soleil » : un grand dôme qui suit la caméra,
 * avec un soleil stylisé et quelques nuages cartoon roses.
 */
export class Sky {
  readonly group = new THREE.Group();
  private material: THREE.ShaderMaterial;

  constructor(sunDirection: THREE.Vector3) {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        top: { value: new THREE.Color(PALETTE.skyTop) },
        mid: { value: new THREE.Color(PALETTE.skyMid) },
        low: { value: new THREE.Color(PALETTE.skyLow) },
        horizon: { value: new THREE.Color(PALETTE.skyHorizon) },
        sunDir: { value: sunDirection.clone().normalize() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww; // toujours au fond
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 horizon; uniform vec3 sunDir;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = horizon;
          col = mix(col, low, smoothstep(0.0, 0.12, h));
          col = mix(col, mid, smoothstep(0.10, 0.32, h));
          col = mix(col, top, smoothstep(0.30, 0.75, h));
          col = mix(col, horizon * 0.95, smoothstep(0.0, -0.2, h));
          // Soleil : disque net + halo chaud.
          float s = dot(normalize(vDir), sunDir);
          col += vec3(1.0, 0.55, 0.3) * pow(max(s, 0.0), 24.0) * 0.55;
          col = mix(col, vec3(1.0, 0.93, 0.7), smoothstep(0.9965, 0.9975, s));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), this.material);
    dome.renderOrder = -1;
    dome.frustumCulled = false;
    this.group.add(dome);
    this.addClouds();
  }

  /** Nuages : grappes de sphères aplaties, non éclairées, couleur pêche. */
  private addClouds(): void {
    const mat = new THREE.MeshBasicMaterial({ color: '#ffb0a0', fog: false });
    const matShade = new THREE.MeshBasicMaterial({ color: '#e07a8f', fog: false });
    const sphere = new THREE.SphereGeometry(1, 12, 8);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let c = 0; c < 9; c++) {
      const cloud = new THREE.Group();
      const angle = (c / 9) * Math.PI * 2 + rnd() * 0.4;
      const dist = 380;
      cloud.position.set(Math.cos(angle) * dist, 70 + rnd() * 60, Math.sin(angle) * dist);
      const puffs = 4 + Math.floor(rnd() * 3);
      for (let i = 0; i < puffs; i++) {
        const puff = new THREE.Mesh(sphere, i % 3 === 0 ? matShade : mat);
        const r = 10 + rnd() * 10;
        puff.scale.set(r * 1.6, r * 0.55, r);
        puff.position.set((i - puffs / 2) * 14 + rnd() * 6, rnd() * 4 - (i % 3 === 0 ? 3 : 0), rnd() * 8);
        cloud.add(puff);
      }
      cloud.lookAt(0, cloud.position.y, 0);
      this.group.add(cloud);
    }
  }

  /** Le ciel est centré sur la caméra : on ne peut jamais l'atteindre. */
  follow(camera: THREE.Camera): void {
    this.group.position.copy(camera.position);
  }
}
