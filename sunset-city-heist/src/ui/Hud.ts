// HUD minimal pour l'immersion : petit réticule, indicateur de détection discret,
// munitions (seulement en rechargeant), bords rouges quand on est blessé,
// objectif affiché brièvement au début, sous-titres, et le plan (pavé tactile).

import { settings } from '../core/Settings';
import { PS, hint } from './Icons';

export interface MapRoom {
  id: string;
  label: string;
  min: [number, number]; // x, z
  max: [number, number];
}

export class Hud {
  readonly el: HTMLElement;
  private reticle: HTMLElement;
  private subtitle: HTMLElement;
  private objective: HTMLElement;
  private debug: HTMLElement;
  private mapEl: HTMLElement;
  private toastEl: HTMLElement;
  private damage: HTMLElement;
  private subTimer = 0;
  private toastTimer = 0;

  constructor(root: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="damage"></div>
      <div class="reticle"></div>
      <div class="detect" title="Détection"></div>
      <div class="objective"><div class="kicker">Objectif</div><div class="text"></div></div>
      <div class="subtitle"></div>
      <div class="toast"></div>
      <div class="map"></div>
      <pre class="debug"></pre>`;
    root.appendChild(this.el);
    this.reticle = this.el.querySelector('.reticle')!;
    this.subtitle = this.el.querySelector('.subtitle')!;
    this.objective = this.el.querySelector('.objective')!;
    this.debug = this.el.querySelector('.debug')!;
    this.mapEl = this.el.querySelector('.map')!;
    this.toastEl = this.el.querySelector('.toast')!;
    this.damage = this.el.querySelector('.damage')!;
  }

  show(v: boolean): void {
    this.el.classList.toggle('visible', v);
  }

  /** Objectif affiché quelques secondes puis effacé. */
  flashObjective(text: string, ms = 6500): void {
    this.objective.querySelector('.text')!.textContent = text;
    this.objective.classList.add('visible');
    setTimeout(() => this.objective.classList.remove('visible'), ms);
  }

  subtitleLine(speaker: string, text: string, seconds: number): void {
    if (!settings.value.subtitles) return;
    this.subtitle.innerHTML = `<b>${speaker}</b> ${text}`;
    this.subtitle.classList.add('visible');
    clearTimeout(this.subTimer);
    this.subTimer = window.setTimeout(() => this.subtitle.classList.remove('visible'), seconds * 1000);
  }

  toast(html: string, ms = 3500): void {
    this.toastEl.innerHTML = html;
    this.toastEl.classList.add('visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('visible'), ms);
  }

  /** Teinte rouge des bords (0 = intact, 1 = très blessé). */
  setDamage(v: number): void {
    this.damage.style.opacity = String(Math.min(1, v));
  }

  setReticle(spread: number): void {
    this.reticle.style.transform = `translate(-50%,-50%) scale(${1 + spread})`;
  }

  setDebug(text: string | null): void {
    this.debug.style.display = text ? 'block' : 'none';
    if (text) this.debug.textContent = text;
  }

  /** Plan de la mission (pavé tactile) : pièces, position du joueur, objectif. */
  showMap(open: boolean, rooms: MapRoom[], objective: string, player?: { x: number; z: number; yaw: number }, title = ''): void {
    this.mapEl.classList.toggle('visible', open);
    if (!open) return;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const r of rooms) {
      minX = Math.min(minX, r.min[0]); minZ = Math.min(minZ, r.min[1]);
      maxX = Math.max(maxX, r.max[0]); maxZ = Math.max(maxZ, r.max[1]);
    }
    const pad = 3;
    const vb = `${minX - pad} ${minZ - pad} ${maxX - minX + pad * 2} ${maxZ - minZ + pad * 2}`;
    const rects = rooms
      .map((r) => {
        const w = r.max[0] - r.min[0], h = r.max[1] - r.min[1];
        const cx = r.min[0] + w / 2, cz = r.min[1] + h / 2;
        return `<rect x="${r.min[0]}" y="${r.min[1]}" width="${w}" height="${h}" class="${r.id === 'outside' ? 'out' : ''}"/>
          <text x="${cx}" y="${cz}" text-anchor="middle" dominant-baseline="middle">${r.label}</text>`;
      })
      .join('');
    const me = player
      ? `<g transform="translate(${player.x} ${player.z}) rotate(${(-player.yaw * 180) / Math.PI})"><path d="M0 -1.6 L1 1 L0 0.4 L-1 1 Z" class="me"/></g>`
      : '';
    this.mapEl.innerHTML = `
      <div class="map-paper">
        <div class="kicker">${title}</div>
        <div class="objective-line">${objective}</div>
        <svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet">${rects}${me}</svg>
        <div class="menu-footer"><span class="hints">${hint(PS.touchpad, 'Fermer le plan')}</span></div>
      </div>`;
  }
}
