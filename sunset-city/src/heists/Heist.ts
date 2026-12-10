import * as THREE from 'three';
import type { Physics } from '../core/Physics';
import type { Input } from '../core/Input';
import type { AudioSystem } from '../core/Audio';
import { PAD, type PadButton } from '../core/Gamepad';
import type { HUD } from '../ui/HUD';
import type { HeistHUD, WheelDir, WheelSlot } from '../ui/HeistHUD';
import { Newspaper, type Approach } from '../ui/Newspaper';
import type { TimeOfDay } from '../world/TimeOfDay';
import type { Stealth } from '../stealth/Stealth';
import type { StealthZoneDef } from '../data/stealth';
import { CharacterModel } from '../characters/CharacterModel';
import { HIDEOUT, HIDEOUT_ARRIVAL } from '../data/hideout';
import type { HeistOutcome } from '../hideout/Progress';
import { hint, key, pad } from '../ui/Glyphs';
import type { FailReason, HeistActions, LootDef, MissionDef, MissionInterior, MissionLines, TrafficBlocker } from '../missions/types';
import { MISSIONS } from '../missions';
import { missionLines } from './lines';
import { StandardInterior } from './StandardInterior';
import { TonyVan } from './TonyVan';
import { Minigames } from './Minigames';
import { buildDisguise, fitToHead } from './Disguise';
import { missionFootprint } from '../missions/site';

/**
 * Le moteur des casses (jalon 5, rendu générique au jalon 8). Il ne connaît aucune mission :
 * il lit les fichiers de `src/missions/` (voir `missions/README.md`).
 *
 * Déroulé de chaque mission : on parle à Tony (sa camionnette est garée devant la cible choisie
 * au tableau des plans) → on repère, on choisit son approche → on prend la cible → on file à
 * la planque (Moonlight Jazz) → une du journal, et l'inspecteur Harlow vient rôder sur les lieux.
 *
 * Trois approches, sans les imposer :
 *  - nuit, discrète : c'est fermé, l'alarme est branchée. On coupe les fils du boîtier, Tony
 *    ouvre la porte de service, on évite les gardes et les caméras ;
 *  - jour, déguisée (si la boutique a des heures d'ouverture) : on entre en client. Les zones
 *    réservées sont interdites : diversion de Tony, caméras coupées ;
 *  - en force : on force la porte, on casse les vitrines. L'alarme part au commissariat (deux
 *    étoiles, jalon 6) : il faut semer la police avant de rentrer à la planque.
 */

/** Au-delà de cette « vigilance », Johnny est surpris : mini-jeu ou action interrompus. */
const SURPRISED = 0.6;

/** Commandes de Tony (roue) : durée de l'effet, temps de préparation et de recharge, en secondes. */
export const CREW = {
  cameras: { delay: 3, duration: 30, cooldown: 45, radius: 45 },
  diversion: { delay: 2, duration: 14, cooldown: 40 },
  door: { delay: 4, cooldown: 10, range: 6 },
  scan: { delay: 2, duration: 20, cooldown: 50 },
};

/** Ce dont le moteur a besoin du reste du jeu. */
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
  /** Combien de fois un coup a déjà été réussi (sauvegarde, jalon 7). */
  timesDone: (mission: string) => number;
  /** Matériel acheté au tableau des plans. */
  hasGear: (id: 'stetho' | 'schema' | 'brouilleur' | 'plaques') => boolean;
  /** Approche choisie au tableau des plans pour ce coup (ou null). */
  plan: (mission: string) => Approach | null;
  /** Le coup choisi au tableau des plans (Tony gare sa camionnette devant). */
  target: () => string;
  /** Le dernier coup réussi (Harlow y fait les cent pas), ou null. */
  lastHeist: () => string | null;
  /** Harlow planque devant le club : il n'est pas sur les lieux d'un coup. */
  harlowAway: () => boolean;
  /** Coup réussi : la progression fait les comptes (une du journal et bilan ensuite). */
  complete: (o: HeistOutcome, time: string) => Promise<void>;
  /** Coup raté. */
  failed: (why: FailReason) => void;
  /** Jalon 13 (le fourgon) : Johnny (pieds ou voiture), les voitures, et un obstacle pour le trafic. */
  johnnyState: () => { pos: THREE.Vector3; driving: boolean };
  cars: () => THREE.Vector3[];
  blockTraffic: (b: TrafficBlocker) => void;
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

