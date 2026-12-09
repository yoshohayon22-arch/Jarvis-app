import * as THREE from 'three';
import type { Physics } from '../core/Physics';
import type { Input } from '../core/Input';
import type { AudioSystem } from '../core/Audio';
import type { HUD } from '../ui/HUD';
import type { HeistHUD } from '../ui/HeistHUD';
import type { TimeOfDay } from '../world/TimeOfDay';
import { CharacterModel } from '../characters/CharacterModel';
import { hint, key, pad } from '../ui/Glyphs';
import { PlanBoard, type BoardModel, type IntelPin } from '../ui/PlanBoard';
import type { ProgressHUD } from '../ui/ProgressHUD';
import { headline, type Approach } from '../ui/Newspaper';
import { CLUB, SPOTS, STAKEOUT } from '../data/hideout';
import { GEAR, HARLOW_RUMORS, HEISTS, HIDEOUT_LINES, RANKS, UPGRADES } from '../data/progress';
import { HideoutInterior } from './HideoutInterior';
import { findMission } from '../missions';
import { money, type Progress } from './Progress';

/**
 * La planque (jalon 7) : le Moonlight Jazz et son arrière-salle, et tout ce qu'on y fait.
 *
 *  - tableau des plans (choisir le coup, l'approche, le matériel, effacer des indices,
 *    améliorer la planque) ;
 *  - garde-robe (changer de style), canapé (sieste jusqu'au matin ou au soir : profil bas),
 *    magot (compter l'argent), radio de la police (rumeurs sur Harlow) ;
 *  - entre les coups, Harlow enquête : avec beaucoup de soupçon, il fait le pied de grue
 *    sur le trottoir d'en face, le journal à la main.
 */

export interface HideoutHost {
  scene: THREE.Scene;
  physics: Physics;
  input: Input;
  audio: AudioSystem;
  hud: HUD;
  radio: HeistHUD;
  time: TimeOfDay;
  progress: Progress;
  progressUI: ProgressHUD;
  styleId: () => string | null;
  /** Ouvre le carrousel des styles (la garde-robe). */
  openWardrobe: () => void;
  /** Ce qui a été repéré pour le coup de la bijouterie (pour le plan du tableau). */
  /** Ce qui a été photographié sur les lieux d'une mission. */
  intel: (mission: string) => IntelPin[];
  /** Étoiles de recherche actuelles. */
  wanted: () => number;
  /** Afficher aussi le badge d'argent ailleurs qu'au club (au casino, jalon 10). */
  pinMoney?: () => boolean;
}

interface Action {
  id: keyof typeof SPOTS;
  label: string;
  run: () => void;
}

export class Hideout {
  readonly interior: HideoutInterior;
  readonly board: PlanBoard;
  /** Harlow en planque devant le club (soupçon élevé). */
  readonly harlow: CharacterModel;
  /** Une action de la planque a pris le bouton « interagir » à cette image. */
  consumedInteract = false;
  private napTimer = 0;
  private napHours = 0;
  private harlowNear = false;
  private wasInClub = false;
  private lastPrompt = '';

