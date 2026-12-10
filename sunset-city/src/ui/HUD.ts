import '@fontsource/bungee';
import '@fontsource/righteous';
import './hud.css';
import { hint, key, pad } from './Glyphs';
import type { Device, Input } from '../core/Input';

/**
 * Interface HTML superposée au jeu : écran de chargement, affiche-titre, logo,
 * aide des commandes (icônes clavier OU PlayStation selon le dernier périphérique),
 * messages éphémères (« toasts ») et compteur d'images par seconde.
 * Le menu pause est dans `PauseMenu.ts`.
 */

/** Lignes de l'aide : [ce que ça fait, touches clavier, boutons manette]. */
const HELP_ROWS: [string, string, string][] = [
  ['Se déplacer', key('ZQSD') + ' ' + key('WASD'), pad('lstick')],
  ['Interagir / monter en voiture', key('E'), pad('square')],
  ['Caméra', key('Souris'), pad('rstick')],
  ['Courir', key('Maj'), pad('L3') + ' <small>(clic)</small>'],
  ['Sauter', key('Espace'), pad('cross')],
  ["S'accroupir (discrétion)", key('C'), pad('circle')],
  ['Appareil photo (repérage)', key('Clic droit'), pad('L2')],
  ['Photo : marquer', key('Clic gauche'), pad('R2')],
  ['Ordres à Tony (mission)', key('Tab') + ' puis ' + key('↑→↓←'), pad('dpad')],
  ['Vue 1re / 3e pers.', key('V'), pad('triangle')],
  ['Ajuster le chapeau', key('T'), pad('R3')],
  ['Plan de la ville', key('M'), pad('touchpad')],
  ['Pause / réglages', key('Échap') + ' ' + key('P'), pad('options')],
  ["Masquer l'aide", key('H'), pad('create')],
];

/** Aide en voiture (jalon 3). */
const CAR_ROWS: [string, string, string][] = [
  ['Accélérer', key('Z') + ' ' + key('W'), pad('R2')],
  ['Freiner / reculer', key('S'), pad('L2')],
  ['Tourner', key('Q') + key('D') + ' ' + key('A') + key('D'), pad('lstick')],
  ['Frein à main (dérapage)', key('Espace'), pad('cross')],
  ['Klaxon', key('T'), pad('R3')],
  ['Caméra', key('Souris'), pad('rstick')],
  ['Vue poursuite / capot', key('V'), pad('triangle')],
  ['Descendre', key('E'), pad('square')],
  ['Plan de la ville', key('M'), pad('touchpad')],
  ['Pause / réglages', key('Échap') + ' ' + key('P'), pad('options')],
];

const rows = (list: [string, string, string][]) =>
  list.map(([label, kb, gp]) => `<div class="row"><span class="what">${label}</span><span class="how">${hint(kb, gp)}</span></div>`).join('');

export class HUD {
  readonly root: HTMLElement;
  private loading: HTMLElement;
  private title: HTMLElement;
  private help: HTMLElement;
  private fps: HTMLElement;
  private toasts: HTMLElement;
  private padBadge: HTMLElement;
  private lockHint: HTMLElement;
  private fpsVisible = false;
  private frames = 0;
  private fpsTimer = 0;
  private lastToast = '';
  private lastToastTime = 0;
  private pointerLocked = false;
  private device: Device = 'keyboard';
  private speedo!: HTMLElement;
  private speedoNum!: HTMLElement;
  private needle!: HTMLElement;
  private prompt!: HTMLElement;
  private promptHtml = '';
  private helpMode: 'foot' | 'car' = 'foot';
  private shownSpeed = -1;

