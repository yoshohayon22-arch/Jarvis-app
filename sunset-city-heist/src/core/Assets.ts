// Chargement des assets : manifeste, textures KTX2, modèles GLB (Meshopt), HDRI.
// Tout est mis en cache pendant une mission et libéré par dispose() en la quittant.

import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface Manifest {
  hdri: Record<string, { id: string; file: string }>;
  textures: Record<string, { res: string; diff: string; nor: string; arm: string; armIsRoughOnly: boolean }>;
  models: Record<string, { file: string; lod: string | null }>;
}

export interface TextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  arm: THREE.Texture;
  armIsRoughOnly: boolean;
}

const BASE = import.meta.env.BASE_URL + 'assets/';

export class Assets {
  manifest!: Manifest;
  readonly ktx2: KTX2Loader;
  readonly gltf: GLTFLoader;
  private hdr = new HDRLoader();
  private textureCache = new Map<string, Promise<TextureSet>>();
  private modelCache = new Map<string, Promise<GLTF>>();
  private owned: { dispose(): void }[] = [];
  private maxAniso = 8;

  /** Progression : nombre d'éléments chargés / demandés. */
  loaded = 0;
  requested = 0;
  onProgress?: (ratio: number, label: string) => void;

  constructor(renderer: THREE.WebGLRenderer) {
    this.ktx2 = new KTX2Loader().setTranscoderPath(import.meta.env.BASE_URL + 'basis/').detectSupport(renderer);
    // Débogage : ?ktx=rgba force le décodage non compressé (comparaison de formats).
    const forced = new URLSearchParams(location.search).get('ktx');
    if (forced) {
      const cfg = (this.ktx2 as unknown as { workerConfig: Record<string, boolean> }).workerConfig;
      for (const k of Object.keys(cfg)) cfg[k] = forced !== 'rgba' && k === forced + 'Supported';
    }
    this.gltf = new GLTFLoader().setKTX2Loader(this.ktx2).setMeshoptDecoder(MeshoptDecoder);
    this.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }

  async init(): Promise<void> {
    const res = await fetch(BASE + 'manifest.json');
    if (!res.ok) throw new Error('Manifeste des assets introuvable. Lance « npm run assets ».');
    this.manifest = await res.json();
  }

  private track<T>(label: string, p: Promise<T>): Promise<T> {
    this.requested++;
    this.report(label);
    return p.then((v) => {
      this.loaded++;
      this.report(label);
      return v;
    });
  }

  private report(label: string): void {
    this.onProgress?.(this.requested ? this.loaded / this.requested : 0, label);
  }

  hasModel(id: string): boolean {
    return !!this.manifest.models[id];
  }

  /** Jeu de textures PBR (couleur, normale, ARM) en KTX2, répétées. */
  textureSet(id: string): Promise<TextureSet> {
    let p = this.textureCache.get(id);
    if (!p) {
      const entry = this.manifest.textures[id];
      if (!entry) throw new Error(`Texture inconnue : ${id}`);
      const load = (file: string, srgb: boolean) =>
        this.ktx2.loadAsync(BASE + file).then((t) => {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = this.maxAniso;
          t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          this.owned.push(t);
          return t;
        });
      p = this.track(
        id,
        Promise.all([load(entry.diff, true), load(entry.nor, false), load(entry.arm, false)]).then(
          ([map, normalMap, arm]) => ({ map, normalMap, arm, armIsRoughOnly: entry.armIsRoughOnly }),
        ),
      );
      this.textureCache.set(id, p);
    }
    return p;
  }

  model(id: string, lod = false): Promise<GLTF> {
    const key = id + (lod ? '#lod' : '');
    let p = this.modelCache.get(key);
    if (!p) {
      const entry = this.manifest.models[id];
      if (!entry) return Promise.reject(new Error(`Modèle inconnu : ${id}`));
      const file = lod && entry.lod ? entry.lod : entry.file;
      p = this.track(id, this.gltf.loadAsync(BASE + file)).then((g) => {
        g.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            this.owned.push(m.geometry);
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            for (const mat of mats) {
              this.owned.push(mat);
              for (const v of Object.values(mat)) if (v instanceof THREE.Texture) {
                v.anisotropy = this.maxAniso;
                this.owned.push(v);
              }
            }
          }
        });
        return g;
      });
      this.modelCache.set(key, p);
    }
    return p;
  }

  hdri(name: string): Promise<THREE.DataTexture> {
    const entry = this.manifest.hdri[name];
    return this.track(
      'ciel',
      this.hdr.loadAsync(BASE + entry.file).then((t) => {
        t.mapping = THREE.EquirectangularReflectionMapping;
        this.owned.push(t);
        return t;
      }),
    );
  }

  /** Enregistre une ressource à libérer avec la mission. */
  own<T extends { dispose(): void }>(r: T): T {
    this.owned.push(r);
    return r;
  }

  /** Libère toute la mémoire GPU de la mission. */
  dispose(): void {
    for (const r of this.owned) r.dispose();
    this.owned = [];
    this.textureCache.clear();
    this.modelCache.clear();
    this.loaded = this.requested = 0;
  }
}
