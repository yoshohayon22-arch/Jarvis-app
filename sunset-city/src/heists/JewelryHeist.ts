import * as THREE from 'three';
import type { Physics } from '../core/Physics';
import type { Input } from '../core/Input';
import type { AudioSystem } from '../core/Audio';
import { PAD, type PadButton } from '../core/Gamepad';
import { toon } from '../core/Toon';
import type { HUD } from '../ui/HUD';
import type { HeistHUD, WheelDir, WheelSlot } from '../ui/HeistHUD';
import { Newspaper, type Approach } from '../ui/Newspaper';
import type { TimeOfDay } from '../world/TimeOfDay';
import type { Stealth } from '../stealth/Stealth';
import type { StealthZoneDef } from '../data/stealth';
import { CharacterModel } from '../characters/CharacterModel';
import {
  ALARM_BOX, CREW, HIDEOUT, LINES, MAIN_SHOWCASE, SAFE, SHOP, SHOWCASES, TONY_SPOT, VAN, type LootDef,
} from '../data/jewelry';
import { JewelryInterior } from './JewelryInterior';
import { TonyVan } from './TonyVan';
import { Minigames } from './Minigames';
import { hint, key, pad } from '../ui/Glyphs';
import { HIDEOUT_ARRIVAL } from '../data/hideout';
import type { HeistOutcome } from '../hideout/Progress';

/**
 * Le Coup de la Bijouterie (jalon 5) : la première vraie mission.
 *
 * Déroulé : on parle à Tony (camionnette devant Diamond Row) → on repère, on choisit son
 * approche → on vole le Cœur de Sunset dans le coffre → on file à la planque (Moonlight Jazz)
 * → une du journal, et l'inspecteur Harlow vient rôder devant la boutique.
 *
 * Trois approches, sans les imposer :
 *  - nuit, discrète : boutique fermée, alarme branchée. On coupe les fils du boîtier (ruelle),
 *    Tony ouvre la porte de service, on évite le garde de nuit et la caméra, on crochète le coffre ;
 *  - jour, déguisée : boutique ouverte, on entre en client (lunettes + moustache). Derrière le
 *    comptoir et dans l'arrière-boutique, c'est interdit : diversion de Tony, caméras coupées ;
 *  - en force : on force la porte ou on découpe une vitrine sous leur nez. L'alarme part au
 *    commissariat : deux étoiles de recherche (jalon 6), il faut semer la police avant de
 *    rentrer à la planque.
 *
 * Toutes les données (positions, prix, répliques) sont dans `data/jewelry.ts`.
 */

const ZONE_ID = 'bijouterie';
const SHOP_CENTER = new THREE.Vector3(-2, 2, 10);
/** Au-delà de cette « vigilance », Johnny est surpris : mini-jeu ou action interrompus. */
const SURPRISED = 0.6;
/** Où l'inspecteur Harlow fait les cent pas, après le coup. */
const HARLOW_SPOT = { x: -5.2, z: 19.8 };

/** Ce dont la mission a besoin du reste du jeu. */
export interface HeistHost {
  scene: THREE.Scene;
  physics: Physics;
  stealth: Stealth;
  input: Input;
  audio: AudioSystem;
  hud: HUD;
  ui: HeistHUD;
  time: TimeOfDay;
  /** Le modèle de Johnny (pour le déguisement). */
  johnnyModel: () => CharacterModel;
  /** Style actuel (Tony et Harlow suivent les styles « trio »). */
  styleId: () => string | null;
  /** Remet Johnny à pied en `x, z` (le fait descendre de voiture si besoin). */
  placeJohnny: (x: number, z: number, facing: number) => void;
  /** Étoiles de recherche de la police (0 = tranquille). */
  wanted: () => number;
  /** Combien de fois le coup a déjà été réussi (sauvegarde, jalon 7). */
  timesDone: () => number;
  /** Matériel acheté au tableau des plans. */
  hasGear: (id: 'stetho' | 'schema' | 'brouilleur' | 'plaques') => boolean;
  /** Approche choisie au tableau des plans (ou null). */
  plan: () => Approach | null;
  /** Harlow planque devant le club : il n'est pas devant la bijouterie. */
  harlowAway: () => boolean;
  /** Coup réussi : la progression fait les comptes (une du journal et bilan ensuite). */
  complete: (o: HeistOutcome, time: string) => Promise<void>;
  /** Coup raté. */
  failed: (why: 'busted' | 'caught') => void;
}

type Order = 'cameras' | 'diversion' | 'door' | 'scan';

const ORDERS: Record<WheelDir, { order: Order; icon: string; label: string }> = {
  up: { order: 'cameras', icon: '📷', label: 'Couper les caméras' },
  right: { order: 'diversion', icon: '🎭', label: 'Diversion' },
  down: { order: 'door', icon: '🚪', label: 'Ouvrir la porte' },
  left: { order: 'scan', icon: '📡', label: 'Repérage' },
};

/** Ce que Johnny peut faire là où il se tient (invitation + action). */
interface Interaction {
  id: string;
  label: string;
  /** Durée à maintenir (0 = un simple appui). */
  hold: number;
  run: () => void;
}

