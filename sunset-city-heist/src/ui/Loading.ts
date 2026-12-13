// Écran de chargement d'une mission : titre, lieu, barre de progression, conseil.

import type { MissionData } from '../missions/types';
import type { TimeOfDay } from '../core/Settings';

const TIPS = [
  'Les gardes entendent les pas sur le gravier bien mieux que sur la pelouse.',
  'De nuit, la lampe torche vous rend visible de loin : allumez-la seulement quand il le faut.',
  'Le plan de la mission (pavé tactile) montre les pièces et votre position.',
  'Un coffre se force… ou s’ouvre avec le code, s’il est caché quelque part.',
  'Personne n’a jamais été arrêté pour avoir pris son temps.',
];

export class Loading {
  private el: HTMLElement;
  private bar: HTMLElement;
  private label: HTMLElement;
  private shown = 0;

  constructor(root: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'loading';
    this.el.innerHTML = `
      <div class="loading-inner">
        <div class="kicker"></div>
        <h2></h2>
        <div class="where"></div>
        <div class="bar"><span></span></div>
        <div class="label"></div>
        <p class="tip"></p>
      </div>`;
    root.appendChild(this.el);
    this.bar = this.el.querySelector('.bar span')!;
    this.label = this.el.querySelector('.label')!;
  }

  show(m: MissionData, time: TimeOfDay): void {
    this.el.querySelector('.kicker')!.textContent = `Mission ${m.order} · ${time === 'day' ? 'de jour' : 'de nuit'}`;
    this.el.querySelector('h2')!.textContent = m.title;
    this.el.querySelector('.where')!.textContent = m.location;
    this.el.querySelector('.tip')!.textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
    this.el.classList.remove('error');
    this.shown = 0;
    this.progress(0, 'Préparation');
    this.el.classList.add('visible');
  }

  progress(r: number, label: string): void {
    // La barre ne recule jamais (les éléments sont découverts en cours de route).
    this.shown = Math.max(this.shown, Math.min(1, r));
    this.bar.style.width = `${(this.shown * 100).toFixed(1)}%`;
    this.label.textContent = label;
  }

  error(msg: string): void {
    this.el.classList.add('error');
    this.label.textContent = `Erreur : ${msg}`;
  }

  hide(): void {
    this.el.classList.remove('visible');
  }
}
