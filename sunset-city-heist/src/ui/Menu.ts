// Système de menus entièrement jouable à la manette (croix / stick, ✕ valider,
// ○ retour, ←/→ pour régler), à la souris et au clavier.

import type { UiKey } from '../core/Input';
import { PS, hint } from './Icons';

export type MenuItem =
  | { kind: 'action'; label: string; sub?: string; run: () => void }
  | { kind: 'toggle'; label: string; get: () => boolean; set: (v: boolean) => void }
  | { kind: 'slider'; label: string; min: number; max: number; step: number; get: () => number; set: (v: number) => void; fmt?: (v: number) => string }
  | { kind: 'choice'; label: string; options: { value: string; label: string }[]; get: () => string; set: (v: string) => void };

export interface MenuDef {
  title: string;
  kicker?: string;
  items: MenuItem[];
  /** Appelé sur ○ / Échap. Si absent, ○ ne fait rien. */
  back?: () => void;
  footer?: string;
  className?: string;
}

export class Menu {
  readonly el: HTMLElement;
  private focus = 0;
  onSound?: (kind: 'move' | 'select' | 'back') => void;

  constructor(private def: MenuDef) {
    this.el = document.createElement('div');
    this.el.className = 'menu ' + (def.className ?? '');
    this.render();
  }

  private render(): void {
    const d = this.def;
    const items = d.items
      .map((it, i) => {
        let value = '';
        if (it.kind === 'toggle') value = `<span class="val">${it.get() ? 'Oui' : 'Non'}</span>`;
        if (it.kind === 'slider') {
          const v = it.get();
          const pct = ((v - it.min) / (it.max - it.min)) * 100;
          value = `<span class="val slider"><span class="bar"><span style="width:${pct}%"></span></span><span class="num">${it.fmt ? it.fmt(v) : v}</span></span>`;
        }
        if (it.kind === 'choice') value = `<span class="val">‹ ${it.options.find((o) => o.value === it.get())?.label ?? ''} ›</span>`;
        const sub = it.kind === 'action' && it.sub ? `<span class="sub">${it.sub}</span>` : '';
        return `<li data-i="${i}" class="${i === this.focus ? 'focus' : ''}"><span class="lbl">${it.label}${sub}</span>${value}</li>`;
      })
      .join('');
    const backHint = d.back ? hint(PS.circle, 'Retour') : '';
    this.el.innerHTML = `
      <div class="menu-panel">
        ${d.kicker ? `<div class="kicker">${d.kicker}</div>` : ''}
        <h2>${d.title}</h2>
        <ul>${items}</ul>
        <div class="menu-footer">${d.footer ?? ''}<span class="hints">${hint(PS.cross, 'Valider')}${backHint}</span></div>
      </div>`;
    this.el.querySelectorAll('li').forEach((li) => {
      const i = Number((li as HTMLElement).dataset.i);
      li.addEventListener('mouseenter', () => {
        if (this.focus !== i) {
          this.focus = i;
          this.render();
        }
      });
      li.addEventListener('click', (e) => {
        this.focus = i;
        const it = this.def.items[i];
        // Clic sur la moitié gauche d'un réglage = diminuer, droite = augmenter.
        if (it.kind === 'slider' || it.kind === 'choice') {
          const r = (li as HTMLElement).getBoundingClientRect();
          this.adjust((e as MouseEvent).clientX < r.left + r.width * 0.7 ? -1 : 1);
        } else this.activate();
      });
    });
  }

  handle(keys: UiKey[]): void {
    for (const k of keys) {
      const n = this.def.items.length;
      if (k === 'up') { this.focus = (this.focus - 1 + n) % n; this.onSound?.('move'); }
      else if (k === 'down') { this.focus = (this.focus + 1) % n; this.onSound?.('move'); }
      else if (k === 'left') this.adjust(-1);
      else if (k === 'right') this.adjust(1);
      else if (k === 'confirm') this.activate();
      else if (k === 'back' && this.def.back) { this.onSound?.('back'); this.def.back(); return; }
      this.render();
    }
  }

  private adjust(dir: number): void {
    const it = this.def.items[this.focus];
    if (it.kind === 'slider') {
      const v = Math.round((it.get() + dir * it.step) / it.step) * it.step;
      it.set(Math.min(it.max, Math.max(it.min, +v.toFixed(3))));
    } else if (it.kind === 'choice') {
      const idx = it.options.findIndex((o) => o.value === it.get());
      it.set(it.options[(idx + dir + it.options.length) % it.options.length].value);
    } else if (it.kind === 'toggle') it.set(!it.get());
    else return;
    this.onSound?.('move');
    this.render();
  }

  private activate(): void {
    const it = this.def.items[this.focus];
    this.onSound?.('select');
    if (it.kind === 'action') it.run();
    else if (it.kind === 'toggle') { it.set(!it.get()); this.render(); }
    else this.adjust(1);
  }
}

/** Pile de menus affichés par-dessus le jeu. */
export class MenuStack {
  private stack: Menu[] = [];
  onSound?: (kind: 'move' | 'select' | 'back') => void;

  constructor(private root: HTMLElement) {}

  get depth(): number {
    return this.stack.length;
  }

  get open(): boolean {
    return this.stack.length > 0;
  }

  push(def: MenuDef): Menu {
    const m = new Menu(def);
    m.onSound = (k) => this.onSound?.(k);
    this.stack.at(-1)?.el.remove();
    this.stack.push(m);
    this.root.appendChild(m.el);
    this.root.classList.add('visible');
    return m;
  }

  pop(): void {
    this.stack.pop()?.el.remove();
    const top = this.stack.at(-1);
    if (top) this.root.appendChild(top.el);
    else this.root.classList.remove('visible');
  }

  clear(): void {
    while (this.stack.length) this.stack.pop()!.el.remove();
    this.root.classList.remove('visible');
  }

  handle(keys: UiKey[]): void {
    if (keys.length) this.stack.at(-1)?.handle(keys);
  }
}