  constructor(private readonly host: HideoutHost) {
    this.interior = new HideoutInterior(host.scene, host.physics);
    this.board = new PlanBoard(host.hud.root, {
      model: () => this.model(),
      setPlan: (heist, a) => this.setPlan(heist, a),
      setTarget: (heist) => this.setTarget(heist),
      toggleGear: (id) => {
        const r = host.progress.toggleGear(id);
        const g = GEAR.find((x) => x.id === id)!;
        if (r === 'broke') return [`${g.name} : ${money(g.price)}… ${HIDEOUT_LINES.broke[0]}`, false];
        this.refresh();
        return [r === 'bought' ? `${g.icon} ${g.name} acheté pour le prochain coup.` : `${g.name} revendu (${money(g.price)}).`, true];
      },
      buyUpgrade: (id) => {
        const r = host.progress.buyUpgrade(id);
        const u = UPGRADES.find((x) => x.id === id)!;
        if (r === 'owned') return [`${u.name} : déjà dans la planque.`, true];
        if (r === 'broke') return [`${u.name} : ${money(u.price)}. ${HIDEOUT_LINES.broke[0]}`, false];
        this.refresh();
        host.audio.fanfare();
        return [`${u.icon} ${u.name} installé dans la planque !`, true];
      },
      clean: () => {
        const cost = host.progress.cleanCost;
        const r = host.progress.clean();
        if (r === 'nothing') return ['Aucun indice à effacer : Harlow n\'a rien contre toi.', true];
        if (r === 'broke') return [`Il faut ${money(cost)}. ${HIDEOUT_LINES.broke[0]}`, false];
        this.refresh();
        return [`${HIDEOUT_LINES.cleaned[0]} (−${money(cost)})`, true];
      },
      tick: (confirm) => host.audio.uiTick(confirm),
      close: () => {
        if (host.input.lastDevice === 'keyboard') host.input.requestPointerLock();
      },
    });

    this.harlow = new CharacterModel('harlow', host.styleId());
    this.harlow.root.position.set(STAKEOUT.x, 0.15, STAKEOUT.z);
    this.harlow.root.rotation.y = -Math.PI / 2;
    this.harlow.root.visible = false;
    host.scene.add(this.harlow.root);
    // Le journal de Harlow, tenu devant lui.
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshBasicMaterial({ color: '#ece3cf', side: THREE.DoubleSide }));
    paper.position.set(0, 1.25, 0.42);
    this.harlow.root.add(paper);

