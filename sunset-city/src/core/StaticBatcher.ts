import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Fusionne tous les décors immobiles qui partagent le même matériau en un seul maillage.
 * Des centaines d'objets deviennent quelques dizaines d'appels de dessin : indispensable
 * pour tenir 60 images/s avec le rendu en plusieurs passes.
 */
export class StaticBatcher {
  private buckets = new Map<string, { material: THREE.Material; cast: boolean; receive: boolean; geos: THREE.BufferGeometry[] }>();

  /** Ajoute un objet (et ses enfants). Il ne doit plus bouger ensuite. */
  add(object: THREE.Object3D): void {
    object.updateMatrixWorld(true);
    object.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
      const material = mesh.material as THREE.Material;
      const cast = mesh.userData.noShadow ? false : true;
      const receive = true;
      const key = `${material.uuid}|${cast}`;
      let bucket = this.buckets.get(key);
      if (!bucket) {
        bucket = { material, cast, receive, geos: [] };
        this.buckets.set(key, bucket);
      }
      let geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      // On ne garde que les attributs communs pour que la fusion soit possible.
      for (const name of Object.keys(geo.attributes)) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
      }
      if (!geo.attributes.uv) {
        const count = geo.attributes.position.count;
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
      }
      geo.clearGroups();
      geo = geo.applyMatrix4(mesh.matrixWorld);
      bucket.geos.push(geo);
    });
  }

  /** Construit les maillages fusionnés et les ajoute à la scène. */
  build(parent: THREE.Object3D): number {
    let drawCalls = 0;
    for (const bucket of this.buckets.values()) {
      const merged = mergeGeometries(bucket.geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, bucket.material);
      mesh.castShadow = bucket.cast;
      mesh.receiveShadow = bucket.receive;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      bucket.geos.forEach((g) => g.dispose());
      drawCalls++;
    }
    this.buckets.clear();
    return drawCalls;
  }
}
