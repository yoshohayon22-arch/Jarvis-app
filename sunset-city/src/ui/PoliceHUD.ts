import './police.css';
import { hint, key, pad } from './Glyphs';

/**
 * Affichage de la police (jalon 6) :
 *  - les cinq étoiles de recherche (en haut à droite), qui clignotent quand la police a perdu
 *    Johnny de vue, avec l'état (« Repéré », « Recherche ») et la jauge « se faire oublier » ;
 *  - la jauge d'arrestation au centre de l'écran (un agent le tient, sa voiture est coincée) ;
 *  - la bulle de mégaphone de Harlow, accrochée au-dessus de sa voiture.
 */
export class PoliceHUD {
  private readonly el: HTMLElement;
  private readonly stars: HTMLElement[] = [];
  private readonly state: HTMLElement;
  private readonly lose: HTMLElement;
  private readonly arrestEl: HTMLElement;
  private readonly arrestBar: HTMLElement;
  private readonly arrestHint: HTMLElement;
  private readonly bubble: HTMLElement;
  private lastStars = -1;
  private lastState = '';
  private lastArrest = -1;
  private lastBubble = '';

  constructor(root: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'wanted hidden';
    this.el.innerHTML = '<div class="wanted-stars">' + '<span>★</span>'.repeat(5) + '</div>'
      + '<div class="wanted-state"></div><div class="wanted-lose"><i></i></div>';
    root.appendChild(this.el);
    this.el.querySelectorAll('.wanted-stars span').forEach((s) => this.stars.push(s as HTMLElement));
    this.state = this.el.querySelector('.wanted-state')!;
    this.lose = this.el.querySelector('.wanted-lose i')!;

    this.arrestEl = document.createElement('div');
    this.arrestEl.className = 'arrest hidden';
    this.arrestEl.innerHTML = '🚔 Arrestation<div class="arrest-bar"><i></i></div><small></small>';
    root.appendChild(this.arrestEl);
    this.arrestBar = this.arrestEl.querySelector('.arrest-bar i')!;
    this.arrestHint = this.arrestEl.querySelector('small')!;

    this.bubble = document.createElement('div');
    this.bubble.className = 'megaphone hidden';
    root.appendChild(this.bubble);
  }

  /**
   * Étoiles et état. `seen` : un policier voit Johnny ; `lose` : progression (0 à 1) pour se faire
   * oublier quand il est caché.
   */
  setWanted(stars: number, seen: boolean, lose: number): void {
    if (stars !== this.lastStars) {
      this.el.classList.toggle('hidden', stars <= 0);
      this.stars.forEach((s, i) => {
        const on = i < stars;
        s.classList.toggle('new', on && i >= this.lastStars && this.lastStars >= 0);
        s.classList.toggle('on', on);
      });
      this.lastStars = stars;
    }
    if (stars <= 0) return;
    const state = seen ? 'seen' : 'search';
    if (state !== this.lastState) {
      this.lastState = state;
      this.el.classList.toggle('searching', !seen);
      this.state.classList.toggle('seen', seen);
      this.state.textContent = seen ? 'Repéré !' : 'Recherche… cache-toi';
    }
    this.lose.style.width = `${Math.round((seen ? 0 : lose) * 100)}%`;
  }

  /** Jauge d'arrestation (0 = cachée). `inCar` change le conseil affiché dessous. */
  setArrest(k: number, inCar: boolean): void {
    const v = Math.round(k * 50) / 50;
    if (v === this.lastArrest) return;
    this.lastArrest = v;
    this.arrestEl.classList.toggle('hidden', v <= 0);
    this.arrestBar.style.width = `${v * 100}%`;
    this.arrestHint.innerHTML = inCar
      ? `Accélère ou recule (${hint(key('Z', 'S'), pad('R2') + ' ' + pad('L2'))}) pour te dégager !`
      : `Cours (${hint(key('Maj'), pad('L3'))}) pour t'échapper !`;
  }

  /**
   * Bulle de mégaphone (Harlow) à la position écran `x, y` en pixels, ou cachée (`text` vide).
   * Hors de l'écran, la bulle est collée au bord.
   */
  setBubble(text: string, x = 0, y = 0, edge = false): void {
    if (text !== this.lastBubble) {
      this.lastBubble = text;
      this.bubble.classList.toggle('hidden', !text);
      if (text) this.bubble.innerHTML = `<b>📢 Harlow</b><br>${text}`;
    }
    if (!text) return;
    this.bubble.style.left = `${x}px`;
    this.bubble.style.top = `${y}px`;
    this.bubble.classList.toggle('edge', edge);
  }
}
