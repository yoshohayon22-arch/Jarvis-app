import type { Input } from '../core/Input';
import type { Settings } from '../core/Settings';
import { hint, key, pad } from './Glyphs';
import { SPEED_LABELS } from '../world/TimeOfDay';

/**
 * Menu pause façon affiche vintage, entièrement navigable :
 *  - manette : croix ou stick gauche pour choisir, ◀ ▶ pour régler, ✕ valider, ○ / Options reprendre ;
 *  - clavier : flèches ou ZQSD, Entrée valider, Échap reprendre ;
 *  - souris : survol + clic (clic sur ◀ / ▶ pour régler).
 *
 * Pour ajouter un réglage : ajouter une entrée dans `buildItems()`.
 */

interface MenuItem {
  label: string;
  /** Valeur affichée à droite (absente pour un simple bouton). */
  value?: () => string;
  /** Réglage ◀ (-1) ou ▶ (+1). */
  adjust?: (dir: -1 | 1) => void;
  /** Validation (✕ / Entrée / clic). Par défaut : comme ▶. */
  activate?: () => void;
}

export interface PauseCallbacks {
  resume: () => void;
  /** Appelé après chaque changement de réglage (le jeu applique la vue, l'aide…). */
  changed: () => void;
  /** Petite vibration de test quand on réactive les vibrations. */
  testRumble: () => void;
  /** Heure du jeu : lecture (« 18:30 ») et avance / recul d'une heure. */
  clock: () => string;
  shiftHours: (n: number) => void;
  /** Petit son de navigation. */
  tick: (confirm: boolean) => void;
  /** Nom du style de personnage actuel, et ouverture du carrousel « Apparence ». */
  styleName: () => string;
  appearance: () => void;
  /** Argent et titre de la partie (jalon 7), affichés en tête du menu. */
  career: () => string;
  /** Efface la sauvegarde et recommence (après confirmation). */
  newGame: () => void;
}

const pct = (v: number) => `${Math.round(v * 100)} %`;

export class PauseMenu {
  private el: HTMLElement;
  private list: HTMLElement;
  private padLine: HTMLElement;
  private items: MenuItem[];
  private selected = 0;
  open = false;
  /** Moment d'ouverture : évite qu'un même appui sur Échap ouvre puis referme le menu. */
  private openedAt = 0;
  /** « Nouvelle partie » demande un second appui pour confirmer. */
  private confirmNew = false;

  constructor(root: HTMLElement, private readonly settings: Settings, private readonly cb: PauseCallbacks) {
    this.items = this.buildItems();
    this.el = document.createElement('div');
    this.el.className = 'pause hidden';
    this.el.innerHTML = `
      <div class="pause-card">
        <div class="pause-title">PAUSE</div>
        <div class="pause-list"></div>
        <div class="pause-pad"></div>
        <div class="pause-hints">
          ${hint(key('↑') + key('↓') + ' choisir', pad('dpad') + ' choisir')}
          ${hint(key('←') + key('→') + ' régler', pad('dpadLR') + ' régler')}
          ${hint(key('Entrée') + ' valider', pad('cross') + ' valider')}
          ${hint(key('Échap') + ' reprendre', pad('circle') + ' reprendre')}
        </div>
      </div>`;
    root.appendChild(this.el);
    this.list = this.el.querySelector('.pause-list')!;
    this.padLine = this.el.querySelector('.pause-pad')!;
    this.render();
  }