    host.progress.onChange(() => this.refresh());
    this.refresh();
  }

  /* ------------------------------------------------------------------ */
  /* État                                                                */
  /* ------------------------------------------------------------------ */

  /** Johnny est dans le club ou la planque. */
  inClub(p: THREE.Vector3): boolean {
    return p.x > CLUB.x0 && p.x < CLUB.x1 && p.z > CLUB.z0 && p.z < CLUB.z1 && p.y < 4;
  }

  /** Johnny est dans l'arrière-salle (la planque). */
  inHideout(p: THREE.Vector3): boolean {
    return this.inClub(p) && p.x < CLUB.partitionX;
  }

  /** Le tableau ou la sieste occupent Johnny. */
  get locksPlayer(): boolean {
    return this.board.isOpen || this.napTimer > 0;
  }

  /** Harlow fait le pied de grue devant le club. */
  get stakeout(): boolean {
    return this.host.progress.suspicionLevel >= 2;
  }

  /** Redessine ce qui dépend de la partie (magot, améliorations, tableau, badge). */
  refresh(): void {
    const p = this.host.progress;
    this.interior.setStash(p.money, p.timesDone('bijouterie') > 0);
    this.interior.setUpgrades(p.data.upgrades);
    const rank = p.rank();
    this.interior.drawBoard({
      cards: HEISTS.map((h) => {
        const done = p.timesDone(h.id);
        const state = p.reputation < h.rep ? 'locked' : done > 0 ? 'done' : 'open';
        const note = state === 'locked' ? `Réputation ${h.rep}` : !h.playable ? 'Bientôt' : done ? h.prize : 'Disponible';
        return { title: h.title, district: h.district, state, count: done, note };
      }),
      clippings: p.data.clippings.map((c, i, all) => ({
        title: headline(c.heist, c.approach as Approach, all.slice(0, i + 1).filter((x) => x.heist === c.heist).length),
        day: c.day,
      })),
      plan: p.data.plan ? APPROACH_NAMES[p.data.plan.approach as Approach] ?? null : null,
      suspicion: p.suspicion,
      rank: rank.title,
    });
    this.host.progressUI.set(p.money, rank.title, p.suspicion);
    this.harlow.root.visible = this.stakeout;
  }

  /** Le joueur a changé de style : Harlow suit. */
  refreshStyle(): void {
    const id = this.host.styleId();
    if (id) this.harlow.setStyle(id);
  }

  private model(): BoardModel {
    const p = this.host.progress;
    const rank = p.rank();
    return {
      heists: HEISTS.map((card) => ({
        card,
        state: p.reputation < card.rep ? 'locked' : p.timesDone(card.id) > 0 ? 'done' : 'open',
        count: p.timesDone(card.id),
      })),
      intel: (id) => this.host.intel(id),
      plan: p.data.plan ? { heist: p.data.plan.heist, approach: p.data.plan.approach as Approach } : null,
      target: p.data.target,
      gear: GEAR.map((g) => ({ ...g, owned: p.hasGear(g.id) })),
      upgrades: UPGRADES.map((u) => ({ ...u, owned: p.hasUpgrade(u.id) })),
      money: p.money,
      reputation: p.reputation,
      rank: rank.title,
      next: rank.next,
      rankMin: RANKS[rank.index].min,
      suspicion: p.suspicion,
      rumor: HARLOW_RUMORS[p.suspicionLevel],
      cleanCost: p.cleanCost,
      canSave: p.canSave,
    };
  }

  private setPlan(heist: string, a: Approach | null): [string, boolean] {
    const p = this.host.progress;
    p.setPlan(heist, a);
    if (!a) return ['Plan effacé : on improvisera.', true];
    // Planifier un coup, c'est aussi le cibler.
    p.setTarget(heist);
    return [`📌 Plan : ${APPROACH_NAMES[a]}. ${this.place(HIDEOUT_LINES.planSet[0], heist)}`, true];
  }

  /** Cibler un coup du tableau : Tony va garer sa camionnette devant (jalon 8). */
  private setTarget(heist: string): [string, boolean] {
    this.host.progress.setTarget(heist);
    return [`📻 ${this.place(HIDEOUT_LINES.target[0], heist)}`, true];
  }

  private place(line: string, heist: string): string {
    return line.replace('{lieu}', findMission(heist)?.place ?? 'la cible');
  }

  /* ------------------------------------------------------------------ */
  /* Mise à jour                                                         */
  /* ------------------------------------------------------------------ */

  /** Renvoie l'invitation à afficher. `canAct` = pas de fondu, pas d'appareil photo, pas de mission bloquante. */
  update(dt: number, johnny: THREE.Vector3, driving: boolean, canAct: boolean): string {
    const { input, progress, progressUI, radio } = this.host;
    this.consumedInteract = false;
    const bpm = this.host.time.night > 0.5 ? 84 : 136;
    this.interior.update(dt, johnny, bpm);
    this.updateHarlow(dt, johnny);

    const inClub = !driving && this.inClub(johnny);
    progressUI.setPinned(inClub || (this.host.pinMoney?.() ?? false));
    if (inClub && !this.wasInClub) {
      if (!progress.data.visited) {
        progress.data.visited = true;
        progress.save();
        radio.radio('Tony', HIDEOUT_LINES.welcome, true);
      }
      this.host.hud.toast('🎷 <b>Moonlight Jazz</b>', 2200);
    }
    this.wasInClub = inClub;

    // Sieste : fondu au noir, l'heure avance pendant le noir.
    if (this.napTimer > 0) {
      const before = this.napTimer;
      this.napTimer -= dt;
      if (before > 0.9 && this.napTimer <= 0.9) {
        this.host.time.addHours(this.napHours);
        progress.nap(this.napHours, this.host.time.hours);
        this.host.hud.setFade(false);
        const morning = this.host.time.hours < 12;
        this.host.hud.toast(`😴 Réveillé à <b>${this.host.time.label}</b> — ${morning ? 'il fait jour' : 'la nuit tombe'}. Soupçon de Harlow en baisse.`, 4500);
        radio.radio('Tony', HIDEOUT_LINES.nap, true);
      }
      return '';
    }
    if (this.board.isOpen) {
      this.board.update(input);
      return '';
    }

    const it = inClub && canAct ? this.action(johnny) : null;
    let prompt = '';
    if (it) {
      prompt = `${hint(key('E'), pad('square'))} ${it.label}`;
      if (input.pressed('interact')) {
        this.consumedInteract = true;
        it.run();
      }
    }
    this.lastPrompt = prompt;
    return prompt;
  }

  /** Dernière invitation (pour les tests). */
  get prompt(): string {
    return this.lastPrompt;
  }

  private action(p: THREE.Vector3): Action | null {
    if (!this.inHideout(p)) return null;
    const near = (s: { x: number; z: number; r: number }) => Math.hypot(p.x - s.x, p.z - s.z) < s.r;
    const { progress, radio, hud } = this.host;
    if (near(SPOTS.board)) {
      return { id: 'board', label: SPOTS.board.label, run: () => this.openBoard() };
    }
    if (near(SPOTS.wardrobe)) {
      return { id: 'wardrobe', label: SPOTS.wardrobe.label, run: () => this.host.openWardrobe() };
    }
    if (near(SPOTS.sofa)) {
      const h = this.host.time.hours;
      const toMorning = h >= 17 || h < 6;
      const label = `${SPOTS.sofa.label} (jusqu'${toMorning ? 'au <b>matin</b>' : 'au <b>soir</b>'})`;
      return { id: 'sofa', label, run: () => this.nap(toMorning) };
    }
    if (near(SPOTS.stash)) {
      return {
        id: 'stash', label: SPOTS.stash.label,
        run: () => {
          this.host.audio.uiTick(true);
          hud.toast(`💰 Le magot : <b>${money(progress.money)}</b> — ${progress.rank().title}`, 3500);
        },
      };
    }
    if (near(SPOTS.radio)) {
      return {
        id: 'radio', label: SPOTS.radio.label,
        run: () => {
          const lvl = progress.suspicionLevel;
          radio.radio('Radio', [`Soupçon de Harlow : ${Math.round(progress.suspicion)} %. ${HARLOW_RUMORS[lvl]}`], true);
        },
      };
    }
    return null;
  }

  private openBoard(): void {
    this.host.audio.uiTick(true);
    this.host.input.releasePointerLock();
    this.board.open();
  }

  private nap(toMorning: boolean): void {
    const h = this.host.time.hours;
    const target = toMorning ? 8 : 21;
    this.napHours = (target - h + 24) % 24 || 24;
    this.napTimer = 1.8;
    this.host.hud.setFade(true);
    this.host.audio.uiTick(true);
  }

  /** Harlow en planque : il suit Johnny des yeux et lâche une réplique quand il passe devant lui. */
  private updateHarlow(dt: number, johnny: THREE.Vector3): void {
    const h = this.harlow.root;
    if (!h.visible) return;
    const d = Math.hypot(johnny.x - h.position.x, johnny.z - h.position.z);
    const target = d < 25 ? Math.atan2(johnny.x - h.position.x, johnny.z - h.position.z) : -Math.PI / 2;
    let delta = target - h.rotation.y;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    h.rotation.y += delta * (1 - Math.exp(-2 * dt));
    this.harlow.animate(dt, { speed: 0, grounded: true, verticalVelocity: 0, running: false, crouching: false });
    if (d < 9 && !this.harlowNear) {
      this.harlowNear = true;
      this.host.radio.radio('Harlow', HIDEOUT_LINES.stakeoutLine, true);
    } else if (d > 20) {
      this.harlowNear = false;
    }
  }
}

const APPROACH_NAMES: Record<Approach, string> = {
  discret: 'de nuit, en douceur',
  deguise: 'de jour, déguisé',
  force: 'en force',
};
