import { CONFIG, itemDef, type ItemId, type StructureType } from '../core/config';
import type { EventBus } from '../core/events';
import { carriedWeight, stockWeight, type GameState, type StructureState } from '../core/state';
import { dayNumber } from '../core/time';
import { putItem, rotStep, takeItem } from './stock';

/** Le camp : abri, cabane, collecteur de pluie et réserve. Logique pure. */
export class Camp {
  private rotTimer = 0;
  constructor(private state: GameState, private bus: EventBus) {}
  setState(state: GameState): void { this.state = state; }

  shelter(): StructureState | null { return this.state.structures.find((s) => s.type === 'abri' || s.type === 'cabane') ?? null; }

  /** L'abri sous lequel on se trouve, s'il y en a un. */
  shelterAt(x: number, z: number): StructureState | null {
    const s = this.shelter();
    return s && Math.hypot(s.x - x, s.z - z) < CONFIG.camp.shelterRadius ? s : null;
  }

  /** Un feu assez près de l'abri est protégé de la pluie par l'auvent. */
  covers(x: number, z: number): boolean {
    const s = this.shelter();
    return !!s && Math.hypot(s.x - x, s.z - z) < CONFIG.camp.fireCover;
  }

  /** Raison pour laquelle on ne peut pas construire ici, ou null. */
  refusal(type: StructureType, x: number, z: number, camp: { x: number; z: number }, ground: number, slopeY: number): string | null {
    const sh = this.shelter();
    if (type === 'cabane') return !sh ? 'Il me faut d\'abord un abri : je bâtirai la cabane à sa place.' : sh.type === 'cabane' ? 'La cabane est déjà construite.' : null;
    if (type === 'abri' && sh) return 'J\'ai déjà un abri.';
    if (type === 'collecteur' && this.state.structures.filter((s) => s.type === 'collecteur').length >= 2) return 'Deux collecteurs suffisent.';
    if (Math.hypot(x - camp.x, z - camp.z) > CONFIG.camp.radius) return 'Trop loin de la plage du naufrage. Mon camp doit rester là-bas, près de l\'épave.';
    if (ground < 0.9) return 'Trop près de l\'eau : la marée emporterait tout.';
    if (slopeY < 0.93) return 'Le sol est trop en pente ici.';
    if (this.state.structures.some((s) => Math.hypot(s.x - x, s.z - z) < 3.5) || this.state.fires.some((f) => Math.hypot(f.x - x, f.z - z) < 1.6)) return 'Pas assez de place ici.';
    return null;
  }

  build(type: StructureType, x: number, y: number, z: number, rot: number): StructureState {
    const s = this.state, old = this.shelter();
    let st: StructureState;
    if (type === 'cabane' && old) { old.type = 'cabane'; st = old; }
    else { st = { id: s.nextStructureId++, type, x, y, z, rot, eau: 0 }; s.structures.push(st); }
    const texts: Record<StructureType, string> = {
      abri: 'J\'ai monté un abri de fortune. Un toit, enfin.',
      cabane: 'La cabane en bambou est debout. Ça commence à ressembler à un chez-moi.',
      collecteur: 'J\'ai installé un collecteur de pluie. La prochaine averse me donnera de l\'eau propre.',
    };
    s.journal.push({ time: s.time, text: `Jour ${dayNumber(s.time)} — ${texts[type]}` });
    this.bus.emit('built', { type });
    return st;
  }

  nearestCollector(x: number, z: number, radius: number): StructureState | null {
    let best: StructureState | null = null, bd = radius;
    for (const s of this.state.structures) { if (s.type !== 'collecteur') continue; const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
    return best;
  }

  /** Boit une dose d'eau de pluie : propre, sans risque. */
  drink(c: StructureState): boolean {
    if (c.eau < 1) return false;
    c.eau -= 1;
    const g = this.state.gauges;
    g.soif = Math.min(100, g.soif + CONFIG.camp.collectorThirst);
    this.bus.emit('consumed', { item: 'pluie' });
    return true;
  }

  // --- Réserve ---
  reserveCapacity(): number { const s = this.shelter(); return s ? CONFIG.camp.reserveKg[s.type as 'abri' | 'cabane'] : 0; }
  reserveWeight(): number { return stockWeight(this.state.reserve); }

  /** Range tout ce qu'on porte de cet objet, dans la limite de la place. Renvoie le nombre rangé. */
  deposit(item: ItemId): number {
    const s = this.state, w = itemDef(item).poids;
    const room = Math.floor((this.reserveCapacity() - this.reserveWeight() + 1e-6) / w);
    const n = Math.min(s.inventory[item] ?? 0, Math.max(0, room));
    if (n <= 0) return 0;
    const born = takeItem(s.inventory, s.fresh, item, n) ?? [];
    putItem(s.reserve, s.reserveFresh, item, n, born.length ? born : s.time);
    return n;
  }

  /** Reprend autant d'exemplaires qu'on peut en porter. */
  withdraw(item: ItemId): number {
    const s = this.state, w = itemDef(item).poids;
    const room = Math.floor((CONFIG.carry.maxKg - carriedWeight(s) + 1e-6) / w);
    const n = Math.min(s.reserve[item] ?? 0, Math.max(0, room));
    if (n <= 0) return 0;
    const born = takeItem(s.reserve, s.reserveFresh, item, n) ?? [];
    putItem(s.inventory, s.fresh, item, n, born.length ? born : s.time);
    return n;
  }

  step(dtGame: number): void {
    const s = this.state;
    if (s.weather.rain > 0.2) for (const c of s.structures) if (c.type === 'collecteur') c.eau = Math.min(CONFIG.camp.collectorDoses, c.eau + CONFIG.camp.collectorFillPerSec * s.weather.rain * dtGame);
    if ((this.rotTimer += dtGame) > 5) {
      this.rotTimer = 0;
      for (const item of rotStep(s.reserve, s.reserveFresh, s.time)) this.bus.emit('rotted', { item, where: 'réserve' });
    }
  }
}
