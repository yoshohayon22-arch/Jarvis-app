import * as THREE from 'three';
import { CONFIG, PALETTE } from '../data/palette';
import { DISTRICTS, SPAWN } from '../data/downtown';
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
import RAPIER from '@dimforge/rapier3d-compat';
import { Vehicles } from '../vehicles/Vehicles';
import type { Vehicle, DriveInput } from '../vehicles/Vehicle';
import type { MovingCar } from '../world/Pedestrians';
import { CAR_MARKER } from '../ui/MiniMap';
import { Stealth, type JohnnyState } from '../stealth/Stealth';
import type { StealthZoneDef } from '../data/stealth';
import { Heist } from '../heists/Heist';
import { HeistHUD } from '../ui/HeistHUD';
import { Police, type PoliceTarget } from '../police/Police';
import { PoliceHUD } from '../ui/PoliceHUD';
import { POLICE, POLICE_LINES, PRECINCT } from '../data/police';
import { Progress, money, type HeistOutcome } from '../hideout/Progress';
import { Hideout } from '../hideout/Hideout';
import { Casino } from '../casino/Casino';
import { Shops } from '../shops/Shops';
import { HQ } from '../hq/HQ';
import { CAR_PAINTS, GARAGE_OPEN } from '../data/hq';
import { StaminaBar } from '../ui/StaminaBar';
import { ProgressHUD } from '../ui/ProgressHUD';
import type { IntelPin } from '../ui/PlanBoard';
import { HIDEOUT } from '../data/hideout';
import { findMission } from '../missions';
import { missionFootprint } from '../missions/site';
import { HEISTS } from '../data/progress';

/** Forme de test « Johnny tient-il ici ? » pour la sortie de voiture. */
const EXIT_SHAPE = new RAPIER.Capsule(0.55, 0.3);
/** Tout sauf les piétons (ils s'écartent tout seuls). */
const EXIT_GROUPS = 0xfffffffd;

