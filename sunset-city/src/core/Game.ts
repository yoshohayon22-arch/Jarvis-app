import * as THREE from 'three';
import { CONFIG, PALETTE } from '../data/palette';
import { SPAWN } from '../data/downtown';
import { Physics } from './Physics';
import { Input } from './Input';
import { Settings } from './Settings';
import { ToonRenderer } from './ToonRenderer';
import { PlayerCamera } from './PlayerCamera';
import { City } from '../world/City';
import { Sky } from '../world/Sky';
import { Lighting } from '../world/Lighting';
import { PlayerController } from '../player/PlayerController';
import { PauseMenu } from '../ui/PauseMenu';
import type { HUD } from '../ui/HUD';

/**
 * Chef d'orchestre : crée les systèmes et fait tourner la boucle de jeu.
 *  - physique et déplacements à pas fixe (1/60 s) → comportement identique à 30 ou 144 i/s ;
 *  - rendu à chaque image, avec interpolation entre deux pas physiques ;
 *  - menu pause (Options / Échap) qui fige la simulation.
 */
export class Game {
  readonly scene = new THREE.Scene();
  readonly renderer: ToonRenderer;
  readonly settings = new Settings();
  readonly input: Input;
  readonly camera: PlayerCamera;
  readonly player: PlayerController;
  readonly city: City;
  readonly pause: PauseMenu;
  private sky: Sky;
  private lighting: Lighting;
  private timer = new THREE.Timer();
  private accumulator = 0;
  private time = 0;
  private running = false;
  private paused = false;

