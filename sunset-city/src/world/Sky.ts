import * as THREE from 'three';
import { PALETTE } from '../data/palette';

/**
 * Ciel : un grand dôme dégradé qui suit la caméra, avec soleil, lune, étoiles
 * et quelques nuages cartoon. Toutes les couleurs sont pilotées par `TimeOfDay`.
 */
export class Sky {
  readonly group = new THREE.Group();
  readonly uniforms = {
    top: { value: new THREE.Color(PALETTE.skyTop) },
    mid: { value: new THREE.Color(PALETTE.skyMid) },
    low: { value: new THREE.Color(PALETTE.skyLow) },
    horizon: { value: new THREE.Color(PALETTE.skyHorizon) },
    sunDir: { value: new THREE.Vector3(-0.72, 0.36, 0.6).normalize() },
    moonDir: { value: new THREE.Vector3(0.6, 0.5, -0.6).normalize() },
    /** Visibilité des étoiles (0 le jour, 1 la nuit). */
    stars: { value: 0 },
    time: { value: 0 },
  };
  private material: THREE.ShaderMaterial;
  private cloudMat = new THREE.MeshBasicMaterial({ color: '#ffb0a0', fog: false });
  private cloudShadeMat = new THREE.MeshBasicMaterial({ color: '#e07a8f', fog: false });
  private clouds = new THREE.Group();

  constructor() {
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww; // toujours au fond
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 horizon;
        uniform vec3 sunDir; uniform vec3 moonDir; uniform float stars; uniform float time;
        varying vec3 vDir;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = horizon;
          col = mix(col, low, smoothstep(0.0, 0.12, h));
          col = mix(col, mid, smoothstep(0.10, 0.32, h));
          col = mix(col, top, smoothstep(0.30, 0.75, h));
          col = mix(col, horizon * 0.95, smoothstep(0.0, -0.2, h));

          // Étoiles : une grille sur la sphère, une étoile dans quelques cases, qui scintille.
          if (stars > 0.001 && h > 0.02) {
            vec2 uv = vec2(atan(d.z, d.x) * 60.0, asin(h) * 60.0);
            vec2 cell = floor(uv);
            float r = hash(cell);
            if (r > 0.93) {
              vec2 c = vec2(hash(cell + 3.1), hash(cell + 7.7)) * 0.6 + 0.2;
              float dist = length(fract(uv) - c);
              float tw = 0.65 + 0.35 * sin(time * (1.5 + r * 3.0) + r * 40.0);
              float s = smoothstep(0.11 + (r - 0.93) * 1.2, 0.0, dist) * tw;
              col += vec3(1.0, 0.95, 0.85) * s * stars * smoothstep(0.02, 0.25, h);
            }
          }

          // Soleil : disque net + halo chaud.
          float s = dot(d, sunDir);
          float sunUp = smoothstep(-0.12, 0.02, sunDir.y);
          col += vec3(1.0, 0.55, 0.3) * pow(max(s, 0.0), 24.0) * 0.55 * sunUp;
          col = mix(col, vec3(1.0, 0.93, 0.7), smoothstep(0.9965, 0.9975, s) * sunUp);

          // Lune : croissant (disque clair moins un disque décalé) + léger halo.
          float m = dot(d, moonDir);
          float moonUp = smoothstep(-0.05, 0.05, moonDir.y) * stars;
          vec3 side = normalize(cross(moonDir, vec3(0.0, 1.0, 0.0)));
          float cut = dot(d, normalize(moonDir + side * 0.035));
          float disk = smoothstep(0.9985, 0.9989, m) * (1.0 - smoothstep(0.9987, 0.9991, cut) * 0.85);
          col += vec3(0.6, 0.7, 1.0) * pow(max(m, 0.0), 60.0) * 0.25 * moonUp;
          col = mix(col, vec3(1.0, 0.97, 0.86), disk * moonUp);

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
    this.group.add(this.clouds);
  }

  /** Nuages : grappes de sphères aplaties, non éclairées. */
  private addClouds(): void {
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
        const puff = new THREE.Mesh(sphere, i % 3 === 0 ? this.cloudShadeMat : this.cloudMat);
        const r = 10 + rnd() * 10;
        puff.scale.set(r * 1.6, r * 0.55, r);
        puff.position.set((i - puffs / 2) * 14 + rnd() * 6, rnd() * 4 - (i % 3 === 0 ? 3 : 0), rnd() * 8);
        cloud.add(puff);
      }
      cloud.lookAt(0, cloud.position.y, 0);
      this.clouds.add(cloud);
    }
  }

  setCloudColors(light: THREE.Color, shade: THREE.Color): void {
    this.cloudMat.color.copy(light);
    this.cloudShadeMat.color.copy(shade);
  }

  /** Les nuages dérivent très lentement. */
  update(dt: number): void {
    this.clouds.rotation.y += dt * 0.004;
    this.uniforms.time.value += dt;
  }

  /** Le ciel est centré sur la caméra : on ne peut jamais l'atteindre. */
  follow(camera: THREE.Camera): void {
    this.group.position.copy(camera.position);
  }
}
