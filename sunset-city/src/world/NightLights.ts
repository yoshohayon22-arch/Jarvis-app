import * as THREE from 'three';

/**
 * Tout ce qui s'allume la nuit : néons, halos d'enseignes, ampoules des lampadaires,
 * flaques de lumière au sol, vitrines et fenêtres.
 *
 * Une seule valeur pilote l'ensemble : `NIGHT.value`, de 0 (plein jour) à 1 (nuit noire),
 * calculée par `TimeOfDay`. Les shaders la lisent directement (uniform partagé), les autres
 * matériaux sont mis à jour par `updateNightMaterials()`.
 *
 * Les halos sont des effets « additifs » (on ajoute de la lumière à l'image) : ils vivent sur
 * le calque GLOW_LAYER, que le rendu cartoon exclut de la passe des contours.
 */

/** Uniforms partagés par tous les shaders lumineux. */
export const NIGHT = { value: 0 };
export const TIME = { value: 0 };
export const GLOW_LAYER = 1;

/* ------------------------------------------------------------------ */
/* Matériaux classiques pilotés par la nuit                             */
/* ------------------------------------------------------------------ */

const emissiveMats: { mat: THREE.MeshToonMaterial; intensity: number }[] = [];
const basicMats: { mat: THREE.MeshBasicMaterial; base: THREE.Color; day: number; night: number }[] = [];

/** Le matériau gagne une lumière propre (`color`) la nuit : vitrines éclairées de l'intérieur. */
export function registerNightEmissive(mat: THREE.MeshToonMaterial, color: THREE.ColorRepresentation, intensity: number): void {
  mat.emissive.set(color);
  mat.emissiveIntensity = 0;
  emissiveMats.push({ mat, intensity });
}

/** Matériau non éclairé dont la luminosité passe de `day` à `night` (néons, ampoules). */
export function registerNightBrightness(mat: THREE.MeshBasicMaterial, day: number, night: number): void {
  basicMats.push({ mat, base: mat.color.clone(), day, night });
}

export function updateNightMaterials(night: number): void {
  NIGHT.value = night;
  for (const e of emissiveMats) e.mat.emissiveIntensity = e.intensity * night;
  for (const b of basicMats) b.mat.color.copy(b.base).multiplyScalar(THREE.MathUtils.lerp(b.day, b.night, night));
}

/* ------------------------------------------------------------------ */
/* Tubes de néon autour des enseignes                                   */
/* ------------------------------------------------------------------ */

/**
 * Les tubes sont de fines baguettes posées autour des enseignes. Ils sont rassemblés en un seul
 * maillage à couleurs par sommet : un seul appel de dessin pour tous les néons de la ville.
 */
export class NeonCollector {
  private meshes: { mesh: THREE.Mesh; color: THREE.Color }[] = [];

  /** Encadre une enseigne de largeur `w` et hauteur `h` (repère local du parent, face vers +Z). */
  frame(parent: THREE.Object3D, w: number, h: number, z: number, color: THREE.ColorRepresentation): void {
    const t = 0.07;
    const c = new THREE.Color(color);
    const bars: [number, number, number, number][] = [
      [w + t, t, 0, h / 2], [w + t, t, 0, -h / 2], [t, h, -w / 2, 0], [t, h, w / 2, 0],
    ];
    for (const [bw, bh, x, y] of bars) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, t));
      m.position.set(x, y, z);
      m.userData.skipBatch = true;
      parent.add(m);
      this.meshes.push({ mesh: m, color: c });
    }
  }

  /** Un tube droit de `w` × `h`, centré en (x, y, z) dans le repère du parent (casinos du Strip). */
  tube(parent: THREE.Object3D, w: number, h: number, x: number, y: number, z: number, color: THREE.ColorRepresentation): void {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.09));
    m.position.set(x, y, z);
    m.userData.skipBatch = true;
    parent.add(m);
    this.meshes.push({ mesh: m, color: new THREE.Color(color) });
  }

  build(scene: THREE.Scene): void {
    if (this.meshes.length === 0) return;
    const geos: THREE.BufferGeometry[] = [];
    for (const { mesh, color } of this.meshes) {
      mesh.updateWorldMatrix(true, false);
      const g = mesh.geometry.toNonIndexed();
      g.deleteAttribute('uv');
      g.applyMatrix4(mesh.matrixWorld);
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geos.push(g);
      mesh.geometry.dispose();
    }
    const merged = mergeSimple(geos);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    // Le jour : tubes de verre éteints (teinte pâle) ; la nuit : couleur saturée et lumineuse.
    registerNightBrightness(mat, 0.55, 1.9);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    this.meshes = [];
  }
}