  constructor(container: HTMLElement, readonly physics: Physics, private readonly hud: HUD) {
    this.renderer = new ToonRenderer(container);
    this.input = new Input(this.renderer.domElement, this.settings);
    this.scene.fog = new THREE.Fog(PALETTE.fog, 90, 300);

    this.lighting = new Lighting(this.scene);
    this.sky = new Sky(this.lighting.sunDirection);
    this.scene.add(this.sky.group);

    this.city = new City(this.scene, physics);

    this.player = new PlayerController(physics, new THREE.Vector3(SPAWN.x, 0.15, SPAWN.z));
    this.scene.add(this.player.model.root);

    this.camera = new PlayerCamera(physics, window.innerWidth / window.innerHeight);
    this.camera.setIgnoredCollider(this.player.collider);
    this.camera.yaw = 0;
    this.camera.setMode(this.settings.data.viewMode);
    // Un premier pas physique initialise les requêtes (caméra anti-mur dès l'affiche-titre).
    physics.step(CONFIG.fixedStep);

    this.pause = new PauseMenu(hud.root, this.settings, {
      resume: () => this.setPaused(false),
      changed: () => this.applySettings(),
      testRumble: () => this.input.rumble(0.6, 0.8, 180),
    });
    this.applySettings();

    // --- Périphériques -----------------------------------------------------------
    this.input.onDeviceChange = (d) => hud.setDevice(d);
    this.input.onPadConnection = (connected, name) => {
      hud.setPadConnected(connected ? name : null);
      this.pause.setPadStatus(connected ? name : null);
      if (connected) {
        hud.toast(`<b>${name}</b> connectée`);
        this.input.rumble(0.3, 0.5, 150);
      } else {
        hud.toast(`<b>${name}</b> déconnectée`);
        // Manette perdue en pleine partie : on met en pause, comme sur console.
        if (this.running) this.setPaused(true);
      }
    };
    this.pause.setPadStatus(this.input.pad.name);

    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.camera.resize(window.innerWidth / window.innerHeight);
    });
    document.addEventListener('pointerlockchange', () => {
      hud.setPointerLocked(this.input.pointerLocked);
      // Le joueur a libéré la souris (Échap) : on ouvre le menu pause.
      if (!this.input.pointerLocked && this.running && !this.paused && this.input.lastDevice === 'keyboard') {
        this.setPaused(true);
      }
    });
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
    this.camera.update(1 / 60, this.player.position, this.player.model.cameraHeights(), { yaw: 0, pitch: 0, zoom: 0 });
    this.sky.follow(this.camera.camera);
    this.lighting.follow(this.player.position);
    this.renderer.render(this.scene, this.camera.camera);
  }

  /** Applique les réglages (après chargement ou modification dans le menu). */
  private applySettings(): void {
    const d = this.settings.data;
    if (this.camera.mode !== d.viewMode) this.camera.setMode(d.viewMode);
    this.hud.setHelpVisible(d.showHelp);
  }

  private setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.pause.show();
      this.input.releasePointerLock();
    } else {
      this.pause.hide();
      // Au clavier-souris, on reprend la souris tout de suite.
      if (this.input.lastDevice === 'keyboard') this.input.requestPointerLock();
      this.timer.reset();
    }
  }

  private toggleView(): void {
    const d = this.settings.data;
    d.viewMode = d.viewMode === 'third' ? 'first' : 'third';
    this.settings.save();
    this.applySettings();
    this.input.rumble(0, 0.25, 50);
  }

  /** Actions de la manette déjà branchées mais dont le système arrive plus tard. */
  private comingSoon(): void {
    const i = this.input;
    if (i.pressed('interact')) this.hud.toast('Interagir / monter en voiture : arrive au <b>jalon 3</b> (voitures)');
    if (i.pressed('map')) this.hud.toast('Plan de la ville : la mini-carte arrive au <b>jalon 2</b>');
    if (i.pressed('crewWheel')) this.hud.toast('Roue de commandes de Tony : arrive avec <b>la bijouterie</b> (jalon 5)');
    if (i.pressed('aim') || i.pressed('shoot') || i.pressed('weaponPrev') || i.pressed('weaponNext')) {
      this.hud.toast('Armes : Johnny les prendra au mur d\'armes de la planque (<b>jalon 7</b>)');
    }
  }

  private frame(): void {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const input = this.input;
    input.beginFrame(dt);

    // --- Menu pause : la simulation est figée -------------------------------------
    if (this.paused) {
      this.pause.update(input);
      input.endFrame();
      return;
    }
    if (input.pressed('pause')) {
      this.setPaused(true);
      input.endFrame();
      return;
    }

    this.time += dt;
    if (input.pressed('help')) {
      this.settings.data.showHelp = !this.settings.data.showHelp;
      this.settings.save();
      this.applySettings();
    }
    if (input.pressed('fps')) this.hud.toggleFps();
    if (input.pressed('hatTip')) this.player.model.tipHat();
    if (input.pressed('toggleView')) this.toggleView();
    this.comingSoon();
    this.player.handleInput(input);

    // Simulation à pas fixe.
    const firstPerson = this.camera.mode === 'first';
    this.accumulator += dt;
    const step = CONFIG.fixedStep;
    let steps = 0;
    while (this.accumulator >= step && steps < 5) {
      this.player.fixedUpdate(step, input, this.camera.forward(), firstPerson ? this.camera.facingYaw() : null);
      this.physics.step(step);
      this.accumulator -= step;
      steps++;
    }
    if (steps === 5) this.accumulator = 0; // on ne rattrape pas un gros retard (onglet en pause)

    // Vibration à l'atterrissage, proportionnelle à la chute.
    const impact = this.player.consumeLanding();
    if (impact > 7) this.input.rumble(Math.min(1, (impact - 6) / 8), 0.2, 90);

    this.player.update(dt, this.accumulator / step);
    this.camera.update(dt, this.player.position, this.player.model.cameraHeights(), input.consumeLook(dt));
    // En vue subjective, on cache Johnny (sinon la caméra est dans sa tête).
    this.player.model.root.visible = this.camera.firstPersonBlend < 0.6;
    this.sky.follow(this.camera.camera);
    this.lighting.follow(this.player.position);
    this.city.update(dt, this.time);

    this.renderer.render(this.scene, this.camera.camera);
    const info = this.renderer.renderer.info.render;
    this.hud.update(dt, () => `${info.calls} appels`);
    input.endFrame();
  }
}
