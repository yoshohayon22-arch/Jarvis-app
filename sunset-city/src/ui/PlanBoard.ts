import type { Input } from '../core/Input';
import { hint, key, pad } from './Glyphs';
import type { Approach } from './Newspaper';
import type { GearId, HeistCard, UpgradeId } from '../data/progress';

/**
 * Le tableau des plans (jalon 7), façon liège avec polaroïds et ficelles rouges.
 *
 * Trois colonnes, toutes utilisables à la manette :
 *  - les coups (débloqués par la réputation) ;
 *  - le coup choisi : plan des lieux avec ce qui a été photographié, approche prévue,
 *    matériel à acheter ;
 *  - Johnny : argent, réputation, soupçon de Harlow (et de quoi le faire baisser),
 *    améliorations de la planque.
 *
 * Navigation : ↑ ↓ dans une colonne, ← → pour changer de colonne, ✕ / Entrée pour valider,
 * ○ / Échap pour fermer. Souris : survol et clic.
 */

/** Un élément repéré (ou non) sur le plan des lieux. */
export interface IntelPin {
  label: string;
  kind: 'guard' | 'camera' | 'item';
  x: number;
  z: number;
  marked: boolean;
}

export interface BoardModel {
  heists: { card: HeistCard; state: 'done' | 'open' | 'locked'; count: number }[];
  intel: IntelPin[];
  plan: Approach | null;
  gear: { id: GearId; icon: string; name: string; price: number; desc: string; owned: boolean }[];
  upgrades: { id: UpgradeId; icon: string; name: string; price: number; desc: string; owned: boolean }[];
  money: number;
  reputation: number;
  rank: string;
  next: { title: string; min: number } | null;
  rankMin: number;
  suspicion: number;
  rumor: string;
  cleanCost: number;
  canSave: boolean;
}

export interface BoardActions {
  model: () => BoardModel;
  /** Renvoient un message à afficher en bas du tableau (et `true` si l'action a réussi). */
  setPlan: (heist: string, a: Approach | null) => [string, boolean];
  toggleGear: (id: GearId) => [string, boolean];
  buyUpgrade: (id: UpgradeId) => [string, boolean];
  clean: () => [string, boolean];
  tick: (confirm: boolean) => void;
  close: () => void;
}

const APPROACHES: { id: Approach; icon: string; name: string; desc: string }[] = [
  { id: 'discret', icon: '🌙', name: 'Nuit, en douceur', desc: 'Alarme coupée, coffre crocheté, personne ne te voit.' },
  { id: 'deguise', icon: '🥸', name: 'Jour, déguisé', desc: 'En client, avec la diversion de Tony.' },
  { id: 'force', icon: '💥', name: 'En force', desc: 'On fonce. Alarme et poursuite garanties.' },
];

interface Item {
  col: number;
  el: HTMLElement;
  run: () => void;
}

