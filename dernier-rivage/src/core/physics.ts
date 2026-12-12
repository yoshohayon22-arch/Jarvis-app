import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from './config';
import { WORLD, type Island } from '../world/island';
import type { Collider } from '../world/vegetation';

/** Monde physique Rapier : relief, troncs, rochers, et le corps du joueur. */
export class Physics {
  private constructor(
    readonly world: RAPIER.World,
    private controller: RAPIER.KinematicCharacterController,
    private body: RAPIER.RigidBody,
    private collider: RAPIER.Collider,
  ) {}

  static async create(island: Island, colliders: Collider[]): Promise<Physics> {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    // Rapier attend la matrice des hauteurs colonne par colonne (x), les lignes suivant z
    const n = WORLD.grid, h = new Float32Array(n * n);
    for (let ix = 0; ix < n; ix++) for (let iz = 0; iz < n; iz++) h[ix * n + iz] = island.heights[iz * n + ix];
    world.createCollider(RAPIER.ColliderDesc.heightfield(n - 1, n - 1, h, { x: WORLD.size, y: 1, z: WORLD.size }));
    for (const c of colliders) {
      if (c.r < 0.12) continue;
      const desc = c.ball
        ? RAPIER.ColliderDesc.ball(c.r * 0.72).setTranslation(c.x, c.y - c.r * 0.1, c.z)
        : RAPIER.ColliderDesc.cylinder(c.h / 2, c.r).setTranslation(c.x, c.y + c.h / 2 - 0.3, c.z);
      world.createCollider(desc);
    }
    const P = CONFIG.player;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    const collider = world.createCollider(RAPIER.ColliderDesc.capsule(P.height / 2 - P.radius, P.radius), body);
    const controller = world.createCharacterController(0.03);
    controller.setUp({ x: 0, y: 1, z: 0 });
    controller.enableAutostep(0.4, 0.2, true);
    controller.enableSnapToGround(0.35);
    controller.setMaxSlopeClimbAngle((52 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((44 * Math.PI) / 180);
    return new Physics(world, controller, body, collider);
  }

  /** Place le joueur (y = hauteur des pieds). */
  teleport(x: number, y: number, z: number): void {
    const t = { x, y: y + CONFIG.player.height / 2 + 0.05, z };
    this.body.setTranslation(t, true);
    this.body.setNextKinematicTranslation(t);
    this.world.step();
  }

  /** Déplace le joueur en tenant compte des obstacles. Renvoie la position des pieds et s'il touche le sol. */
  move(dx: number, dy: number, dz: number, dt: number, out: { x: number; y: number; z: number }): boolean {
    this.controller.computeColliderMovement(this.collider, { x: dx, y: dy, z: dz });
    const m = this.controller.computedMovement(), p = this.body.translation();
    const next = { x: p.x + m.x, y: p.y + m.y, z: p.z + m.z };
    this.body.setNextKinematicTranslation(next);
    this.world.timestep = Math.min(dt, 1 / 20);
    this.world.step();
    out.x = next.x; out.y = next.y - CONFIG.player.height / 2; out.z = next.z;
    return this.controller.computedGrounded();
  }
}
