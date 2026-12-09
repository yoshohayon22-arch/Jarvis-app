import type { Input } from '../core/Input';
import { PAD } from '../core/Gamepad';
import type { AudioSystem } from '../core/Audio';
import { hint, key, pad } from '../ui/Glyphs';

/**
 * Les deux mini-jeux de Tony (jalon 5). Le monde continue de tourner pendant qu'on joue :
 * un garde qui passe peut surprendre Johnny (la mission ferme alors le mini-jeu).
 *
 *  - Fils de l'alarme : cinq fils emmêlés relient les bornes à des étiquettes. Il faut suivre
 *    les fils des yeux et couper la LIGNE DU COMMISSARIAT, puis la SIRÈNE. Un mauvais fil
 *    (ou la sirène en premier : le boîtier signale la coupure) déclenche l'alarme.
 *  - Molette du coffre : trois chiffres de 0 à 39. On tourne en écoutant : la jauge du
 *    stéthoscope chauffe quand on approche, et le bon chiffre fait un « clac » plus fort.
 *    On valide chaque chiffre ; une erreur remet la molette à zéro. Compter 10 à 20 secondes.
 */

export type MinigameResult = 'success' | 'fail' | 'quit';

const WIRE_LABELS = ['SIRÈNE', 'LIGNE COMMISSARIAT', 'ÉCLAIRAGE', 'CAMÉRA', 'SECOURS'];
const WIRE_COLORS = ['#ff4f5e', '#4fa3ff', '#ffd23f', '#5fd67a', '#f4efe6'];
const SAFE_NUMBERS = 40;

export class Minigames {
  private readonly el: HTMLElement;
  private kind: 'wires' | 'safe' | null = null;
  private done: ((r: MinigameResult) => void) | null = null;
  // Fils
  private perm: number[] = [];
  private cut: boolean[] = [];
  private sel = 0;
  private wiresStep = 0;
  private closing = 0;
  private closingResult: MinigameResult = 'quit';
  // Coffre
  private combo: number[] = [];
  private found: number[] = [];
  private dial = 0;
  /** Matériel acheté au tableau des plans (jalon 7) : il facilite les mini-jeux. */
  gear = { stetho: false, schema: false };

  constructor(root: HTMLElement, private readonly audio: AudioSystem) {
    this.el = document.createElement('div');
    this.el.className = 'minigame hidden';
    root.querySelector('#hud')!.appendChild(this.el);
  }

  get active(): boolean {
    return this.kind !== null;
  }

  /* ------------------------------------------------------------------ */
  /* Fils de l'alarme                                                    */
  /* ------------------------------------------------------------------ */

  openWires(done: (r: MinigameResult) => void): void {
    this.kind = 'wires';
    this.done = done;
    this.closing = 0;
    // Chaque borne (gauche) est reliée à une étiquette (droite) au hasard.
    this.perm = shuffle([0, 1, 2, 3, 4]);
    this.cut = [false, false, false, false, false];
    this.sel = 0;
    this.wiresStep = 0;
    this.el.innerHTML = `
      <div class="mg-title">Boîtier d'alarme</div>
      <div class="mg-sub">Suis chaque fil jusqu'à son étiquette. Coupe la <b>LIGNE COMMISSARIAT</b>, puis la <b>SIRÈNE</b>.${this.gear.schema ? ' 📐 Schéma : borne dorée, puis orange.' : ''}</div>
      <svg class="mg-svg" viewBox="0 0 520 260"></svg>
      <div class="mg-status"></div>
      <div class="mg-help">
        <span>${hint(key('↑') + key('↓'), pad('dpad') + ' ' + pad('lstick'))} Choisir un fil</span>
        <span>${hint(key('E') + key('Entrée'), pad('cross') + pad('square'))} Couper</span>
        <span>${hint(key('Retour arrière'), pad('circle'))} Laisser tomber</span>
      </div>`;
    this.el.classList.remove('hidden');
    this.drawWires();
  }