/** Fusion de géométries non indexées ayant les mêmes attributs. */
function mergeSimple(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const names = Object.keys(geos[0].attributes);
  const out = new THREE.BufferGeometry();
  for (const name of names) {
    const size = geos[0].attributes[name].itemSize;
    const total = geos.reduce((n, g) => n + g.attributes[name].array.length, 0);
    const arr = new Float32Array(total);
    let offset = 0;
    for (const g of geos) {
      arr.set(g.attributes[name].array as Float32Array, offset);
      offset += g.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  out.computeBoundingSphere();
  geos.forEach((g) => g.dispose());
  return out;
}

/* ------------------------------------------------------------------ */
/* Halos autour des enseignes                                           */
/* ------------------------------------------------------------------ */

interface HaloSpec {
  /** Point d'ancrage dans le bâtiment : sa matrice monde est lue au moment de construire. */
  anchor: THREE.Object3D;
  color: THREE.Color;
  inner: THREE.Vector2;
}

/**
 * Halo coloré derrière chaque enseigne (rectangle aux bords très doux). Les enseignes
 * s'allument une à une à la tombée de la nuit, avec un petit grésillement de néon.
 */
export class HaloCollector {
  private specs: HaloSpec[] = [];

  /** Halo autour d'un panneau `w` × `h`, dans le repère local du parent, juste derrière la face avant. */
  add(parent: THREE.Object3D, w: number, h: number, z: number, color: THREE.ColorRepresentation): void {
    const W = w + 2.4;
    const H = h + 1.8;
    const anchor = new THREE.Object3D();
    anchor.position.set(0, 0, z);
    anchor.scale.set(W, H, 1);
    parent.add(anchor);
    this.specs.push({ anchor, color: new THREE.Color(color), inner: new THREE.Vector2(w / W, h / H) });
  }

  build(scene: THREE.Scene): void {
    const n = this.specs.length;
    if (n === 0) return;
    const geo = new THREE.PlaneGeometry(1, 1);
    const inner = new Float32Array(n * 2);
    const seeds = new Float32Array(n);
    let s = 17;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const mesh = new THREE.InstancedMesh(geo, haloMaterial(), n);
    this.specs.forEach((spec, i) => {
      const a = spec.anchor;
      a.updateWorldMatrix(true, false);
      mesh.setMatrixAt(i, a.matrixWorld);
      mesh.setColorAt(i, spec.color);
      inner[i * 2] = spec.inner.x;
      inner[i * 2 + 1] = spec.inner.y;
      seeds[i] = rnd();
      a.removeFromParent();
    });
    geo.setAttribute('aInner', new THREE.InstancedBufferAttribute(inner, 2));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    finishGlow(mesh, scene);
    this.specs = [];
  }
}

function finishGlow(mesh: THREE.InstancedMesh, scene: THREE.Scene): void {
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.layers.set(GLOW_LAYER);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  scene.add(mesh);
}

/** Effet additif commun : n'écrit pas la profondeur, ignoré par le brouillard. */
function additive(vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: NIGHT, uTime: TIME, ...uniforms },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

function haloMaterial(): THREE.ShaderMaterial {
  return additive(
    /* glsl */ `
      attribute vec2 aInner;
      attribute float aSeed;
      varying vec2 vUv; varying vec3 vColor; varying vec2 vInner; varying float vSeed;
      void main() {
        vUv = uv; vInner = aInner; vSeed = aSeed;
        vColor = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    /* glsl */ `
      uniform float uNight; uniform float uTime;
      varying vec2 vUv; varying vec3 vColor; varying vec2 vInner; varying float vSeed;
      void main() {
        vec2 p = abs(vUv - 0.5) * 2.0;
        vec2 q = max(p - vInner, 0.0) / max(1.0 - vInner, vec2(0.001));
        float d = length(q);
        float a = pow(max(1.0 - d, 0.0), 2.2);
        // Chaque enseigne a son propre seuil d'allumage, et grésille pendant qu'elle s'allume.
        float t = 0.15 + vSeed * 0.6;
        float on = smoothstep(t, t + 0.06, uNight);
        float flickering = step(abs(uNight - t - 0.03), 0.05);
        float blink = step(0.35, fract(sin(floor(uTime * 15.0) * 12.9898 + vSeed * 78.233) * 43758.5453));
        on *= mix(1.0, blink, flickering);
        gl_FragColor = vec4(vColor, a * on * 0.55);
      }`,
  );
}

/* ------------------------------------------------------------------ */
/* Lampadaires : halo des ampoules et flaques de lumière au sol         */
/* ------------------------------------------------------------------ */

/** Petits soleils autour des ampoules (toujours face à la caméra). */
export function createBulbGlows(scene: THREE.Scene, positions: THREE.Vector3[], color: THREE.ColorRepresentation, size: number): void {
  if (positions.length === 0) return;
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    additive(
      /* glsl */ `
        uniform float uSize;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += position.xy * uSize;
          gl_Position = projectionMatrix * mv;
        }`,
      /* glsl */ `
        uniform float uNight; uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float a = pow(max(1.0 - d, 0.0), 2.5);
          gl_FragColor = vec4(uColor, a * uNight * 0.9);
        }`,
      { uSize: { value: size }, uColor: { value: new THREE.Color(color) } },
    ),
    positions.length,
  );
  positions.forEach((p, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
  finishGlow(mesh, scene);
}

/** Disques de lumière chaude posés au sol sous les lampadaires (fausses lumières, gratuites). */
export function createLightPools(scene: THREE.Scene, positions: THREE.Vector3[], color: THREE.ColorRepresentation, radius: number): void {
  if (positions.length === 0) return;
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    additive(
      /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      /* glsl */ `
        uniform float uNight; uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          // Bord net façon dessin animé + léger dégradé vers l'extérieur.
          float a = (1.0 - smoothstep(0.82, 1.0, d)) * mix(0.55, 0.28, d);
          gl_FragColor = vec4(uColor, a * uNight);
        }`,
      { uColor: { value: new THREE.Color(color) } },
    ),
    positions.length,
  );
  positions.forEach((p, i) => mesh.setMatrixAt(i, new THREE.Matrix4().compose(
    p, new THREE.Quaternion(), new THREE.Vector3(radius * 2, 1, radius * 2),
  )));
  finishGlow(mesh, scene);
}

/* ------------------------------------------------------------------ */
/* Fenêtres allumées                                                    */
/* ------------------------------------------------------------------ */

/**
 * Ajoute à un matériau toon instancié une lumière intérieure par instance :
 * l'attribut `aLit` donne le seuil d'allumage (0 à 1 ; > 1 = jamais allumée).
 * Les fenêtres s'allument progressivement au crépuscule, pas toutes en même temps.
 */
export function addWindowLights(mat: THREE.MeshToonMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = NIGHT;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLit;\nvarying float vLit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying float vLit;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          // Partie entière : 0 = lampe chaude, 1 = lueur bleutée de télévision.
          float tv = step(1.0, vLit) * step(vLit, 1.99);
          float threshold = fract(vLit);
          float on = smoothstep(threshold, threshold + 0.04, uNight) * step(vLit, 1.99);
          vec3 lamp = mix(vec3(1.0, 0.74, 0.4), vec3(0.55, 0.72, 1.0), tv);
          totalEmissiveRadiance += lamp * on * 1.15;
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'window-lights';
}
