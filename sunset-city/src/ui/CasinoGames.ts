import './casino.css';
import type { Input } from '../core/Input';
import { hint, key, pad } from './Glyphs';
import {
  ROULETTE_BETS, ROULETTE_BETS_AMOUNTS, SLOT_BETS, SLOT_SYMBOLS, SLOT_TWO_CHERRIES, WHEEL_ORDER,
  drawSymbol, isRed, rouletteWins, slotPayout, type RouletteBet, type SlotSymbol,
} from '../data/casino';
import { symbolSvg } from '../casino/symbols';

/**
 * Les jeux du casino (jalon 10), en HTML par-dessus le jeu :
 *  - la machine à sous « Flamant d'or » : trois rouleaux, mise de 10 à 500 $ ;
 *  - la roulette européenne : rouge / noir, pair / impair, manque / passe, ou un numéro plein.
 *
 * Commandes : ← → la mise (ou le numéro), ↑ ↓ le pari (roulette), E / ✕ / Entrée pour jouer,
 * Échap / ○ pour quitter. Souris : clic sur les boutons.
 * L'argent est celui de Johnny (sauvegardé) : la mise part tout de suite, le gain revient à la fin.
 */

export type CasinoGame = 'slots' | 'roulette';

export interface CasinoActions {
  money: () => number;
  /** Retire la mise ; `false` si Johnny n'a pas de quoi. */
  bet: (n: number) => boolean;
  /** Verse un gain. */
  pay: (n: number) => void;
  tick: (confirm: boolean) => void;
  reelStop: () => void;
  win: (big: boolean) => void;
  close: (net: number) => void;
}

