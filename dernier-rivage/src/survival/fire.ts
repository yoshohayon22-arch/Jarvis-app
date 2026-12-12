import { CONFIG, itemDef, type ItemId } from '../core/config';
import type { EventBus } from '../core/events';
import type { FireState, GameState } from '../core/state';
import { dayNumber } from '../core/time';

/** Feux de camp : construction, allumage par gestes répétés, combustible, pluie. Logique pure. */
export class Fires {
  constructor(private state: GameState, private bus: EventBus) {}
  setState(state: GameState): void { this.state = state; }

  nearest(x: number, z: number, radius: number): FireState | null {
    let best: FireState | null = null, bd = radius;
    for (const f of this.state.fires) { const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; best = f; } }
    return best;
  }

  canBuild(): boolean { return (this.state.inventory.bois ?? 0) >= CONFIG.fire.woodToBuild; }

  build(x: number, y: number, z: number): FireState {
    const s = this.state, n = CONFIG.fire.woodToBuild;
    s.inventory.bois = (s.inventory.bois ?? 0) - n;
    if (!s.inventory.bois) delete s.inventory.bois;
    if (s.fires.length >= 3) s.fires.splice(s.fires.findIndex((f) => !f.lit) >= 0 ? s.fires.findIndex((f) => !f.lit) : 0, 1);
    const fire: FireState = { id: s.nextFireId++, x, y, z, fuel: n * CONFIG.fire.secondsPerWood * 0.7, lit: false, strokes: 0, rainTimer: 0, cook: [] };
    s.fires.push(fire);
    return fire;
  }

  strokesNeeded(): number { return this.state.inventory.silex ? CONFIG.fire.flintStrokes : CONFIG.fire.frictionStrokes; }
  progress(f: FireState): number { return Math.min(1, f.strokes / this.strokesNeeded()); }

  /** Un geste d'allumage (un frottement, un coup de silex). */
  stroke(f: FireState): 'allumé' | 'en cours' | 'mouillé' {
    if (this.state.weather.rain > 0.45) return 'mouillé';
    f.strokes += 1;
    if (f.strokes < this.strokesNeeded()) return 'en cours';
    f.lit = true; f.strokes = 0; f.rainTimer = 0;
    this.state.stats.feux++;
    if (!this.state.flags.premierFeu) {
      this.state.flags.premierFeu = true;
      this.state.journal.push({ time: this.state.time, text: `Jour ${dayNumber(this.state.time)} — Mon premier feu. Je ne suis plus tout à fait perdu.` });
    }
    this.bus.emit('fireLit', { id: f.id });
    return 'allumé';
  }

  feed(f: FireState): boolean {
    const s = this.state;
    if (!(s.inventory.bois ?? 0) || f.fuel > CONFIG.fire.maxFuelSeconds - 30) return false;
    s.inventory.bois = s.inventory.bois! - 1;
    if (!s.inventory.bois) delete s.inventory.bois;
    f.fuel = Math.min(CONFIG.fire.maxFuelSeconds, f.fuel + CONFIG.fire.secondsPerWood);
    return true;
  }

  warmAt(x: number, z: number): boolean {
    return this.state.fires.some((f) => f.lit && Math.hypot(f.x - x, f.z - z) < CONFIG.fire.warmRadius);
  }

  // --- Cuisson ---
  canCook(f: FireState): boolean { return f.lit && f.cook.length < CONFIG.cooking.slots; }
  /** Pose un aliment (ou une coque d'eau) sur le feu. L'appelant l'a déjà retiré du sac. */
  cook(f: FireState, item: ItemId): void { f.cook.push({ item, t: 0 }); }
  /** Avancement de la cuisson la plus avancée, de 0 à 1 (1 = prêt). */
  cookProgress(f: FireState): number { return f.cook.reduce((a, c) => Math.max(a, Math.min(1, c.t / (itemDef(c.item).cuisson ?? 1))), 0); }
  /** Retire le premier aliment prêt et renvoie ce qu'il est devenu. */
  takeCooked(f: FireState): ItemId | null {
    const i = f.cook.findIndex((c) => c.t >= (itemDef(c.item).cuisson ?? Infinity));
    if (i < 0) return null;
    const [c] = f.cook.splice(i, 1);
    return itemDef(c.item).cuit ?? null;
  }
  ready(f: FireState): ItemId | null {
    const c = f.cook.find((k) => k.t >= (itemDef(k.item).cuisson ?? Infinity));
    return c ? itemDef(c.item).cuit ?? null : null;
  }

  /**
   * dtGame : secondes de jeu ; dtReal : secondes réelles (les gestes s'oublient en temps réel).
   * covered : dit si un feu est protégé de la pluie par un abri.
   */
  step(dtGame: number, dtReal: number, covered: (f: FireState) => boolean = () => false): void {
    const s = this.state;
    for (let i = s.fires.length - 1; i >= 0; i--) {
      const f = s.fires[i];
      if (!f.lit) { f.strokes = Math.max(0, f.strokes - CONFIG.fire.strokeDecayPerSec * dtReal); continue; }
      f.fuel -= dtGame;
      for (let k = f.cook.length - 1; k >= 0; k--) {
        const c = f.cook[k], need = itemDef(c.item).cuisson ?? Infinity, before = c.t;
        c.t += dtGame;
        if (before < need && c.t >= need) this.bus.emit('cooked', { item: c.item, burnt: false });
        if (c.t > need * CONFIG.cooking.burnFactor) { f.cook.splice(k, 1); this.bus.emit('cooked', { item: c.item, burnt: true }); }
      }
      if (s.weather.rain > 0.5 && !covered(f)) f.rainTimer += dtGame; else f.rainTimer = Math.max(0, f.rainTimer - dtGame);
      if (f.rainTimer > CONFIG.fire.rainExtinguishSeconds) { f.lit = false; f.rainTimer = 0; this.bus.emit('fireOut', { id: f.id, cause: 'pluie' }); }
      else if (f.fuel <= 0) { s.fires.splice(i, 1); this.bus.emit('fireOut', { id: f.id, cause: 'bois' }); }
    }
  }
}
