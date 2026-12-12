import { itemDef, type ItemId } from '../core/config';
import type { Freshness, Stock } from '../core/state';

/** Ajoute n exemplaires ; les denrées périssables gardent la date à laquelle elles ont été obtenues. */
export function putItem(stock: Stock, fresh: Freshness, item: ItemId, n: number, born: number | number[]): void {
  stock[item] = (stock[item] ?? 0) + n;
  if (itemDef(item).duree === undefined) return;
  const list = (fresh[item] ??= []);
  for (let i = 0; i < n; i++) list.push(Array.isArray(born) ? born[i] ?? born[born.length - 1] : born);
  list.sort((a, b) => a - b);
}

/** Retire n exemplaires, les plus anciens d'abord. Renvoie leurs dates, ou null s'il n'y en a pas assez. */
export function takeItem(stock: Stock, fresh: Freshness, item: ItemId, n: number): number[] | null {
  const have = stock[item] ?? 0;
  if (have < n) return null;
  if (have === n) delete stock[item]; else stock[item] = have - n;
  const list = fresh[item];
  if (!list) return [];
  const out = list.splice(0, n);
  if (!list.length) delete fresh[item];
  return out;
}

/** Fait pourrir ce qui a dépassé sa durée de conservation. Renvoie les objets perdus. */
export function rotStep(stock: Stock, fresh: Freshness, time: number): ItemId[] {
  const lost: ItemId[] = [];
  for (const item of Object.keys(fresh) as ItemId[]) {
    const life = itemDef(item).duree, list = fresh[item];
    if (life === undefined || !list) continue;
    while (list.length && list[0] + life <= time) {
      if (!takeItem(stock, fresh, item, 1)) break;
      stock.pourri = (stock.pourri ?? 0) + 1;
      lost.push(item);
      if (!fresh[item]) break;
    }
  }
  return lost;
}

/** Part de fraîcheur restante de l'exemplaire le plus ancien (1 = tout frais, 0 = pourri), ou null si non périssable. */
export function freshnessLeft(fresh: Freshness, item: ItemId, time: number): number | null {
  const life = itemDef(item).duree, list = fresh[item];
  if (life === undefined || !list?.length) return null;
  return Math.max(0, 1 - (time - list[0]) / life);
}
