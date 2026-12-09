import './hideout.css';
import type { Input } from '../core/Input';
import { hint, key, pad } from './Glyphs';
import type { Payout } from '../hideout/Progress';

/**
 * Affichage de la progression (jalon 7) :
 *  - un badge en haut à gauche (argent, titre, soupçon de Harlow), toujours visible dans le
 *    club et la planque, et quelques secondes quand l'argent change ailleurs ;
 *  - le bilan d'un coup, après la une du journal (partage, réputation, indices).
 */

const fmt = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} $`;

export class ProgressHUD {
  private readonly badge: HTMLElement;
  private readonly sheet: HTMLElement;
  private shownMoney = -1;
  private flashTimer = 0;
  private pinned = false;
  private resolve: (() => void) | null = null;
  private openTime = 0;

  constructor(root: HTMLElement) {
    this.badge = document.createElement('div');
    this.badge.className = 'progress-badge hidden';
    root.querySelector('#hud')!.appendChild(this.badge);
    this.sheet = document.createElement('div');
    this.sheet.className = 'payout-wrap hidden';
    root.appendChild(this.sheet);
    this.sheet.addEventListener('click', () => this.close());
  }

  /** Met à jour le badge ; s'il a changé (argent), il s'affiche quelques secondes. */
  set(money: number, rank: string, suspicion: number): void {
    const sus = Math.round(suspicion);
    const cls = sus >= 60 ? 'hot' : sus >= 30 ? 'warm' : 'calm';
    this.badge.innerHTML = `<div class="pg-money">${fmt(money)}</div>
      <div class="pg-rank">★ ${rank}</div>
      <div class="pg-sus ${cls}" title="Soupçon de l'inspecteur Harlow">🕵️ <div class="pg-bar"><div style="width:${sus}%"></div></div><span>${sus} %</span></div>`;
    if (this.shownMoney >= 0 && money !== this.shownMoney) {
      this.flashTimer = 4;
      this.badge.classList.add('bump');
      setTimeout(() => this.badge.classList.remove('bump'), 500);
    }
    this.shownMoney = money;
  }

  /** Toujours visible (dans le club et la planque). */
  setPinned(on: boolean): void {
    this.pinned = on;
  }

  update(dt: number): void {
    if (this.flashTimer > 0) this.flashTimer -= dt;
    this.badge.classList.toggle('hidden', !this.pinned && this.flashTimer <= 0);
  }

  get isOpen(): boolean {
    return this.resolve !== null;
  }

  /** Le bilan du coup ; la promesse se résout quand le joueur le ferme. */
  showPayout(p: Payout, title: string, rank: string, suspicion: number): Promise<void> {
    const lines = [
      ['Butin', fmt(p.loot) + (p.replay ? ' <small>(receleur : −40 %, marchandise connue)</small>' : '')],
      ['Part de Tony (25 %)', `− ${fmt(p.tony)}`],
      ['<b>Pour toi</b>', `<b class="pay-gain">+ ${fmt(p.earned)}</b>`],
    ];
    const plan = p.planKept ? '<div class="pay-plan ok">📌 Plan respecté : réputation × 1,5</div>'
      : p.planMissed ? '<div class="pay-plan">📌 Plan pas respecté : pas de bonus</div>' : '';
    const clues = p.clues.length ? p.clues.join(' · ') : 'Aucun indice. Du travail d\'artiste.';
    this.sheet.innerHTML = `
      <div class="payout">
        <div class="pay-title">BILAN DU COUP</div>
        <div class="pay-sub">${title}${p.count > 1 ? ` — ${p.count}<sup>e</sup> fois` : ''}</div>
        <table>${lines.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
        <div class="pay-rep">Réputation <b>+${p.repGain}</b> ${p.rankUp ? `<span class="pay-rankup">Nouveau titre : ${p.rankUp} !</span>` : `<small>${rank}</small>`}</div>
        ${plan}
        <div class="pay-sus">🕵️ Soupçon de Harlow <b>+${p.suspicionGain}</b> → ${Math.round(suspicion)} %<small>${clues}</small></div>
        <div class="np-continue">${hint(key('Entrée') + ' ou clic', pad('cross'))} Continuer</div>
      </div>`;
    this.sheet.classList.remove('hidden');
    this.openTime = performance.now();
    return new Promise((res) => {
      this.resolve = res;
    });
  }

  /** La manette n'envoie pas d'événements : on l'interroge à chaque image. */
  updateSheet(input: Input): void {
    if (!this.resolve || performance.now() - this.openTime < 600) return;
    if (input.pressed('menuConfirm') || input.pressed('interact') || input.pressed('jump')) this.close();
  }

  private close(): void {
    if (!this.resolve || performance.now() - this.openTime < 600) return;
    this.sheet.classList.add('hidden');
    const r = this.resolve;
    this.resolve = null;
    r();
  }
}
