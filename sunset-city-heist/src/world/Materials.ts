// Bibliothèque de matériaux PBR. Chaque matériau a un nom (« terrazzo », « marble »…)
// et une taille de motif en mètres : les UV des décors sont calculées en coordonnées
// monde, donc une texture garde la même échelle sur tous les murs et sols.
//
// Les matériaux sont dupliqués par « zone » (pièce) pour recevoir la sonde de
// lumière de leur pièce (voir Probes.ts).

import * as THREE from 'three';
import type { Assets } from '../core/Assets';

export interface MaterialDef {
  tex?: string;          // identifiant de texture Poly Haven (KTX2)
  tile?: number;         // taille du motif en mètres
  color?: THREE.ColorRepresentation;
  roughness?: number;    // multiplicateur de la carte de rugosité (ou valeur fixe)
  metalness?: number;
  normalScale?: number;
  envIntensity?: number;
  physical?: Partial<THREE.MeshPhysicalMaterialParameters>;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
}

// Le catalogue de la villa : tous les matériaux d'architecture et d'extérieur.
export const MATERIALS: Record<string, MaterialDef> = {
  terrazzo: { tex: 'terrazzo_tiles', tile: 1.6, roughness: 0.55, color: '#f4efe6' },
  marble: { tex: 'marble_tiles', tile: 2.4, roughness: 0.45 },
  parquet: { tex: 'herringbone_parquet', tile: 1.8, roughness: 0.8 },
  plaster: { tex: 'white_plaster_02', tile: 3.0, color: '#efe9de', roughness: 1.0, normalScale: 0.6, envIntensity: 1.3 },
  // Plafond : gain d'indirect élevé pour compenser les rebonds multiples que la sonde
  // (un seul point au centre de la pièce) ne capte pas — un plafond blanc n'est jamais noir.
  ceiling: { tex: 'white_plaster_02', tile: 3.0, color: '#f3efe6', roughness: 1.0, normalScale: 0.4, envIntensity: 2.4 },
  stucco: { tex: 'white_stucco', tile: 3.0, color: '#f2ebdd', roughness: 1.0 },
  stone: { tex: 'stacked_stone_wall', tile: 2.4, color: '#d8cfc0', roughness: 1.0, normalScale: 1.4 },
  teak: { tex: 'teak_veneer', tile: 1.4, roughness: 0.75, color: '#c9a483' },
  walnut: { tex: 'black_walnut_veneer_01', tile: 1.2, roughness: 0.7 },
  patio: { tex: 'patio_tiles', tile: 2.6, color: '#efe6d6', roughness: 1.0 },
  poolTile: { tex: 'blue_floor_tiles_01', tile: 1.2, roughness: 0.6, color: '#a9d8e8' },
  grass: { tex: 'leafy_grass', tile: 3.5, color: '#c4cf9c', roughness: 1.0 },
  gravel: { tex: 'gravel_floor', tile: 2.5, roughness: 1.0, color: '#e8ddcc' },
  hill: { tex: 'aerial_grass_rock', tile: 90, roughness: 1.0, color: '#c8c09a' },
  rock: { tex: 'rock_wall_08', tile: 6, roughness: 1.0, color: '#d6cbb8' },
  sand: { tex: 'coast_sand_01', tile: 8, roughness: 1.0 },
  rug: { tex: 'quatrefoil_jacquard_fabric', tile: 0.9, roughness: 1.0, color: '#9a7466' },
  palmBark: { tex: 'palm_bark', tile: 1.0, roughness: 1.0 },
  leather: { tex: 'brown_leather', tile: 0.25, color: '#2a2522', roughness: 0.75, normalScale: 0.8 },
  wool: { tex: 'poly_wool_herringbone', tile: 0.18, color: '#3a3f4a', roughness: 1.0 },

  // Matériaux sans texture
  frameMetal: { color: '#3b342c', metalness: 1, roughness: 0.38 },
  brass: { color: '#c9a25a', metalness: 1, roughness: 0.28 },
  chrome: { color: '#e8e8e8', metalness: 1, roughness: 0.12 },
  blackPaint: { color: '#141414', roughness: 0.5 },
  whitePaint: { color: '#efeae0', roughness: 0.55 },
  roofTop: { tex: 'gravel_floor', tile: 2, color: '#b8ada0', roughness: 1.0 },
  fabricCream: { color: '#e9dfcc', roughness: 0.95 },
  fabricOlive: { color: '#6b6a3c', roughness: 0.95 },
  fabricMustard: { color: '#b98a2e', roughness: 0.95 },
  linen: { color: '#f1ece2', roughness: 1.0 },
  fireBlack: { color: '#0d0b0a', roughness: 0.9 },
  glass: {
    color: '#ffffff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.14,
    physical: { ior: 1.5, specularIntensity: 1, reflectivity: 0.5 },
  },
  water: {
    color: '#0b4a5c', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.72,
    physical: { ior: 1.33, specularIntensity: 1 },
  },
  sea: { color: '#16384a', roughness: 0.18, metalness: 0 },
  canvasWhite: { color: '#f5f1e8', roughness: 0.9 },
  pedestal: { tex: 'marble_tiles', tile: 3.0, roughness: 0.35, color: '#f7f4ee' },
};

