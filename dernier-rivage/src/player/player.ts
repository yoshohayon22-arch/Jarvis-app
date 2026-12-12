import * as THREE from 'three/webgpu';
import { CONFIG } from '../core/config';
import type { EventBus } from '../core/events';
import type { Input } from '../core/input';
import type { Physics } from '../core/physics';
import { clamp, lerp } from '../core/rng';
import type { GameState } from '../core/state';
import type { Island } from '../world/island';

export interface PlayerStatus {
  sprinting: boolean; swimming: boolean; underwater: boolean; crouching: boolean; grounded: boolean;
  speed: number; waterDepth: number; fallDamage: number;
}

/** Déplacement à la première personne : marche, course, accroupi, saut, nage et plongée. */
export class Player {
  readonly camera: THREE.PerspectiveCamera;
  readonly status: PlayerStatus = { sprinting: false, swimming: false, underwater: false, crouching: false, grounded: true, speed: 0, waterDepth: 0, fallDamage: 0 };
  readonly eye = new THREE.Vector3();
  readonly forward = new THREE.Vector3();

  private vel = new THREE.Vector3();
  private vy = 0;
  private eyeH: number = CONFIG.player.eyeHeight;
  private bob = 0; private bobAmt = 0; private lastStep = 0;
  private sprintLock = false;
  private wasSwimming = false;
  private shakeT = 0;
  private out = { x: 0, y: 0, z: 0 };
  /** 1 = allongé sur le sable (réveil), 0 = debout. */
  lie = 0;
  /** ralentissement dû à la charge portée (1 = aucun) */
  speedFactor = 1;

