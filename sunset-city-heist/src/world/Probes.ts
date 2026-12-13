// Sondes de lumière par pièce (« reflection probes » précalculées).
//
// Problème classique : avec un seul HDRI global, l'intérieur d'une maison est éclairé
// comme s'il était dehors (tout est plat et trop clair). Ici, au chargement de la
// mission, on photographie l'environnement depuis le centre de chaque pièce (cube
// map HDR), on le pré-filtre (PMREM) et on l'affecte aux matériaux de la pièce.
// Résultat : lumière indirecte et reflets locaux (une baie vitrée se reflète dans le
// terrazzo, une pièce sans fenêtre reste sombre). Deux passes = deux rebonds.
// Calculé une seule fois : coût nul pendant le jeu.

import * as THREE from 'three';
import type { MaterialLib } from './Materials';

export interface ProbeDef {
  zone: string;
  pos: [number, number, number];
  /** Gain appliqué à la lumière indirecte de la pièce (réglage artistique). */
  gain?: number;
}

type EnvMat = THREE.MeshStandardMaterial;

export class Probes {
  readonly textures = new Map<string, THREE.Texture>();
  private pmrem: THREE.PMREMGenerator;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
  }

  bake(scene: THREE.Scene, lib: MaterialLib, defs: ProbeDef[], size = 128, bounces = 2): void {
    const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
    const cam = new THREE.CubeCamera(0.05, 400, rt);
    scene.add(cam);

    const base = new Map<EnvMat, number>();
    const mats = (zone: string) => [...(lib.byZone.get(zone) ?? [])] as EnvMat[];
    // Avant la 1re capture, l'intérieur ne doit pas recevoir tout le ciel.
    for (const d of defs) for (const m of mats(d.zone)) {
      if (!('envMapIntensity' in m)) continue;
      base.set(m, m.envMapIntensity);
      m.envMapIntensity = m.envMapIntensity * 0.25;
    }

    for (let b = 0; b < bounces; b++) {
      const fresh = new Map<string, THREE.Texture>();
      for (const d of defs) {
        cam.position.set(...d.pos);
        cam.update(this.renderer, scene);
        fresh.set(d.zone, this.pmrem.fromCubemap(rt.texture).texture);
      }
      for (const d of defs) {
        const tex = fresh.get(d.zone)!;
        for (const m of mats(d.zone)) {
          if (!base.has(m)) continue;
          m.envMap = tex;
          m.envMapIntensity = base.get(m)! * (d.gain ?? 1);
          m.needsUpdate = true;
        }
        this.textures.get(d.zone)?.dispose();
        this.textures.set(d.zone, tex);
      }
    }
    scene.remove(cam);
    rt.dispose();
  }

  dispose(): void {
    for (const t of this.textures.values()) t.dispose();
    this.textures.clear();
    this.pmrem.dispose();
  }
}
