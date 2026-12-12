import { CONFIG, itemDef, type ItemId, type RecipeId, type ToolId } from '../core/config';
import type { EventBus } from '../core/events';
import type { GameState } from '../core/state';
import { takeItem } from './stock';

type Needs = Partial<Record<ItemId, number>>;

/** Outils et recettes. Logique pure. */
export class Craft {
  constructor(private state: GameState, private bus: EventBus) {}
  setState(state: GameState): void { this.state = state; }

  needs(id: RecipeId): [ItemId, number, number][] {
    return (Object.entries(CONFIG.recipes[id].besoin as Needs) as [ItemId, number][]).map(([item, n]) => [item, n, this.state.inventory[item] ?? 0]);
  }
  hasAll(id: RecipeId): boolean { return this.needs(id).every(([, n, have]) => have >= n); }
  needsText(id: RecipeId): string { return this.needs(id).map(([item, n, have]) => `${itemDef(item).nom.toLowerCase()} ${Math.min(have, n)}/${n}`).join(' · '); }

  private pay(id: RecipeId): void { for (const [item, n] of this.needs(id)) takeItem(this.state.inventory, this.state.fresh, item, n); }

  /** Fabrique un outil. Renvoie la raison du refus, ou null si c'est fait. */
  craftTool(id: ToolId): string | null {
    if (this.state.tools[id] !== undefined) return 'J\'en ai déjà un en bon état.';
    if (!this.hasAll(id)) return 'Il me manque des matériaux.';
    this.pay(id);
    this.state.tools[id] = CONFIG.tools[id].usages;
    this.state.equipped = id;
    return null;
  }

  /** Prélève les matériaux d'une construction (la pose est faite par le camp). */
  payStructure(id: RecipeId): boolean {
    if (!this.hasAll(id)) return false;
    this.pay(id);
    return true;
  }

  /** L'outil qui convient : 'lame' accepte le couteau ou, à défaut, la hache. */
  toolFor(need: string): ToolId | null {
    const t = this.state.tools;
    if (need === 'hache') return t.hache !== undefined ? 'hache' : null;
    if (need === 'lame') return t.couteau !== undefined ? 'couteau' : t.hache !== undefined ? 'hache' : null;
    return null;
  }

  /** Un coup donné avec l'outil : il s'use, et finit par casser. */
  use(tool: ToolId): void {
    const left = (this.state.tools[tool] ?? 0) - 1;
    this.state.equipped = tool;
    if (left > 0) { this.state.tools[tool] = left; return; }
    delete this.state.tools[tool];
    this.state.equipped = (Object.keys(this.state.tools)[0] as ToolId | undefined) ?? null;
    this.bus.emit('toolBroke', { tool });
  }

  wear(tool: ToolId): number { return (this.state.tools[tool] ?? 0) / CONFIG.tools[tool].usages; }
}
