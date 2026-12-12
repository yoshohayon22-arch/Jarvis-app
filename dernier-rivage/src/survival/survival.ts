import { CONFIG, itemDef, type ItemId } from '../core/config';
import type { EventBus } from '../core/events';
import { clamp } from '../core/rng';
import { dayNumber, hourOf } from '../core/time';
import { carriedWeight, type GameState } from '../core/state';
import { putItem, rotStep, takeItem } from './stock';

export interface SurvivalContext {
  sprinting: boolean;
  swimming: boolean;
  underwater: boolean;
  sleeping: boolean;
  nearFire: boolean;
  /** bonus de repos de l'abri sous lequel on dort (1 = aucun) */
  shelter: number;
  /** secondes réelles écoulées ; en dormant, le temps de jeu avance plus vite que dt */
  gameSpeed: number;
}

/** Jauges de survie. Logique pure : aucun rendu, aucun accès au DOM. */
export class Survival {
  stamina = 100;
  breath: number = CONFIG.gauges.breathSeconds;
  private armed: Record<string, boolean> = {};
  private rotTimer = 0;

  constructor(private state: GameState, private bus: EventBus) {}

  setState(state: GameState): void { this.state = state; this.stamina = 100; this.breath = CONFIG.gauges.breathSeconds; this.armed = {}; }

  step(dt: number, ctx: SurvivalContext): void {
    const g = this.state.gauges, c = CONFIG.gauges, w = this.state.weather;
    const t = dt * ctx.gameSpeed;
    const need = ctx.sleeping ? c.sleepNeedFactor : 1;

    let thirst = c.thirstPerSec * (1 + (c.heatThirstFactor - 1) * w.heat);
    if (ctx.sprinting) thirst *= c.sprintThirstFactor;
    g.soif = clamp(g.soif - thirst * t * need, 0, 100);
    g.faim = clamp(g.faim - c.hungerPerSec * t * need, 0, 100);

    if (ctx.sleeping) {
      g.energie = clamp(g.energie + c.restFatiguePerSec * t * (ctx.nearFire ? 1.25 : 1) * ctx.shelter, 0, 100);
    } else {
      const f = c.fatiguePerSec * (ctx.sprinting || ctx.swimming ? c.sprintFatigueFactor : 1);
      g.energie = clamp(g.energie - f * t, 0, 100);
    }

    // Endurance : effort court terme, plafonnée par la fatigue
    const staminaCap = 35 + 0.65 * g.energie;
    if (ctx.sprinting) this.stamina -= (ctx.swimming ? c.staminaSwimSprintPerSec : c.staminaSprintPerSec) * dt * (1 + (CONFIG.carry.staminaFactor - 1) * this.overload());
    else this.stamina += c.staminaRegenPerSec * dt * (0.4 + 0.6 * g.energie / 100);
    this.stamina = clamp(this.stamina, 0, staminaCap);

    // Apnée
    if (ctx.underwater) this.breath = Math.max(0, this.breath - dt);
    else this.breath = Math.min(c.breathSeconds, this.breath + dt * 6);

    if (g.sante <= 0) { this.bus.emit('died', { cause: 'blessures' }); return; }
    let dmg = 0;
    if (g.soif <= 0) dmg += c.healthLossThirst;
    if (g.faim <= 0) dmg += c.healthLossHunger;
    if (g.energie <= 0) dmg += c.healthLossExhaustion;
    if (dmg > 0) g.sante -= dmg * t;
    else if (g.soif > 35 && g.faim > 35) g.sante += c.healthRegenPerSec * t * (ctx.sleeping ? 2 : 1) * (ctx.nearFire ? 1.3 : 1);
    if (ctx.underwater && this.breath <= 0) g.sante -= c.drowningPerSec * dt;
    g.sante = clamp(g.sante, 0, 100);

    // Pourriture : vérifiée de temps en temps, c'est un phénomène lent
    if ((this.rotTimer += t) > 5) {
      this.rotTimer = 0;
      for (const item of rotStep(this.state.inventory, this.state.fresh, this.state.time)) this.bus.emit('rotted', { item, where: 'sac' });
    }

    this.warnings(ctx);
    if (g.sante <= 0) {
      const cause = ctx.underwater && this.breath <= 0 ? 'noyade' : g.soif <= 0 ? 'soif' : g.faim <= 0 ? 'faim' : 'épuisement';
      this.bus.emit('died', { cause });
    }
  }