export class JewelryHeist {
  readonly interior: JewelryInterior;
  readonly van: TonyVan;
  readonly harlow: CharacterModel;
  readonly minigames: Minigames;
  readonly newspaper: Newspaper;

  /** La mission est en cours (Tony a donné le plan). */
  active = false;
  /** Boutique ouverte (de 8 h à 20 h). */
  open = true;
  disguised = false;
  alarmCut = false;
  hasHeart = false;
  loot = 0;
  /** Coup déjà réussi une fois (sauvegardé). */
  completed = false;

  private alarmEver = false;
  private heartByDay = false;
  /** Plus haut niveau de recherche pendant la tentative. */
  private maxStars = 0;
  /** Une caméra allumée a repéré Johnny pendant la tentative. */
  private seenByCamera = false;
  private wheelOpen = false;
  private wheelFlash = 0;
  private cooldowns: Record<Order, number> = { cameras: 0, diversion: 0, door: 0, scan: 0 };
  private pending: { order: Order; t: number }[] = [];
  private camerasBack = 0;
  private holdId = '';
  private holdTime = 0;
  private fadeTimer = 0;
  private fadeAction: (() => void) | null = null;
  private tonyHide = 0;
  private said = new Set<string>();
  private wasInside = false;
  private harlowNear = false;
  private disguise: THREE.Group;
  /** Une action de la mission a pris le bouton « interagir » à cette image. */
  consumedInteract = false;
  private lastPrompt = '';

  constructor(private readonly host: HeistHost) {
    const { scene, physics, stealth } = host;
    this.interior = new JewelryInterior(scene, physics);
    this.van = new TonyVan(scene, physics, host.styleId());
    this.harlow = new CharacterModel('harlow', host.styleId());
    this.harlow.root.position.set(HARLOW_SPOT.x, 0.15, HARLOW_SPOT.z);
    scene.add(this.harlow.root);
    this.minigames = new Minigames(host.hud.root, host.audio);
    this.newspaper = new Newspaper(host.hud.root);
    this.disguise = buildDisguise();
    host.ui.onLine = () => host.audio.radioBlip();

    // Ce qu'on peut photographier pendant le repérage.
    stealth.addMarkable('coffre', 'Coffre', new THREE.Vector3(SAFE.x, 1.1, SAFE.z + 0.5), 1.0);
    stealth.addMarkable('vitrine', 'Vitrine principale', new THREE.Vector3(MAIN_SHOWCASE.x, 1.4, MAIN_SHOWCASE.z), 0.8);
    stealth.addMarkable('alarme', 'Boîtier d\'alarme', new THREE.Vector3(ALARM_BOX.x, ALARM_BOX.y, ALARM_BOX.z - 0.1), 0.6);
    stealth.addMarkable('porte-service', 'Porte de service', new THREE.Vector3(SHOP.backDoor.x, 1.4, SHOP.z0 - 0.05), 0.9);
    stealth.addMarkable('porte-entree', 'Porte d\'entrée', new THREE.Vector3(SHOP.frontDoor.x, 1.4, SHOP.z1 + 0.05), 0.9);

    // De jour, la boutique est un lieu public… sauf derrière le comptoir et dans la réserve,
    // ou si Johnny vient sans déguisement pendant la mission (le garde le reconnaît).
    stealth.isPrivate = (zone: StealthZoneDef, p: THREE.Vector3) => {
      if (zone.id !== ZONE_ID || !this.open) return true;
      if (p.z < SHOP.partitionZ || p.x > SHOP.counter.x + 0.25) return true;
      return this.active && !this.disguised;
    };

    this.completed = host.timesDone() > 0;
    this.harlow.root.visible = this.harlowHere();
    this.applyOpen(this.isOpenHour(), true);
  }

  /* ------------------------------------------------------------------ */
  /* État                                                                */
  /* ------------------------------------------------------------------ */

  /** Harlow fait les cent pas devant la boutique (après un premier coup, sauf s'il planque au club). */
  private harlowHere(): boolean {
    return this.completed && !this.active && !this.host.harlowAway();
  }

  private isOpenHour(): boolean {
    const h = this.host.time.hours;
    return h >= SHOP.opens && h < SHOP.closes;
  }

  /** Alarme branchée : boutique fermée et fils intacts. */
  get armed(): boolean {
    return !this.open && !this.alarmCut;
  }

  /** Un mini-jeu, la roue ou la une du journal occupent Johnny. */
  get locksPlayer(): boolean {
    return this.minigames.active || this.wheelOpen || this.newspaper.isOpen || this.fadeTimer > 0;
  }

  get minigameActive(): boolean {
    return this.minigames.active;
  }

  private inside(p: THREE.Vector3): boolean {
    return p.x > SHOP.x0 && p.x < SHOP.x1 && p.z > SHOP.z0 && p.z < SHOP.z1;
  }

  /** Ouvre ou ferme la boutique (vendeur, ronde du garde, porte, lumières). */
  private applyOpen(open: boolean, force = false): void {
    if (open === this.open && !force) return;
    this.open = open;
    this.interior.setOpen(open);
    this.host.stealth.setOpen(ZONE_ID, open);
  }