  private drawWires(): void {
    const svg = this.el.querySelector('svg')!;
    const y = (i: number) => 34 + i * 48;
    let out = '';
    // Bornes et étiquettes.
    for (let i = 0; i < 5; i++) {
      // Avec le schéma du boîtier, les deux bons fils sont repérés (or = d'abord, orange = ensuite).
      const order = this.gear.schema ? [1, 0].indexOf(this.perm[i]) : -1;
      const fill = order === 0 ? '#ffd23f' : order === 1 ? '#ff8c42' : '#9aa3a8';
      out += `<rect x="18" y="${y(i) - 12}" width="34" height="24" rx="5" fill="${fill}" stroke="#1c1630" stroke-width="3"/>`;
      out += `<text x="35" y="${y(i) + 6}" text-anchor="middle" font-size="15" fill="#1c1630">${i + 1}</text>`;
      out += `<rect x="352" y="${y(i) - 15}" width="152" height="30" rx="6" fill="#f6e7c8" stroke="#1c1630" stroke-width="3"/>`;
      out += `<text x="428" y="${y(i) + 5}" text-anchor="middle" font-size="13" fill="#1c1630">${WIRE_LABELS[i]}</text>`;
    }
    // Fils (courbes qui se croisent). Le fil sélectionné est épais et souligné.
    for (let i = 0; i < 5; i++) {
      const y0 = y(i);
      const y1 = y(this.perm[i]);
      const wob = (i % 2 ? 1 : -1) * 26;
      const d = `M52 ${y0} C 150 ${y0 + wob}, 190 ${y1 - wob * 2}, 230 ${(y0 + y1) / 2} S 300 ${y1 + wob}, 352 ${y1}`;
      const color = WIRE_COLORS[i];
      if (i === this.sel && !this.cut[i]) {
        out += `<path d="${d}" fill="none" stroke="#ff4f9a" stroke-width="14" stroke-linecap="round" opacity=".55"/>`;
      }
      if (this.cut[i]) {
        out += `<path d="${d}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="150 30 1000" opacity=".45"/>`;
        out += `<text x="${(52 + 352) / 2 - 50}" y="${(y0 + y1) / 2 - 8}" font-size="18">✂</text>`;
      } else {
        out += `<path d="${d}" fill="none" stroke="#1c1630" stroke-width="9" stroke-linecap="round"/>`;
        out += `<path d="${d}" fill="none" stroke="${color}" stroke-width="5.5" stroke-linecap="round"/>`;
      }
    }
    // Flèche sur la borne choisie.
    out += `<text x="6" y="${y(this.sel) + 6}" font-size="16" fill="#ff4f9a">▶</text>`;
    svg.innerHTML = out;
  }

  private updateWires(input: Input): void {
    if (input.pressed('menuUp')) this.select(-1);
    if (input.pressed('menuDown')) this.select(1);
    if (input.pressed('interact') || input.pressed('menuConfirm')) {
      const i = this.sel;
      if (this.cut[i]) return;
      this.cut[i] = true;
      this.audio.snip();
      const label = this.perm[i];
      // 1 = ligne du commissariat (d'abord), 0 = sirène (ensuite).
      const wanted = this.wiresStep === 0 ? 1 : 0;
      if (label === wanted) {
        this.wiresStep++;
        this.status(this.wiresStep === 1 ? 'Ligne coupée. Maintenant, la sirène.' : 'Alarme neutralisée !');
        if (this.wiresStep === 2) this.finish('success', 1.1);
      } else {
        this.status(`Raté : c'était « ${WIRE_LABELS[label]} » !`, true);
        this.finish('fail', 1.2);
      }
      this.drawWires();
    }
  }

  private select(step: number): void {
    for (let k = 0; k < 5; k++) {
      this.sel = (this.sel + step + 5) % 5;
      if (!this.cut[this.sel]) break;
    }
    this.audio.uiTick(false);
    this.drawWires();
  }

  /* ------------------------------------------------------------------ */
  /* Molette du coffre                                                   */
  /* ------------------------------------------------------------------ */

