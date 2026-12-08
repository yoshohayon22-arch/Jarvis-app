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
import { MiniMap } from '../ui/MiniMap';
import type { HUD } from '../ui/HUD';
import { TimeOfDay } from '../world/TimeOfDay';
import { Pedestrians } from '../world/Pedestrians';
import { GLOW_LAYER } from '../world/NightLights';
import { AudioSystem } from './Audio';
import { StyleSelect } from '../ui/StyleSelect';
import { findStyle } from '../characters/styles';

/**
 * Chef d'orchestre : crée les systèmes et fait tourner la boucle de jeu.
 *  - physique et déplacements à pas fixe (1/60 s) → comportement identique à 30 ou 144 i/s ;
 *  - rendu à chaque image, avec interpolation entre deux pas physiques ;
 *  - menu pause (Options / Échap) et plan de la ville (M / pavé tactile) qui figent la simulation ;
 *  - cycle jour/nuit, piétons, mini-carte, musique et ambiance sonore (jalon 2).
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
  readonly time: TimeOfDay;
  readonly pedestrians: Pedestrians;
  readonly minimap: MiniMap;
  readonly audio = new AudioSystem();
  /** Écran « Choisis ton style » (premier lancement, puis menu pause › Apparence). */
  readonly styleSelect: StyleSelect;
  private sky: Sky;
  private lighting: Lighting;
  private timer = new THREE.Timer();
  private accumulator = 0;
  private elapsed = 0;
  private running = false;
  private paused = false;
  /** Distance parcourue depuis le dernier bruit de pas. */
  private stride = 0;
  private soundHintShown = false;

  constructor(container: HTMLElement, readonly physics: Physics, private readonly hud: HUD) {
    this.renderer = new ToonRenderer(container);
    this.input = new Input(this.renderer.domElement, this.settings);
    this.scene.fog = new THREE.Fog(PALETTE.fog, 90, 300);

    this.lighting = new Lighting(this.scene);
    this.sky = new Sky();
    this.scene.add(this.sky.group);

    this.city = new City(this.scene, physics);
    this.time = new TimeOfDay(this.sky, this.lighting, this.scene, this.city);
    this.pedestrians = new Pedestrians(this.scene, physics, this.city.plan);
    this.minimap = new MiniMap(hud.root, this.city);

    this.player = new PlayerController(physics, new THREE.Vector3(SPAWN.x, 0.15, SPAWN.z), this.settings.data.characterStyle);
    this.scene.add(this.player.model.root);
    // Les styles en aplats (low-poly, cubique…) se dessinent sans contour cartoon.
    this.player.model.onStyleChange = () => this.syncOutlines();
    this.syncOutlines();
    this.styleSelect = new StyleSelect(hud.root, (confirm) => this.audio.uiTick(confirm));

    this.camera = new PlayerCamera(physics, window.innerWidth / window.innerHeight);
    this.camera.setIgnoredCollider(this.player.collider);
    this.camera.yaw = 0;
    this.camera.setMode(this.settings.data.viewMode);
    // La caméra voit aussi le calque des halos lumineux (néons, lampadaires).
    this.camera.camera.layers.enable(GLOW_LAYER);
    // Un premier pas physique initialise les requêtes (caméra anti-mur dès l'affiche-titre).
    physics.step(CONFIG.fixedStep);

    this.pause = new PauseMenu(hud.root, this.settings, {
      resume: () => this.setPaused(false),
      changed: () => this.applySettings(),
      testRumble: () => this.input.rumble(0.6, 0.8, 180),
      clock: () => this.time.label,
      shiftHours: (n) => this.time.addHours(n),
      tick: (confirm) => this.audio.uiTick(confirm),
      styleName: () => findStyle(this.player.model.styleId)?.name ?? '',
      appearance: () => this.openAppearance(),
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

    // Le son ne peut démarrer qu'après un clic ou une touche (règle des navigateurs).
    const unlock = () => this.unlockAudio();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.camera.resize(window.innerWidth / window.innerHeight);
    });
    document.addEventListener('pointerlockchange', () => {
      hud.setPointerLocked(this.input.pointerLocked);
      // Le joueur a libéré la souris (Échap) : on ouvre le menu pause.
      // (Sauf si c'est nous qui l'avons libérée pour afficher le plan de la ville.)
      if (!this.input.pointerLocked && this.running && !this.paused && !this.minimap.isOpen
        && this.input.lastDevice === 'keyboard') {
        this.setPaused(true);
      }
    });
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    if (!this.unlockAudio() && !this.soundHintShown) {
      // Lancé à la manette : le navigateur attend encore un clic ou une touche pour le son.
      this.soundHintShown = true;
      this.hud.toast('Son : cliquez dans la page ou appuyez sur une touche du clavier pour lancer la musique', 6000);
    }
    this.timer.connect(document);
    this.timer.reset();
    this.renderer.renderer.setAnimationLoop(() => this.frame());
  }

  private unlockAudio(): boolean {
    const ok = this.audio.unlock();
    if (ok) this.audio.setVolumes(this.settings.data.musicVolume, this.settings.data.sfxVolume);
    return ok;
  }

  /** Rend une image sans démarrer la boucle (derrière l'affiche-titre). */
  renderOnce(): void {
    this.pedestrians.update(0, this.player.position, this.time.night);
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
    this.hud.setMinimapVisible(d.showMinimap);
    this.audio.setVolumes(d.musicVolume, d.sfxVolume);
  }

  /** Indique au rendu quels objets dessiner sans contour. */
  private syncOutlines(): void {
    this.renderer.noOutline = this.player.model.noOutline ? [this.player.model.root] : [];
  }

  /** Applique et sauvegarde un style de personnage. */
  private applyStyle(id: string): void {
    this.settings.data.characterStyle = id;
    this.settings.save();
    this.player.model.setStyle(id);
  }

  /**
   * Premier lancement : le joueur choisit son style avant d'entrer en ville.
   * (Le jeu ne tourne pas encore : l'écran est animé par sa propre boucle.)
   */
  async firstStyleChoice(): Promise<void> {
    if (this.settings.data.characterStyle && findStyle(this.settings.data.characterStyle)) return;
    const chosen = this.styleSelect.open(this.player.model.styleId, false);
    let last = performance.now();
    const loop = (now: number) => {
      if (!this.styleSelect.isOpen) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      this.input.beginFrame(dt);
      this.styleSelect.update(this.input, dt);
      this.input.endFrame();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    const id = await chosen;
    if (id) this.applyStyle(id);
    this.renderOnce();
  }

  /** Menu pause › Apparence : le carrousel remplace le menu, puis on y revient. */
  private openAppearance(): void {
    this.pause.hide();
    this.styleSelect.open(this.player.model.styleId, true).then((id) => {
      if (id) {
        this.applyStyle(id);
        this.hud.toast(`Style « <b>${findStyle(id)?.name ?? id}</b> » appliqué`);
      }
      this.pause.show(true);
      this.renderOnce();
    });
  }

  /** Plan de la ville en plein écran : la simulation est figée tant qu'il est ouvert. */
  private setMapOpen(open: boolean): void {
    if (open === this.minimap.isOpen) return;
    if (open) {
      this.minimap.open();
      this.input.releasePointerLock();
    } else {
      this.minimap.close();
      if (this.input.lastDevice === 'keyboard') this.input.requestPointerLock();
      this.timer.reset();
    }
    this.audio.uiTick(open);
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
    if (i.pressed('crewWheel')) this.hud.toast('Roue de commandes de Tony : arrive avec <b>la bijouterie</b> (jalon 5)');
    if (i.pressed('aim') || i.pressed('shoot') || i.pressed('weaponPrev') || i.pressed('weaponNext')) {
      this.hud.toast('Armes : Johnny les prendra au mur d\'armes de la planque (<b>jalon 7</b>)');
    }
  }

  /** Un bruit de talon à chaque foulée (plus longue en courant). */
  private footsteps(dt: number): void {
    const speed = this.player.groundSpeed;
    if (speed < 0.4) {
      this.stride = 0.55; // le prochain pas sonne dès qu'on repart
      return;
    }
    this.stride += speed * dt;
    const length = this.player.isRunning ? 1.45 : this.player.crouching ? 0.7 : 0.95;
    if (this.stride >= length) {
      this.stride -= length;
      const p = this.player.position;
      this.audio.footstep(this.city.plan.isRoad(p.x, p.z), this.player.isRunning);
    }
  }

  private frame(): void {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const input = this.input;
    input.beginFrame(dt);
    this.audio.update(this.time.night);
    this.audio.setMuffled(this.paused || this.minimap.isOpen);

    // --- Choix du style (depuis le menu pause) ---------------------------------------
    if (this.styleSelect.isOpen) {
      this.styleSelect.update(input, dt);
      input.endFrame();
      return;
    }
    // --- Menu pause : la simulation est figée -------------------------------------
    if (this.paused) {
      this.pause.update(input);
      input.endFrame();
      return;
    }
    // --- Plan de la ville ----------------------------------------------------------
    if (this.minimap.isOpen) {
      if (input.pressed('map') || input.pressed('menuBack')) this.setMapOpen(false);
      else this.minimap.update(this.player.position, this.player.facing, this.camera.forward(), this.time.label, this.time.night);
      input.endFrame();
      return;
    }
    if (input.pressed('pause')) {
      this.setPaused(true);
      input.endFrame();
      return;
    }
    if (input.pressed('map')) {
      this.setMapOpen(true);
      input.endFrame();
      return;
    }

    this.elapsed += dt;
    this.time.update(dt, this.settings.data.timeSpeed);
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
    if (impact > 3) this.audio.land(impact);

    this.player.update(dt, this.accumulator / step);
    this.camera.update(dt, this.player.position, this.player.model.cameraHeights(), input.consumeLook(dt));
    // En vue subjective, on cache Johnny (sinon la caméra est dans sa tête).
    this.player.model.root.visible = this.camera.firstPersonBlend < 0.6;
    this.sky.follow(this.camera.camera);
    this.lighting.follow(this.player.position);
    this.city.update(dt, this.elapsed);
    this.pedestrians.update(dt, this.player.position, this.time.night);
    this.footsteps(dt);
    this.minimap.update(this.player.position, this.player.facing, this.camera.forward(), this.time.label, this.time.night);

    this.renderer.render(this.scene, this.camera.camera);
    const info = this.renderer.renderer.info.render;
    this.hud.update(dt, () => `${info.calls} appels`);
    input.endFrame();
  }
}