  /** Déclenche pensées et alertes au franchissement des seuils, une seule fois par descente. */
  private warnings(ctx: SurvivalContext): void {
    const g = this.state.gauges;
    const check = (key: string, value: number, limit: number, fn: () => void) => {
      if (value < limit && !this.armed[key]) { this.armed[key] = true; fn(); }
      else if (value > limit + 12) this.armed[key] = false;
    };
    if (ctx.sleeping) return;
    check('soif50', g.soif, 45, () => this.bus.emit('thought', { text: 'J\'ai la gorge sèche. Il me faut de l\'eau.' }));
    check('soif20', g.soif, 20, () => this.bus.emit('alert', { text: 'Soif critique', level: 'danger' }));
    check('soif8', g.soif, 8, () => this.bus.emit('thought', { text: 'Ma tête tourne… je dois boire, vite.' }));
    check('faim45', g.faim, 40, () => this.bus.emit('thought', { text: 'Mon ventre gargouille. Des fruits, des noix de coco… n\'importe quoi.' }));
    check('faim18', g.faim, 18, () => this.bus.emit('alert', { text: 'Faim critique', level: 'danger' }));
    check('energie30', g.energie, 30, () => this.bus.emit('thought', { text: 'Je tombe de fatigue. Il faudrait que je dorme.' }));
    check('energie10', g.energie, 10, () => this.bus.emit('alert', { text: 'Épuisement', level: 'danger' }));
    check('sante30', g.sante, 30, () => this.bus.emit('alert', { text: 'Santé faible', level: 'danger' }));
    check('souffle', this.breath, 7, () => this.bus.emit('alert', { text: 'Remonte respirer !', level: 'danger' }));
  }

  /** Surcharge de 0 (à l'aise) à 1 (charge maximale). */
  overload(): number { return clamp((carriedWeight(this.state) - CONFIG.carry.comfortKg) / (CONFIG.carry.maxKg - CONFIG.carry.comfortKg), 0, 1); }
  /** Vitesse de déplacement selon la charge. */
  speedFactor(): number { return 1 - CONFIG.carry.slowdown * this.overload(); }
  canCarry(item: ItemId, n = 1): boolean { return carriedWeight(this.state) + itemDef(item).poids * n <= CONFIG.carry.maxKg + 1e-6; }

  add(item: ItemId, n = 1, quiet = false): boolean {
    if (!this.canCarry(item, n)) { if (!quiet) this.bus.emit('thought', { text: 'Je suis trop chargé pour porter ça en plus.' }); return false; }
    putItem(this.state.inventory, this.state.fresh, item, n, this.state.time);
    this.bus.emit('itemPicked', { item });
    return true;
  }

  /** Ajoute autant d'exemplaires que la charge le permet. Renvoie le nombre réellement pris. */
  addUpTo(item: ItemId, n: number): number {
    let k = 0;
    while (k < n && this.canCarry(item)) { putItem(this.state.inventory, this.state.fresh, item, 1, this.state.time); k++; }
    if (k) this.bus.emit('itemPicked', { item });
    return k;
  }

  remove(item: ItemId, n = 1): boolean { return takeItem(this.state.inventory, this.state.fresh, item, n) !== null; }

  /** Mange, boit ou jette. random départage les risques (aliment cru, eau non bouillie). */
  consume(item: ItemId, random = Math.random()): boolean {
    const def = itemDef(item);
    if (!def.verbe || !this.remove(item)) return false;
    if (item === 'pourri') return true;
    const g = this.state.gauges;
    g.soif = clamp(g.soif + def.soif, 0, 100);
    g.faim = clamp(g.faim + def.faim, 0, 100);
    if (def.rend) putItem(this.state.inventory, this.state.fresh, def.rend, 1, this.state.time);
    this.bus.emit('consumed', { item });
    if (def.cru && random < def.cru.risque) {
      g.sante = clamp(g.sante - def.cru.degats, 1, 100);
      this.bus.emit('thought', { text: def.cru.texte });
    }
    return true;
  }

  /** Remplit une coque vide à la rivière. */
  fillShell(): boolean {
    if (!this.remove('coque')) return false;
    putItem(this.state.inventory, this.state.fresh, 'eauDouce', 1, this.state.time);
    this.bus.emit('itemPicked', { item: 'eauDouce' });
    return true;
  }

  drinkRiver(random: number): void {
    const g = this.state.gauges;
    g.soif = clamp(g.soif + CONFIG.river.thirst, 0, 100);
    this.bus.emit('consumed', { item: 'rivière' });
    if (random < CONFIG.river.sickChance) {
      g.sante = clamp(g.sante - CONFIG.river.sickDamage, 1, 100);
      this.bus.emit('thought', { text: 'Aïe, mon ventre… Cette eau n\'était pas propre. Il faudrait la faire bouillir.' });
    } else if (!this.state.flags.riviere) {
      this.bus.emit('thought', { text: 'De l\'eau douce ! Elle est fraîche. Mieux vaudrait la faire bouillir, à l\'avenir.' });
    }
    this.state.flags.riviere = true;
  }

  /** Après la mort : réveil au camp, on perd ce qu'on portait. */
  respawn(camp: { x: number; y: number; z: number }): void {
    const s = this.state;
    s.inventory = {}; s.fresh = {}; s.tools = {}; s.equipped = null;
    s.gauges = { faim: 45, soif: 45, sante: 55, energie: 60 };
    s.player.x = camp.x; s.player.y = camp.y; s.player.z = camp.z;
    s.stats.morts++;
    this.stamina = 60; this.breath = CONFIG.gauges.breathSeconds; this.armed = {};
    s.journal.push({ time: s.time, text: `Jour ${dayNumber(s.time)} — J'ai perdu connaissance. Je me suis réveillé au camp, les poches vides.` });
    this.bus.emit('respawned', {});
  }

  static canSleepNow(state: GameState): boolean {
    const h = hourOf(state.time);
    return state.gauges.energie < 75 || h >= 19 || h < 5;
  }
}