  openSafe(done: (r: MinigameResult) => void): void {
    this.kind = 'safe';
    this.done = done;
    this.closing = 0;
    // Trois chiffres bien séparés (sinon on les trouve tous d'un coup).
    this.combo = [];
    while (this.combo.length < 3) {
      const n = 3 + Math.floor(Math.random() * 35);
      if (this.combo.every((c) => circDist(c, n) > 6)) this.combo.push(n);
    }
    this.found = [];
    this.dial = 0;
    this.el.innerHTML = `
      <div class="mg-title">Coffre Mosler</div>
      <div class="mg-sub">Tourne doucement. Le stéthoscope chauffe près du bon chiffre, qui fait <b>« clac »</b>. Valide-le.${this.gear.stetho ? ' 🩺 Stéthoscope pro : une erreur ne remet plus à zéro.' : ''}</div>
      <svg class="mg-svg" viewBox="0 0 520 250"></svg>
      <div class="mg-slots"><div class="mg-slot"></div><div class="mg-slot"></div><div class="mg-slot"></div></div>
      <div class="mg-meter">🩺 <div class="mg-meter-track"><div class="mg-meter-bar"></div></div></div>
      <div class="mg-status"></div>
      <div class="mg-help">
        <span>${hint(key('←') + key('→') + ' ou ' + key('Souris'), pad('lstick') + ' ' + pad('dpadLR'))} Tourner</span>
        <span>${hint(key('Maj'), pad('L1'))} Lentement</span>
        <span>${hint(key('E') + key('Entrée'), pad('cross') + pad('square'))} Valider</span>
        <span>${hint(key('Retour arrière'), pad('circle'))} Laisser tomber</span>
      </div>`;
    this.el.classList.remove('hidden');
    this.drawSafe();
  }

  /** Chiffre sous l'index (en haut de la molette). */
  private get number(): number {
    return ((Math.round(this.dial) % SAFE_NUMBERS) + SAFE_NUMBERS) % SAFE_NUMBERS;
  }

