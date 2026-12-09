import './heist.css';
import { hint, key } from './Glyphs';

/**
 * Interface des missions (jalon 5), posée par-dessus le HUD :
 *  - la radio (Tony, Harlow…) : les répliques défilent une à une dans un encadré ;
 *  - le panneau d'objectif avec le butin ;
 *  - le compte à rebours de la police ;
 *  - la roue de commandes de Tony ;
 *  - la jauge des actions à maintenir (découper une vitrine, forcer une porte).
 */

export type WheelDir = 'up' | 'right' | 'down' | 'left';

export interface WheelSlot {
  dir: WheelDir;
  icon: string;
  label: string;
  /** Secondes avant de pouvoir redonner cet ordre (0 = prêt). */
  wait: number;
}

const ARROW: Record<WheelDir, string> = { up: '↑', right: '→', down: '↓', left: '←' };
const PAD_ARROW: Record<WheelDir, string> = { up: '▲', right: '▶', down: '▼', left: '◀' };

/** `{manette|clavier}` dans une réplique → la touche du bon périphérique. */
export function keysIn(text: string): string {
  return text.replace(/\{([^|}]+)\|([^}]+)\}/g, (_m, pd: string, kb: string) =>
    hint(key(kb), `<span class="k">${pd}</span>`));
}

interface RadioLine {
  speaker: string;
  html: string;
  ms: number;
}

export class HeistHUD {
  private readonly radioEl: HTMLElement;
  private readonly radioWho: HTMLElement;
  private readonly radioText: HTMLElement;
  private readonly radioFace: HTMLElement;
  private readonly objective: HTMLElement;
  private readonly police: HTMLElement;
  private readonly wheel: HTMLElement;
  private readonly hold: HTMLElement;
  private readonly holdBar: HTMLElement;
  private readonly holdLabel: HTMLElement;
  private queue: RadioLine[] = [];
  private lineTime = 0;
  private lastObjective = '';
  private lastPolice = '';
  private lastWheel = '';
  /** Appelé quand une réplique s'affiche (bip radio). */
  onLine: (speaker: string) => void = () => undefined;

  constructor(root: HTMLElement) {
    const el = document.createElement('div');
    el.className = 'heist-ui';
    el.innerHTML = `
      <div class="radio hidden">
        <div class="radio-face"></div>
        <div class="radio-body"><div class="radio-who"></div><div class="radio-text"></div></div>
      </div>
      <div class="objective hidden"></div>
      <div class="police hidden"></div>
      <div class="wheel hidden"></div>
      <div class="hold hidden"><div class="hold-label"></div><div class="hold-track"><div class="hold-bar"></div></div></div>
    `;
    root.querySelector('#hud')!.appendChild(el);
    this.radioEl = el.querySelector('.radio')!;
    this.radioWho = el.querySelector('.radio-who')!;
    this.radioText = el.querySelector('.radio-text')!;
    this.radioFace = el.querySelector('.radio-face')!;
    this.objective = el.querySelector('.objective')!;
    this.police = el.querySelector('.police')!;
    this.wheel = el.querySelector('.wheel')!;
    this.hold = el.querySelector('.hold')!;
    this.holdBar = el.querySelector('.hold-bar')!;
    this.holdLabel = el.querySelector('.hold-label')!;
  }

  /* ------------------------------------------------------------------ */
  /* Radio                                                               */
  /* ------------------------------------------------------------------ */

  /** Ajoute des répliques à la file (elles s'affichent l'une après l'autre). */
  radio(speaker: string, lines: string[], interrupt = false): void {
    if (interrupt) {
      this.queue.length = 0;
      this.lineTime = 0;
    }
    for (const l of lines) {
      const plain = l.replace(/<[^>]+>|\{[^}]*\}/g, '');
      this.queue.push({ speaker, html: keysIn(l), ms: Math.min(9000, 2200 + plain.length * 55) });
    }
  }

  /** Coupe la radio (fin de mission, échec…). */
  clearRadio(): void {
    this.queue.length = 0;
    this.lineTime = 0;
    this.radioEl.classList.add('hidden');
  }

  /** Une réplique est-elle encore affichée ou en attente ? */
  get talking(): boolean {
    return this.queue.length > 0;
  }

  update(dt: number): void {
    if (!this.queue.length) return;
    const line = this.queue[0];
    if (this.lineTime === 0) {
      this.radioWho.textContent = line.speaker;
      this.radioText.innerHTML = line.html;
      this.radioFace.textContent = line.speaker.charAt(0);
      this.radioEl.className = `radio who-${line.speaker.toLowerCase()}`;
      this.onLine(line.speaker);
    }
    this.lineTime += dt * 1000;
    if (this.lineTime >= line.ms) {
      this.queue.shift();
      this.lineTime = 0;
      if (!this.queue.length) this.radioEl.classList.add('hidden');
    }
  }

  /* ------------------------------------------------------------------ */
  /* Objectif, police, roue, jauge                                       */
  /* ------------------------------------------------------------------ */

  /** Panneau d'objectif (ou rien si `title` est null). `loot` en dollars. */
  setObjective(title: string | null, text = '', loot = 0): void {
    const sig = `${title}|${text}|${loot}`;
    if (sig === this.lastObjective) return;
    this.lastObjective = sig;
    this.objective.classList.toggle('hidden', !title);
    if (!title) return;
    this.objective.innerHTML = `<div class="obj-title">${title}</div><div class="obj-text">${text}</div>`
      + `<div class="obj-loot">Butin <b>${dollars(loot)}</b></div>`;
  }

  /** Compte à rebours de la police (null = pas de police en route). */
  setPolice(seconds: number | null): void {
    const text = seconds === null ? '' : `🚓 Police dans <b>0:${String(Math.max(0, Math.ceil(seconds))).padStart(2, '0')}</b>`;
    if (text === this.lastPolice) return;
    this.lastPolice = text;
    this.police.classList.toggle('hidden', !text);
    this.police.classList.toggle('urgent', seconds !== null && seconds < 12);
    if (text) this.police.innerHTML = text;
  }

  /** Roue de commandes de Tony (null = fermée). */
  setWheel(slots: WheelSlot[] | null): void {
    const sig = slots ? slots.map((s) => `${s.dir}${Math.ceil(s.wait)}`).join('|') : '';
    if (sig === this.lastWheel) return;
    this.lastWheel = sig;
    this.wheel.classList.toggle('hidden', !slots);
    if (!slots) return;
    this.wheel.innerHTML = '<div class="wheel-center">📻<br>TONY</div>' + slots.map((s) => {
      const ready = s.wait <= 0;
      const glyph = hint(key(ARROW[s.dir]), `<span class="g g-dpad">${PAD_ARROW[s.dir]}</span>`);
      return `<div class="wheel-slot slot-${s.dir}${ready ? '' : ' busy'}">`
        + `<div class="slot-icon">${s.icon}</div><div class="slot-label">${s.label}</div>`
        + `<div class="slot-key">${ready ? glyph : `${Math.ceil(s.wait)} s`}</div></div>`;
    }).join('');
  }

  /** Jauge d'une action à maintenir (null = cachée). */
  setHold(progress: number | null, label = ''): void {
    this.hold.classList.toggle('hidden', progress === null);
    if (progress === null) return;
    if (this.holdLabel.textContent !== label) this.holdLabel.textContent = label;
    this.holdBar.style.width = `${Math.round(Math.min(1, progress) * 100)}%`;
  }
}

/** 42000 → « 42 000 $ ». */
export function dollars(n: number): string {
  return `${n.toLocaleString('fr-FR').replace(/ | /g, ' ')} $`;
}
