import type { Input } from '../core/Input';
import { hint, key, pad } from './Glyphs';
import type { Approach } from './Newspaper';
import type { GearId, HeistCard, UpgradeId } from '../data/progress';
import { findMission } from '../missions';
import type { MissionDef } from '../missions/types';
import { missionFootprint } from '../missions/site';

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
  /** Ce qui a été photographié sur les lieux d'une mission. */
  intel: (mission: string) => IntelPin[];
  plan: { heist: string; approach: Approach } | null;
  /** Le coup ciblé (devant lequel Tony attend). */
  target: string;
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
  /** Cibler un coup : Tony va garer sa camionnette devant. */
  setTarget: (heist: string) => [string, boolean];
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
    this.selected = this.actions.model().target;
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
    const mission = findMission(heist.card.id);
    const intel = mission ? m.intel(mission.id) : [];
    const marked = intel.filter((p) => p.marked).length;
    const plan = m.plan?.heist === heist.card.id ? m.plan.approach : null;
    // Une mission peut renommer une manière (jalon 13 : le fourgon se prend de jour).
    const approaches = APPROACHES.filter((a) => !mission?.approaches || mission.approaches.includes(a.id))
      .map((a) => ({ ...a, ...mission?.plan?.approaches?.[a.id] }));
    const progress = m.next ? Math.min(1, (m.reputation - m.rankMin) / (m.next.min - m.rankMin)) : 1;
    const sus = m.suspicion;
    const susClass = sus >= 60 ? 'hot' : sus >= 30 ? 'warm' : 'calm';

    const heistRows = m.heists.map((h) => {
      const note = h.state === 'locked' ? `🔒 Réputation ${h.card.rep}`
        : !h.card.playable ? 'Bientôt' : h.state === 'done' ? `Réussi ×${h.count}` : 'Disponible';
      return `<button class="pb-heist pb-item ${h.state}${h.card.id === this.selected ? ' chosen' : ''}" data-act="heist" data-id="${h.card.id}">
        <span class="pb-polaroid">${h.state === 'locked' ? '?' : findMission(h.card.id)?.icon ?? '★'}</span>
        <span class="pb-heist-text"><b>${h.card.title}</b><small>${h.card.id === m.target ? '📻 Tony attend · ' : ''}${h.card.district} · ${note}</small></span>
      </button>`;
    }).join('');

    let detail: string;
    if (!playable) {
      detail = `<div class="pb-locked">
        <div class="pb-stamp">${heist.state === 'locked' ? 'VERROUILLÉ' : 'EN PRÉPARATION'}</div>
        <p><b>${heist.card.target}</b> — ${heist.card.prize}.</p>
        <p>${heist.state === 'locked'
    ? `Il te faut <b>${heist.card.rep}</b> points de réputation (tu en as ${Math.round(m.reputation)}) pour qu'on te confie ce coup.`
    : 'Les plans de ce coup arrivent bientôt. En attendant, rejoue les coups débloqués d\'une autre manière pour gagner en réputation.'}</p>
      </div>`;
    } else {
      detail = `
        <div class="pb-plan">${mission ? planSvg(mission, intel) : ''}<div class="pb-plan-note">📷 ${marked} / ${intel.length} repérés —
          ${marked < intel.length ? 'photographie le reste sur place (L2 / clic droit).' : 'tout est repéré !'}</div></div>
        <div class="pb-sub">Approche prévue <small>(respectée : réputation ×1,5)</small></div>
        <div class="pb-row">${approaches.map((a) => `<button class="pb-approach pb-item${plan === a.id ? ' on' : ''}" data-act="approach" data-id="${a.id}" title="${a.desc}">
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
          const h = m.heists.find((x) => x.card.id === id);
          // Un coup jouable : Tony ira garer sa camionnette devant.
          if (h && h.card.playable && h.state !== 'locked' && id !== m.target) this.say(this.actions.setTarget(id));
          else {
            this.actions.tick(true);
            this.render();
          }
        } else if (act === 'approach') {
          const cur = m.plan?.heist === this.selected ? m.plan.approach : null;
          this.say(this.actions.setPlan(this.selected, cur === id ? null : (id as Approach)));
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

/**
 * Plan schématique des lieux d'une mission (vu de dessus), dessiné depuis ses données : le
 * bâtiment, la cloison, la rue et la ruelle, les meubles qui bloquent, et ce qui a été
 * photographié, punaisé.
 */
function planSvg(m: MissionDef, pins: IntelPin[]): string {
  if (m.plan?.route) return routeSvg(m, m.plan.route, pins);
  const bld = missionFootprint(m);
  const front = bld.facing === 'S' ? bld.z1 : bld.z0;
  const back = bld.facing === 'S' ? bld.z0 : bld.z1;
  // Cadre : le bâtiment, plus 4 m de chaque côté (la ruelle et la rue).
  const X0 = bld.x0 - 4;
  const X1 = bld.x1 + 4;
  const Z0 = bld.z0 - 5.5;
  const Z1 = bld.z1 + 6;
  const W = 330;
  const H = 200;
  const k = Math.min(W / (X1 - X0), H / (Z1 - Z0));
  const ox = (W - (X1 - X0) * k) / 2;
  const oz = (H - (Z1 - Z0) * k) / 2;
  const sx = (x: number) => ox + (x - X0) * k;
  const sz = (z: number) => oz + (z - Z0) * k;
  const rect = (x0: number, z0: number, x1: number, z1: number, fill: string, extra = '') =>
    `<rect x="${sx(Math.min(x0, x1))}" y="${sz(Math.min(z0, z1))}" width="${Math.abs(sx(x1) - sx(x0))}" height="${Math.abs(sz(z1) - sz(z0))}" fill="${fill}" ${extra}/>`;
  let out = '';
  // La ruelle (côté arrière) et la rue (côté façade).
  out += rect(X0, back === bld.z0 ? Z0 : back, X1, back === bld.z0 ? back : Z1, '#d8cfb8');
  out += rect(X0, front === bld.z1 ? front : Z0, X1, front === bld.z1 ? Z1 : front, '#c9c0a8');
  out += rect(bld.x0, bld.z0, bld.x1, bld.z1, '#f6eedc', 'stroke="#1c1630" stroke-width="3"');
  const part = m.shell?.partition;
  if (part) out += `<line x1="${sx(bld.x0)}" y1="${sz(part.at)}" x2="${sx(bld.x1)}" y2="${sz(part.at)}" stroke="#1c1630" stroke-width="2" stroke-dasharray="6 4"/>`;
  // Le gros du mobilier.
  for (const p of m.props ?? []) {
    if (p.kind !== 'counter' && p.kind !== 'shelf' && p.kind !== 'recordBin' && p.kind !== 'desk') continue;
    const l = (p.length ?? 2) / 2;
    const along = Math.abs(Math.sin(p.rot ?? 0)) > 0.5;
    out += along ? rect(p.x - 0.3, p.z - l, p.x + 0.3, p.z + l, '#8a5a3c') : rect(p.x - l, p.z - 0.3, p.x + l, p.z + 0.3, '#8a5a3c');
  }
  const lblBack = sz(back === bld.z0 ? Z0 + 3 : Z1 - 2);
  const lblFront = sz(front === bld.z1 ? Z1 - 2 : Z0 + 3);
  out += `<text x="${sx(X0 + 0.5)}" y="${lblBack}" font-size="11" fill="#5a4e3c">${m.plan?.back ?? 'RUELLE'}</text>`;
  out += `<text x="${sx(X0 + 0.5)}" y="${lblFront}" font-size="11" fill="#5a4e3c">${m.plan?.front ?? 'RUE'}</text>`;
  // Plan sur mesure (la villa) : ses cloisons et le nom de ses pièces.
  for (const [ax, az, bx, bz] of m.plan?.walls ?? []) {
    out += `<line x1="${sx(ax)}" y1="${sz(az)}" x2="${sx(bx)}" y2="${sz(bz)}" stroke="#1c1630" stroke-width="2" stroke-dasharray="6 4"/>`;
  }
  for (const r of m.plan?.rooms ?? []) out += `<text x="${sx(r.x)}" y="${sz(r.z)}" font-size="10" fill="#7a6a58" text-anchor="middle">${r.label}</text>`;
  if (part && !m.plan?.rooms) {
    const shopZ = (part.at + front) / 2;
    const backZ = (part.at + back) / 2;
    out += `<text x="${sx(bld.x0 + 0.4)}" y="${sz(shopZ)}" font-size="10" fill="#7a6a58">boutique</text>`;
    out += `<text x="${sx(bld.x0 + 0.4)}" y="${sz(backZ)}" font-size="10" fill="#7a6a58">réserve</text>`;
  }
  // Étiquettes : à droite de la punaise, sinon à gauche, sinon dessous (pas de chevauchement).
  const boxes: { x0: number; x1: number; y0: number; y1: number }[] = [];
  const free = (x0: number, x1: number, y0: number, y1: number) =>
    boxes.every((r) => x1 < r.x0 || x0 > r.x1 || y1 < r.y0 || y0 > r.y1);
  for (const p of pins) {
    if (!p.marked) continue;
    const x = sx(Math.max(X0 + 0.5, Math.min(X1 - 0.5, p.x)));
    const y = sz(Math.max(Z0 + 0.5, Math.min(Z1 - 0.5, p.z)));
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
  return `<svg viewBox="0 0 ${W} ${H}" class="pb-svg">${out}</svg>`;
}

/**
 * Le plan d'un coup sur la route (jalon 13, le fourgon) : le pâté de maisons, l'itinéraire en
 * pointillés fléchés, les arrêts, et les punaises du repérage.
 */
function routeSvg(m: MissionDef, route: [number, number][], pins: IntelPin[]): string {
  const xs = route.map((p) => p[0]);
  const zs = route.map((p) => p[1]);
  const X0 = Math.min(...xs) - 8;
  const X1 = Math.max(...xs) + 8;
  const Z0 = Math.min(...zs) - 8;
  const Z1 = Math.max(...zs) + 8;
  const W = 330;
  const H = 200;
  const k = Math.min(W / (X1 - X0), H / (Z1 - Z0));
  const ox = (W - (X1 - X0) * k) / 2;
  const oz = (H - (Z1 - Z0) * k) / 2;
  const sx = (x: number) => ox + (x - X0) * k;
  const sz = (z: number) => oz + (z - Z0) * k;
  let out = `<rect x="${sx(X0)}" y="${sz(Z0)}" width="${(X1 - X0) * k}" height="${(Z1 - Z0) * k}" fill="#c9c0a8"/>`;
  // Le pâté de maisons que l'itinéraire contourne (l'emprise de la mission).
  const b = missionFootprint(m);
  out += `<rect x="${sx(b.x0)}" y="${sz(b.z0)}" width="${(b.x1 - b.x0) * k}" height="${(b.z1 - b.z0) * k}" fill="#f6eedc" stroke="#1c1630" stroke-width="2"/>`;
  for (const r of m.plan?.rooms ?? []) out += `<text x="${sx(r.x)}" y="${sz(r.z)}" font-size="10" fill="#7a6a58" text-anchor="middle">${r.label}</text>`;
  // L'itinéraire, et une flèche au milieu de chaque tronçon (le sens de la tournée).
  const pts = route.map(([x, z]) => `${sx(x)},${sz(z)}`).join(' ');
  out += `<polygon points="${pts}" fill="none" stroke="#ff8c42" stroke-width="3" stroke-dasharray="7 5"/>`;
  route.forEach(([ax, az], i) => {
    const [bx, bz] = route[(i + 1) % route.length];
    const mx = sx((ax + bx) / 2);
    const my = sz((az + bz) / 2);
    const ang = (Math.atan2(sz(bz) - sz(az), sx(bx) - sx(ax)) * 180) / Math.PI;
    out += `<path d="M -6 -5 L 5 0 L -6 5 Z" fill="#ff8c42" transform="translate(${mx} ${my}) rotate(${ang})"/>`;
  });
  for (const st of m.plan?.stops ?? []) {
    out += `<rect x="${sx(st.x) - 9}" y="${sz(st.z) - 5}" width="18" height="10" rx="2" fill="#2f5d50" stroke="#e8b931" stroke-width="1.5"/>`;
    out += `<text x="${sx(st.x)}" y="${sz(st.z) - 9}" font-size="9" fill="#1c1630" text-anchor="middle">${st.label}</text>`;
  }
  out += `<text x="${sx(X0) + 4}" y="${sz(Z0) + 12}" font-size="11" fill="#5a4e3c">${m.plan?.front ?? 'LA TOURNÉE'}</text>`;
  for (const p of pins) {
    if (!p.marked) continue;
    const icon = p.kind === 'guard' ? '👤' : p.kind === 'camera' ? '📷' : '◆';
    out += `<circle cx="${sx(p.x)}" cy="${sz(p.z)}" r="8" fill="#fff7d6" stroke="#d0312d" stroke-width="2"/>`;
    out += `<text x="${sx(p.x)}" y="${sz(p.z) + 4}" font-size="9" text-anchor="middle">${icon}</text>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" class="pb-svg">${out}</svg>`;
}
