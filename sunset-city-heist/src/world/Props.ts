// Placement des accessoires (modèles GLB Poly Haven).
//  - Un modèle placé 3 fois ou plus dans une même zone devient un InstancedMesh
//    (un seul appel de dessin par sous-maillage).
//  - Les modèles marqués « lod » utilisent THREE.LOD avec une version simplifiée au loin.
//  - Chaque accessoire reçoit les matériaux de sa zone (sonde de lumière locale)
//    et, sauf indication contraire, un collisionneur (boîte orientée).

import * as THREE from 'three';
import type { Assets } from '../core/Assets';
import type { Physics } from '../core/Physics';
import type { MaterialLib } from './Materials';
import type { Builder } from './Builder';

export interface PropOpts {
  pos: [number, number, number];
  rotY?: number;
  scale?: number;
  zone?: string;
  /** false = pas de collision ; 'box' (défaut) = boîte englobante. */
  collide?: boolean;
  /** Distance d'affichage de la version simplifiée (si elle existe). */
  lodDistance?: number;
  castShadow?: boolean;
  /** Rappel après création (pour récupérer l'objet, ex. une lampe). */
  onCreate?: (o: THREE.Object3D) => void;
}

interface Placement extends PropOpts {
  id: string;
}

export class Props {
  private list: Placement[] = [];
  readonly group = new THREE.Group();
  private boxes = new Map<string, THREE.Box3>();

  constructor(
    private assets: Assets,
    private lib: MaterialLib,
    private physics: Physics,
    private builder: Builder,
  ) {
    this.group.name = 'accessoires';
  }

  place(id: string, o: PropOpts): void {
    if (!this.assets.hasModel(id)) {
      console.warn(`Accessoire absent du manifeste : ${id}`);
      return;
    }
    this.list.push({ id, ...o });
  }

  /** Charge les modèles et construit la scène des accessoires. */
  async build(): Promise<void> {
    const ids = [...new Set(this.list.map((p) => p.id))];
    const lodIds = new Set(this.list.filter((p) => p.lodDistance).map((p) => p.id));
    const gltfs = new Map(await Promise.all(ids.map(async (id) => [id, await this.assets.model(id)] as const)));
    const lods = new Map(
      await Promise.all(
        [...lodIds].filter((id) => this.assets.manifest.models[id].lod).map(async (id) => [id, await this.assets.model(id, true)] as const),
      ),
    );

    // Regroupe par (modèle, zone) pour décider de l'instancing.
    const groups = new Map<string, Placement[]>();
    for (const p of this.list) {
      p.zone ??= this.builder.zoneAt(new THREE.Vector3(p.pos[0], p.pos[1] + 0.5, p.pos[2]));
      const k = p.id + '|' + p.zone;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(p);
    }

    for (const items of groups.values()) {
      const { id, zone } = items[0];
      const src = gltfs.get(id)!.scene;
      src.updateMatrixWorld(true);
      if (!this.boxes.has(id)) this.boxes.set(id, new THREE.Box3().setFromObject(src));
      const useInstancing = items.length >= 3 && !items[0].lodDistance && !items.some((i) => i.onCreate);
      if (useInstancing) this.instanced(src, items, zone!);
      else for (const p of items) this.single(src, lods.get(id)?.scene, p);
      for (const p of items) this.collider(p);
    }
    this.list = [];
  }

  private matrixOf(p: Placement): THREE.Matrix4 {
    const s = p.scale ?? 1;
    return new THREE.Matrix4().compose(
      new THREE.Vector3(...p.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rotY ?? 0),
      new THREE.Vector3(s, s, s),
    );
  }

  private adoptMaterials(root: THREE.Object3D, zone: string, cast: boolean): void {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = cast;
      m.receiveShadow = true;
      if (Array.isArray(m.material)) m.material = m.material.map((x) => this.lib.forZone(x, zone));
      else m.material = this.lib.forZone(m.material, zone);
    });
  }

  private single(src: THREE.Object3D, lodSrc: THREE.Object3D | undefined, p: Placement): void {
    const zone = p.zone!;
    const make = (s: THREE.Object3D) => {
      const c = s.clone(true);
      this.adoptMaterials(c, zone, p.castShadow ?? true);
      return c;
    };
    let obj: THREE.Object3D;
    if (lodSrc && p.lodDistance) {
      const lod = new THREE.LOD();
      lod.addLevel(make(src), 0);
      lod.addLevel(make(lodSrc), p.lodDistance);
      obj = lod;
    } else obj = make(src);
    obj.applyMatrix4(this.matrixOf(p));
    obj.userData.zone = zone;
    obj.name = p.id;
    this.group.add(obj);
    p.onCreate?.(obj);
  }

  private instanced(src: THREE.Object3D, items: Placement[], zone: string): void {
    src.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = Array.isArray(m.material) ? m.material.map((x) => this.lib.forZone(x, zone)) : this.lib.forZone(m.material, zone);
      const im = new THREE.InstancedMesh(m.geometry, mat, items.length);
      items.forEach((p, i) => im.setMatrixAt(i, this.matrixOf(p).multiply(m.matrixWorld)));
      im.castShadow = items[0].castShadow ?? true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      im.name = items[0].id + '×' + items.length;
      im.userData.zone = zone;
      this.group.add(im);
    });
  }

  private collider(p: Placement): void {
    if (p.collide === false) return;
    const box = this.boxes.get(p.id)!;
    const s = p.scale ?? 1;
    const size = box.getSize(new THREE.Vector3()).multiplyScalar(s);
    if (size.y < 0.25 && size.x < 0.5 && size.z < 0.5) return; // bibelots : pas de collision
    const c = box.getCenter(new THREE.Vector3()).multiplyScalar(s);
    c.applyAxisAngle(new THREE.Vector3(0, 1, 0), p.rotY ?? 0).add(new THREE.Vector3(...p.pos));
    // Légèrement réduite pour ne pas accrocher le joueur sur les bords.
    this.physics.addOrientedBox(c, { x: size.x * 0.46, y: size.y / 2, z: size.z * 0.46 }, p.rotY ?? 0);
  }
}
