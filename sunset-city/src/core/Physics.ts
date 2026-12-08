import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export { RAPIER };

/**
 * Enveloppe autour du monde physique Rapier.
 * Les décors (bâtiments, lampadaires…) sont des colliders statiques attachés au « sol » du monde.
 */
export class Physics {
  readonly world: RAPIER.World;

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  }

  /** Charge le module WebAssembly de Rapier puis crée le monde. */
  static async create(): Promise<Physics> {
    await RAPIER.init();
    return new Physics();
  }

  step(dt: number): void {
    this.world.timestep = dt;
    this.world.step();
  }

  /** Boîte statique : centre + demi-dimensions, rotation optionnelle autour de Y. */
  addStaticBox(center: THREE.Vector3Like, half: THREE.Vector3Like, rotY = 0): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(center.x, center.y, center.z);
    if (rotY !== 0) {
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      desc.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    return this.world.createCollider(desc);
  }

  /** Cylindre vertical statique (poteaux, troncs de palmiers…). */
  addStaticCylinder(center: THREE.Vector3Like, halfHeight: number, radius: number): RAPIER.Collider {
    return this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(halfHeight, radius).setTranslation(center.x, center.y, center.z),
    );
  }
}