/** Une mission installée dans la ville : ses données, son intérieur, et ce qu'on en déduit. */
interface Site {
  def: MissionDef;
  lines: MissionLines;
  interior: MissionInterior;
  /** Emprise du rez-de-chaussée. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Centre (pour couper les caméras du coin, et les conseils de Tony). */
  center: THREE.Vector3;
  /** +1 si la façade (la rue) est au sud, -1 au nord. */
  dir: 1 | -1;
  /** Porte de service : milieu, et plan du mur arrière. */
  door: { x: number; z: number };
  target: LootDef;
  open: boolean;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Le bandeau d'un coup raté, selon la raison. */
const FAIL_TOAST: Record<FailReason, string> = {
  busted: '🚓 <b>Arrêté</b> — mission ratée',
  caught: '<b>Pris</b> avec le butin — mission ratée',
  missed: '⏰ <b>Trop tard</b> : la cible est partie — mission ratée',
};

export class Heist {
  readonly van: TonyVan;
  readonly harlow: CharacterModel;
  readonly minigames: Minigames;
  readonly newspaper: Newspaper;
  /** Toutes les missions du jeu, installées dans la ville. */
  private readonly sites: Site[];
  /** La mission ciblée (celle de la camionnette) ou en cours. */
  private site: Site;

  /** La mission est en cours (Tony a donné le plan). */
  active = false;
  disguised = false;
  alarmCut = false;
  /** La cible est dans la poche de Johnny. */
  hasTarget = false;
  loot = 0;
  /** Coup déjà réussi une fois (sauvegardé). */
  completed = false;

  private alarmEver = false;
  private targetByDay = false;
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
    this.sites = MISSIONS.map((def) => this.install(def));
    this.site = this.siteFor(host.target());
    this.van = new TonyVan(scene, physics, host.styleId(), this.site.def.contact);
    this.harlow = new CharacterModel('harlow', host.styleId());
    scene.add(this.harlow.root);
    this.minigames = new Minigames(host.hud.root, host.audio);
    this.newspaper = new Newspaper(host.hud.root);
    this.disguise = buildDisguise();
    host.ui.onLine = () => host.audio.radioBlip();

    // De jour, une boutique est un lieu public… sauf ses zones réservées et l'arrière-boutique,
    // ou si Johnny vient sans déguisement pendant la mission (on le reconnaît).
    stealth.isPrivate = (zone: StealthZoneDef, p: THREE.Vector3) => {
      const s = this.sites.find((x) => x.def.zone.id === zone.id);
      if (!s) return true;
      // Une zone qui n'est privée que par moments (le fourgon à l'arrêt) : l'intérieur décide.
      if (s.interior.isPrivate) return s.interior.isPrivate(p);
      if (!s.open) return true;
      const part = s.def.shell?.partition;
      if (part && (p.z - part.at) * s.dir < 0) return true;
      if (s.def.privateAreas?.some((a) => p.x > a.x0 && p.x < a.x1 && p.z > a.z0 && p.z < a.z1)) return true;
      return this.active && this.site === s && !this.disguised;
    };

    this.completed = host.timesDone(this.site.def.id) > 0;
    this.placeHarlow();
    for (const s of this.sites) this.applyOpen(s, this.isOpenHour(s), true);
  }