  private drawSafe(): void {
    const svg = this.el.querySelector('svg')!;
    const cx = 260;
    const cy = 128;
    const r = 100;
    const rot = (-this.dial / SAFE_NUMBERS) * 360;
    let marks = '';
    for (let n = 0; n < SAFE_NUMBERS; n++) {
      const a = ((n / SAFE_NUMBERS) * 360 * Math.PI) / 180;
      const big = n % 5 === 0;
      const x0 = cx + Math.sin(a) * (r - (big ? 16 : 9));
      const y0 = cy - Math.cos(a) * (r - (big ? 16 : 9));
      const x1 = cx + Math.sin(a) * (r - 3);
      const y1 = cy - Math.cos(a) * (r - 3);
      marks += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="#1c1630" stroke-width="${big ? 3 : 1.6}"/>`;
      if (big) {
        const tx = cx + Math.sin(a) * (r - 30);
        const ty = cy - Math.cos(a) * (r - 30) + 5;
        marks += `<text x="${tx}" y="${ty}" font-size="15" text-anchor="middle" fill="#1c1630">${n}</text>`;
      }
    }
    svg.innerHTML = `
      <circle cx="${cx}" cy="${cy}" r="${r + 14}" fill="#4f5d63" stroke="#1c1630" stroke-width="4"/>
      <g transform="rotate(${rot} ${cx} ${cy})">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="#d9dde6" stroke="#1c1630" stroke-width="3"/>
        ${marks}
        <circle cx="${cx}" cy="${cy}" r="34" fill="#b8c0c4" stroke="#1c1630" stroke-width="3"/>
        <rect x="${cx - 6}" y="${cy - 30}" width="12" height="60" rx="5" fill="#8a949a" stroke="#1c1630" stroke-width="2"/>
      </g>
      <path d="M${cx - 11} 6 L${cx + 11} 6 L${cx} 24 Z" fill="#ff4f9a" stroke="#1c1630" stroke-width="2.5"/>
      <text x="56" y="128" font-size="44" fill="#ffd23f" text-anchor="middle" font-family="Bungee, sans-serif">${this.number}</text>
      <text x="56" y="152" font-size="12" fill="#f6e7c8" text-anchor="middle">CHIFFRE</text>`;
    const slots = this.el.querySelectorAll<HTMLElement>('.mg-slot');
    slots.forEach((s, i) => {
      s.textContent = i < this.found.length ? String(this.found[i]) : i === this.found.length ? '?' : '';
      s.className = `mg-slot${i < this.found.length ? ' done' : i === this.found.length ? ' now' : ''}`;
    });
    // Stéthoscope : plus on est près du chiffre cherché, plus ça chauffe.
    const target = this.combo[this.found.length];
    const range = this.gear.stetho ? 14 : 9;
    const heat = target === undefined ? 0 : Math.max(0, 1 - circDist(this.dial, target) / range);
    this.el.querySelector<HTMLElement>('.mg-meter-bar')!.style.width = `${Math.round(heat * heat * 100)}%`;
  }

  private updateSafe(dt: number, input: Input, mouseTurn: number): void {
    const stick = input.move().x;
    let turn = Math.abs(stick) > 0.15 ? stick : 0;
    if (input.held('menuLeft') || input.pad.isDown(PAD.left)) turn = -1;
    if (input.held('menuRight') || input.pad.isDown(PAD.right)) turn = 1;
    const slow = input.sprinting() || input.pad.isDown(PAD.l1);
    const before = this.dial;
    this.dial += turn * (slow ? 3.5 : 12) * dt + mouseTurn;
    // Un déclic à chaque cran franchi ; plus fort sur le chiffre cherché.
    const target = this.combo[this.found.length];
    if (Math.round(before) !== Math.round(this.dial)) {
      this.audio.dialClick(this.number === target);
      if (this.number === target) input.rumble(0, 0.6, 50);
    }
    if (input.pressed('interact') || input.pressed('menuConfirm')) {
      if (this.number === target) {
        this.found.push(target);
        this.audio.dialClick(true);
        input.rumble(0.3, 0.5, 90);
        if (this.found.length === 3) {
          this.status('Clac, clac, clac… Le coffre est ouvert !');
          this.finish('success', 0.9);
        } else {
          this.status(`${target} : bon chiffre ! Au suivant.`);
        }
      } else if (this.gear.stetho) {
        // Le stéthoscope pro garde les chiffres déjà trouvés.
        this.status('Pas ce chiffre… le stéthoscope pro garde les autres.', true);
        this.audio.uiTick(false);
      } else {
        this.found = [];
        this.status('Raté… la molette revient à zéro.', true);
        this.dial = 0;
        this.audio.uiTick(false);
      }
    }
    this.drawSafe();
  }

  /* ------------------------------------------------------------------ */
  /* Commun                                                              */
  /* ------------------------------------------------------------------ */

  /**
   * À chaque image tant qu'un mini-jeu est ouvert. `mouseTurn` = rotation de la molette
   * à la souris (en crans).
   */
  update(dt: number, input: Input, mouseTurn: number): void {
    if (!this.kind) return;
    if (this.closing > 0) {
      this.closing -= dt;
      if (this.closing <= 0) this.end(this.closingResult);
      return;
    }
    if (input.pressed('menuBack')) {
      this.end('quit');
      return;
    }
    if (this.kind === 'wires') this.updateWires(input);
    else this.updateSafe(dt, input, mouseTurn);
  }

  /** Ferme le mini-jeu tout de suite (Johnny surpris, mission échouée…). */
  abort(): void {
    if (this.kind) this.end('quit');
  }

  private finish(r: MinigameResult, delay: number): void {
    this.closing = delay;
    this.closingResult = r;
  }

  private end(r: MinigameResult): void {
    this.kind = null;
    this.el.classList.add('hidden');
    const done = this.done;
    this.done = null;
    done?.(r);
  }

  private status(text: string, bad = false): void {
    const s = this.el.querySelector<HTMLElement>('.mg-status')!;
    s.textContent = text;
    s.classList.toggle('bad', bad);
  }
}

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Distance entre deux chiffres sur la molette (qui boucle). */
function circDist(a: number, b: number): number {
  const d = Math.abs((((a - b) % SAFE_NUMBERS) + SAFE_NUMBERS) % SAFE_NUMBERS);
  return Math.min(d, SAFE_NUMBERS - d);
}