  private say(id: string, lines: string[], speaker = 'Tony', once = true): void {
    if (once && this.said.has(id)) return;
    this.said.add(id);
    this.host.ui.radio(speaker, lines);
  }

  /* ------------------------------------------------------------------ */
  /* Événements venus du jeu                                             */
  /* ------------------------------------------------------------------ */

  /**
   * L'alarme d'une zone sonne (ou s'arrête). Celle de la bijouterie prévient le commissariat :
   * c'est le jeu qui donne les étoiles (jalon 6) ; la mission note l'approche « en force ».
   */
  onAlarm(on: boolean, zone: StealthZoneDef | null): void {
    if (!on || zone?.id !== ZONE_ID || !this.active) return;
    if (!this.alarmEver) this.host.ui.radio('Tony', LINES.police, true);
    this.alarmEver = true;
  }

  /** Johnny est arrêté par la police. Pendant la mission : échec (renvoie vrai). */
  /** Une caméra (allumée) a repéré Johnny : indice pour Harlow. */
  noteCamera(): void {
    if (this.active) this.seenByCamera = true;
  }

  onBusted(): boolean {
    if (!this.active) return false;
    this.fail('busted');
    return true;
  }

  /**
   * Un garde attrape Johnny. Avec du butin sur lui ou l'alarme lancée, la mission échoue ;
   * sinon il est simplement raccompagné dehors (renvoie faux : le jeu s'en charge).
   */
  onCaught(): boolean {
    if (!this.active || (this.loot === 0 && !this.alarmEver)) return false;
    this.fail('caught');
    return true;
  }

  /** Le joueur a changé de style : on remet le déguisement, et Tony / Harlow suivent. */
  refreshStyle(): void {
    const id = this.host.styleId();
    if (id) {
      this.van.tony.setStyle(id);
      this.harlow.setStyle(id);
    }
    this.setDisguise(this.disguised);
  }

  /* ------------------------------------------------------------------ */
  /* Mise à jour (une fois par image)                                     */
  /* ------------------------------------------------------------------ */

  /**
   * `johnny` = position (pieds, ou voiture), `driving` = au volant, `canAct` = ni appareil photo
   * ni fondu. `mouseTurn` = souris pour la molette du coffre. Renvoie l'invitation à afficher.
   */
  update(dt: number, johnny: THREE.Vector3, driving: boolean, canAct: boolean, mouseTurn: number): string {
    const { input, ui, stealth } = this.host;
    this.consumedInteract = false;
    ui.update(dt);
    this.interior.update(dt);
    this.van.update(dt, johnny);
    if (this.active) this.maxStars = Math.max(this.maxStars, this.host.wanted());
    else if (this.fadeTimer <= 0 && !this.newspaper.isOpen) this.harlow.root.visible = this.harlowHere();
    this.updateHarlow(dt, johnny);

    // Fondu (échec, fin) : on attend le noir pour déplacer Johnny.
    if (this.fadeTimer > 0) {
      this.fadeTimer -= dt;
      if (this.fadeTimer <= 0 && this.fadeAction) {
        const a = this.fadeAction;
        this.fadeAction = null;
        a();
      }
      return '';
    }

    // La boutique ouvre et ferme avec l'heure (jamais sous le nez de Johnny).
    if (!this.inside(johnny) && !this.minigames.active) this.applyOpen(this.isOpenHour());

    if (this.tonyHide > 0) {
      this.tonyHide -= dt;
      if (this.tonyHide <= 0 && this.active) this.van.setTonyVisible(false);
    }

    // Mini-jeu en cours : surpris par un garde ou une caméra, il s'arrête net.
    if (this.minigames.active) {
      if (stealth.maxAwareness >= SURPRISED) {
        this.minigames.abort();
        this.host.hud.toast('<b>Surpris !</b> Tu lâches tout.');
      } else {
        this.minigames.update(dt, input, mouseTurn);
      }
      this.updateTimers(dt, johnny);
      this.updateObjective(johnny);
      return '';
    }

    if (this.active) this.updateWheel(dt, johnny, driving);
    this.updateTimers(dt, johnny);
    this.updateLines(johnny);
    this.updateObjective(johnny);

    // Fin : le Cœur de Sunset arrive à la planque… sans la police aux trousses.
    const atHideout = Math.hypot(johnny.x - HIDEOUT.x, johnny.z - HIDEOUT.z) < HIDEOUT.radius + (driving ? 3 : 0);
    if (this.active && this.hasHeart && atHideout) {
      if (this.host.wanted() === 0) {
        this.finish();
        return '';
      }
      this.say('hideoutHot', LINES.hideoutHot);
    }

    // Invitation et action à l'endroit où se tient Johnny.
    const it = !driving && canAct && !this.wheelOpen ? this.interaction(johnny) : null;
    let prompt = '';
    if (it) {
      const k = hint(key('E'), pad('square'));
      if (it.hold > 0) {
        const holding = input.held('interact') && (this.holdId === it.id || input.pressed('interact'));
        if (holding) {
          if (this.holdId !== it.id) {
            this.holdId = it.id;
            this.holdTime = 0;
          }
          this.consumedInteract = true;
          this.holdTime += dt;
          if (stealth.maxAwareness >= SURPRISED) {
            this.holdId = '';
            this.host.hud.toast('<b>Surpris !</b> Tu t\'arrêtes net.');
          } else if (this.holdTime >= it.hold) {
            this.holdId = '';
            it.run();
          }
        } else {
          this.holdId = '';
        }
        prompt = `${k} <b>Maintenir</b> : ${it.label}`;
      } else {
        this.holdId = '';
        prompt = `${k} ${it.label}`;
        if (input.pressed('interact')) {
          this.consumedInteract = true;
          it.run();
        }
      }
    } else {
      this.holdId = '';
    }
    ui.setHold(this.holdId ? this.holdTime / (it?.hold || 1) : null, it?.label ?? '');
    this.lastPrompt = prompt;
    return prompt;
  }