/** Taille du motif d'un matériau (pour générer les UV). */
export function tileOf(key: string): number {
  return MATERIALS[key]?.tile ?? 1;
}

export class MaterialLib {
  private base = new Map<string, THREE.MeshStandardMaterial>();
  /** Matériaux par zone : clé = uuid du matériau source + zone. */
  private zoned = new Map<string, THREE.Material>();
  /** Tous les matériaux créés pour une zone (pour y brancher la sonde). */
  readonly byZone = new Map<string, Set<THREE.Material>>();
  readonly procedural = new Map<string, THREE.Texture>();

  constructor(private assets: Assets) {}

  /** Précharge toutes les textures nécessaires aux matériaux demandés. */
  async preload(keys: string[]): Promise<void> {
    await Promise.all(
      keys.map(async (k) => {
        if (!this.base.has(k)) this.base.set(k, await this.create(k));
      }),
    );
  }

  private async create(key: string): Promise<THREE.MeshStandardMaterial> {
    const d = MATERIALS[key];
    if (!d) throw new Error(`Matériau inconnu : ${key}`);
    const params: THREE.MeshPhysicalMaterialParameters = {
      color: d.color ?? '#ffffff',
      roughness: d.roughness ?? 0.8,
      metalness: d.metalness ?? 0,
      transparent: d.transparent ?? false,
      opacity: d.opacity ?? 1,
      side: d.side ?? THREE.FrontSide,
      envMapIntensity: d.envIntensity ?? 1,
    };
    if (d.emissive) {
      params.emissive = new THREE.Color(d.emissive);
      params.emissiveIntensity = d.emissiveIntensity ?? 1;
    }
    if (d.tex && this.assets.manifest.textures[d.tex]) {
      const t = await this.assets.textureSet(d.tex);
      params.map = t.map;
      params.normalMap = t.normalMap;
      params.normalScale = new THREE.Vector2(d.normalScale ?? 1, d.normalScale ?? 1);
      params.roughnessMap = t.arm;
      if (!t.armIsRoughOnly) {
        params.aoMap = t.arm;
        params.aoMapIntensity = 0.8;
        if ((d.metalness ?? 0) > 0) params.metalnessMap = t.arm;
      }
    }
    const mat = d.physical
      ? new THREE.MeshPhysicalMaterial({ ...params, ...d.physical })
      : new THREE.MeshStandardMaterial(params);
    mat.name = key;
    if (d.transparent) mat.depthWrite = false;
    this.assets.own(mat);
    return mat;
  }

  get(key: string): THREE.MeshStandardMaterial {
    const m = this.base.get(key);
    if (!m) throw new Error(`Matériau non préchargé : ${key}`);
    return m;
  }

  /** Version du matériau propre à une zone (pour la sonde de lumière locale). */
  forZone<T extends THREE.Material>(mat: T, zone: string): T {
    if (zone === 'outside') {
      this.register(mat, zone);
      return mat;
    }
    const k = mat.uuid + '|' + zone;
    let z = this.zoned.get(k) as T | undefined;
    if (!z) {
      z = mat.clone() as T;
      z.name = mat.name + '@' + zone;
      this.assets.own(z);
      this.zoned.set(k, z);
      this.register(z, zone);
    }
    return z;
  }

  private register(mat: THREE.Material, zone: string): void {
    let s = this.byZone.get(zone);
    if (!s) this.byZone.set(zone, (s = new Set()));
    s.add(mat);
  }

  /** Ajoute un matériau créé à la main (procédural). */
  add(key: string, mat: THREE.MeshStandardMaterial): void {
    mat.name = key;
    this.base.set(key, mat);
    this.assets.own(mat);
  }

  has(key: string): boolean {
    return this.base.has(key);
  }
}