const fmt = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} $`;
const SYM = 104;
const STRIP = 16;

export class CasinoGames {
  private readonly wrap: HTMLElement;
  private game: CasinoGame = 'slots';
  private openedAt = 0;
  /** Gains nets de la visite (affichés et rendus à la fermeture). */
  private net = 0;
  private busy = false;
  isOpen = false;
  // Machine à sous.
  private slotBet = 1;
  private reels: SlotSymbol[] = ['sept', 'flamant', 'sept'];
  // Roulette.
  private rlAmount = 1;
  private rlBet: RouletteBet = 'rouge';
  private rlNumber = 17;
  private rlRow = 1;
  private rlAngle = 0;
  private history: number[] = [];

  constructor(root: HTMLElement, private readonly actions: CasinoActions) {
    this.wrap = document.createElement('div');
    this.wrap.className = 'casino-wrap hidden';
    root.appendChild(this.wrap);
    this.wrap.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!btn || this.busy) return;
      this.act(btn.dataset.act!, btn.dataset.id);
    });
  }

  open(game: CasinoGame): void {
    this.game = game;
    this.isOpen = true;
    this.busy = false;
    this.net = 0;
    this.openedAt = performance.now();
    if (game === 'slots') this.renderSlots();
    else this.renderRoulette();
    this.wrap.classList.remove('hidden');
  }

  close(): void {
    if (!this.isOpen || this.busy) return;
    this.isOpen = false;
    this.wrap.classList.add('hidden');
    this.actions.close(this.net);
  }

  update(input: Input): void {
    if (!this.isOpen) return;
    const go = input.pressed('menuConfirm') || input.pressed('interact');
    if (this.busy) return;
    if ((input.pressed('menuBack') || input.pressed('pause')) && performance.now() - this.openedAt > 250) {
      this.close();
      return;
    }
    if (this.game === 'slots') {
      if (input.pressed('menuLeft')) this.act('less');
      if (input.pressed('menuRight')) this.act('more');
      if (go) this.act('spin');
    } else {
      if (input.pressed('menuUp')) this.moveRow(-1);
      if (input.pressed('menuDown')) this.moveRow(1);
      if (input.pressed('menuLeft')) this.act(this.rlRow === 0 ? 'less' : 'num-');
      if (input.pressed('menuRight')) this.act(this.rlRow === 0 ? 'more' : 'num+');
      if (go) this.act('spin');
    }
  }

  private act(a: string, id?: string): void {
    const t = this.actions.tick;
    switch (a) {
      case 'quit': this.close(); return;
      case 'less':
      case 'more': {
        const d = a === 'less' ? -1 : 1;
        if (this.game === 'slots') this.slotBet = clamp(this.slotBet + d, 0, SLOT_BETS.length - 1);
        else this.rlAmount = clamp(this.rlAmount + d, 0, ROULETTE_BETS_AMOUNTS.length - 1);
        t(false);
        this.refresh();
        return;
      }
      case 'num-':
      case 'num+':
        if (this.rlBet !== 'numero') return;
        this.rlNumber = (this.rlNumber + (a === 'num-' ? 36 : 1)) % 37;
        t(false);
        this.refresh();
        return;
      case 'bet':
        this.rlBet = id as RouletteBet;
        this.rlRow = ROULETTE_BETS.findIndex((b) => b.id === this.rlBet) + 1;
        t(false);
        this.refresh();
        return;
      case 'spin':
        if (this.game === 'slots') this.spinSlots();
        else this.spinRoulette();
    }
  }

  private moveRow(d: number): void {
    this.rlRow = clamp(this.rlRow + d, 0, ROULETTE_BETS.length);
    if (this.rlRow > 0) this.rlBet = ROULETTE_BETS[this.rlRow - 1].id;
    this.actions.tick(false);
    this.refresh();
  }

  private $(sel: string): HTMLElement {
    return this.wrap.querySelector(sel) as HTMLElement;
  }

  private say(text: string, kind: 'win' | 'big' | 'lose' | 'bad' | '' = ''): void {
    const m = this.$('.cg-msg');
    m.className = `cg-msg ${kind}`;
    m.innerHTML = text;
  }

  /** Argent et bilan de la visite, boutons de mise. */
  private refresh(): void {
    const w = this.$('.cg-wallet');
    const sign = this.net > 0 ? 'plus' : this.net < 0 ? 'minus' : '';
    w.innerHTML = `Ton argent<b>${fmt(this.actions.money())}</b><span class="${sign}">Cette partie : ${this.net >= 0 ? '+' : '−'}${fmt(Math.abs(this.net))}</span>`;
    if (this.game === 'slots') {
      this.$('.cg-bet').innerHTML = `Mise<br><b>${fmt(SLOT_BETS[this.slotBet])}</b>`;
    } else {
      this.$('.rl-amount').classList.toggle('sel', this.rlRow === 0);
      this.$('.rl-amount .cg-bet').innerHTML = `Mise <b>${fmt(ROULETTE_BETS_AMOUNTS[this.rlAmount])}</b>`;
      this.wrap.querySelectorAll<HTMLElement>('.rl-bet').forEach((el) => {
        el.classList.toggle('chosen', el.dataset.id === this.rlBet);
        el.classList.toggle('sel', this.rlRow > 0 && el.dataset.id === this.rlBet);
      });
      const n = this.rlNumber;
      this.$('.rl-num b').textContent = String(n);
      this.$('.rl-num b').style.color = n === 0 ? '#1f9a5a' : isRed(n) ? '#d0312d' : '#1c1630';
      this.$('.rl-num').classList.toggle('sel', this.rlBet === 'numero' && this.rlRow > 0);
    }
  }

  private help(extra: string): string {
    return `<div class="cg-help">${extra} · ${hint(key('E', 'Entrée'), pad('cross'))} jouer · ${hint(key('Échap'), pad('circle'))} quitter</div>`;
  }

  private header(title: string): string {
    return `<div class="cg-head"><span class="cg-title">${title}</span><div class="cg-wallet"></div></div>`;
  }

  /* ------------------------------------------------------------------ */
  /* Machine à sous                                                      */
  /* ------------------------------------------------------------------ */

  private renderSlots(): void {
    const reels = this.reels.map((s) => `<div class="sl-window"><div class="sl-strip"><div class="sl-sym">${symbolSvg(s)}</div></div></div>`).join('');
    const table = SLOT_SYMBOLS.slice().reverse().map((s) => `<div>${symbolSvg(s.id).repeat(3)}<b>×${s.three}</b></div>`).join('')
      + `<div>${symbolSvg('cerise').repeat(2)}<b>×${SLOT_TWO_CHERRIES}</b></div>`;
    this.wrap.innerHTML = `<div class="cg slots">
      ${this.header('Flamant d\'or')}
      <div class="sl-cabinet">${reels}<div class="sl-lever"></div></div>
      <div class="cg-msg"></div>
      <div class="sl-controls">
        <button data-act="less">◀</button><div class="cg-bet"></div><button data-act="more">▶</button>
        <button class="cg-go" data-act="spin">Tirer !</button>
        <button data-act="quit">Partir</button>
      </div>
      <div class="sl-pay">${table}</div>
      ${this.help(`${hint(key('←', '→'), pad('dpadLR'))} mise`)}
    </div>`;
    this.say('Trois flamants : <b>×250</b> la mise !');
    this.refresh();
  }

  private spinSlots(): void {
    const stake = SLOT_BETS[this.slotBet];
    if (!this.actions.bet(stake)) {
      this.say(this.actions.money() < SLOT_BETS[0] ? 'Plus un sou… Reviens avec de l\'argent !' : 'Pas assez d\'argent pour cette mise.', 'bad');
      this.actions.tick(false);
      return;
    }
    this.busy = true;
    this.net -= stake;
    this.actions.tick(true);
    this.say('');
    this.refresh();
    const lever = this.$('.sl-lever');
    lever.classList.add('pull');
    setTimeout(() => lever.classList.remove('pull'), 300);
    const result = [drawSymbol(), drawSymbol(), drawSymbol()];
    const windows = this.wrap.querySelectorAll<HTMLElement>('.sl-window');
    windows.forEach((w, i) => {
      w.classList.remove('hit');
      const strip = w.querySelector('.sl-strip') as HTMLElement;
      const seq: SlotSymbol[] = [this.reels[i]];
      for (let k = 1; k < STRIP - 1; k++) seq.push(drawSymbol());
      seq.push(result[i]);
      strip.innerHTML = seq.map((s) => `<div class="sl-sym">${symbolSvg(s)}</div>`).join('');
      strip.style.transition = 'none';
      strip.style.transform = 'translateY(0)';
      void strip.offsetHeight;
      const d = 900 + i * 450;
      strip.style.transition = `transform ${d}ms cubic-bezier(.2, .75, .25, 1.06)`;
      strip.style.transform = `translateY(${-(STRIP - 1) * SYM}px)`;
      setTimeout(() => this.actions.reelStop(), d - 60);
    });
    setTimeout(() => {
      this.reels = result;
      // On remet chaque rouleau sur son symbole (bande courte : plus léger).
      windows.forEach((w, i) => {
        const strip = w.querySelector('.sl-strip') as HTMLElement;
        strip.style.transition = 'none';
        strip.style.transform = 'translateY(0)';
        strip.innerHTML = `<div class="sl-sym">${symbolSvg(result[i])}</div>`;
      });
      const mult = slotPayout(result);
      if (mult > 0) {
        const gain = stake * mult;
        this.actions.pay(gain);
        this.net += gain;
        const three = result[0] === result[1] && result[1] === result[2];
        windows.forEach((w, i) => { if (three || result[i] === 'cerise') w.classList.add('hit'); });
        const big = mult >= 25;
        this.say(big ? `JACKPOT ! +${fmt(gain)}` : `Gagné ! +${fmt(gain)} (×${mult})`, big ? 'big' : 'win');
        this.actions.win(big);
      } else {
        this.say(['Perdu… La prochaine sera la bonne ?', 'Rien cette fois.', 'Presque !'][Math.floor(Math.random() * 3)], 'lose');
      }
      this.busy = false;
      this.refresh();
    }, 900 + 2 * 450 + 80);
  }

  /* ------------------------------------------------------------------ */
  /* Roulette                                                            */
  /* ------------------------------------------------------------------ */

  private renderRoulette(): void {
    const n = WHEEL_ORDER.length;
    const step = 360 / n;
    const segs = WHEEL_ORDER.map((num, i) => {
      const a0 = ((i - 0.5) * step - 90) * Math.PI / 180;
      const a1 = ((i + 0.5) * step - 90) * Math.PI / 180;
      const p = (a: number, r: number) => `${(135 + Math.cos(a) * r).toFixed(2)} ${(135 + Math.sin(a) * r).toFixed(2)}`;
      const fill = num === 0 ? '#1f9a5a' : isRed(num) ? '#d0312d' : '#1c1630';
      const am = (i * step - 90) * Math.PI / 180;
      const tx = 135 + Math.cos(am) * 112;
      const ty = 135 + Math.sin(am) * 112;
      return `<path d="M${p(a0, 130)} A130 130 0 0 1 ${p(a1, 130)} L${p(a1, 92)} A92 92 0 0 0 ${p(a0, 92)}Z" fill="${fill}" stroke="#e8b931" stroke-width="1"/>
        <text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${(i * step).toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)})">${num}</text>`;
    }).join('');
    const wheel = `<svg class="rl-wheel" viewBox="0 0 270 270" style="transform: rotate(${this.rlAngle}deg)">
      <circle cx="135" cy="135" r="134" fill="#5b3a29" stroke="#1c1630" stroke-width="2"/>${segs}
      <circle cx="135" cy="135" r="92" fill="#8a5a3c" stroke="#e8b931" stroke-width="3"/>
      <circle cx="135" cy="135" r="60" fill="#5b3a29"/></svg>`;
    const dot = (id: RouletteBet) => id === 'rouge' ? '<span class="dot" style="background:#d0312d"></span>'
      : id === 'noir' ? '<span class="dot" style="background:#1c1630"></span>' : '';
    const bets = ROULETTE_BETS.map((b) => b.id === 'numero'
      ? `<div class="rl-row"><button class="rl-bet" data-act="bet" data-id="numero"><span>Plein (un numéro)</span><small>×${b.pays}</small></button>
         <div class="rl-num"><button data-act="num-">◀</button><b></b><button data-act="num+">▶</button></div></div>`
      : `<button class="rl-bet" data-act="bet" data-id="${b.id}"><span>${dot(b.id)}${b.label}</span><small>×${b.pays}</small></button>`).join('');
    this.wrap.innerHTML = `<div class="cg roulette">
      ${this.header('Roulette')}
      <div class="rl-body">
        <div class="rl-wheel-box"><div class="rl-mark"></div>${wheel}<div class="rl-result">${this.history[0] ?? '?'}</div></div>
        <div class="rl-bets">
          <div class="rl-row rl-amount"><button data-act="less">◀</button><div class="cg-bet"></div><button data-act="more">▶</button></div>
          ${bets}
          <button class="cg-go" data-act="spin">Lancer la bille</button>
          <button data-act="quit">Partir</button>
        </div>
      </div>
      <div class="rl-history"></div>
      <div class="cg-msg"></div>
      ${this.help(`${hint(key('↑', '↓'), pad('dpad'))} pari · ${hint(key('←', '→'), pad('dpadLR'))} mise / numéro`)}
    </div>`;
    this.say('Faites vos jeux !');
    this.paintResult(this.history[0]);
    this.paintHistory();
    this.refresh();
  }

  private spinRoulette(): void {
    const stake = ROULETTE_BETS_AMOUNTS[this.rlAmount];
    if (!this.actions.bet(stake)) {
      this.say('Pas assez d\'argent pour cette mise.', 'bad');
      this.actions.tick(false);
      return;
    }
    this.busy = true;
    this.net -= stake;
    this.actions.tick(true);
    this.say('Les jeux sont faits, rien ne va plus…');
    this.refresh();
    const n = Math.floor(Math.random() * 37);
    const idx = WHEEL_ORDER.indexOf(n);
    const step = 360 / WHEEL_ORDER.length;
    // Le numéro tiré s'arrête sous le repère (en haut) : quelques tours, puis l'angle exact.
    const target = -idx * step;
    const base = this.rlAngle - (((this.rlAngle % 360) + 360) % 360);
    this.rlAngle = base + 360 * 5 + ((target % 360) + 360) % 360;
    const wheel = this.$('.rl-wheel');
    wheel.style.transform = `rotate(${this.rlAngle}deg)`;
    this.paintResult(undefined);
    let clicks = 0;
    const clicker = setInterval(() => {
      if (++clicks > 14) clearInterval(clicker);
      else if (clicks % 2 === 0) this.actions.reelStop();
    }, 260);
    setTimeout(() => {
      clearInterval(clicker);
      this.history.unshift(n);
      this.history.length = Math.min(this.history.length, 10);
      this.paintResult(n);
      this.paintHistory();
      const bet = ROULETTE_BETS.find((b) => b.id === this.rlBet)!;
      const name = n === 0 ? 'Zéro' : `${n} ${isRed(n) ? 'rouge' : 'noir'}`;
      if (rouletteWins(this.rlBet, n, this.rlNumber)) {
        const gain = stake * bet.pays;
        this.actions.pay(gain);
        this.net += gain;
        const big = bet.id === 'numero';
        this.say(`${name} ! Gagné : +${fmt(gain)}`, big ? 'big' : 'win');
        this.actions.win(big);
      } else {
        this.say(`${name}. Perdu…`, 'lose');
      }
      this.busy = false;
      this.refresh();
    }, 4300);
  }

  private paintResult(n: number | undefined): void {
    const r = this.$('.rl-result');
    r.textContent = n === undefined ? '…' : String(n);
    r.className = `rl-result ${n === undefined ? '' : n === 0 ? 'green' : isRed(n) ? 'red' : 'black'}`;
  }

  private paintHistory(): void {
    this.$('.rl-history').innerHTML = this.history
      .map((n) => `<span style="background:${n === 0 ? '#1f9a5a' : isRed(n) ? '#d0312d' : '#1c1630'}">${n}</span>`).join('');
  }
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}