  /** Construit l'intérieur d'une mission et ses repères photographiables. */
  private install(def: MissionDef): Site {
    const { scene, physics, stealth } = this.host;
    const bld = missionFootprint(def);
    const target = def.loot.find((l) => l.target);
    if (!target) throw new Error(`Mission ${def.id} : aucun butin n'a « target: true ».`);
    const interior = def.buildInterior
      ? def.buildInterior({ scene, physics, mission: def, stealth, audio: this.host.audio, heist: this.actionsFor(def) })
      : new StandardInterior(scene, physics, def);
    const dir: 1 | -1 = bld.facing === 'S' ? 1 : -1;
    const backZ = dir > 0 ? bld.z0 : bld.z1;
    const cx = (bld.x0 + bld.x1) / 2;
    const s: Site = {
      def, lines: missionLines(def), interior, x0: bld.x0, x1: bld.x1, z0: bld.z0, z1: bld.z1,
      center: new THREE.Vector3(cx, 2, (bld.z0 + bld.z1) / 2), dir,
      door: { x: def.shell?.serviceDoor.at ?? cx, z: backZ }, target, open: false,
    };
    // Ce qu'on peut photographier pendant le repérage.
    // (Au-dessus du sol de la mission : le pont du cargo est plus haut que la rue.)
    const lift = (def.shell?.floor ?? 0.15) - 0.15;
    for (const l of def.loot) {
      if (l.mark) stealth.addMarkable(`${def.id}:${l.id}`, l.mark, new THREE.Vector3(l.x, lift + (l.kind === 'safe' ? 1.1 : 1.4), l.z), l.kind === 'safe' ? 1.0 : 0.8);
    }
    if (def.alarm) stealth.addMarkable(`${def.id}:alarme`, 'Boîtier d\'alarme', new THREE.Vector3(def.alarm.x, def.alarm.y, def.alarm.z), 0.6);
    if (def.shell) stealth.addMarkable(`${def.id}:porte-service`, 'Porte de service', new THREE.Vector3(s.door.x, lift + 1.4, backZ - dir * 0.05), 0.9);
    return s;
  }

  /** Les actions du moteur prêtées à un intérieur sur mesure (jalon 13, voir `HeistActions`). */
  private actionsFor(def: MissionDef): HeistActions {
    const host = this.host;
    const mine = () => this.active && this.site.def.id === def.id;
    return {
      active: mine,
      hours: () => host.time.hours,
      take: (id) => {
        const l = def.loot.find((x) => x.id === id);
        if (l && mine() && !this.site.interior.isTaken(id)) this.take(l);
      },
      crime: (x, z) => host.stealth.crime(x, z),
      alarm: (x, z) => host.stealth.triggerAlarm(def.zone.id, x, z),
      radio: (lines, speaker = 'Tony') => host.ui.radio(speaker, lines, true),
      toast: (html, ms) => host.hud.toast(html, ms),
      johnny: () => host.johnnyState(),
      cars: () => host.cars(),
      blockTraffic: (b) => host.blockTraffic(b),
      miss: () => {
        if (mine()) this.fail('missed');
      },
    };
  }

  /** Pas de physique fixe : les véhicules de mission (le fourgon) avancent ici. */
  fixedUpdate(dt: number): void {
    for (const s of this.sites) s.interior.fixedUpdate?.(dt);
  }

  /** La voiture de Johnny a percuté quelque chose (pour le fourgon). */
  onCarImpact(strength: number, x: number, z: number): void {
    for (const s of this.sites) s.interior.onCarImpact?.(strength, x, z);
  }

  private siteFor(id: string): Site {
    return this.sites.find((s) => s.def.id === id) ?? this.sites[0];
  }

  /* ------------------------------------------------------------------ */
  /* État                                                                */
  /* ------------------------------------------------------------------ */

  /** La mission ciblée ou en cours (pour le jeu et les tests). */
  get mission(): MissionDef {
    return this.site.def;
  }

  /** Boutique de la mission ciblée ouverte ? */
  get open(): boolean {
    return this.site.open;
  }

  private get lines(): MissionLines {
    return this.site.lines;
  }

  /** Harlow fait les cent pas devant le lieu du dernier coup (sauf s'il planque au club). */
  private harlowSite(): Site | null {
    const id = this.host.lastHeist();
    return id ? this.sites.find((s) => s.def.id === id) ?? null : null;
  }

  private harlowHere(): boolean {
    return !!this.harlowSite() && !this.active && !this.host.harlowAway();
  }

  private placeHarlow(): void {
    const s = this.harlowSite();
    if (s) {
      this.harlow.root.position.set(s.def.harlow.x, 0.15, s.def.harlow.z);
      this.harlow.root.rotation.y = s.def.harlow.facing ?? Math.PI;
    }
    this.harlow.root.visible = this.harlowHere();
  }

  /** Heures (du jeu) qui restent avant que la cible s'en aille ; Infinity sans `window`. */
  private hoursLeft(s: Site): number {
    const w = s.def.window;
    if (!w) return Infinity;
    const t = this.host.time.hours;
    const span = (w.to - w.from + 24) % 24;
    const since = (t - w.from + 24) % 24;
    return since < span ? span - since : 0;
  }