  constructor(container: HTMLElement) {
    this.root = container;
    this.root.classList.add('device-keyboard');
    this.root.innerHTML = `
      <div class="loading" id="loading">
        <div class="loading-title">SUNSET CITY</div>
        <div class="loading-sub" id="loading-text">Chargement de la ville…</div>
      </div>
      <div class="title-card hidden" id="title-card">
        <div class="poster">
          <div class="poster-top">Sunset City présente</div>
          <h1>JOHNNY ACE</h1>
          <div class="poster-tag">Le braquage, c'est un art.</div>
          <button class="play" id="play">Jouer</button>
          <div class="poster-press">${hint('Cliquer ou ' + key('Entrée'), 'Appuyer sur ' + pad('cross'))}</div>
          <div class="poster-note">Jalon 20 · Le Casino Royal Flamingo · Clavier-souris ou manette PS5 · Avec le son 🎷</div>
        </div>
      </div>
      <div class="hud hidden" id="hud">
        <div class="logo">SUNSET<span>CITY</span></div>
        <div class="help" id="help">${rows(HELP_ROWS)}</div>
        <div class="speedo hidden" id="speedo">
          <div class="speedo-dial"></div><div class="speedo-red"></div>
          <div class="speedo-num">0</div><div class="speedo-unit">KM/H</div>
          <div class="speedo-needle"></div><div class="speedo-hub"></div>
        </div>
        <div class="prompt hidden" id="prompt"></div>
        <div class="stealth hidden" id="stealth">
          <div class="stealth-zone"><span class="stealth-kind">🔒 Zone privée</span> · <span class="stealth-name"></span></div>
          <div class="stealth-state"><span class="stealth-icon"></span><span class="stealth-text"></span></div>
        </div>
        <div class="alarm hidden" id="alarm"><span>ALARME</span></div>
        <div class="viewfinder hidden" id="viewfinder">
          <div class="vf-corner tl"></div><div class="vf-corner tr"></div><div class="vf-corner bl"></div><div class="vf-corner br"></div>
          <div class="vf-reticle"></div>
          <div class="vf-label"></div>
          <div class="vf-rec">● REPÉRAGE</div>
          <div class="vf-hint">${hint(key('Clic gauche') + ' Photo', pad('R2') + ' Photo')}</div>
        </div>
        <div class="flash" id="flash"></div>
        <div class="fps hidden" id="fps"></div>
        <div class="crosshint hidden" id="lockhint">Cliquer pour reprendre le contrôle de la caméra</div>
      </div>
      <div class="pad-badge hidden" id="pad-badge"></div>
      <div class="toasts" id="toasts"></div>
      <div class="fade" id="fade"></div>
    `;
    this.loading = this.root.querySelector('#loading')!;
    this.title = this.root.querySelector('#title-card')!;
    this.help = this.root.querySelector('#help')!;
    this.fps = this.root.querySelector('#fps')!;
    this.toasts = this.root.querySelector('#toasts')!;
    this.padBadge = this.root.querySelector('#pad-badge')!;
    this.lockHint = this.root.querySelector('#lockhint')!;
    this.speedo = this.root.querySelector('#speedo')!;
    this.speedoNum = this.root.querySelector('.speedo-num')!;
    this.needle = this.root.querySelector('.speedo-needle')!;
    this.prompt = this.root.querySelector('#prompt')!;
  }

  /** Aide « à pied » ou « en voiture », et compteur de vitesse. */
  setDriving(driving: boolean): void {
    const mode = driving ? 'car' : 'foot';
    if (mode === this.helpMode) return;
    this.helpMode = mode;
    this.help.innerHTML = rows(driving ? CAR_ROWS : HELP_ROWS);
    this.speedo.classList.toggle('hidden', !driving);
  }

  /** Compteur : `kmh` de 0 à 120 (l'aiguille balaie 180°). */
  setSpeed(kmh: number): void {
    const v = Math.round(Math.abs(kmh));
    if (v === this.shownSpeed) return;
    this.shownSpeed = v;
    this.speedoNum.textContent = String(v);
    const a = -90 + Math.min(1, v / 120) * 180;
    this.needle.style.transform = `rotate(${a}deg)`;
  }

  /* ------------------------------------------------------------------ */
  /* Discrétion (jalon 4)                                                */
  /* ------------------------------------------------------------------ */

  /**
   * Badge « Zone privée » : `zone` = nom (ou null hors zone) ; `state` = ce que risque Johnny.
   */
  setStealth(zone: string | null, state: 'hidden' | 'shadow' | 'exposed' | 'watched' | 'spotted' | 'public'): void {
    const el = this.root.querySelector<HTMLElement>('#stealth')!;
    el.classList.toggle('hidden', !zone);
    if (!zone) return;
    const key = `${zone}|${state}`;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.querySelector('.stealth-name')!.textContent = zone;
    // Boutique ouverte (jalon 5) : on y est un client comme un autre.
    el.querySelector('.stealth-kind')!.textContent = state === 'public' ? '🛍 Ouvert au public' : '🔒 Zone privée';
    const [icon, text] = {
      public: ['🙂', 'Tu es un client comme un autre'],
      hidden: ['🕶', 'Personne ne te voit'],
      shadow: ['🌙', "Dans l'ombre"],
      exposed: ['☀', 'À découvert'],
      watched: ['👁', 'On te regarde…'],
      spotted: ['❗', 'Repéré !'],
    }[state];
    el.querySelector('.stealth-icon')!.textContent = icon;
    el.querySelector('.stealth-text')!.textContent = text;
    el.className = `stealth state-${state}`;
  }

  setAlarm(on: boolean): void {
    this.root.querySelector('#alarm')!.classList.toggle('hidden', !on);
  }