const fmt = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} $`;

export class PlanBoard {
  private readonly el: HTMLElement;
  private items: Item[] = [];
  private sel = 0;
  private selected = 'bijouterie';
  private status = '';
  private statusBad = false;
  private openedAt = 0;
  isOpen = false;

  constructor(root: HTMLElement, private readonly actions: BoardActions) {
    this.el = document.createElement('div');
    this.el.className = 'planboard hidden';
    root.appendChild(this.el);
  }

  open(): void {
    this.isOpen = true;
    this.openedAt = performance.now();
    this.status = '';
    this.sel = 0;
    this.render();
    this.el.classList.remove('hidden');
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.add('hidden');
    this.actions.close();
  }

  private say([msg, ok]: [string, boolean]): void {
    this.status = msg;
    this.statusBad = !ok;
    this.actions.tick(ok);
    this.render();
  }

  private render(): void {
    const m = this.actions.model();
    const heist = m.heists.find((h) => h.card.id === this.selected) ?? m.heists[0];
    const playable = heist.card.playable && heist.state !== 'locked';
    const marked = m.intel.filter((p) => p.marked).length;
    const progress = m.next ? Math.min(1, (m.reputation - m.rankMin) / (m.next.min - m.rankMin)) : 1;
    const sus = m.suspicion;
    const susClass = sus >= 60 ? 'hot' : sus >= 30 ? 'warm' : 'calm';

    const heistRows = m.heists.map((h) => {
      const note = h.state === 'locked' ? `🔒 Réputation ${h.card.rep}`
        : !h.card.playable ? 'Bientôt' : h.state === 'done' ? `Réussi ×${h.count}` : 'Disponible';
      return `<button class="pb-heist pb-item ${h.state}${h.card.id === this.selected ? ' chosen' : ''}" data-act="heist" data-id="${h.card.id}">
        <span class="pb-polaroid">${h.state === 'locked' ? '?' : h.card.id === 'bijouterie' ? '💎' : '★'}</span>
        <span class="pb-heist-text"><b>${h.card.title}</b><small>${h.card.district} · ${note}</small></span>
      </button>`;
    }).join('');

    let detail: string;
    if (!playable) {
      detail = `<div class="pb-locked">
        <div class="pb-stamp">${heist.state === 'locked' ? 'VERROUILLÉ' : 'EN PRÉPARATION'}</div>
        <p><b>${heist.card.target}</b> — ${heist.card.prize}.</p>
        <p>${heist.state === 'locked'
    ? `Il te faut <b>${heist.card.rep}</b> points de réputation (tu en as ${Math.round(m.reputation)}) pour qu'on te confie ce coup.`
    : 'Les plans de ce coup arrivent bientôt. En attendant, rejoue la bijouterie d\'une autre manière pour gagner en réputation.'}</p>
      </div>`;
    } else {
      detail = `
        <div class="pb-plan">${planSvg(m.intel)}<div class="pb-plan-note">📷 ${marked} / ${m.intel.length} repérés —
          ${marked < m.intel.length ? 'photographie le reste sur place (L2 / clic droit).' : 'tout est repéré !'}</div></div>
        <div class="pb-sub">Approche prévue <small>(respectée : réputation ×1,5)</small></div>
        <div class="pb-row">${APPROACHES.map((a) => `<button class="pb-approach pb-item${m.plan === a.id ? ' on' : ''}" data-act="approach" data-id="${a.id}" title="${a.desc}">
          <span>${a.icon}</span><b>${a.name}</b><small>${a.desc}</small></button>`).join('')}</div>
        <div class="pb-sub">Matériel <small>(pour ce coup seulement · revendu au même prix tant qu'il n'a pas servi)</small></div>
        <div class="pb-gear">${m.gear.map((g) => `<button class="pb-buy pb-item${g.owned ? ' on' : ''}" data-act="gear" data-id="${g.id}">
          <span class="pb-icon">${g.icon}</span><span class="pb-buy-text"><b>${g.name}</b><small>${g.desc}</small></span>
          <span class="pb-price">${g.owned ? '✓ Acheté' : fmt(g.price)}</span></button>`).join('')}</div>`;
    }

    const upgrades = m.upgrades.map((u) => `<button class="pb-buy pb-item${u.owned ? ' on' : ''}" data-act="upgrade" data-id="${u.id}">
      <span class="pb-icon">${u.icon}</span><span class="pb-buy-text"><b>${u.name}</b><small>${u.desc}</small></span>
      <span class="pb-price">${u.owned ? '✓' : fmt(u.price)}</span></button>`).join('');

    this.el.innerHTML = `
      <div class="pb-card">
        <div class="pb-title">LE TABLEAU DES PLANS</div>
        <div class="pb-cols">
          <div class="pb-col" data-col="0"><div class="pb-head">Les coups</div>${heistRows}</div>
          <div class="pb-col pb-mid" data-col="1"><div class="pb-head">${heist.card.title}</div>${detail}</div>
          <div class="pb-col" data-col="2">
            <div class="pb-head">Johnny Ace</div>
            <div class="pb-money">${fmt(m.money)}</div>
            <div class="pb-rank"><b>${m.rank}</b><div class="pb-bar"><div style="width:${Math.round(progress * 100)}%"></div></div>
              <small>${m.next ? `${Math.round(m.reputation)} / ${m.next.min} → ${m.next.title}` : `${Math.round(m.reputation)} pts — au sommet !`}</small></div>
            <div class="pb-sus ${susClass}"><span>🕵️ Soupçon de Harlow</span><div class="pb-bar"><div style="width:${Math.round(sus)}%"></div></div>
              <small>${m.rumor}</small></div>
            <button class="pb-buy pb-item pb-clean${m.cleanCost <= 0 ? ' on' : ''}" data-act="clean">
              <span class="pb-icon">🧹</span><span class="pb-buy-text"><b>Faire disparaître les indices</b><small>Le cousin de Tony s'occupe des témoins (−30 %).</small></span>
              <span class="pb-price">${m.cleanCost > 0 ? fmt(m.cleanCost) : '—'}</span></button>
            <div class="pb-sub">La planque</div>
            ${upgrades}
          </div>
        </div>
        <div class="pb-status${this.statusBad ? ' bad' : ''}">${this.status || (m.canSave ? '💾 Partie sauvegardée automatiquement.' : '⚠️ Sauvegarde impossible dans ce navigateur (navigation privée ?).')}</div>
        <div class="pb-hints">
          ${hint(key('↑') + key('↓') + key('←') + key('→') + ' choisir', pad('dpad') + ' choisir')}
          ${hint(key('Entrée') + ' valider', pad('cross') + ' valider')}
          ${hint(key('Échap') + ' fermer', pad('circle') + ' fermer')}
        </div>
      </div>`;

    // Éléments navigables, par colonne et dans l'ordre d'affichage.
    this.items = [];
    this.el.querySelectorAll<HTMLElement>('.pb-item').forEach((el) => {
      const col = Number(el.closest<HTMLElement>('.pb-col')?.dataset.col ?? 0);
      const act = el.dataset.act;
      const id = el.dataset.id ?? '';
      const run = () => {
        if (act === 'heist') {
          this.selected = id;
          this.status = '';
          this.actions.tick(true);
          this.render();
        } else if (act === 'approach') {
          this.say(this.actions.setPlan(this.selected, m.plan === id ? null : (id as Approach)));
        } else if (act === 'gear') this.say(this.actions.toggleGear(id as GearId));
        else if (act === 'upgrade') this.say(this.actions.buyUpgrade(id as UpgradeId));
        else if (act === 'clean') this.say(this.actions.clean());
      };
      const index = this.items.length;
      this.items.push({ col, el, run });
      el.addEventListener('mouseenter', () => this.focus(index, false));
      el.addEventListener('click', () => {
        this.focus(index, false);
        run();
      });
    });
    this.sel = Math.min(this.sel, this.items.length - 1);
    this.focus(this.sel, false);
  }

  private focus(i: number, sound = true): void {
    if (i < 0 || i >= this.items.length) return;
    if (sound && i !== this.sel) this.actions.tick(false);
    this.sel = i;
    this.items.forEach((it, j) => it.el.classList.toggle('sel', j === i));
    this.items[i].el.scrollIntoView({ block: 'nearest' });
  }

  /** Élément voisin : même colonne (haut / bas) ou colonne d'à côté (le plus proche en hauteur). */
  private move(dir: 'up' | 'down' | 'left' | 'right'): void {
    const cur = this.items[this.sel];
    if (!cur) return;
    if (dir === 'up' || dir === 'down') {
      const same = this.items.map((it, i) => ({ it, i })).filter((x) => x.it.col === cur.col);
      const k = same.findIndex((x) => x.i === this.sel);
      const next = same[(k + (dir === 'down' ? 1 : -1) + same.length) % same.length];
      this.focus(next.i);
      return;
    }
    const cols = [...new Set(this.items.map((it) => it.col))].sort();
    const ci = cols.indexOf(cur.col);
    const col = cols[ci + (dir === 'right' ? 1 : -1)];
    if (col === undefined) return;
    const y = cur.el.getBoundingClientRect().top;
    let best = -1;
    let bestD = Infinity;
    this.items.forEach((it, i) => {
      if (it.col !== col) return;
      const d = Math.abs(it.el.getBoundingClientRect().top - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best >= 0) this.focus(best);
  }

  update(input: Input): void {
    if (!this.isOpen) return;
    if (input.pressed('menuUp')) this.move('up');
    if (input.pressed('menuDown')) this.move('down');
    if (input.pressed('menuLeft')) this.move('left');
    if (input.pressed('menuRight')) this.move('right');
    if (input.pressed('menuConfirm')) this.items[this.sel]?.run();
    else if ((input.pressed('menuBack') || input.pressed('pause')) && performance.now() - this.openedAt > 250) this.close();
  }
}

/** Plan schématique de Diamond Row (vu de dessus), avec les éléments repérés punaisés. */
function planSvg(pins: IntelPin[]): string {
  // Repère : x de -13 à 9, z de -3 à 24 → 330 × 200 px.
  const sx = (x: number) => ((x + 13) / 22) * 330;
  const sz = (z: number) => ((z + 3) / 27) * 200;
  const rect = (x0: number, z0: number, x1: number, z1: number, fill: string, extra = '') =>
    `<rect x="${sx(x0)}" y="${sz(z0)}" width="${sx(x1) - sx(x0)}" height="${sz(z1) - sz(z0)}" fill="${fill}" ${extra}/>`;
  let out = '';
  out += rect(-13, -3, 9, 2.5, '#d8cfb8');
  out += rect(-13, 18, 9, 24, '#c9c0a8');
  out += rect(-9, 2.5, 5, 18, '#f6eedc', 'stroke="#1c1630" stroke-width="3"');
  out += `<line x1="${sx(-9)}" y1="${sz(9)}" x2="${sx(5)}" y2="${sz(9)}" stroke="#1c1630" stroke-width="2" stroke-dasharray="6 4"/>`;
  out += rect(1.3, 10.4, 1.8, 16.2, '#8a5a3c');
  out += rect(2.2, 2.7, 3.4, 3.7, '#4f5d63');
  out += `<text x="${sx(-12.5)}" y="${sz(0.5)}" font-size="11" fill="#5a4e3c">RUELLE</text>`;
  out += `<text x="${sx(-12.5)}" y="${sz(22)}" font-size="11" fill="#5a4e3c">RUE</text>`;
  out += `<text x="${sx(-8.5)}" y="${sz(17)}" font-size="10" fill="#7a6a58">boutique</text>`;
  out += `<text x="${sx(-8.5)}" y="${sz(4)}" font-size="10" fill="#7a6a58">réserve</text>`;
  // Étiquettes : à droite de la punaise, sinon à gauche, sinon dessous (pas de chevauchement).
  const boxes: { x0: number; x1: number; y0: number; y1: number }[] = [];
  const free = (x0: number, x1: number, y0: number, y1: number) =>
    boxes.every((r) => x1 < r.x0 || x0 > r.x1 || y1 < r.y0 || y0 > r.y1);
  for (const p of pins) {
    if (!p.marked) continue;
    const x = sx(Math.max(-12.5, Math.min(8.5, p.x)));
    const y = sz(Math.max(-2.5, Math.min(23.5, p.z)));
    const icon = p.kind === 'guard' ? '👤' : p.kind === 'camera' ? '📷' : '◆';
    const w = p.label.length * 4.6;
    const spots: [number, number, 'start' | 'end'][] = [[x + 12, y - 13, 'start'], [x - 12, y - 13, 'end'], [x + 12, y + 20, 'start'], [x - 12, y + 20, 'end']];
    const at = spots.find(([lx, ly, a]) => free(a === 'start' ? lx : lx - w, a === 'start' ? lx + w : lx, ly - 9, ly + 2)) ?? spots[0];
    const [lx, ly, anchor] = at;
    boxes.push({ x0: anchor === 'start' ? lx : lx - w, x1: anchor === 'start' ? lx + w : lx, y0: ly - 9, y1: ly + 2 });
    out += `<line x1="${x}" y1="${y}" x2="${lx - (anchor === 'start' ? 2 : -2)}" y2="${ly + (ly < y ? 1 : -9)}" stroke="#d0312d" stroke-width="1.5"/>`;
    out += `<circle cx="${x}" cy="${y}" r="9" fill="#fff7d6" stroke="#d0312d" stroke-width="2"/>`;
    out += `<text x="${x}" y="${y + 4}" font-size="10" text-anchor="middle">${icon}</text>`;
    out += `<text x="${lx}" y="${ly}" font-size="9" fill="#1c1630" text-anchor="${anchor}">${p.label}</text>`;
  }
  return `<svg viewBox="0 0 330 200" class="pb-svg">${out}</svg>`;
}