  private isOpenHour(s: Site): boolean {
    const h = s.def.hours;
    const t = this.host.time.hours;
    return !!h && t >= h.opens && t < h.closes;
  }

  /** Alarme branchée : boutique fermée et fils intacts. */
  get armed(): boolean {
    return !!this.site.def.alarm && !this.site.open && !this.alarmCut;
  }

  /** Un mini-jeu, la roue ou la une du journal occupent Johnny. */
  get locksPlayer(): boolean {
    return this.minigames.active || this.wheelOpen || this.newspaper.isOpen || this.fadeTimer > 0;
  }

  get minigameActive(): boolean {
    return this.minigames.active;
  }

  private inside(p: THREE.Vector3, s = this.site): boolean {
    return p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1;
  }

  /** Ouvre ou ferme une boutique (vendeur, ronde du garde, porte, lumières). */
  private applyOpen(s: Site, open: boolean, force = false): void {
    // Sans bâtiment (le fourgon), l'intérieur gère lui-même ses gardes.
    if (!s.def.shell) return;
    if (open === s.open && !force) return;
    s.open = open;
    s.interior.setOpen(open);
    this.host.stealth.setOpen(s.def.zone.id, open);
  }

  private say(id: string, lines: string[], speaker = 'Tony', once = true): void {
    if (once && this.said.has(id)) return;
    this.said.add(id);
    this.host.ui.radio(speaker, lines);
  }

  /** Change de cible (hors mission) : la camionnette de Tony se gare devant la nouvelle. */
  private retarget(): void {
    const s = this.siteFor(this.host.target());
    if (s === this.site) return;
    this.site = s;
    this.completed = this.host.timesDone(s.def.id) > 0;
    this.van.moveTo(s.def.contact);
  }

  /* ------------------------------------------------------------------ */
  /* Événements venus du jeu                                             */
  /* ------------------------------------------------------------------ */

  /**
   * L'alarme d'une zone sonne (ou s'arrête). Celle de la mission en cours prévient le commissariat :
   * c'est le jeu qui donne les étoiles (jalon 6) ; la mission note l'approche « en force ».
   */
  onAlarm(on: boolean, zone: StealthZoneDef | null): void {
    if (!on || zone?.id !== this.site.def.zone.id || !this.active) return;
    if (!this.alarmEver) this.host.ui.radio('Tony', this.lines.police, true);
    this.alarmEver = true;
  }

  /** Une caméra (allumée) a repéré Johnny : indice pour Harlow. */
  noteCamera(): void {
    if (this.active) this.seenByCamera = true;
  }

  /** Johnny est arrêté par la police. Pendant la mission : échec (renvoie vrai). */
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

