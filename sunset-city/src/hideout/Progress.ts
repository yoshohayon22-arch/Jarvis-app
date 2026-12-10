import { SaveStore, type SaveData, type Clipping } from '../core/Save';
import {
  ECONOMY, GADGETS, GEAR, RANKS, REPUTATION, SUSPICION, UPGRADES, type GearId, type UpgradeId,
} from '../data/progress';
import type { Approach } from '../ui/Newspaper';
import type { FailReason } from '../missions/types';

/**
 * Progression de Johnny (jalon 7) : argent, réputation, soupçon de Harlow, matériel et
 * améliorations de la planque. Toute modification est sauvegardée tout de suite.
 */

/** Ce qui s'est passé pendant un coup réussi (fourni par la mission). */
export interface HeistOutcome {
  heist: string;
  approach: Approach;
  /** Butin rapporté, avant partage. */
  loot: number;
  /** Plus haut niveau de recherche atteint pendant le coup. */
  maxStars: number;
  alarm: boolean;
  /** Vu par une caméra allumée. */
  seenByCamera: boolean;
  /** Coup fait de jour (témoins, vendeur…). */
  byDay: boolean;
}

/** Bilan affiché après la une du journal. */
export interface Payout {
  loot: number;
  tony: number;
  /** Ce qui reste à Johnny. */
  earned: number;
  replay: boolean;
  repGain: number;
  /** Nouveau titre, si Johnny en a changé. */
  rankUp: string | null;
  planKept: boolean;
  /** Le plan du tableau visait une autre manière. */
  planMissed: boolean;
  suspicionGain: number;
  /** Détail des indices (« Alarme +25 »…). */
  clues: string[];
  clipping: Clipping;
  /** Combien de fois ce coup a été réussi (celui-ci compris). */
  count: number;
}

export class Progress {
  readonly data: SaveData;
  readonly isNew: boolean;
  private readonly store = new SaveStore();
  private listeners: (() => void)[] = [];
  /** Heures écoulées depuis la dernière sauvegarde « de routine ». */
  private sinceSave = 0;

  constructor() {
    const { data, isNew } = this.store.load(ECONOMY.startMoney);
    this.data = data;
    this.isNew = isNew;
  }

  /** Le navigateur accepte-t-il la sauvegarde ? */
  get canSave(): boolean {
    return this.store.available;
  }

  get money(): number {
    return this.data.money;
  }

  get reputation(): number {
    return this.data.reputation;
  }

  get suspicion(): number {
    return this.data.suspicion;
  }

  /** 0 = calme, 1 = Harlow enquête (une patrouille de plus), 2 = Harlow planque devant le club. */
  get suspicionLevel(): 0 | 1 | 2 {
    const s = this.data.suspicion;
    return s >= SUSPICION.stakeoutAt ? 2 : s >= SUSPICION.patrolAt ? 1 : 0;
  }

  /** Titre de réputation actuel et le suivant. */
  rank(rep = this.data.reputation): { index: number; title: string; next: { title: string; min: number } | null } {
    let index = 0;
    for (let i = 0; i < RANKS.length; i++) if (rep >= RANKS[i].min) index = i;
    const next = RANKS[index + 1] ?? null;
    return { index, title: RANKS[index].title, next };
  }

  /** Nombre de réussites d'un coup. */
  timesDone(heist: string): number {
    return this.data.heists[heist]?.count ?? 0;
  }

  onChange(cb: () => void): void {
    this.listeners.push(cb);
  }

  save(): void {
    this.sinceSave = 0;
    this.store.write(this.data);
    for (const cb of this.listeners) cb();
  }

  /* ------------------------------------------------------------------ */
  /* Achats                                                              */
  /* ------------------------------------------------------------------ */