  /** Dernière invitation calculée (pour les tests). */
  get prompt(): string {
    return this.lastPrompt;
  }

  /** Que peut faire Johnny ici ? (la première action trouvée l'emporte) */
  private interaction(p: THREE.Vector3): Interaction | null {
    const near = (x: number, z: number, r: number) => Math.hypot(p.x - x, p.z - z) < r;
    // Tony, devant sa camionnette.
    if (!this.active && this.van.tony.root.visible && near(this.van.tonyPos.x, this.van.tonyPos.z, 2.6)) {
      return { id: 'tony', label: this.completed ? 'Parler à <b>Tony</b> (rejouer le coup)' : 'Parler à <b>Tony</b>', hold: 0, run: () => this.start() };
    }
    if (!this.active) return null;
    // Déguisement, à l'arrière de la camionnette.
    if (near(VAN.x - 2.9, VAN.z, 1.8) || near(VAN.x, VAN.z, 3.0)) {
      return {
        id: 'disguise', label: this.disguised ? 'Enlever le <b>déguisement</b>' : 'Mettre le <b>déguisement</b>', hold: 0,
        run: () => this.toggleDisguise(),
      };
    }
    // Boîtier d'alarme (dans la ruelle).
    if (!this.alarmCut && p.z < SHOP.z0 && near(ALARM_BOX.x, ALARM_BOX.z - 0.6, 1.3)) {
      return { id: 'wires', label: 'Couper les fils de l\'<b>alarme</b>', hold: 0, run: () => this.openWires() };
    }
    // Porte de service, de dehors (fermée) : la forcer.
    const bd = SHOP.backDoor;
    if (!this.interior.backDoor.isOpen && p.z < SHOP.z0 && near(bd.x, SHOP.z0 - 0.6, 1.3)) {
      return { id: 'force', label: '<b>Forcer</b> la porte de service', hold: 2.0, run: () => this.forceDoor() };
    }
    // … de dedans : elle s'ouvre (la serrure est de ce côté).
    if (!this.interior.backDoor.isOpen && p.z > SHOP.z0 && near(bd.x, SHOP.z0 + 0.8, 1.3)) {
      return { id: 'back-in', label: 'Ouvrir la porte de service', hold: 0, run: () => this.openBackDoor() };
    }
    if (!this.inside(p)) return null;
    // Coffre.
    if (near(SAFE.x, SAFE.z + 1.05, 1.15)) {
      if (!this.interior.safeOpen) return { id: 'safe', label: 'Crocheter le <b>coffre</b>', hold: 0, run: () => this.openSafe() };
      if (!this.interior.safeEmpty) return { id: 'heart', label: `Prendre <b>${SAFE.label}</b>`, hold: 0, run: () => this.takeHeart() };
    }
    // Vitrines.
    for (const c of [MAIN_SHOWCASE, ...SHOWCASES]) {
      if (this.interior.isTaken(c.id)) continue;
      const main = c === MAIN_SHOWCASE;
      if (near(c.x, c.z, main ? 1.35 : 1.5)) {
        return { id: c.id, label: `Découper la vitrine (${main ? c.label : c.label.toLowerCase()})`, hold: main ? 2.2 : 1.5, run: () => this.cutCase(c) };
      }
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Actions                                                             */
  /* ------------------------------------------------------------------ */

  /** On parle à Tony : il donne le plan (ou propose de rejouer). */
  private start(): void {
    const { ui } = this.host;
    this.completed = this.host.timesDone() > 0;
    if (this.completed) {
      this.interior.reset();
      ui.radio('Tony', LINES.replay, true);
      ui.radio('Tony', LINES.intro.slice(2));
    } else {
      ui.radio('Tony', LINES.intro, true);
    }
    this.resetRun();
    this.active = true;
    this.harlow.root.visible = false;
    if (this.isOpenHour()) {
      this.setDisguise(true);
      ui.radio('Tony', LINES.disguise);
    } else {
      ui.radio('Tony', LINES.nightClosed);
    }
    // Le matériel acheté au tableau des plans, et le plan affiché.
    const gear = (['stetho', 'schema', 'brouilleur', 'plaques'] as const).filter((g) => this.host.hasGear(g));
    this.minigames.gear = { stetho: gear.includes('stetho'), schema: gear.includes('schema') };
    if (gear.length) {
      const names = { stetho: 'le stéthoscope pro', schema: 'le schéma du boîtier', brouilleur: 'le brouilleur radio', plaques: 'les plaques maquillées' };
      ui.radio('Tony', [`J'ai pris ${gear.map((g) => names[g]).join(', ')}. Ça va nous servir.`]);
    }
    const plan = this.host.plan();
    if (plan) ui.radio('Tony', [PLAN_LINES[plan]]);
    // Tony monte à l'arrière de la camionnette avec son matériel.
    this.tonyHide = 2.5;
    this.host.audio.uiTick(true);
  }

  private toggleDisguise(): void {
    if (!this.disguised && !this.isOpenHour()) {
      this.host.ui.radio('Tony', LINES.disguiseNight, true);
      return;
    }
    this.setDisguise(!this.disguised);
    this.host.audio.door();
    this.host.hud.toast(this.disguised ? 'Déguisement <b>mis</b> : lunettes et moustache' : 'Déguisement <b>enlevé</b>');
  }

  private openWires(): void {
    this.say('alarmBox', LINES.alarmBox);
    this.minigames.openWires((r) => {
      if (r === 'success') {
        this.alarmCut = true;
        this.interior.setAlarmCut(true);
        this.host.ui.radio('Tony', LINES.alarmCut, true);
      } else if (r === 'fail') {
        this.host.ui.radio('Tony', LINES.wrongWire, true);
        this.host.stealth.triggerAlarm(ZONE_ID, ALARM_BOX.x, ALARM_BOX.z);
      }
    });
  }

  private openSafe(): void {
    this.say('safe', LINES.safe);
    this.minigames.openSafe((r) => {
      if (r !== 'success') return;
      this.interior.openSafe();
      this.host.audio.safeOpen();
      this.host.input.rumble(0.5, 0.6, 250);
    });
  }

  private takeHeart(): void {
    // Vu en train de vider le coffre : flagrant délit.
    this.host.stealth.crime(SAFE.x, SAFE.z);
    this.interior.emptySafe();
    this.hasHeart = true;
    this.heartByDay = this.open;
    this.loot += SAFE.value;
    this.host.audio.fanfare();
    this.host.ui.radio('Tony', LINES.safeOpen, true);
    this.host.hud.toast(`<b>${SAFE.label}</b> : +${SAFE.value.toLocaleString('fr-FR')} $`, 3500);
  }

  private cutCase(c: LootDef): void {
    const { stealth, audio } = this.host;
    audio.glassCut();
    // Témoin ? Alarme. Sinon, les capteurs de la boutique fermée s'en chargent.
    if (!stealth.crime(c.x, c.z) && this.armed) stealth.triggerAlarm(ZONE_ID, c.x, c.z);
    this.interior.takeCase(c.id);
    this.loot += c.value;
    this.host.hud.toast(`${c.label} : <b>+${c.value.toLocaleString('fr-FR')} $</b>`, 2600);
    if (c !== MAIN_SHOWCASE) this.say('showcase', LINES.showcase);
  }

  private forceDoor(): void {
    const { stealth, audio } = this.host;
    audio.crash(4, 0);
    if (!stealth.crime(SHOP.backDoor.x, SHOP.z0) && this.armed) stealth.triggerAlarm(ZONE_ID, SHOP.backDoor.x, SHOP.z0);
    this.interior.backDoor.set(true);
  }

  private openBackDoor(): void {
    this.interior.backDoor.set(true);
    this.host.audio.door();
  }

  /** Met ou enlève les lunettes et la moustache (accrochées à la tête du modèle). */
  private setDisguise(on: boolean): void {
    this.disguised = on;
    this.disguise.removeFromParent();
    if (!on) return;
    const head = this.host.johnnyModel().pieces.head;
    fitToHead(this.disguise, head);
    head.add(this.disguise);
  }

  /* ------------------------------------------------------------------ */
  /* Roue de Tony                                                        */
  /* ------------------------------------------------------------------ */

  /**
   * Tab ouvre la roue, puis ↑ → ↓ ← (ou ZQSD) choisit l'ordre. À la manette, chaque bouton de
   * la croix donne directement son ordre (la roue s'affiche un instant pour confirmer).
   */
  private updateWheel(dt: number, johnny: THREE.Vector3, driving: boolean): void {
    const { input, ui } = this.host;
    const dirs: [WheelDir, PadButton][] = [['up', PAD.up], ['right', PAD.right], ['down', PAD.down], ['left', PAD.left]];
    for (const [dir, button] of dirs) {
      if (input.pad.wasPressed(button)) {
        this.wheelFlash = 1.3;
        this.order(dir, johnny, driving);
      }
    }
    if (input.keyPressed('Tab')) {
      this.wheelOpen = !this.wheelOpen;
      this.host.audio.uiTick(this.wheelOpen);
    } else if (this.wheelOpen) {
      const pick: [WheelDir, boolean][] = [
        ['up', input.keyPressed('ArrowUp') || input.keyPressed('KeyW')],
        ['right', input.keyPressed('ArrowRight') || input.keyPressed('KeyD')],
        ['down', input.keyPressed('ArrowDown') || input.keyPressed('KeyS')],
        ['left', input.keyPressed('ArrowLeft') || input.keyPressed('KeyA')],
      ];
      const chosen = pick.find(([, on]) => on);
      if (chosen) {
        this.order(chosen[0], johnny, driving);
        this.wheelOpen = false;
      } else if (input.pressed('menuBack')) {
        this.wheelOpen = false;
      }
    }
    this.wheelFlash = Math.max(0, this.wheelFlash - dt);
    ui.setWheel(this.wheelOpen || this.wheelFlash > 0 ? this.slots() : null);
  }

  private slots(): WheelSlot[] {
    return (Object.keys(ORDERS) as WheelDir[]).map((dir) => ({
      dir, icon: ORDERS[dir].icon, label: ORDERS[dir].label, wait: this.cooldowns[ORDERS[dir].order],
    }));
  }

  /** Le joueur donne un ordre à Tony. */
  private order(dir: WheelDir, johnny: THREE.Vector3, _driving: boolean): void {
    const order = ORDERS[dir].order;
    const { ui, audio } = this.host;
    if (this.cooldowns[order] > 0 || this.pending.some((p) => p.order === order)) {
      ui.radio('Tony', LINES.busy, true);
      return;
    }
    // La porte : il faut être devant, et que l'alarme soit coupée.
    if (order === 'door') {
      if (Math.hypot(johnny.x - SHOP.backDoor.x, johnny.z - SHOP.z0) > CREW.door.range) {
        ui.radio('Tony', LINES.doorFar, true);
        return;
      }
      if (this.armed) {
        ui.radio('Tony', LINES.doorRefused, true);
        return;
      }
    }
    audio.radioBlip();
    ui.radio('Tony', [['Je m\'occupe des caméras.', 'Je prépare une diversion.', 'J\'arrive pour la porte.', 'J\'écoute leurs radios…'][['cameras', 'diversion', 'door', 'scan'].indexOf(order)]], true);
    this.pending.push({ order, t: CREW[order].delay });
    // Le brouilleur radio : Tony recharge deux fois plus vite.
    this.cooldowns[order] = CREW[order].delay + CREW[order].cooldown * (this.host.hasGear('brouilleur') ? 0.5 : 1);
  }

  /** Un ordre de Tony prend effet (après son temps de préparation). */
  private execute(order: Order, johnny: THREE.Vector3): void {
    const { stealth, ui, audio } = this.host;
    switch (order) {
      case 'cameras': {
        const n = stealth.disableCameras(SHOP_CENTER, CREW.cameras.radius, CREW.cameras.duration);
        ui.radio('Tony', n ? LINES.camerasCut : ['Pas de caméra dans le coin, gamin.'], true);
        if (n) this.camerasBack = CREW.cameras.duration;
        break;
      }
      case 'diversion': {
        if (this.open) {
          // Tony fait le clown devant la vitrine : tout le monde regarde dehors.
          stealth.distract(ZONE_ID, -5.6, SHOP.z1 - 1.45, 0, CREW.diversion.duration);
          ui.radio('Tony', LINES.diversionDay, true);
        } else {
          // Un bruit à l'autre bout de la boutique.
          const back = johnny.z < SHOP.partitionZ;
          stealth.distract(ZONE_ID, back ? -5.2 : -3.2, back ? 15.2 : 5.4, back ? 0 : Math.PI, CREW.diversion.duration);
          ui.radio('Tony', LINES.diversionNight, true);
        }
        audio.guardHuh(12, 0);
        break;
      }
      case 'door':
        this.interior.backDoor.set(true);
        audio.door();
        ui.radio('Tony', LINES.doorOpen, true);
        break;
      case 'scan':
        stealth.reveal(CREW.scan.duration);
        ui.radio('Tony', LINES.scan, true);
        break;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Minuteries, répliques, objectif                                      */
  /* ------------------------------------------------------------------ */

  private updateTimers(dt: number, johnny: THREE.Vector3): void {
    for (const o of Object.keys(this.cooldowns) as Order[]) this.cooldowns[o] = Math.max(0, this.cooldowns[o] - dt);
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.t -= dt;
      if (p.t <= 0) {
        this.pending.splice(i, 1);
        if (this.active) this.execute(p.order, johnny);
      }
    }
    if (this.camerasBack > 0) {
      this.camerasBack -= dt;
      if (this.camerasBack <= 0 && this.active) this.host.ui.radio('Tony', LINES.camerasBack, true);
    }
  }

  /** Conseils de Tony au bon moment (une fois chacun par tentative). */
  private updateLines(p: THREE.Vector3): void {
    if (!this.active) return;
    const d = Math.hypot(p.x - SHOP_CENTER.x, p.z - SHOP_CENTER.z);
    if (d < 13 && this.open) this.say('nearShop', LINES.nearShop);
    if (d < 16 && !this.open && !this.alarmCut) this.say('nightClosed2', LINES.nightClosed);
    const inside = this.inside(p);
    if (inside && !this.wasInside && this.open && !this.disguised) this.say('recognized', LINES.recognized);
    this.wasInside = inside;
  }

  private updateObjective(p: THREE.Vector3): void {
    const { ui } = this.host;
    if (!this.active) {
      ui.setObjective(null);
      return;
    }
    let text: string;
    if (this.hasHeart && this.host.wanted() > 0) text = 'Sème la <b>police</b> 🚓 avant de rentrer à la planque (personne ne doit te suivre).';
    else if (this.hasHeart) text = 'Rapporte le butin à la planque : le <b>Moonlight Jazz</b> 🎷';
    else if (this.interior.safeOpen) text = `Prends <b>${SAFE.label}</b> dans le coffre`;
    else if (this.inside(p)) text = `Ouvre le <b>coffre</b> de l'arrière-boutique (${SAFE.label})`;
    else if (this.open) text = this.disguised
      ? 'Entre en client par la porte d\'entrée. Le coffre est dans l\'arrière-boutique.'
      : 'Entre comme tu veux… mais sans déguisement, le garde te reconnaîtra.';
    else if (this.armed) text = 'C\'est fermé : coupe l\'<b>alarme</b> (boîtier dans la ruelle), puis passe par la porte de service.';
    else text = 'Alarme coupée : entre par la <b>porte de service</b> (Tony peut l\'ouvrir).';
    ui.setObjective('Le coup de la bijouterie', text, this.loot);
  }

  /** Repère de l'objectif sur la mini-carte (ou null). */
  waypoint(): { x: number; z: number; icon: string; color: string; label: string } | null {
    if (!this.active) {
      return this.van.tony.root.visible ? { x: TONY_SPOT.x, z: TONY_SPOT.z, icon: '📻', color: '#ff8c42', label: 'Tony' } : null;
    }
    if (this.hasHeart) return { x: HIDEOUT.x, z: HIDEOUT.z, icon: '🎷', color: '#ff4f9a', label: HIDEOUT.label };
    if (this.armed) return { x: ALARM_BOX.x, z: ALARM_BOX.z - 1, icon: '⚡', color: '#ff4f9a', label: 'Boîtier d\'alarme' };
    return { x: SAFE.x, z: SAFE.z, icon: '💎', color: '#ff4f9a', label: 'Coffre' };
  }

  /* ------------------------------------------------------------------ */
  /* Fin de mission                                                      */
  /* ------------------------------------------------------------------ */

  /** Remise à zéro d'une tentative. */
  private resetRun(): void {
    this.alarmCut = false;
    this.hasHeart = false;
    this.heartByDay = false;
    this.loot = 0;
    this.alarmEver = false;
    this.maxStars = 0;
    this.seenByCamera = false;
    this.pending.length = 0;
    this.camerasBack = 0;
    for (const o of Object.keys(this.cooldowns) as Order[]) this.cooldowns[o] = 0;
    this.said.clear();
    this.wheelOpen = false;
  }

  /** Échec : la police (« busted ») ou le garde avec le butin (« caught »). */
  private fail(why: 'busted' | 'caught'): void {
    const { hud, ui, stealth, input } = this.host;
    this.minigames.abort();
    this.wheelOpen = false;
    ui.setWheel(null);
    ui.setHold(null);
    hud.setFade(true);
    input.rumble(0.8, 0.6, 400);
    this.fadeTimer = 1.3;
    this.fadeAction = () => {
      this.active = false;
      this.resetRun();
      stealth.calmAll();
      this.interior.reset();
      this.setDisguise(false);
      this.van.setTonyVisible(true);
      this.harlow.root.visible = this.harlowHere();
      this.host.placeJohnny(TONY_SPOT.x - 1.2, TONY_SPOT.z + 1.4, Math.PI * 0.85);
      hud.setFade(false);
      ui.radio('Tony', why === 'busted' ? LINES.busted : LINES.caught, true);
      hud.toast(why === 'busted' ? '🚓 <b>Arrêté</b> — mission ratée' : '<b>Pris</b> avec le butin — mission ratée', 4000);
      this.host.failed(why);
    };
  }

  /** Le butin est à la planque : la progression fait les comptes (une du journal, bilan). */
  private finish(): void {
    const { hud, ui, stealth } = this.host;
    const outcome: HeistOutcome = {
      heist: ZONE_ID,
      approach: this.alarmEver ? 'force' : this.heartByDay ? 'deguise' : 'discret',
      loot: this.loot,
      maxStars: this.maxStars,
      alarm: this.alarmEver,
      seenByCamera: this.seenByCamera,
      byDay: this.heartByDay,
    };
    const when = this.host.time.label;
    this.active = false;
    this.wheelOpen = false;
    ui.setWheel(null);
    ui.setHold(null);
    ui.setObjective(null);
    ui.clearRadio();
    hud.setFade(true);
    this.fadeTimer = 1.0;
    this.fadeAction = () => {
      // Johnny se retrouve dans la planque, devant le tableau des plans.
      this.host.placeJohnny(HIDEOUT_ARRIVAL.x, HIDEOUT_ARRIVAL.z, HIDEOUT_ARRIVAL.facing);
      stealth.calmAll();
      this.setDisguise(false);
      hud.setFade(false);
      this.completed = true;
      this.host.complete(outcome, when).then(() => {
        this.van.setTonyVisible(true);
        this.harlow.root.visible = this.harlowHere();
        this.harlowNear = false;
        ui.radio('Tony', LINES.home, true);
        if (this.harlowHere()) {
          ui.radio('Tony', ['L\'inspecteur Harlow traîne devant la bijouterie… Va donc lui dire bonjour, l\'air de rien.']);
        }
      });
    };
  }

  /** Harlow fait les cent pas devant Diamond Row et lâche sa réplique quand Johnny passe. */
  private updateHarlow(dt: number, johnny: THREE.Vector3): void {
    const h = this.harlow.root;
    if (!h.visible) return;
    const d = Math.hypot(johnny.x - h.position.x, johnny.z - h.position.z);
    const target = d < 7 ? Math.atan2(johnny.x - h.position.x, johnny.z - h.position.z) : Math.PI;
    let delta = target - h.rotation.y;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    h.rotation.y += delta * (1 - Math.exp(-3 * dt));
    this.harlow.animate(dt, { speed: 0, grounded: true, verticalVelocity: 0, running: false, crouching: false });
    if (d < 4.5 && !this.harlowNear) {
      this.harlowNear = true;
      this.host.ui.radio('Harlow', LINES.harlow, true);
    } else if (d > 12) {
      this.harlowNear = false;
    }
  }
}

/** Ce que dit Tony au départ, selon le plan punaisé au tableau. */
const PLAN_LINES: Record<Approach, string> = {
  discret: 'Le plan du tableau : de nuit, en douceur. On coupe l\'alarme et personne ne nous voit.',
  deguise: 'Le plan du tableau : de jour, déguisé. Tu entres en client, je fais diversion.',
  force: 'Le plan du tableau : en force. On casse, on rafle, et on sème les flics.',
};

/* ------------------------------------------------------------------ */
/* Déguisement                                                          */
/* ------------------------------------------------------------------ */

/** Lunettes rondes et moustache en guidon, à l'échelle 1 (tête d'environ 0,3 m). */
function buildDisguise(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'deguisement';
  const frame = toon('#1c1630');
  const lens = new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.45 });
  const glasses = new THREE.Group();
  glasses.name = 'lunettes';
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 6, 20), frame);
    ring.position.set(s * 0.065, 0, 0);
    glasses.add(ring);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.048, 16), lens);
    glass.position.set(s * 0.065, 0, -0.002);
    glasses.add(glass);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.16), frame);
    arm.position.set(s * 0.118, 0.01, -0.08);
    glasses.add(arm);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 0.01), frame);
  glasses.add(bridge);
  g.add(glasses);
  const stache = new THREE.Group();
  stache.name = 'moustache';
  const hair = toon('#2b1d16');
  for (const s of [-1, 1]) {
    const half = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.07, 4, 8), hair);
    half.rotation.z = s * (Math.PI / 2 - 0.35);
    half.position.set(s * 0.042, -0.012, 0);
    stache.add(half);
    const curl = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), hair);
    curl.position.set(s * 0.088, 0.006, 0);
    stache.add(curl);
  }
  g.add(stache);
  return g;
}