  /** Viseur de l'appareil photo ; `label` = ce qui est visé (« Garde Vince », « Caméra »…). */
  setViewfinder(on: boolean, label = '', marked = false): void {
    const vf = this.root.querySelector<HTMLElement>('#viewfinder')!;
    vf.classList.toggle('hidden', !on);
    vf.classList.toggle('on-target', !!label);
    const l = vf.querySelector<HTMLElement>('.vf-label')!;
    const text = label ? (marked ? `${label} · déjà marqué` : label) : '';
    if (l.textContent !== text) l.textContent = text;
  }

  /** Éclair blanc de la photo. */
  flash(): void {
    const f = this.root.querySelector<HTMLElement>('#flash')!;
    f.classList.remove('go');
    void f.offsetWidth; // relance l'animation CSS
    f.classList.add('go');
  }

  /** Fondu au noir (`on`) ou retour à l'image. */
  setFade(on: boolean): void {
    this.root.querySelector('#fade')!.classList.toggle('on', on);
  }

  /** Invitation contextuelle (« □ Monter dans la voiture »), ou rien si `html` est vide. */
  setPrompt(html: string): void {
    if (html === this.promptHtml) return;
    this.promptHtml = html;
    this.prompt.classList.toggle('hidden', !html);
    if (html) this.prompt.innerHTML = html;
  }

  setLoadingText(text: string): void {
    this.root.querySelector('#loading-text')!.textContent = text;
  }

  showError(message: string): void {
    this.setLoadingText(message);
    this.loading.classList.add('error');
  }

  /** Affiche l'affiche-titre et attend : clic, Entrée/Espace ou ✕ sur la manette. */
  showTitle(input: Input): Promise<void> {
    this.loading.classList.add('hidden');
    this.title.classList.remove('hidden');
    return new Promise((resolve) => {
      let done = false;
      let last = performance.now();
      const finish = () => {
        if (done) return;
        done = true;
        this.title.classList.add('hidden');
        this.root.querySelector('#hud')!.classList.remove('hidden');
        resolve();
      };
      this.root.querySelector('#play')!.addEventListener('click', finish, { once: true });
      // La manette ne déclenche pas d'événements : on l'interroge à chaque image.
      const poll = (now: number) => {
        if (done) return;
        input.beginFrame((now - last) / 1000);
        last = now;
        if (input.pressed('menuConfirm')) finish();
        input.endFrame();
        if (!done) requestAnimationFrame(poll);
      };
      requestAnimationFrame(poll);
    });
  }

  /** Bascule les icônes clavier / PlayStation. */
  setDevice(d: Device): void {
    this.device = d;
    this.root.classList.toggle('device-gamepad', d === 'gamepad');
    this.root.classList.toggle('device-keyboard', d === 'keyboard');
    this.refreshLockHint();
  }

  /** Petit badge « Manette PS5 » en haut à droite tant qu'une manette est branchée. */
  setPadConnected(name: string | null): void {
    this.padBadge.classList.toggle('hidden', !name);
    this.padBadge.innerHTML = name ? `<span class="dot"></span>${name}` : '';
  }

  setHelpVisible(visible: boolean): void {
    this.help.classList.toggle('hidden', !visible);
  }

  setMinimapVisible(visible: boolean): void {
    this.root.classList.toggle('no-minimap', !visible);
  }

  toggleFps(): void {
    this.fpsVisible = !this.fpsVisible;
    this.fps.classList.toggle('hidden', !this.fpsVisible);
  }

  setPointerLocked(locked: boolean): void {
    this.pointerLocked = locked;
    this.refreshLockHint();
  }

  /** L'invitation « cliquer pour la caméra » n'a de sens qu'au clavier-souris. */
  private refreshLockHint(): void {
    this.lockHint.classList.toggle('hidden', this.pointerLocked || this.device === 'gamepad');
  }

  /** Message éphémère en bas de l'écran (le même message n'est pas répété en rafale). */
  toast(html: string, ms = 2600): void {
    const now = performance.now();
    if (html === this.lastToast && now - this.lastToastTime < 1500) return;
    this.lastToast = html;
    this.lastToastTime = now;
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = html;
    this.toasts.appendChild(el);
    while (this.toasts.children.length > 3) this.toasts.firstElementChild!.remove();
    setTimeout(() => el.classList.add('out'), ms);
    setTimeout(() => el.remove(), ms + 400);
  }

  update(dt: number, info: () => string): void {
    this.frames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      if (this.fpsVisible) this.fps.textContent = `${Math.round(this.frames / this.fpsTimer)} i/s · ${info()}`;
      this.frames = 0;
      this.fpsTimer = 0;
    }
  }
}