  private spend(price: number): boolean {
    if (this.data.money < price) return false;
    this.data.money -= price;
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Casino (jalon 10)                                                   */
  /* ------------------------------------------------------------------ */

  /** Miser au casino : la mise part tout de suite. `false` si Johnny n'a pas de quoi. */
  gamble(stake: number): boolean {
    if (!this.spend(stake)) return false;
    this.save();
    return true;
  }

  /** Encaisser un gain du casino. */
  winnings(n: number): void {
    this.data.money += Math.round(n);
    this.save();
  }

  hasGear(id: GearId): boolean {
    return this.data.gear.includes(id);
  }

  hasUpgrade(id: UpgradeId): boolean {
    return this.data.upgrades.includes(id);
  }

  /** Achète (ou revend, au même prix, s'il n'a pas servi) une pièce de matériel. */
  toggleGear(id: GearId): 'bought' | 'sold' | 'broke' {
    const g = GEAR.find((x) => x.id === id)!;
    if (this.hasGear(id)) {
      this.data.gear = this.data.gear.filter((x) => x !== id);
      this.data.money += g.price;
      this.save();
      return 'sold';
    }
    if (!this.spend(g.price)) return 'broke';
    this.data.gear.push(id);
    this.save();
    return 'bought';
  }

  buyUpgrade(id: UpgradeId): 'bought' | 'owned' | 'broke' {
    if (this.hasUpgrade(id)) return 'owned';
    const u = [...UPGRADES, ...GADGETS].find((x) => x.id === id)!;
    if (!this.spend(u.price)) return 'broke';
    this.data.upgrades.push(id);
    this.save();
    return 'bought';
  }

  /** Garage du QG (jalon 16) : payer une remise à neuf. Faux si l'argent manque. */
  pay(price: number): boolean {
    if (!this.spend(price)) return false;
    this.save();
    return true;
  }

  /** Teinte de la voiture de Johnny (0 = d'origine). */
  get carPaint(): number {
    return this.data.carPaint ?? 0;
  }

  set carPaint(i: number) {
    this.data.carPaint = i;
    this.save();
  }

  /** Prix pour « faire disparaître les indices » (0 si rien à effacer). */
  get cleanCost(): number {
    return Math.round(Math.min(SUSPICION.cleanAmount, this.data.suspicion) * SUSPICION.cleanPrice);
  }

  clean(): 'done' | 'broke' | 'nothing' {
    const cost = this.cleanCost;
    if (cost <= 0) return 'nothing';
    if (!this.spend(cost)) return 'broke';
    this.data.suspicion = Math.max(0, this.data.suspicion - SUSPICION.cleanAmount);
    this.save();
    return 'done';
  }

  setPlan(heist: string, approach: Approach | null): void {
    this.data.plan = approach ? { heist, approach } : null;
    this.save();
  }

  /** Le coup ciblé au tableau (Tony gare sa camionnette devant). */
  setTarget(heist: string): void {
    this.data.target = heist;
    this.save();
  }

  /** Le dernier coup réussi (Harlow fait les cent pas sur les lieux), ou null. */
  get lastHeist(): string | null {
    const last = this.data.clippings[this.data.clippings.length - 1]?.heist;
    return last ?? Object.keys(this.data.heists).find((id) => this.timesDone(id) > 0) ?? null;
  }

  /* ------------------------------------------------------------------ */
  /* Temps et soupçon                                                    */
  /* ------------------------------------------------------------------ */

  addSuspicion(n: number): void {
    this.data.suspicion = Math.min(100, Math.max(0, this.data.suspicion + n));
    this.save();
  }

  /**
   * Le temps de jeu passe (`hours` heures). Le soupçon baisse tout seul, sauf quand Harlow
   * planque devant le club. Change de jour à minuit.
   */
  passHours(hours: number, clock: number): void {
    if (hours <= 0) return;
    // Minuit franchi : un nouveau jour (le journal date ses unes avec).
    if (this.data.hours + hours >= 24) this.data.day++;
    this.data.hours = clock;
    if (this.suspicionLevel < 2) {
      this.data.suspicion = Math.max(0, this.data.suspicion - (SUSPICION.decayPerDay * hours) / 24);
    }
    // Sauvegarde de routine toutes les deux heures de jeu (le soupçon et l'heure changent lentement).
    this.sinceSave += hours;
    if (this.sinceSave >= 2) this.save();
  }

  /** Sieste à la planque : on avance jusqu'au matin ou au soir, profil bas. */
  nap(hours: number, clock: number): void {
    this.passHours(hours, clock);
    this.data.suspicion = Math.max(0, this.data.suspicion - SUSPICION.nap);
    this.save();
  }

  /* ------------------------------------------------------------------ */
  /* Fin d'un coup                                                       */
  /* ------------------------------------------------------------------ */

  /** Coup raté : un peu de soupçon, et le matériel est perdu. */
  failHeist(why: FailReason): number {
    const gain = SUSPICION[why];
    this.data.gear = [];
    this.data.plan = null;
    this.addSuspicion(gain);
    return gain;
  }

  /** Coup réussi : partage, réputation, indices, une du journal. */
  completeHeist(o: HeistOutcome): Payout {
    const d = this.data;
    const record = d.heists[o.heist] ?? { count: 0, best: 0, approaches: [] };
    const replay = record.count > 0;
    const loot = Math.round(o.loot * (replay ? ECONOMY.replayFactor : 1));
    const tony = Math.round(loot * ECONOMY.tonyShare);
    const earned = loot - tony;

    const plan = d.plan && d.plan.heist === o.heist ? d.plan : null;
    const planKept = !!plan && plan.approach === o.approach;
    let repGain = (replay ? REPUTATION.replay : REPUTATION.first) + REPUTATION.approach[o.approach];
    // Une nouvelle manière de faire le même coup impressionne autant qu'un premier coup.
    if (replay && !record.approaches.includes(o.approach)) repGain += REPUTATION.first / 2;
    if (planKept) repGain = Math.round(repGain * REPUTATION.planBonus);

    const clues: string[] = [];
    let suspicionGain = 0;
    const clue = (label: string, n: number) => {
      if (n <= 0) return;
      clues.push(`${label} +${n}`);
      suspicionGain += n;
    };
    if (o.alarm) clue('Alarme', SUSPICION.alarm);
    if (o.maxStars > 0) clue(`${o.maxStars} étoile${o.maxStars > 1 ? 's' : ''}`, o.maxStars * SUSPICION.perStar);
    if (o.byDay) clue('Témoins (en plein jour)', SUSPICION.byDay);
    if (o.seenByCamera) clue('Vu par une caméra', SUSPICION.camera);

    const rankBefore = this.rank().index;
    d.money += earned;
    d.reputation += repGain;
    d.suspicion = Math.min(100, d.suspicion + suspicionGain);
    record.count++;
    record.best = Math.max(record.best, o.loot);
    if (!record.approaches.includes(o.approach)) record.approaches.push(o.approach);
    d.heists[o.heist] = record;
    const clipping: Clipping = { heist: o.heist, approach: o.approach, loot: o.loot, day: d.day };
    d.clippings.push(clipping);
    if (d.clippings.length > 12) d.clippings.shift();
    d.gear = [];
    d.plan = null;
    const after = this.rank();
    this.save();
    return {
      loot, tony, earned, replay, repGain, rankUp: after.index > rankBefore ? after.title : null,
      planKept, planMissed: !!plan && !planKept, suspicionGain, clues, clipping, count: record.count,
    };
  }

  /** Nouvelle partie (menu pause) : tout est effacé. */
  reset(): void {
    this.store.clear();
    const fresh = new SaveStore().load(ECONOMY.startMoney).data;
    Object.assign(this.data, fresh);
    this.save();
  }
}

/** « 12 500 $ » à la française. */
export function money(n: number): string {
  return `${Math.round(n).toLocaleString('fr-FR')} $`;
}
