import * as THREE from 'three';
import { CONFIG, PALETTE } from '../data/palette';
import { SPAWN } from '../data/downtown';
import { Physics } from './Physics';
import { Input } from './Input';
import { ToonRenderer } from './ToonRenderer';
import { ThirdPersonCamera } from './ThirdPersonCamera';
import { City } from '../world/City';
import { Sky } from '../world/Sky';
import { Lighting } from '../world/Lighting';
import { PlayerController } from '../player/PlayerController';
import type { HUD } from '../ui/HUD';

/**
 * Chef d'orchestre : crée les systèmes et fait tourner la boucle de jeu.
 *  - physique et déplacements à pas fixe (1/60 s) → comportement identique à 30 ou 144 i/s ;
 *  - rendu à chaque image, avec interpolation entre deux pas physiques.
 */
export class Game {
  readonly scene = new THREE.Scene();
  readonly renderer: ToonRenderer;
  readonly input: Input;
  readonly camera: ThirdPersonCamera;
  readonly player: PlayerController;
  readonly city: City;
  private sky: Sky;
  private lighting: Lighting;
  private timer = new THREE.Timer();
  private accumulator = 0;
  private time = 0;
  private running = false;

  constructor(container: HTMLElement, readonly physics: Physics, private readonly hud: HUD) {
    this.renderer = new ToonRenderer(container);
    this.input = new Input(this.renderer.domElement);
    this.scene.fog = new THREE.Fog(PALETTE.fog, 90, 300);

    this.lighting = new Lighting(this.scene);
    this.sky = new Sky(this.lighting.sunDirection);
    this.scene.add(this.sky.group);

    this.city = new City(this.scene, physics);

    this.player = new PlayerController(physics, new THREE.Vector3(SPAWN.x, 0.15, SPAWN.z));
    this.scene.add(this.player.model.root);

    this.camera = new ThirdPersonCamera(physics, window.innerWidth / window.innerHeight);
    this.camera.setIgnoredCollider(this.player.collider);
    this.camera.yaw = 0;
    // Un premier pas physique initialise les requêtes (caméra anti-mur dès l'affiche-titre).
    physics.step(CONFIG.fixedStep);

    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.camera.resize(window.innerWidth / window.innerHeight);
    });
    document.addEventListener('pointerlockchange', () => hud.setPointerLocked(this.input.pointerLocked));
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.timer.connect(document);
    this.timer.reset();
    this.renderer.renderer.setAnimationLoop(() => this.frame());
  }

  /** Rend une image sans démarrer la boucle (derrière l'affiche-titre). */
  renderOnce(): void {
    this.camera.update(1 / 60, this.player.position, { dx: 0, dy: 0, wheel: 0 });
    this.sky.follow(this.camera.camera);
    this.lighting.follow(this.player.position);
    this.renderer.render(this.scene, this.camera.camera);
  }

  private frame(): void {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.1);
    this.time += dt;
    const input = this.input;

    if (input.wasPressed('KeyH')) this.hud.toggleHelp();
    if (input.wasPressed('F3')) this.hud.toggleFps();
    if (input.wasPressed('KeyT')) this.player.model.tipHat();
    this.player.handleInput(input);

    // Simulation à pas fixe.
    this.accumulator += dt;
    const step = CONFIG.fixedStep;
    let steps = 0;
    while (this.accumulator >= step && steps < 5) {
      this.player.fixedUpdate(step, input, this.camera.forward());
      this.physics.step(step);
      this.accumulator -= step;
      steps++;
    }
    if (steps === 5) this.accumulator = 0; // on rattrape pas un gros retard (onglet en pause)

    this.player.update(dt, this.accumulator / step);
    this.camera.update(dt, this.player.position, input.consumeMouse());
    this.sky.follow(this.camera.camera);
    this.lighting.follow(this.player.position);
    this.city.update(dt, this.time);

    this.renderer.render(this.scene, this.camera.camera);
    const info = this.renderer.renderer.info.render;
    this.hud.update(dt, () => `${info.calls} appels`);
    input.endFrame();
  }
}
