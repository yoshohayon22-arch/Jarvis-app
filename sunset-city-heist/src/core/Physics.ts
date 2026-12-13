// Physique : Rapier (WebAssembly). Le décor est fait de collisionneurs statiques
// (boîtes), le joueur utilise le contrôleur de personnage cinématique de Rapier.

import RAPIER from '@dimforge/rapier3d-compat';

let ready: Promise<void> | null = null;

export function initRapier(): Promise<void> {
  if (!ready) ready = RAPIER.init();
  return ready;
}

export { RAPIER };

export class Physics {
  readonly world: RAPIER.World;
  private staticBody: RAPIER.RigidBody;

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.staticBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  }

  /** Boîte statique alignée sur les axes, donnée par ses coins min et max. */
  addBox(min: [number, number, number], max: [number, number, number], rotY = 0): RAPIER.Collider {
    const hx = Math.max(0.01, (max[0] - min[0]) / 2);
    const hy = Math.max(0.01, (max[1] - min[1]) / 2);
    const hz = Math.max(0.01, (max[2] - min[2]) / 2);
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(
      (min[0] + max[0]) / 2,
      (min[1] + max[1]) / 2,
      (min[2] + max[2]) / 2,
    );
    if (rotY) desc.setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) });
    return this.world.createCollider(desc, this.staticBody);
  }

  /** Boîte orientée (centre, demi-tailles, rotation autour de Y). */
  addOrientedBox(c: { x: number; y: number; z: number }, h: { x: number; y: number; z: number }, rotY: number): void {
    const desc = RAPIER.ColliderDesc.cuboid(h.x, h.y, h.z)
      .setTranslation(c.x, c.y, c.z)
      .setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) });
    this.world.createCollider(desc, this.staticBody);
  }

  /** Sol en maillage triangulé (terrain). */
  addTrimesh(vertices: Float32Array, indices: Uint32Array): void {
    this.world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices), this.staticBody);
  }

  /** Lancer de rayon : distance jusqu'au premier obstacle, ou null. */
  raycast(
    from: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    maxDist: number,
    exclude?: RAPIER.Collider,
  ): number | null {
    const ray = new RAPIER.Ray(from, dir);
    const hit = this.world.castRay(ray, maxDist, true, undefined, undefined, exclude);
    return hit ? hit.timeOfImpact : null;
  }

  step(dt: number): void {
    this.world.timestep = dt;
    this.world.step();
  }

  dispose(): void {
    this.world.free();
  }
}