  private buildItems(): MenuItem[] {
    const d = this.settings.data;
    const changed = () => {
      this.settings.save();
      this.cb.changed();
    };
    const vol = (v: number, dir: -1 | 1) => Math.min(1, Math.max(0, Math.round((v + dir * 0.1) * 10) / 10));
    return [
      { label: 'Reprendre', activate: () => this.cb.resume() },
      { label: 'Partie', value: () => this.cb.career(), activate: () => undefined },
      { label: 'Apparence (style)', value: () => this.cb.styleName(), activate: () => this.cb.appearance(), adjust: () => this.cb.appearance() },
      {
        label: 'Heure',
        value: () => this.cb.clock(),
        adjust: (dir) => this.cb.shiftHours(dir),
      },
      {
        label: 'Vitesse du temps',
        value: () => SPEED_LABELS[d.timeSpeed] ?? SPEED_LABELS[2],
        adjust: (dir) => {
          d.timeSpeed = (d.timeSpeed + dir + SPEED_LABELS.length) % SPEED_LABELS.length;
          changed();
        },
      },
      {
        label: 'Musique',
        value: () => pct(d.musicVolume),
        adjust: (dir) => {
          d.musicVolume = vol(d.musicVolume, dir);
          changed();
        },
      },
      {
        label: 'Bruitages et ambiance',
        value: () => pct(d.sfxVolume),
        adjust: (dir) => {
          d.sfxVolume = vol(d.sfxVolume, dir);
          changed();
        },
      },
      {
        label: 'Vue',
        value: () => (d.viewMode === 'third' ? '3e personne' : '1re personne'),
        adjust: () => {
          d.viewMode = d.viewMode === 'third' ? 'first' : 'third';
          changed();
        },
      },
      {
        label: 'Sensibilité caméra',
        value: () => pct(d.cameraSensitivity),
        adjust: (dir) => {
          d.cameraSensitivity = Math.min(2.5, Math.max(0.3, Math.round((d.cameraSensitivity + dir * 0.1) * 10) / 10));
          changed();
        },
      },
      {
        label: 'Inverser l\'axe vertical',
        value: () => (d.invertY ? 'Oui' : 'Non'),
        adjust: () => {
          d.invertY = !d.invertY;
          changed();
        },
      },
      {
        label: 'Zone morte des sticks',
        value: () => pct(d.deadzone),
        adjust: (dir) => {
          d.deadzone = Math.min(0.4, Math.max(0.02, Math.round((d.deadzone + dir * 0.01) * 100) / 100));
          changed();
        },
      },
      {
        label: 'Vibrations',
        value: () => (d.vibration ? 'Oui' : 'Non'),
        adjust: () => {
          d.vibration = !d.vibration;
          changed();
          if (d.vibration) this.cb.testRumble();
        },
      },
      {
        label: 'Mini-carte',
        value: () => (d.showMinimap ? 'Oui' : 'Non'),
        adjust: () => {
          d.showMinimap = !d.showMinimap;
          changed();
        },
      },
      {
        label: 'Aide à l\'écran',
        value: () => (d.showHelp ? 'Oui' : 'Non'),
        adjust: () => {
          d.showHelp = !d.showHelp;
          changed();
        },
      },
      {
        label: 'Nouvelle partie',
        value: () => (this.confirmNew ? '⚠ Valider encore pour tout effacer' : 'Effacer la sauvegarde'),
        activate: () => this.newGame(),
      },
    ];
  }

  private newGame(): void {
    if (!this.confirmNew) {
      this.confirmNew = true;
      this.cb.tick(false);
      this.render();
      return;
    }
    this.confirmNew = false;
    this.cb.newGame();
  }

  private render(): void {
    this.list.innerHTML = this.items
      .map((it, i) => {
        const value = it.value
          ? `<span class="pause-value"><button class="arrow" data-i="${i}" data-dir="-1">◀</button><b>${it.value()}</b><button class="arrow" data-i="${i}" data-dir="1">▶</button></span>`
          : '';
        return `<div class="pause-item${i === this.selected ? ' sel' : ''}" data-i="${i}"><span>${it.label}</span>${value}</div>`;
      })
      .join('');
    // Souris : survol = sélection, clic = valider, clic sur une flèche = régler.
    this.list.querySelectorAll<HTMLElement>('.pause-item').forEach((row) => {
      const i = Number(row.dataset.i);
      row.addEventListener('mouseenter', () => this.select(i));
      row.addEventListener('click', (e) => {
        const arrow = (e.target as HTMLElement).closest<HTMLElement>('.arrow');
        if (arrow) this.adjust(i, Number(arrow.dataset.dir) as -1 | 1);
        else this.activate(i);
      });
    });
  }

  private select(i: number): void {
    if (i === this.selected) return;
    this.selected = i;
    this.cb.tick(false);
    this.list.querySelectorAll('.pause-item').forEach((row, j) => {
      row.classList.toggle('sel', j === i);
      if (j === i) row.scrollIntoView({ block: 'nearest' });
    });
  }

  private adjust(i: number, dir: -1 | 1): void {
    const it = this.items[i];
    if (!it.adjust) return;
    it.adjust(dir);
    this.cb.tick(true);
    this.render();
  }

  private activate(i: number): void {
    const it = this.items[i];
    if (it.activate) it.activate();
    else this.adjust(i, 1);
  }

  /** Affiche l'état de la manette (aide pour brancher la DualSense). */
  setPadStatus(name: string | null): void {
    this.padLine.innerHTML = name
      ? `<span class="ok">● ${name} connectée</span>`
      : 'Aucune manette détectée : branchez la DualSense (USB ou Bluetooth), puis appuyez sur un de ses boutons.';
  }

  /** Ouvre le menu. `keepSelection` : on revient d'un sous-écran (Apparence), on garde la ligne. */
  show(keepSelection = false): void {
    this.open = true;
    this.openedAt = performance.now();
    if (!keepSelection) this.selected = 0;
    this.confirmNew = false;
    this.render();
    this.el.classList.remove('hidden');
  }

  hide(): void {
    this.open = false;
    this.el.classList.add('hidden');
  }

  /** Lecture des commandes quand le menu est ouvert. */
  update(input: Input): void {
    if (input.pressed('menuUp')) this.select((this.selected + this.items.length - 1) % this.items.length);
    if (input.pressed('menuDown')) this.select((this.selected + 1) % this.items.length);
    if (input.pressed('menuLeft')) this.adjust(this.selected, -1);
    if (input.pressed('menuRight')) this.adjust(this.selected, 1);
    if (input.pressed('menuConfirm')) this.activate(this.selected);
    else if (input.pressed('menuBack') && performance.now() - this.openedAt > 250) this.cb.resume();
  }
}