/**
 * Chef d'orchestre : crée les systèmes et fait tourner la boucle de jeu.
 *  - physique et déplacements à pas fixe (1/60 s) → comportement identique à 30 ou 144 i/s ;
 *  - rendu à chaque image, avec interpolation entre deux pas physiques ;
 *  - menu pause (Options / Échap) et plan de la ville (M / pavé tactile) qui figent la simulation ;
 *  - cycle jour/nuit, piétons, mini-carte, musique et ambiance sonore (jalon 2) ;
 *  - voitures : monter / descendre, conduite arcade, trafic, chocs et dégâts (jalon 3) ;
 *  - discrétion : gardes, caméras, détection, alarme et appareil photo de repérage (jalon 4) ;
 *  - le coup de la bijouterie : mission, roue de Tony, mini-jeux, une du journal (jalon 5) ;
 *  - la police : étoiles de recherche, poursuites, agents à pied, Harlow, arrestation (jalon 6) ;
 *  - la planque et la progression : argent, réputation, soupçon de Harlow, sauvegarde (jalon 7).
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
  readonly vehicles: Vehicles;
  readonly stealth: Stealth;
  /** Le coup de la bijouterie (jalon 5) et son interface. */
  readonly heist: Heist;
  readonly heistUI: HeistHUD;
  /** La police (jalon 6) et son affichage. */
  readonly police: Police;
  readonly policeUI: PoliceHUD;
  /** Progression sauvegardée, planque du Moonlight Jazz et leur affichage (jalon 7). */
  readonly progress: Progress;
  readonly progressUI: ProgressHUD;
  readonly hideout: Hideout;
  readonly casino: Casino;
  readonly shops: Shops;
  /** Le QG : garage secret et atelier de Tony (jalon 16). */
  readonly hq: HQ;
  private readonly stamina: StaminaBar;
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
  /** Quartier où se trouve Johnny (pour annoncer son nom au changement). */
  private district = 'centre';
  private soundHintShown = false;
  /** Voiture devant laquelle Johnny se tient (invitation « monter »). */
  private enterable: Vehicle | null = null;
  private driveInput: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  private movingCars: MovingCar[] = [];
  private lastPrompt = '';
  /** État de Johnny transmis à la discrétion (réutilisé à chaque pas). */
  private johnnyState: JohnnyState = {
    feet: new THREE.Vector3(), crouching: false, running: false, speed: 0, driving: false, grounded: true, colliders: [],
  };
  /** Johnny regarde dans l'appareil photo (L2 / clic droit). */
  private photoMode = false;
  private lastViewfinder = '';
  /** Conseils radio de Tony déjà donnés (une fois par partie). */
  private tips = new Set<string>();
  /** Fondu au noir en cours (Johnny raccompagné dehors) : commandes figées. */
  private escortTimer = 0;
  private pendingExit: { x: number; z: number; facing: number } | null = null;
  private lastStealthHud = '';
  /** Le fondu en cours est une arrestation par la police (et non un garde). */
  private escortBusted = false;
  private bustedByHarlow = false;
  /** Ce que la police sait de Johnny (réutilisé à chaque pas). */
  private policeTarget: PoliceTarget = { pos: new THREE.Vector3(), car: null, crouching: false, inShadow: false };
  private harlowCount = 0;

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
    this.vehicles = new Vehicles(this.scene, physics, this.city);
    this.stealth = new Stealth(this.scene, physics, {
      onSuspicious: (x, z) => this.soundAt(x, z, 45, (d, p) => this.audio.guardHuh(d, p)),
      onSpotted: (x, z, byCamera) => {
        this.soundAt(x, z, 60, (d, p) => this.audio.whistle(d, p));
        this.input.rumble(0.5, 0.7, 220);
        if (byCamera) this.heist.noteCamera();
        if (byCamera) this.tip('camera', '📻 <b>Tony</b> : Une caméra t\'a vu ! Sors de son champ, les gardes arrivent.');
      },
      onAlarm: (on, zone) => {
        this.audio.setAlarm(on);
        // L'alarme prévient le commissariat : 1 étoile, ou plus selon la zone (`stars`).
        if (on) {
          const p = this.player.position;
          this.police.report(zone?.stars ?? 1, 0.5, p.x, p.z);
        }
        this.heist.onAlarm(on, zone);
        this.hud.setAlarm(on);
        if (on) this.input.rumble(0.8, 0.9, 400);
        else this.tip('calme', '📻 <b>Tony</b> : C\'est bon, ils ont lâché l\'affaire. Respire.');
      },
      onCaught: (exit) => {
        // Pris avec le butin pendant la mission : c'est la mission qui gère (échec).
        if (!this.heist.onCaught()) this.escorted(exit);
      },
      onEnterZone: (zone, entered) => this.zoneChanged(zone, entered),
    });

    this.player = new PlayerController(physics, new THREE.Vector3(SPAWN.x, 0.15, SPAWN.z), this.settings.data.characterStyle);
    this.scene.add(this.player.model.root);
    // Les styles en aplats (low-poly, cubique…) se dessinent sans contour cartoon.
    this.player.model.onStyleChange = () => {
      this.heist?.refreshStyle();
      this.hideout?.refreshStyle();
      this.hq?.refreshStyle();
      const id = this.settings.data.characterStyle;
      if (id) for (const h of this.police?.harlowModels ?? []) h.setStyle(id);
      this.syncOutlines();
    };
    this.styleSelect = new StyleSelect(hud.root, (confirm) => this.audio.uiTick(confirm));

    // --- Progression (jalon 7) : chargée avant la mission, qui en dépend -------------
    this.progress = new Progress();
    this.progressUI = new ProgressHUD(hud.root);
    // On reprend l'heure de la partie sauvegardée.
    if (!this.progress.isNew) this.time.addHours(this.progress.data.hours - this.time.hours);

    // --- Les missions (jalon 5, format générique au jalon 8 : src/missions/) ------------
    this.heistUI = new HeistHUD(hud.root);
    this.heist = new Heist({
      scene: this.scene, physics, stealth: this.stealth, input: this.input, audio: this.audio, hud, ui: this.heistUI,
      time: this.time,
      johnnyModel: () => this.player.model,
      styleId: () => this.settings.data.characterStyle,
      placeJohnny: (x, z, facing) => this.placeJohnny(x, z, facing),
      wanted: () => this.police.stars,
      timesDone: (id) => this.progress.timesDone(id),
      hasGear: (id) => this.progress.hasGear(id),
      plan: (id) => (this.progress.data.plan?.heist === id ? this.progress.data.plan.approach as 'discret' | 'deguise' | 'force' : null),
      target: () => this.targetMission(),
      lastHeist: () => this.progress.lastHeist,
      harlowAway: () => this.hideout?.stakeout ?? false,
      complete: (o, time) => this.heistComplete(o, time),
      failed: (why) => {
        const gain = this.progress.failHeist(why);
        this.hud.toast(gain > 0 ? `🕵️ Soupçon de Harlow <b>+${gain}</b> — le matériel est perdu` : 'Le matériel est perdu', 4000);
      },
      johnnyState: () => {
        const car = this.vehicles.driven;
        return { pos: car ? car.renderPos : this.player.position, driving: !!car };
      },
      cars: () => this.vehicles.all.map((v) => v.renderPos),
      blockTraffic: (b) => this.vehicles.traffic.blockers.push(b),
    });

    // --- La planque (jalon 7) -------------------------------------------------------
    this.hideout = new Hideout({
      scene: this.scene, physics, input: this.input, audio: this.audio, hud, radio: this.heistUI, time: this.time,
      progress: this.progress, progressUI: this.progressUI,
      styleId: () => this.settings.data.characterStyle,
      openWardrobe: () => this.openWardrobe(),
      intel: (id) => this.intel(id),
      wanted: () => this.police.stars,
      pinMoney: () => (this.casino?.inside(this.player.position) ?? false) || (this.hq?.inside(this.player.position) ?? false),
    });

    // --- Le casino Royal Flamingo (jalon 10) ------------------------------------------
    this.casino = new Casino({
      scene: this.scene, physics, input: this.input, audio: this.audio, hud, progress: this.progress,
      wanted: () => this.police.stars,
    });

    // --- Jauge d'endurance du sprint (jalon 16) ----------------------------------------
    this.stamina = new StaminaBar(hud.root);

    // --- Les boutiques ouvertes (jalon 15) ------------------------------------------
    this.shops = new Shops({ scene: this.scene, physics, input: this.input, hud, hours: () => this.time.hours });

    // --- Le QG : garage secret et atelier de Tony (jalon 16) ----------------------------
    this.hq = new HQ({
      scene: this.scene, physics, input: this.input, audio: this.audio, hud, progress: this.progress,
      styleId: () => this.settings.data.characterStyle,
      vehicles: () => this.vehicles.all,
      wanted: () => this.police.stars,
      seen: () => this.police.seen,
      loseCops: () => this.police.reset(),
      busy: () => this.heist.active,
      changed: () => {
        this.hideout.refresh();
        this.applyGadgets();
      },
    });
    // La voiture de Johnny garde la teinte choisie au garage.
    const paint = this.progress.carPaint % CAR_PAINTS.length;
    if (paint) this.vehicles.johnnysCar.repaint(CAR_PAINTS[paint].color);
    this.applyGadgets();

    // --- La police (jalon 6) --------------------------------------------------------
    this.policeUI = new PoliceHUD(hud.root);
    this.police = new Police({
      scene: this.scene, physics, vehicles: this.vehicles, plan: this.city.plan, audio: this.audio, ui: this.policeUI,
      camera: () => this.camera.camera,
      styleId: () => this.settings.data.characterStyle,
      radio: (speaker, lines) => this.heistUI.radio(speaker, lines, true),
      onBusted: (byHarlow) => this.busted(byHarlow),
    }, new THREE.Vector3(SPAWN.x, 0, SPAWN.z));
    // Voler une voiture de police : un indice de plus pour Harlow.
    this.police.onPoliceCarStolen = () => this.progress.addSuspicion(3);
    this.syncOutlines();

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
      career: () => `${money(this.progress.money)} · ${this.progress.rank().title}`,
      newGame: () => this.newGame(),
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
        && !this.hideout.board.isOpen && !this.casino.games.isOpen && !this.styleSelect.isOpen && !this.heist.minigameActive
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
    this.vehicles.update(0, 1, this.player.position);
    this.pedestrians.update(0, this.player.position, this.time.night);
    this.stealth.update(0, 1, this.player.position);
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

  /** Effets des gadgets de Tony (jalon 16) sur Johnny. */
  private applyGadgets(): void {
    const p = this.progress;
    this.player.staminaScale = p.hasUpgrade('souffle') ? 0.625 : 1;
    this.player.jumpScale = p.hasUpgrade('ressorts') ? 1.15 : 1;
  }

  /** Indique au rendu quels objets dessiner sans contour. */
  private syncOutlines(): void {
    const list = [this.player.model, this.heist.van.tony, this.heist.harlow, this.hideout.harlow, ...this.police.harlowModels]
      .concat(this.hq ? [this.hq.tony] : [])
      .filter((m) => m.noOutline);
    this.renderer.noOutline = list.map((m) => m.root);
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

  /** Garde-robe de la planque : le carrousel des styles, sans passer par le menu pause. */
  private openWardrobe(): void {
    this.silenceCar();
    this.audio.uiTick(true);
    this.styleSelect.open(this.player.model.styleId, true).then((id) => {
      if (id && id !== this.player.model.styleId) {
        this.applyStyle(id);
        this.hud.toast(`Nouveau style : « <b>${findStyle(id)?.name ?? id}</b> »`);
      }
      if (this.input.lastDevice === 'keyboard') this.input.requestPointerLock();
      this.timer.reset();
    });
    this.input.releasePointerLock();
  }

  /**
   * Le coup ciblé au tableau, s'il existe et que la réputation le permet (sinon le premier) :
   * Tony gare sa camionnette devant.
   */
  private targetMission(): string {
    const m = findMission(this.progress.data.target);
    return m && this.progress.reputation >= m.rep ? m.id : 'bijouterie';
  }

  /** Ce qui a été photographié sur les lieux d'une mission, pour le plan punaisé au tableau. */
  private intel(id: string): IntelPin[] {
    const m = findMission(id);
    if (!m) return [];
    const b = missionFootprint(m);
    // Le bâtiment, et un peu de rue et de ruelle autour.
    const inShop = (p: THREE.Vector3) => p.x > b.x0 - 4 && p.x < b.x1 + 4 && p.z > b.z0 - 5.5 && p.z < b.z1 + 6;
    const pins: IntelPin[] = [];
    for (const g of this.stealth.guards) if (inShop(g.pos)) pins.push({ label: 'Garde', kind: 'guard', x: g.pos.x, z: g.pos.z, marked: g.marked });
    for (const c of this.stealth.cameras) if (inShop(c.pos)) pins.push({ label: 'Caméra', kind: 'camera', x: c.pos.x, z: c.pos.z, marked: c.marked });
    for (const m of this.stealth.markables) if (inShop(m.pos)) pins.push({ label: m.name, kind: 'item', x: m.pos.x, z: m.pos.z, marked: m.marked });
    return pins;
  }

  /**
   * Coup réussi, Johnny est à la planque : les comptes (progression), la une du journal,
   * puis le bilan. La promesse se résout quand le joueur ferme le bilan.
   */
  private async heistComplete(o: HeistOutcome, time: string): Promise<void> {
    this.audio.fanfare();
    const before = this.progress.suspicion;
    const p = this.progress.completeHeist(o);
    await this.heist.newspaper.show({
      heist: o.heist, approach: o.approach, loot: o.loot, time, count: p.count, day: p.clipping.day, suspicion: this.progress.suspicion,
    });
    const card = HEISTS.find((h) => h.id === o.heist);
    await this.progressUI.showPayout(p, card?.title ?? o.heist, this.progress.rank().title, this.progress.suspicion);
    this.hideout.refresh();
    this.hud.toast(`Coup réussi : <b>+${money(p.earned)}</b> pour toi`, 4500);
    if (before < 60 && this.progress.suspicion >= 60) {
      this.heistUI.radio('Tony', ['Harlow a trop d\'indices… Il va planquer devant le club. Fais-toi oublier : sieste, ou paie pour effacer les traces.'], true);
    } else if (before < 30 && this.progress.suspicion >= 30) {
      this.heistUI.radio('Tony', ['Harlow a ouvert un dossier sur nous. Il y aura une patrouille de plus en ville.'], true);
    }
  }

  /** Menu pause › Nouvelle partie : la sauvegarde est effacée, Johnny repart de zéro. */
  private newGame(): void {
    this.progress.reset();
    this.hideout.refresh();
    this.setPaused(false);
    this.placeJohnny(SPAWN.x, SPAWN.z, 0);
    this.hud.toast('🎬 <b>Nouvelle partie</b> — la sauvegarde a été effacée', 4000);
  }

  /** Plan de la ville en plein écran : la simulation est figée tant qu'il est ouvert. */
  private setMapOpen(open: boolean): void {
    if (open === this.minimap.isOpen) return;
    if (open) {
      this.silenceCar();
      this.endPhoto();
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
      this.silenceCar();
      this.endPhoto();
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
    // La roue de Tony n'existe que pendant la mission (sinon : « va le voir »).
    if (i.pressed('crewWheel') && !this.heist.active) this.heistUI.radio('Tony', this.heist.notOnline, true);
    if (i.pressed('weaponPrev') || i.pressed('weaponNext')) {
      this.hud.toast('Armes : pas encore… Johnny est un gentleman, il préfère la ruse (les armes viendront plus tard)');
    }
  }

  /* ------------------------------------------------------------------ */
  /* Voitures                                                            */
  /* ------------------------------------------------------------------ */

  get driving(): boolean {
    return this.vehicles.driven !== null;
  }

  /** Coupe moteur, crissement et klaxon (pause, plan de la ville). */
  private silenceCar(): void {
    this.audio.setEngine(false, 0, 0);
    this.audio.setSkid(0);
    this.audio.setHorn(false);
  }

  /** Johnny monte dans une voiture (la sienne, une garée ou une du trafic : on vole le conducteur). */
  private enterCar(v: Vehicle): void {
    const stolen = v.mode === 'traffic';
    const cop = this.police.isPoliceCar(v);
    // Voler une voiture sous le nez d'un policier (ou une voiture de police) : des étoiles.
    this.police.onEnterCar(v);
    this.vehicles.enter(v);
    this.player.setDriving(true);
    this.camera.setIgnoredCollider(v.collider);
    this.audio.door();
    this.input.rumble(0.2, 0.4, 80);
    this.hud.setDriving(true);
    this.hud.setPrompt('');
    this.lastPrompt = '';
    this.enterable = null;
    if (cop) this.hud.toast('Voiture de <b>police</b> volée — ils ne vont pas aimer ça !');
    else if (stolen) this.hud.toast('Voiture <b>empruntée</b> — le conducteur file à pied !');
    else if (v === this.vehicles.johnnysCar) this.hud.toast('Ta <b>vieille copine</b> démarre au quart de tour');
  }

  /** Johnny descend : on cherche une place libre à côté de la portière. */
  private exitCar(): void {
    const car = this.vehicles.driven!;
    const world = this.physics.world;
    const rot = { x: 0, y: 0, z: 0, w: 1 };
    const isFree = (x: number, z: number) =>
      world.intersectionWithShape({ x, y: 1.05, z }, rot, EXIT_SHAPE, undefined, EXIT_GROUPS, undefined, car.body) === null;
    const spot = this.vehicles.exit(isFree);
    const onRoof = spot.x === car.renderPos.x && spot.z === car.renderPos.z;
    this.player.teleport(spot.x, onRoof ? 1.9 : 0.15, spot.z, spot.facing);
    this.player.setDriving(false);
    this.camera.setIgnoredCollider(this.player.collider);
    this.camera.resetFov();
    this.silenceCar();
    this.audio.door();
    this.hud.setDriving(false);
  }

  /** Remet Johnny à pied en `x, z` (fin ou échec de mission). */
  private placeJohnny(x: number, z: number, facing: number): void {
    if (this.driving) this.exitCar();
    this.endPhoto();
    this.player.teleport(x, 0.15, z, facing);
    this.camera.yaw = facing + Math.PI;
    // Nouveau départ (fin de mission, arrestation) : la police oublie tout.
    this.police.reset();
  }

  /**
   * Johnny est arrêté. Pendant la mission, c'est elle qui gère (échec) ; sinon fondu au noir,
   * et il est relâché devant le commissariat, faute de preuves.
   */
  private busted(byHarlow: boolean): void {
    this.input.rumble(0.9, 0.8, 500);
    if (this.heist.onBusted()) return;
    this.endPhoto();
    this.escortTimer = 1.6;
    this.escortBusted = true;
    this.bustedByHarlow = byHarlow;
    this.pendingExit = { x: PRECINCT.x, z: PRECINCT.z, facing: PRECINCT.facing };
    this.hud.setFade(true);
  }

  /**
   * La police suit l'enquête de Harlow : une patrouille de plus dès 30 % de soupçon, Harlow
   * dès 2 étoiles à 60 %, et les plaques maquillées font oublier Johnny deux fois plus vite.
   */
  private tunePolice(): void {
    const lvl = this.progress.suspicionLevel;
    const t = this.police.tuning;
    t.extraPatrols = lvl >= 1 ? 1 : 0;
    t.harlowStars = lvl >= 2 ? 2 : POLICE.harlowStars;
    t.loseFactor = this.heist.active && this.progress.hasGear('plaques') ? 2 : 1;
  }

  /** Commandes de conduite lues à la manette ou au clavier. */
  private readDrive(): DriveInput {
    const i = this.input;
    const d = this.driveInput;
    d.throttle = i.throttle();
    d.brake = i.brake();
    d.steer = i.steer();
    d.handbrake = i.handbrake();
    return d;
  }

  /** Klaxon d'une voiture du trafic : volume selon la distance, gauche/droite selon la caméra. */
  private honkAt(x: number, z: number): void {
    const cam = this.camera.camera.position;
    const dx = x - cam.x;
    const dz = z - cam.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 70) return;
    const f = this.camera.forward();
    // Droite de la caméra = (-f.z, f.x) dans le plan.
    const pan = dist > 0.01 ? THREE.MathUtils.clamp((dx * -f.z + dz * f.x) / dist, -1, 1) : 0;
    this.audio.honk(dist, pan);
  }

  /** Chocs de ce pas : son, vibration, et petit secouement si c'est Johnny. */
  private handleImpacts(): void {
    const cam = this.camera.camera.position;
    for (const e of this.vehicles.afterStep(CONFIG.fixedStep)) {
      if (e.mine) {
        this.police.onJohnnyImpact(e.strength, e.x, e.z);
        this.heist.onCarImpact(e.strength, e.x, e.z);
        this.audio.crash(e.strength, 0);
        const k = Math.min(1, e.strength / 14);
        this.input.rumble(0.3 + k * 0.7, 0.5 + k * 0.5, 120 + k * 200);
      } else {
        const dist = Math.hypot(e.x - cam.x, e.z - cam.z);
        if (dist < 60) this.audio.crash(e.strength * 0.7, dist);
      }
    }
  }

  /** Invitation « monter » quand Johnny est près d'une voiture. */
  private updatePrompt(heistPrompt: string): void {
    let html = heistPrompt;
    const v = this.enterable;
    if (!html && v) {
      const key = this.input.lastDevice === 'gamepad' ? '<b class="k">□</b>' : '<b class="k">E</b>';
      const what = v === this.vehicles.johnnysCar ? 'Monter dans <b>ta voiture</b>'
        : this.police.isPoliceCar(v) ? '<b>Voler</b> la voiture de police 🚓'
          : v.mode === 'traffic' ? '<b>Voler</b> cette voiture' : 'Monter dans la voiture';
      html = `${key} ${what}`;
    }
    if (html !== this.lastPrompt) {
      this.lastPrompt = html;
      this.hud.setPrompt(html);
    }
  }

  /** Points de la mini-carte : la voiture de Johnny (s'il n'est pas dedans) et le trafic proche. */
  private updateMapCars(): void {
    const mine = this.vehicles.johnnysCar;
    this.minimap.markers.length = 0;
    if (this.vehicles.driven !== mine) {
      this.minimap.markers.push({ x: mine.renderPos.x, z: mine.renderPos.z, ...CAR_MARKER });
    }
    const dots = this.minimap.carDots;
    dots.length = 0;
    for (const v of this.vehicles.all) {
      if (v === mine || v === this.vehicles.driven || this.police.isUnitCar(v)) continue;
      dots.push({ x: v.renderPos.x, z: v.renderPos.z });
    }
    // Police : points rouge / bleu, et la zone où elle cherche Johnny.
    this.police.mapDots(this.minimap.police);
    this.minimap.search = this.police.searchZone();
  }

  /* ------------------------------------------------------------------ */
  /* Discrétion                                                          */
  /* ------------------------------------------------------------------ */

  /** Joue un son placé dans l'espace : volume selon la distance, gauche/droite selon la caméra. */
  private soundAt(x: number, z: number, maxDist: number, play: (distance: number, pan: number) => void): void {
    const cam = this.camera.camera.position;
    const dx = x - cam.x;
    const dz = z - cam.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxDist) return;
    const f = this.camera.forward();
    const pan = dist > 0.01 ? THREE.MathUtils.clamp((dx * -f.z + dz * f.x) / dist, -1, 1) : 0;
    play(dist, pan);
  }

  /** Conseil radio de Tony, une seule fois par partie. */
  private tip(id: string, html: string, ms = 6500): void {
    if (this.tips.has(id)) return;
    this.tips.add(id);
    this.hud.toast(html, ms);
  }

  /** Johnny entre dans une zone privée (ou en sort). */
  private zoneChanged(zone: StealthZoneDef, entered: boolean): void {
    if (entered && !this.stealth.isPrivate(zone, this.player.position)) {
      // Boutique ouverte : pas de conseil de discrétion, on est un client.
      if (!zone.quiet) this.hud.toast(`<b>${zone.label}</b> : ouvert au public`, 2500);
    } else if (entered) {
      this.hud.toast(`Zone privée : <b>${zone.label}</b>`, 2500);
      const pad = this.input.lastDevice === 'gamepad';
      this.tip('zone', `📻 <b>Tony</b> : Doucement, gamin. Accroupis-toi (<b class="k">${pad ? '○' : 'C'}</b>), `
        + 'reste derrière les caisses et dans l\'ombre, loin des lampes.', 8000);
      setTimeout(() => this.tip('photo', `📻 <b>Tony</b> : Sors l'appareil (<b class="k">${pad ? 'L2' : 'clic droit'}</b>) `
        + `et photographie gardes et caméras (<b class="k">${pad ? 'R2' : 'clic gauche'}</b>) : tu les verras à travers les murs.`, 8000), 8500);
    } else if (this.stealth.alarm) {
      this.hud.toast('Tu as <b>semé</b> les gardes… pour l\'instant');
    }
  }

  /** Un garde attrape Johnny : fondu au noir, puis il se retrouve dehors (sans autre punition). */
  private escorted(exit: { x: number; z: number; facing: number }): void {
    this.endPhoto();
    this.escortTimer = 1.4;
    this.pendingExit = exit;
    this.hud.setFade(true);
    this.input.rumble(0.7, 0.6, 300);
  }

  /** Avance le fondu de « raccompagné dehors ». Renvoie vrai tant que les commandes sont figées. */
  private updateEscort(dt: number): boolean {
    if (this.escortTimer <= 0) return false;
    const before = this.escortTimer;
    this.escortTimer -= dt;
    // À mi-fondu (écran noir), on déplace Johnny.
    if (before > 0.7 && this.escortTimer <= 0.7 && this.pendingExit && this.escortBusted) {
      // Arrêté : relâché devant le commissariat, faute de preuves.
      const e = this.pendingExit;
      this.pendingExit = null;
      this.escortBusted = false;
      this.placeJohnny(e.x, e.z, e.facing);
      this.hud.setFade(false);
      this.hud.toast('🚔 <b>Arrêté !</b> Relâché devant le commissariat… faute de preuves.', 5000);
      if (this.bustedByHarlow) this.heistUI.radio('Harlow', POLICE_LINES.harlowBusted, true);
      this.heistUI.radio('Tony', POLICE_LINES.busted, true);
    } else if (before > 0.7 && this.escortTimer <= 0.7 && this.pendingExit) {
      const e = this.pendingExit;
      this.pendingExit = null;
      this.player.teleport(e.x, 0.15, e.z, e.facing);
      this.camera.yaw = e.facing + Math.PI;
      this.hud.setFade(false);
      this.hud.toast('Le garde t\'a <b>raccompagné dehors</b>… Recommence plus discrètement.', 4500);
      this.tip('caught', '📻 <b>Tony</b> : Pas grave. Observe leurs rondes : ils s\'arrêtent, regardent, repartent. Glisse-toi dans les trous.', 8000);
    }
    return this.escortTimer > 0;
  }

  /** Range l'appareil photo (et rend la vue choisie dans les options). */
  private endPhoto(): void {
    if (!this.photoMode) return;
    this.photoMode = false;
    this.player.aiming = false;
    this.camera.setMode(this.settings.data.viewMode);
    this.hud.setViewfinder(false);
    this.lastViewfinder = '';
  }

  /** Mode repérage : L2 / clic droit tenu = viseur ; R2 / clic gauche = photo (marque la cible). */
  private updatePhoto(dt: number): void {
    const want = !this.driving && this.escortTimer <= 0 && !this.heist.locksPlayer && this.input.held('aim');
    if (want && !this.photoMode) {
      this.photoMode = true;
      this.player.aiming = true;
      // Vue subjective le temps de viser (sans toucher au réglage sauvegardé).
      this.camera.setMode('first');
      this.audio.uiTick(true);
    } else if (!want && this.photoMode) {
      this.endPhoto();
    }
    if (!this.driving) this.camera.setPhotoZoom(this.photoMode ? 1 : 0, dt);
    if (!this.photoMode) return;
    const origin = this.camera.camera.position;
    const dir = this.camera.camera.getWorldDirection(new THREE.Vector3());
    const target = this.stealth.aimed(origin, dir);
    if (this.input.pressed('shoot')) {
      this.audio.shutter();
      this.hud.flash();
      this.input.rumble(0.15, 0.3, 60);
      const shot = this.stealth.photo(origin, dir);
      if (shot && !shot.already) {
        this.hud.toast(`<b>${shot.name}</b> marqué`, 2200);
        if (this.stealth.observers.every((o) => o.marked)) {
          this.tip('allMarked', '📻 <b>Tony</b> : Tout est repéré. Joli travail, on saura quoi faire le jour J.');
        }
      }
    }
    const name = target ? this.stealth.nameOf(target) : '';
    const key = `${name}|${target?.marked ?? false}`;
    if (key !== this.lastViewfinder) {
      this.lastViewfinder = key;
      this.hud.setViewfinder(true, name, target?.marked ?? false);
    }
  }

  /** Badge de discrétion (en haut de l'écran) dans une zone privée. */
  private updateStealthHud(): void {
    const s = this.stealth;
    let state: 'hidden' | 'shadow' | 'exposed' | 'watched' | 'spotted' | 'public' = 'hidden';
    if (s.alarm || s.maxAwareness >= 1) state = 'spotted';
    else if (s.publicHere) state = 'public';
    else if (s.maxAwareness > 0.04) state = 'watched';
    else if (s.exposure > 0.05) state = 'exposed';
    else if (s.inShadow) state = 'shadow';
    const zone = s.zone ? s.zone.label : null;
    const key = `${zone}|${state}`;
    if (key === this.lastStealthHud) return;
    this.lastStealthHud = key;
    this.hud.setStealth(zone, state);
  }

  /**
   * Le nom du quartier s'affiche quand Johnny passe de l'un à l'autre (jalon 9). Une marge de
   * 3 m évite que le message clignote si l'on fait des allers-retours sur la frontière.
   */
  private updateDistrict(): void {
    const { x, z } = this.player.position;
    const inside = (d: (typeof DISTRICTS)[number], m: number) =>
      x > d.x0 - m && x < d.x1 + m && z > (d.z0 ?? -Infinity) - m && z < (d.z1 ?? Infinity) + m;
    const next = DISTRICTS.find((d) => inside(d, 0));
    if (!next || next.id === this.district) return;
    // 3 m de marge avant de quitter un quartier… sauf pour entrer au port (il a priorité).
    const cur = DISTRICTS.find((d) => d.id === this.district);
    const intoPort = next.z0 !== undefined && cur?.z0 === undefined;
    if (cur && !intoPort && inside(cur, 3)) return;
    this.district = next.id;
    this.hud.toast(`${next.icon} <b>${next.name}</b>`, 3500);
  }

  /** Un bruit de talon à chaque foulée (plus longue en courant). */
  private footsteps(dt: number): void {
    const speed = this.player.groundSpeed;
    if (speed < 0.4) {
      this.stride = 0.55; // le prochain pas sonne dès qu'on repart
      return;
    }
    this.stride += speed * dt;
    const length = this.player.isSprinting ? 1.9 : this.player.isRunning ? 1.45 : this.player.crouching ? 0.7 : 0.95;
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
    // --- Une du journal (fin de la bijouterie) : le monde attend --------------------
    if (this.heist.newspaper.isOpen) {
      this.heist.newspaper.update(input);
      this.renderer.render(this.scene, this.camera.camera);
      input.endFrame();
      return;
    }
    // --- Bilan du coup, tableau des plans : idem ------------------------------------
    if (this.progressUI.isOpen || this.hideout.board.isOpen || this.casino.games.isOpen) {
      if (this.progressUI.isOpen) this.progressUI.updateSheet(input);
      else if (this.casino.games.isOpen) this.casino.games.update(input);
      else this.hideout.board.update(input);
      this.renderer.render(this.scene, this.camera.camera);
      input.endFrame();
      return;
    }
    // Échap / Options ferme le mini-jeu en cours (sans ouvrir le menu pause).
    if (input.pressed('pause') && !this.heist.minigameActive) {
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
    const clock = this.time.hours;
    this.time.update(dt, this.settings.data.timeSpeed);
    // Le temps passe pour Harlow aussi : le soupçon retombe doucement.
    this.progress.passHours((this.time.hours - clock + 24) % 24, this.time.hours);
    this.progressUI.update(dt);
    this.tunePolice();
    if (input.pressed('help')) {
      this.settings.data.showHelp = !this.settings.data.showHelp;
      this.settings.save();
      this.applySettings();
    }
    if (input.pressed('fps')) this.hud.toggleFps();
    if (input.pressed('toggleView')) this.toggleView();
    this.comingSoon();

    const escorting = this.updateEscort(dt);
    this.updatePhoto(dt);
    this.updateDistrict();

    // Souris / stick droit : la caméra… sauf pendant la molette du coffre, qu'ils font tourner.
    const look = input.consumeLook(dt);
    let mouseTurn = 0;
    if (this.heist.minigameActive) {
      mouseTurn = -look.yaw * 7;
      look.yaw = look.pitch = look.zoom = 0;
    }
    // La mission passe en premier (parler à Tony, crocheter le coffre…).
    const heistPrompt = this.heist.update(dt, this.driving ? this.vehicles.driven!.renderPos : this.player.position,
      this.driving, !escorting && !this.photoMode, mouseTurn);
    // Puis la planque (tableau, garde-robe, canapé…).
    const hideoutPrompt = this.hideout.update(dt, this.driving ? this.vehicles.driven!.renderPos : this.player.position,
      this.driving, !escorting && !this.photoMode && !this.heist.locksPlayer && !this.heist.consumedInteract);
    // Puis le casino (machines à sous, roulette, bar…).
    const casinoPrompt = this.casino.update(dt, this.driving ? this.vehicles.driven!.renderPos : this.player.position,
      this.driving, !escorting && !this.photoMode && !this.heist.locksPlayer && !this.heist.consumedInteract
        && !this.hideout.locksPlayer && !this.hideout.consumedInteract);
    // Puis les boutiques (portes, commerçants).
    const shopPrompt = this.shops.update(dt, this.driving ? this.vehicles.driven!.renderPos : this.player.position,
      this.driving, !escorting && !this.photoMode && !this.heist.locksPlayer && !this.heist.consumedInteract
        && !this.hideout.locksPlayer && !this.hideout.consumedInteract && !this.casino.locksPlayer && !this.casino.consumedInteract);
    // Puis le QG (Tony, tableau des gadgets, pistolet à peinture).
    const hqPrompt = this.hq.update(dt, this.driving ? this.vehicles.driven!.renderPos : this.player.position,
      this.driving, !escorting && !this.photoMode && !this.heist.locksPlayer && !this.heist.consumedInteract
        && !this.hideout.locksPlayer && !this.hideout.consumedInteract && !this.casino.locksPlayer && !this.casino.consumedInteract
        && !this.shops.consumedInteract);
    const locked = this.heist.locksPlayer || this.hideout.locksPlayer || this.casino.locksPlayer;
    this.player.locked = locked;

    // Monter / descendre (□ / E).
    if (!escorting && !this.photoMode && !locked && !this.heist.consumedInteract && !this.hideout.consumedInteract
      && !this.casino.consumedInteract && !this.shops.consumedInteract && !this.hq.consumedInteract && input.pressed('interact')) {
      if (this.driving) this.exitCar();
      else if (this.enterable) this.enterCar(this.enterable);
    }
    const car = this.vehicles.driven;
    if (!car) {
      if (input.pressed('hatTip') && !this.photoMode && !locked) this.player.model.tipHat();
      if (!escorting && !locked) this.player.handleInput(input);
    } else {
      // En voiture, ▲ / H klaxonne.
      this.audio.setHorn(input.held('hatTip'));
    }

    // Simulation à pas fixe.
    const firstPerson = this.camera.mode === 'first';
    const drive = car ? this.readDrive() : null;
    if (drive && escorting) {
      // Fondu d'une arrestation : la voiture s'arrête.
      drive.throttle = drive.steer = 0;
      drive.brake = 1;
    }
    const peds = (fn: (x: number, z: number) => void) => {
      this.pedestrians.forEachVisible(fn);
      this.police.forEachOfficer(fn);
    };
    const honk = (x: number, z: number) => this.honkAt(x, z);
    this.accumulator += dt;
    const step = CONFIG.fixedStep;
    let steps = 0;
    const js = this.johnnyState;
    js.colliders.length = 0;
    js.colliders.push(car ? car.collider : this.player.collider);
    while (this.accumulator >= step && steps < 5) {
      if (!car && !escorting) this.player.fixedUpdate(step, input, this.camera.forward(), firstPerson ? this.camera.facingYaw() : null);
      this.vehicles.fixedUpdate(step, drive, car ? null : this.player.position, peds, honk);
      const pt = this.policeTarget;
      pt.pos.copy(car ? car.renderPos : this.player.position);
      pt.car = car;
      pt.crouching = !car && this.player.crouching;
      pt.inShadow = !car && this.stealth.inShadow;
      this.police.fixedUpdate(step, pt);
      js.feet.copy(car ? car.renderPos : this.player.position);
      js.crouching = !car && this.player.crouching;
      js.running = !car && this.player.isRunning;
      js.quietFeet = this.progress.hasUpgrade('semelles');
      js.speed = car ? Math.abs(car.forwardSpeed) : this.player.groundSpeed;
      js.driving = !!car;
      js.grounded = car ? true : this.player.isGrounded;
      if (!escorting) this.stealth.fixedUpdate(step, js);
      this.heist.fixedUpdate(step);
      this.physics.step(step);
      this.handleImpacts();
      this.accumulator -= step;
      steps++;
    }
    if (steps === 5) this.accumulator = 0; // on ne rattrape pas un gros retard (onglet en pause)
    const alpha = this.accumulator / step;

    let facing: number;
    if (car) {
      this.vehicles.update(dt, alpha, this.camera.camera.position);
      this.player.followCar(car.renderPos.x, car.renderPos.z, car.renderYaw);
      this.camera.updateVehicle(dt, car.renderPos, car.renderYaw, car.forwardSpeed, look);
      this.player.model.root.visible = false;
      this.audio.setEngine(true, Math.abs(car.forwardSpeed), drive!.throttle);
      this.audio.setSkid(Math.abs(car.forwardSpeed) > 3 ? THREE.MathUtils.clamp((car.slip - 3) / 6, 0, 1) : 0);
      this.hud.setSpeed(Math.abs(car.forwardSpeed) * 3.6);
      facing = car.renderYaw + Math.PI / 2;
    } else {
      // Vibration à l'atterrissage, proportionnelle à la chute.
      const impact = this.player.consumeLanding();
      if (impact > 7) this.input.rumble(Math.min(1, (impact - 6) / 8), 0.2, 90);
      if (impact > 3) this.audio.land(impact);

      this.player.update(dt, alpha);
      this.camera.update(dt, this.player.position, this.player.model.cameraHeights(), look);
      // En vue subjective, on cache Johnny (sinon la caméra est dans sa tête). Idem quand un mur
      // plaque la caméra contre lui (petites pièces : planque, arrière-boutique).
      this.player.model.root.visible = this.camera.firstPersonBlend < 0.6 && this.camera.thirdDistance > 1.1;
      this.vehicles.update(dt, alpha, this.camera.camera.position);
      this.footsteps(dt);
      // Sprint : angle de vue un peu plus large, jauge d'endurance sous Johnny.
      const sprint = this.player.isSprinting ? Math.min(1, this.player.groundSpeed / 10.5) : 0;
      this.camera.sprint += (sprint - this.camera.sprint) * Math.min(1, dt * 5);
      facing = this.player.facing;
      this.enterable = this.vehicles.nearestEnterable(this.player.position);
    }
    this.updatePrompt(heistPrompt || hideoutPrompt || casinoPrompt || hqPrompt || shopPrompt);
    this.stamina.update(this.player.stamina, this.player.isWinded, this.driving || this.photoMode);
    this.sky.follow(this.camera.camera);
    this.lighting.follow(this.player.position);
    this.city.update(dt, this.elapsed);
    const moving = this.movingCars;
    moving.length = 0;
    this.vehicles.forEachMoving((x, z, vx, vz) => moving.push({ x, z, vx, vz }));
    this.pedestrians.update(dt, this.player.position, this.time.night, moving);
    this.police.update(dt, alpha);
    if (this.police.harlowModels.length !== this.harlowCount) {
      this.harlowCount = this.police.harlowModels.length;
      this.syncOutlines();
    }
    this.updateMapCars();
    const wp = this.heist.waypoint();
    if (wp) this.minimap.markers.push(wp);
    // La planque est toujours sur la carte (hors mission, la mission la montre quand il faut).
    if (!this.heist.active) this.minimap.markers.push({ x: HIDEOUT.x, z: HIDEOUT.z, icon: '🎷', color: '#ff4f9a', label: 'Planque' });
    if (!this.heist.active) this.minimap.markers.push({ x: GARAGE_OPEN.x, z: GARAGE_OPEN.z, icon: '🔧', color: '#f2c230', label: 'QG' });
    this.stealth.update(dt, alpha, this.player.position);
    this.updateStealthHud();
    this.minimap.threats = this.stealth.markedOnMap();
    this.minimap.update(this.player.position, facing, this.camera.forward(), this.time.label, this.time.night);

    this.renderer.render(this.scene, this.camera.camera);
    const info = this.renderer.renderer.info.render;
    this.hud.update(dt, () => `${info.calls} appels`);
    input.endFrame();
  }
}