  constructor(private state: GameState, private island: Island, private physics: Physics, private bus: EventBus) {
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.12, 15000);
    this.camera.rotation.order = 'YXZ';
  }

  setState(state: GameState): void {
    this.state = state;
    this.vel.set(0, 0, 0); this.vy = 0;
    this.physics.teleport(state.player.x, state.player.y, state.player.z);
  }

  /**
   * @param seaLevel hauteur de la mer à la position du joueur (vagues comprises)
   * @param stamina endurance restante (0..100)
   * @param frozen vrai pendant l'introduction, le sommeil ou la mort : la caméra vit, le corps ne bouge pas
   */
  update(dt: number, input: Input, seaLevel: number, stamina: number, frozen: boolean): PlayerStatus {
    const P = CONFIG.player, p = this.state.player, st = this.status;
    st.fallDamage = 0;

    if (!frozen) {
      p.yaw -= input.lookX;
      p.pitch = clamp(p.pitch - input.lookY, -1.5, 1.5);
      if (input.crouchPressed && !st.swimming) st.crouching = !st.crouching;
    }

    // Eau à cet endroit : mer (avec la houle) ou rivière
    const ground = this.island.heightAt(p.x, p.z);
    const river = this.island.riverAt(p.x, p.z);
    const inRiver = river.d < river.halfWidth && river.surface > 0.05;
    const water = inRiver ? river.surface : ground < 0.4 ? seaLevel : -Infinity;
    st.waterDepth = Math.max(0, water - ground);
    const deep = st.waterDepth > 1.25;
    st.swimming = deep && p.y < water - 0.9;
    if (st.swimming) st.crouching = false;
    if (st.swimming && !this.wasSwimming && this.vy < -2) this.bus.emit('splash', {});
    this.wasSwimming = st.swimming;

    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    const mx = frozen ? 0 : input.moveX, my = frozen ? 0 : input.moveY;
    let wx = -sin * my + cos * mx, wz = -cos * my - sin * mx;
    const moving = Math.hypot(mx, my) > 0.1;

    if (stamina < 3) this.sprintLock = true; else if (stamina > 22) this.sprintLock = false;
    st.sprinting = !frozen && input.run && moving && my > -0.2 && !st.crouching && !this.sprintLock;

    let dy = 0;
    if (st.swimming) {
      const speed = (st.sprinting ? P.swimSprintSpeed : P.swimSpeed) * this.speedFactor;
      // On plonge en regardant vers le bas tout en avançant, on remonte avec Saut
      const dive = my > 0.1 ? Math.sin(p.pitch) * my : 0;
      const k = Math.cos(p.pitch);
      this.vel.x = lerp(this.vel.x, wx * speed * (my > 0.1 ? Math.max(0.35, k) : 1), 1 - Math.exp(-dt * 3.5));
      this.vel.z = lerp(this.vel.z, wz * speed * (my > 0.1 ? Math.max(0.35, k) : 1), 1 - Math.exp(-dt * 3.5));
      let targetVy = dive * speed + (input.jump && !frozen ? 1.3 : 0.35);
      const surfaceFeet = water + 0.14 - 1.35;
      if (p.y >= surfaceFeet && targetVy > 0) targetVy = (surfaceFeet - p.y) * 6; // flotte à la surface
      this.vy = lerp(this.vy, targetVy, 1 - Math.exp(-dt * 4));
      dy = this.vy * dt;
    } else {
      let speed = (st.crouching ? P.crouchSpeed : st.sprinting ? P.runSpeed : P.walkSpeed) * this.speedFactor;
      if (st.waterDepth > 0.25) speed *= 1 - P.wadeSlowdown * clamp(st.waterDepth / 1.25, 0, 1);
      const accel = st.grounded ? 11 : 2.5;
      this.vel.x = lerp(this.vel.x, wx * speed, 1 - Math.exp(-dt * accel));
      this.vel.z = lerp(this.vel.z, wz * speed, 1 - Math.exp(-dt * accel));
      if (st.grounded) {
        this.vy = -2;
        if (!frozen && input.jumpPressed && !st.crouching && stamina > 8) { this.vy = P.jumpSpeed; st.grounded = false; }
      } else this.vy -= P.gravity * dt;
      dy = this.vy * dt;
    }

    const wasGrounded = st.grounded, fallSpeed = this.vy;
    const px = p.x, pz = p.z;
    st.grounded = this.physics.move(this.vel.x * dt, dy, this.vel.z * dt, dt, this.out);
    p.x = clamp(this.out.x, -1010, 1010); p.y = this.out.y; p.z = clamp(this.out.z, -1010, 1010);
    if (st.swimming) st.grounded = false;
    if (st.grounded && !wasGrounded && fallSpeed < -11 && st.waterDepth < 0.8) st.fallDamage = (-fallSpeed - 11) * 7;
    const moved = Math.hypot(p.x - px, p.z - pz);
    st.speed = moved / Math.max(dt, 1e-4);
    this.state.stats.distance += moved;

    // Caméra : hauteur des yeux, balancement des pas, souffle, tremblements
    const targetEye = lerp(st.swimming ? 1.35 : st.crouching ? P.crouchEyeHeight : P.eyeHeight, 0.28, this.lie);
    this.eyeH = lerp(this.eyeH, targetEye, 1 - Math.exp(-dt * 8));
    const walking = st.grounded && !st.swimming && st.speed > 0.4;
    this.bobAmt = lerp(this.bobAmt, walking ? 1 : 0, 1 - Math.exp(-dt * 7));
    if (walking) {
      this.bob += moved * (st.sprinting ? 1.55 : st.crouching ? 2.6 : 2.15);
      const step = Math.floor(this.bob / Math.PI);
      if (step !== this.lastStep) {
        this.lastStep = step;
        const b = this.island.biomeAt(p.x, p.z);
        const ground2 = st.waterDepth > 0.12 ? 'eau' : b.sable > 0.5 ? 'sable' : b.volcan > 0.4 || p.y > 190 ? 'roche' : 'herbe';
        this.bus.emit('footstep', { ground: ground2, run: st.sprinting });
      }
    }
    const g = this.state.gauges;
    const tired = clamp(1 - stamina / 45, 0, 1), hurt = clamp(1 - g.sante / 35, 0, 1), dizzy = clamp(1 - Math.min(g.soif, g.faim) / 14, 0, 1);
    this.shakeT += dt;
    const t = this.shakeT;
    const swimBob = st.swimming ? Math.sin(t * 1.7) * 0.05 : 0;
    this.eye.set(p.x, p.y + this.eyeH + Math.abs(Math.sin(this.bob)) * 0.045 * this.bobAmt * (st.sprinting ? 1.5 : 1) + Math.sin(t * 2.6) * 0.012 * tired + swimBob, p.z);
    const side = Math.cos(this.bob) * 0.022 * this.bobAmt;
    this.eye.x += cos * side; this.eye.z -= sin * side;
    st.underwater = this.eye.y < water - 0.02;

    this.camera.position.copy(this.eye);
    this.camera.rotation.set(
      p.pitch + Math.sin(t * 2.6) * 0.006 * tired + (Math.sin(t * 23) + Math.sin(t * 31.7)) * 0.004 * hurt + Math.sin(t * 0.7) * 0.03 * dizzy,
      p.yaw + (Math.sin(t * 19) + Math.sin(t * 27.3)) * 0.003 * hurt + Math.cos(t * 0.53) * 0.035 * dizzy,
      Math.cos(this.bob) * 0.006 * this.bobAmt + this.lie * 0.35 + Math.sin(t * 0.61) * 0.03 * dizzy + (st.swimming ? Math.sin(t * 1.1) * 0.015 : 0),
    );
    const fov = 70 + (st.sprinting ? 5 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.05) { this.camera.fov = lerp(this.camera.fov, fov, 1 - Math.exp(-dt * 6)); this.camera.updateProjectionMatrix(); }
    this.forward.set(-sin * Math.cos(p.pitch), Math.sin(p.pitch), -cos * Math.cos(p.pitch));
    return st;
  }
}