/**
 * Place le déguisement sur la tête d'un style quelconque : on mesure la tête (sans le chapeau)
 * dans son propre repère, puis on pose les lunettes à hauteur des yeux et la moustache plus bas,
 * contre la face avant (+Z).
 */
function fitToHead(g: THREE.Group, head: THREE.Object3D): void {
  head.updateWorldMatrix(true, true);
  const inv = head.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  const skip = new Set<THREE.Object3D>();
  head.traverse((o) => {
    if (o.name === 'hat') o.traverse((c) => skip.add(c));
  });
  head.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || skip.has(m) || m.name === 'deguisement' || !m.visible) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    tmp.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
    box.union(tmp);
  });
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.15, 0, -0.15), new THREE.Vector3(0.15, 0.3, 0.15));
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const scale = THREE.MathUtils.clamp(size.x / 0.3, 0.5, 2.2);
  g.scale.setScalar(scale);
  // Face avant à une hauteur donnée : la tête est à peu près un ellipsoïde.
  const front = (y: number) => {
    const t = THREE.MathUtils.clamp((y - c.y) / (size.y / 2), -0.95, 0.95);
    return c.z + (size.z / 2) * Math.sqrt(1 - t * t);
  };
  const glasses = g.getObjectByName('lunettes')!;
  const stache = g.getObjectByName('moustache')!;
  g.position.set(0, 0, 0);
  const eyeY = box.min.y + size.y * 0.56;
  const mouthY = box.min.y + size.y * 0.3;
  glasses.position.set(c.x / scale, eyeY / scale, (front(eyeY) + 0.012) / scale);
  stache.position.set(c.x / scale, mouthY / scale, (front(mouthY) + 0.008) / scale);
}