  /** La réplique « Tony n'est pas en ligne » : où le trouver. */
  get notOnline(): string[] {
    return [`Tony n'est pas en ligne : va le voir à sa camionnette, devant ${this.site.def.place}.`];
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
    for (const s of this.sites) s.interior.update(dt);
    if (!this.active && this.fadeTimer <= 0) this.retarget();
    this.van.update(dt, johnny);
    if (this.active) this.maxStars = Math.max(this.maxStars, this.host.wanted());
    // Jalon 19 : la cible s'en va (le cargo appareille) avant que Johnny l'ait prise.
    if (this.active && this.fadeTimer <= 0 && !this.hasTarget && this.hoursLeft(this.site) <= 0) this.fail('missed');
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

    // Les boutiques ouvrent et ferment avec l'heure (jamais sous le nez de Johnny).
    if (!this.minigames.active) {
      for (const s of this.sites) if (!this.inside(johnny, s)) this.applyOpen(s, this.isOpenHour(s));
    }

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

    // Fin : la cible arrive à la planque… sans la police aux trousses.
    const atHideout = Math.hypot(johnny.x - HIDEOUT.x, johnny.z - HIDEOUT.z) < HIDEOUT.radius + (driving ? 3 : 0);
    if (this.active && this.hasTarget && atHideout) {
      if (this.host.wanted() === 0) {
        this.finish();
        return '';
      }
      this.say('hideoutHot', this.lines.hideoutHot);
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
    const s = this.site;
    const def = s.def;
    const near = (x: number, z: number, r: number) => Math.hypot(p.x - x, p.z - z) < r;
    // Tony, devant sa camionnette.
    if (!this.active && this.van.tony.root.visible && near(this.van.tonyPos.x, this.van.tonyPos.z, 2.6)) {
      return { id: 'tony', label: this.completed ? 'Parler à <b>Tony</b> (rejouer le coup)' : 'Parler à <b>Tony</b>', hold: 0, run: () => this.start() };
    }
    if (!this.active) return null;
    // Déguisement, à l'arrière de la camionnette (seulement pour une boutique qui ouvre de jour).
    const v = def.contact.van;
    if (def.hours && (near(v.x - Math.cos(v.rot) * 2.9, v.z + Math.sin(v.rot) * 2.9, 1.8) || near(v.x, v.z, 3.0))) {
      return {
        id: 'disguise', label: this.disguised ? 'Enlever le <b>déguisement</b>' : 'Mettre le <b>déguisement</b>', hold: 0,
        run: () => this.toggleDisguise(),
      };
    }
    // Une action propre à l'intérieur (la grille des jardiniers de la villa…).
    const extra = s.interior.interaction?.(p);
    if (extra) return extra;
    // Le côté « ruelle » du mur arrière : -dir en z.
    const out = -s.dir;
    const outside = (p.z - s.door.z) * out > 0;
    // Boîtier d'alarme (sur le mur extérieur).
    if (def.alarm && !this.alarmCut && outside && near(def.alarm.x, def.alarm.z + out * 0.6, 1.3)) {
      return { id: 'wires', label: 'Couper les fils de l\'<b>alarme</b>', hold: 0, run: () => this.openWires() };
    }
    // Porte de service, de dehors (fermée) : la forcer.
    const door = s.interior.serviceDoor;
    if (door && !door.isOpen && outside && near(s.door.x, s.door.z + out * 0.6, 1.3)) {
      return { id: 'force', label: '<b>Forcer</b> la porte de service', hold: 2.0, run: () => this.forceDoor() };
    }
    // … de dedans : elle s'ouvre (la serrure est de ce côté).
    if (door && !door.isOpen && !outside && near(s.door.x, s.door.z - out * 0.8, 1.3)) {
      return { id: 'back-in', label: 'Ouvrir la porte de service', hold: 0, run: () => this.openBackDoor() };
    }
    // Sans bâtiment (le fourgon), l'intérieur propose lui-même son butin (voir plus haut).
    if (!def.shell || !this.inside(p)) return null;
    // Le butin, dans l'ordre du fichier de mission.
    for (const l of def.loot) {
      if (s.interior.isTaken(l.id)) continue;
      if (l.kind === 'safe') {
        const f = l.facing ?? 0;
        if (!near(l.x + Math.sin(f) * 1.05, l.z + Math.cos(f) * 1.05, l.reach ?? 1.15)) continue;
        if (!s.interior.isUnlocked(l.id)) return { id: l.id, label: 'Crocheter le <b>coffre</b>', hold: 0, run: () => this.openSafe(l) };
        return { id: l.id, label: `Prendre <b>${l.label}</b>`, hold: 0, run: () => this.take(l) };
      }
      const reach = l.reach ?? (l.kind === 'pedestal' ? 1.35 : l.kind === 'grab' ? 1.2 : l.kind === 'painting' ? 1.6 : 1.5);
      if (!near(l.x, l.z, reach)) continue;
      const hold = l.hold ?? (l.kind === 'pedestal' ? 2.2 : l.kind === 'grab' ? 1.0 : l.kind === 'painting' ? 2.6 : 1.5);
      const label = l.kind === 'grab' ? `Prendre <b>${l.label}</b>`
        : l.kind === 'pedestal' ? `Découper la vitrine (${l.label})`
          : l.kind === 'painting' ? `Découper la toile (<b>${l.label}</b>)` : `Découper ${l.label}`;
      return { id: l.id, label, hold, run: () => this.take(l) };
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Actions                                                             */
  /* ------------------------------------------------------------------ */

  /** On parle à Tony : il donne le plan (ou propose de rejouer). */
  private start(): void {
    const { ui } = this.host;
    const s = this.site;
    // Jalon 19 : une cible qui n'est là qu'à certaines heures (le cargo de l'or).
    if (this.hoursLeft(s) < 1) {
      ui.radio('Tony', this.lines.gone, true);
      return;
    }
    this.completed = this.host.timesDone(s.def.id) > 0;
    if (this.completed) {
      s.interior.reset();
      ui.radio('Tony', this.lines.replay, true);
      ui.radio('Tony', this.lines.intro.slice(2));
    } else {
      ui.radio('Tony', this.lines.intro, true);
    }
    this.resetRun();
    this.active = true;
    this.harlow.root.visible = false;
    if (this.isOpenHour(s)) {
      this.setDisguise(true);
      ui.radio('Tony', this.lines.disguise);
    } else {
      ui.radio('Tony', this.lines.nightClosed);
    }
    // Le matériel acheté au tableau des plans, et le plan affiché.
    const gear = (['stetho', 'schema', 'brouilleur', 'plaques'] as const).filter((g) => this.host.hasGear(g));
    this.minigames.gear = { stetho: gear.includes('stetho'), schema: gear.includes('schema') };
    if (gear.length) {
      const names = { stetho: 'le stéthoscope pro', schema: 'le schéma du boîtier', brouilleur: 'le brouilleur radio', plaques: 'les plaques maquillées' };
      ui.radio('Tony', [`J'ai pris ${gear.map((g) => names[g]).join(', ')}. Ça va nous servir.`]);
    }
    const plan = this.host.plan(s.def.id);
    if (plan) ui.radio('Tony', [PLAN_LINES[plan]]);
    // Tony monte à l'arrière de la camionnette avec son matériel.
    this.tonyHide = 2.5;
    this.host.audio.uiTick(true);
  }

  private toggleDisguise(): void {
    if (!this.disguised && !this.isOpenHour(this.site)) {
      this.host.ui.radio('Tony', this.lines.disguiseNight, true);
      return;
    }
    this.setDisguise(!this.disguised);
    this.host.audio.door();
    this.host.hud.toast(this.disguised ? 'Déguisement <b>mis</b> : lunettes et moustache' : 'Déguisement <b>enlevé</b>');
  }

  private openWires(): void {
    const s = this.site;
    this.say('alarmBox', this.lines.alarmBox);
    this.minigames.openWires((r) => {
      if (r === 'success') {
        this.alarmCut = true;
        s.interior.setAlarmCut(true);
        this.host.ui.radio('Tony', this.lines.alarmCut, true);
      } else if (r === 'fail') {
        this.host.ui.radio('Tony', this.lines.wrongWire, true);
        this.host.stealth.triggerAlarm(s.def.zone.id, s.def.alarm?.x ?? s.center.x, s.def.alarm?.z ?? s.center.z);
      }
    });
  }

  private openSafe(l: LootDef): void {
    const s = this.site;
    this.say('safe', this.lines.safe);
    this.minigames.openSafe((r) => {
      if (r !== 'success') return;
      s.interior.unlock(l.id);
      this.host.audio.safeOpen();
      this.host.input.rumble(0.5, 0.6, 250);
    });
  }

  /** Prendre un butin : vider un coffre, découper une vitrine, ou ramasser. */
  private take(l: LootDef): void {
    const { stealth, audio, hud, ui } = this.host;
    const s = this.site;
    if (l.kind === 'showcase' || l.kind === 'pedestal') {
      audio.glassCut();
      // Témoin ? Alarme. Sinon, les capteurs de la boutique fermée s'en chargent.
      if (!stealth.crime(l.x, l.z) && this.armed) stealth.triggerAlarm(s.def.zone.id, l.x, l.z);
    } else {
      // Vu en train de vider un coffre ou un tiroir : flagrant délit.
      stealth.crime(l.x, l.z);
    }
    s.interior.take(l.id);
    this.loot += l.value;
    if (l.target) {
      this.hasTarget = true;
      this.targetByDay = s.open;
      audio.fanfare();
      ui.radio('Tony', this.lines.safeOpen, true);
      hud.toast(`<b>${cap(l.label)}</b> : +${l.value.toLocaleString('fr-FR')} $`, 3500);
    } else {
      hud.toast(`${cap(l.label)} : <b>+${l.value.toLocaleString('fr-FR')} $</b>`, 2600);
      this.say('showcase', this.lines.showcase);
    }
  }

  private forceDoor(): void {
    const { stealth, audio } = this.host;
    const s = this.site;
    audio.crash(4, 0);
    if (!stealth.crime(s.door.x, s.door.z) && this.armed) stealth.triggerAlarm(s.def.zone.id, s.door.x, s.door.z);
    s.interior.serviceDoor?.set(true);
  }

  private openBackDoor(): void {
    this.site.interior.serviceDoor?.set(true);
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
      ui.radio('Tony', this.lines.busy, true);
      return;
    }
    // La porte : il faut être devant, et que l'alarme soit coupée.
    if (order === 'door' && !this.site.interior.serviceDoor) {
      ui.radio('Tony', this.lines.doorRefused, true);
      return;
    }
    if (order === 'door') {
      if (Math.hypot(johnny.x - this.site.door.x, johnny.z - this.site.door.z) > CREW.door.range) {
        ui.radio('Tony', this.lines.doorFar, true);
        return;
      }
      if (this.armed) {
        ui.radio('Tony', this.lines.doorRefused, true);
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
    const s = this.site;
    switch (order) {
      case 'cameras': {
        const n = stealth.disableCameras(s.center, CREW.cameras.radius, CREW.cameras.duration);
        ui.radio('Tony', n ? this.lines.camerasCut : ['Pas de caméra dans le coin, gamin.'], true);
        if (n) this.camerasBack = CREW.cameras.duration;
        break;
      }
      case 'diversion': {
        const day = s.def.diversion.day;
        if (s.open && day) {
          // Tony fait le clown devant la vitrine : tout le monde regarde dehors.
          stealth.distract(s.def.zone.id, day.x, day.z, day.facing ?? 0, CREW.diversion.duration);
          ui.radio('Tony', this.lines.diversionDay, true);
        } else {
          // Un bruit à l'autre bout de la boutique : le point le plus loin de Johnny.
          const spots = s.def.diversion.night;
          const far = spots.reduce((a, b) => (Math.hypot(b.x - johnny.x, b.z - johnny.z) > Math.hypot(a.x - johnny.x, a.z - johnny.z) ? b : a), spots[0]);
          if (far) stealth.distract(s.def.zone.id, far.x, far.z, far.facing ?? 0, CREW.diversion.duration);
          ui.radio('Tony', this.lines.diversionNight, true);
        }
        audio.guardHuh(12, 0);
        break;
      }
      case 'door':
        s.interior.serviceDoor?.set(true);
        audio.door();
        ui.radio('Tony', this.lines.doorOpen, true);
        break;
      case 'scan':
        stealth.reveal(CREW.scan.duration);
        ui.radio('Tony', this.lines.scan, true);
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
      if (this.camerasBack <= 0 && this.active) this.host.ui.radio('Tony', this.lines.camerasBack, true);
    }
  }

  /** Conseils de Tony au bon moment (une fois chacun par tentative). */
  private updateLines(p: THREE.Vector3): void {
    if (!this.active) return;
    const s = this.site;
    const c = s.interior.center?.() ?? s.center;
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d < 13 && s.open) this.say('nearShop', this.lines.nearShop);
    if (d < 16 && !s.open && !this.alarmCut) this.say('nightClosed2', this.lines.nightClosed);
    const inside = this.inside(p);
    if (inside && !this.wasInside && s.open && !this.disguised) this.say('recognized', this.lines.recognized);
    this.wasInside = inside;
  }

  private updateObjective(p: THREE.Vector3): void {
    const { ui } = this.host;
    if (!this.active) {
      ui.setObjective(null);
      return;
    }
    const s = this.site;
    const t = s.target;
    const custom = this.hasTarget ? null : s.interior.objective?.() ?? null;
    let text: string;
    if (custom) text = custom;
    else if (this.hasTarget && this.host.wanted() > 0) text = 'Sème la <b>police</b> 🚓 avant de rentrer à la planque (personne ne doit te suivre).';
    else if (this.hasTarget) text = 'Rapporte le butin à la planque : le <b>Moonlight Jazz</b> 🎷';
    else if (t.kind === 'safe' && s.interior.isUnlocked(t.id)) text = `Prends <b>${t.label}</b> dans le coffre`;
    else if (this.inside(p)) text = t.kind === 'safe' ? `Ouvre le <b>coffre</b> (${t.label})` : `Prends <b>${t.label}</b>`;
    else if (s.open) text = this.disguised ? this.lines.objDisguised : this.lines.objUndisguised;
    else if (this.armed) text = this.lines.objArmed;
    else text = this.lines.objCut;
    // Jalon 19 : la cible s'en va à heure fixe : le compte à rebours, au-dessus de l'objectif.
    const left = this.hoursLeft(s);
    if (!this.hasTarget && Number.isFinite(left)) {
      const min = Math.max(0, Math.floor(left * 60));
      const clock = `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
      text = `${this.lines.objClock.replace('{t}', `<b class="${left < 1 ? 'obj-hurry' : ''}">${clock}</b>`)}<br>${text}`;
    }
    ui.setObjective(s.def.title, text, this.loot);
  }

  /** Repère de l'objectif sur la mini-carte (ou null). */
  waypoint(): { x: number; z: number; icon: string; color: string; label: string } | null {
    const s = this.site;
    if (!this.active) {
      const t = s.def.contact.tony;
      return this.van.tony.root.visible ? { x: t.x, z: t.z, icon: '📻', color: '#ff8c42', label: 'Tony' } : null;
    }
    if (this.hasTarget) return { x: HIDEOUT.x, z: HIDEOUT.z, icon: '🎷', color: '#ff4f9a', label: HIDEOUT.label };
    const custom = s.interior.waypoint?.();
    if (custom) return { ...custom, color: '#ff4f9a' };
    if (this.armed && s.def.alarm) return { x: s.def.alarm.x, z: s.def.alarm.z - s.dir, icon: '⚡', color: '#ff4f9a', label: 'Boîtier d\'alarme' };
    return { x: s.target.x, z: s.target.z, icon: s.def.icon, color: '#ff4f9a', label: cap(s.target.label) };
  }

  /* ------------------------------------------------------------------ */
  /* Fin de mission                                                      */
  /* ------------------------------------------------------------------ */

  /** Remise à zéro d'une tentative. */
  private resetRun(): void {
    this.alarmCut = false;
    this.hasTarget = false;
    this.targetByDay = false;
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

  /** Échec : la police (« busted »), le garde avec le butin (« caught ») ou la cible partie (« missed »). */
  private fail(why: FailReason): void {
    const { hud, ui, stealth, input } = this.host;
    const s = this.site;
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
      s.interior.reset();
      this.setDisguise(false);
      this.van.setTonyVisible(true);
      this.placeHarlow();
      const t = s.def.contact.tony;
      this.host.placeJohnny(t.x - 1.2, t.z + 1.4, Math.PI * 0.85);
      hud.setFade(false);
      ui.radio('Tony', this.lines[why], true);
      hud.toast(FAIL_TOAST[why], 4000);
      this.host.failed(why);
    };
  }

  /** Le butin est à la planque : la progression fait les comptes (une du journal, bilan). */
  private finish(): void {
    const { hud, ui, stealth } = this.host;
    const s = this.site;
    const outcome: HeistOutcome = {
      heist: s.def.id,
      approach: this.alarmEver ? 'force' : this.targetByDay ? 'deguise' : 'discret',
      loot: this.loot,
      maxStars: this.maxStars,
      alarm: this.alarmEver,
      seenByCamera: this.seenByCamera,
      byDay: this.targetByDay,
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
        this.placeHarlow();
        this.harlowNear = false;
        ui.radio('Tony', s.lines.home, true);
        if (this.harlowHere()) ui.radio('Tony', s.lines.harlowHint);
      });
    };
  }

  /** Harlow fait les cent pas sur les lieux du dernier coup et lâche sa réplique quand Johnny passe. */
  private updateHarlow(dt: number, johnny: THREE.Vector3): void {
    const h = this.harlow.root;
    if (!h.visible) return;
    const site = this.harlowSite();
    const rest = site?.def.harlow.facing ?? Math.PI;
    const d = Math.hypot(johnny.x - h.position.x, johnny.z - h.position.z);
    const target = d < 7 ? Math.atan2(johnny.x - h.position.x, johnny.z - h.position.z) : rest;
    let delta = target - h.rotation.y;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    h.rotation.y += delta * (1 - Math.exp(-3 * dt));
    this.harlow.animate(dt, { speed: 0, grounded: true, verticalVelocity: 0, running: false, crouching: false });
    if (d < 4.5 && !this.harlowNear) {
      this.harlowNear = true;
      this.host.ui.radio('Harlow', site?.lines.harlow ?? this.lines.harlow, true);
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
