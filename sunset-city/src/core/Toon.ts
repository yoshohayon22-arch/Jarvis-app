import * as THREE from 'three';

/**
 * Matériaux « toon » (cel-shading) partagés.
 * Un cache par couleur évite de créer des centaines de matériaux identiques
 * et permet au StaticBatcher de fusionner les géométries qui partagent le même matériau.
 */

let gradientMap: THREE.DataTexture | null = null;

/** Rampe d'éclairage en 3 paliers : ombre / mi-teinte / lumière. */
export function getToonGradient(): THREE.DataTexture {
  if (gradientMap) return gradientMap;
  const steps = new Uint8Array([135, 200, 255]);
  gradientMap = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

const cache = new Map<string, THREE.MeshToonMaterial>();

export interface ToonOptions {
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  side?: THREE.Side;
}

/** Retourne un matériau toon (mis en cache) pour une couleur donnée. */
export function toon(color: THREE.ColorRepresentation, opts: ToonOptions = {}): THREE.MeshToonMaterial {
  const key = `${new THREE.Color(color).getHexString()}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.side ?? ''}`;
  let mat = cache.get(key);
  if (!mat) {
    mat = new THREE.MeshToonMaterial({
      color,
      gradientMap: getToonGradient(),
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 1,
      side: opts.side ?? THREE.FrontSide,
    });
    cache.set(key, mat);
  }
  return mat;
}

/** Matériau toon texturé (non mis en cache : chaque texture est unique). */
export function toonTextured(map: THREE.Texture, color: THREE.ColorRepresentation = 0xffffff): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, map, gradientMap: getToonGradient() });
}
