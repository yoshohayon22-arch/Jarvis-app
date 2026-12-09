/**
 * Son de Sunset City, entièrement synthétisé par la Web Audio API du navigateur :
 * aucun fichier audio à télécharger, donc aucune question de droits d'auteur.
 *
 *  - Musique : un petit combo jazz qui improvise en direct sur une grille d'accords
 *    (contrebasse « walking », batterie aux balais / cymbale ride, piano électrique, vibraphone).
 *    Le jour : un swing enlevé en fa majeur. La nuit : un blues lent en ré mineur, plus feutré.
 *  - Ambiance : rumeur de la ville, oiseaux le jour, grillons la nuit, klaxon lointain.
 *  - Bruitages : talons de Johnny sur le trottoir, réception de saut, clics du menu.
 *  - Voitures (jalon 3) : moteur avec passages de vitesses, crissement des pneus, chocs de tôle,
 *    klaxon de Johnny, klaxons du trafic (plus faibles avec la distance), portière.
 *  - Discrétion (jalon 4) : sonnerie d'alarme, déclic de l'appareil photo, « hein ? » d'un garde
 *    intrigué, coup de sifflet quand il repère Johnny.
 *
 * Les navigateurs interdisent de jouer du son avant une action du joueur (clic ou touche) :
 * le moteur audio ne démarre qu'à ce moment-là (`unlock`).
 */

type Quality = 'maj7' | '7' | 'm7' | 'm7b5' | 'm6' | '6';

interface Chord {
  root: number;
  quality: Quality;
}

interface Tune {
  name: string;
  bpm: number;
  /** Proportion de la 1re croche dans un temps (0,5 = droit, 0,66 = swing ternaire). */
  swing: number;
  /** Une ou deux harmonies par mesure. */
  bars: string[][];
  /** Gamme utilisée par le vibraphone (classes de hauteur). */
  scale: number[];
  ballad: boolean;
}

const NOTE: Record<string, number> = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const QUALITY: Record<Quality, number[]> = {
  maj7: [0, 4, 7, 11], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], m7b5: [0, 3, 6, 10], m6: [0, 3, 7, 9], '6': [0, 4, 7, 9],
};

function parseChord(sym: string): Chord {
  const m = /^([A-G][b]?)(.*)$/.exec(sym)!;
  const rest = m[2];
  const quality: Quality = rest === '^7' ? 'maj7' : rest === 'm7b5' ? 'm7b5' : rest === 'm7' ? 'm7' : rest === 'm6' ? 'm6' : rest === '6' ? '6' : '7';
  return { root: NOTE[m[1]], quality };
}

const DAY_TUNE: Tune = {
  name: 'Sunset Strut',
  bpm: 136,
  swing: 0.64,
  bars: [
    ['F^7'], ['D7'], ['Gm7'], ['C7'], ['Am7', 'D7'], ['Gm7', 'C7'], ['F^7'], ['Cm7', 'F7'],
    ['Bb^7'], ['Bbm6', 'Eb7'], ['Am7'], ['D7'], ['Gm7'], ['C7'], ['F^7', 'D7'], ['Gm7', 'C7'],
  ],
  scale: [0, 2, 4, 5, 7, 9, 11].map((p) => (p + 5) % 12),
  ballad: false,
};

const NIGHT_TUNE: Tune = {
  name: 'Neon Blues',
  bpm: 84,
  swing: 0.66,
  bars: [
    ['Dm7'], ['Gm7'], ['Dm7'], ['Dm7'], ['Gm7'], ['Gm7'], ['Dm7'], ['Dm7'],
    ['Bb7'], ['A7'], ['Dm7', 'Bb7'], ['Em7b5', 'A7'],
  ],
  scale: [0, 2, 3, 5, 7, 9, 10].map((p) => (p + 2) % 12),
  ballad: true,
};

const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const THREE_clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private musicFilter!: BiquadFilterNode;
  private sfxBus!: GainNode;
  private ambBus!: GainNode;
  private reverbSend!: GainNode;
  private vibesBus!: GainNode;
  private noise!: AudioBuffer;
  private humGain!: GainNode;

  private musicVolume = 0.7;
  private sfxVolume = 0.8;
  private night = 0;
  private muffled = false;

  // Séquenceur.
  private tune: Tune = DAY_TUNE;
  private nextBeat = 0;
  private bar = 0;
  private beat = 0;
  private bassNote = 41;
  private melodyNote = 72;
  private phrase = false;
  // Ambiance.
  private nextBird = 0;
  private nextCricket = 0;
  private nextHorn = 0;
  private humTarget = 0.1;
  private seed = 31337;
  // Voiture de Johnny (sons continus, créés à la première utilisation).
  private engine: { oscA: OscillatorNode; oscB: OscillatorNode; filter: BiquadFilterNode; gain: GainNode } | null = null;
  private skid: { filter: BiquadFilterNode; gain: GainNode } | null = null;
  private hornVoice: { gain: GainNode } | null = null;
  private alarmVoice: { gain: GainNode } | null = null;
  private sirenVoice: { gain: GainNode; lp?: BiquadFilterNode } | null = null;

  /** Vrai une fois le son démarré. */
  get running(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /**
   * Démarre le son si le navigateur l'autorise (le joueur a déjà cliqué ou tapé une touche).
   * Renvoie faux sinon : il faudra rappeler cette méthode après la prochaine action.
   */
  unlock(): boolean {
    const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (activation && !activation.hasBeenActive) return false;
    try {
      if (!this.ctx) this.build();
      if (this.ctx!.state === 'suspended') void this.ctx!.resume();
      return true;
    } catch (err) {
      console.warn('Son indisponible :', err);
      return false;
    }
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVolume = music;
    this.sfxVolume = sfx;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(music * 0.9, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(sfx, t, 0.05);
    this.ambBus.gain.setTargetAtTime(sfx * 0.9, t, 0.05);
  }

  /** Musique étouffée (menu pause, plan de la ville). */
  setMuffled(muffled: boolean): void {
    if (this.muffled === muffled || !this.ctx) {
      this.muffled = muffled;
      return;
    }
    this.muffled = muffled;
    const t = this.ctx.currentTime;
    this.musicFilter.frequency.setTargetAtTime(muffled ? 750 : 18000, t, 0.12);
    this.ambBus.gain.setTargetAtTime(muffled ? this.sfxVolume * 0.3 : this.sfxVolume * 0.9, t, 0.12);
  }

  /** À appeler à chaque image : programme les notes à venir et l'ambiance. */
  update(night: number): void {
    this.night = night;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    // Si l'onglet a été mis en veille, on repart proprement au lieu de rattraper le retard.
    if (this.nextBeat < now - 0.5) this.nextBeat = now + 0.1;
    while (this.nextBeat < now + 0.25) {
      this.scheduleBeat(this.nextBeat);
      this.nextBeat += 60 / this.tune.bpm;
    }
    this.ambience(now);
  }

  /* ------------------------------------------------------------------ */
  /* Bruitages                                                          */
  /* ------------------------------------------------------------------ */

  /** Talon de chaussure de ville : un « clac » sec, un peu différent à chaque pas. */
  footstep(onRoad: boolean, running: boolean): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const v = (running ? 0.2 : 0.14) * (0.8 + this.rnd() * 0.4);
    const src = this.noiseSource(t, 0.12);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (onRoad ? 1500 : 2300) * (0.9 + this.rnd() * 0.2);
    bp.Q.value = 1.6;
    const g = this.env(t, v, 0.002, 0.055);
    src.connect(bp).connect(g).connect(this.sfxBus);
    // Petit coup sourd du talon.
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.05);
    const g2 = this.env(t, v * 0.8, 0.002, 0.06);
    o.connect(g2).connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.1);
  }

  /** Réception après un saut, plus forte si la chute est haute. */
  land(impact: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const v = Math.min(0.5, 0.12 + impact * 0.03);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    o.connect(this.env(t, v, 0.003, 0.2)).connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.25);
    const n = this.noiseSource(t, 0.2);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    n.connect(lp).connect(this.env(t, v * 0.6, 0.002, 0.12)).connect(this.sfxBus);
  }

  /* ------------------------------------------------------------------ */
  /* Voitures                                                            */
  /* ------------------------------------------------------------------ */

  /**
   * Moteur de la voiture de Johnny. `speed` en m/s (signée), `throttle` de 0 à 1.
   * Le régime monte dans chaque rapport puis retombe au passage de la vitesse suivante :
   * c'est ce « vroum… vroum » qui donne la sensation d'une boîte de vitesses.
   */
  setEngine(on: boolean, speed: number, throttle: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.engine) {
      if (!on) return;
      const oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      const oscB = ctx.createOscillator();
      oscB.type = 'square';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 2.5;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const mixB = ctx.createGain();
      mixB.gain.value = 0.35;
      oscA.connect(filter);
      oscB.connect(mixB).connect(filter);
      filter.connect(gain).connect(this.sfxBus);
      oscA.start();
      oscB.start();
      this.engine = { oscA, oscB, filter, gain };
    }
    const t = ctx.currentTime;
    const v = Math.abs(speed);
    const gears = [0, 7, 13.5, 20, 26.5, 40];
    let g = 0;
    while (g < gears.length - 2 && v > gears[g + 1]) g++;
    const inGear = THREE_clamp((v - gears[g]) / (gears[g + 1] - gears[g]), 0, 1);
    const rpm = 0.22 + inGear * 0.7 + throttle * 0.08;
    const f = 34 + rpm * 92;
    const e = this.engine;
    e.oscA.frequency.setTargetAtTime(f, t, 0.06);
    e.oscB.frequency.setTargetAtTime(f * 0.5, t, 0.06);
    e.filter.frequency.setTargetAtTime(260 + rpm * 700 + throttle * 900, t, 0.08);
    e.gain.gain.setTargetAtTime(on ? 0.05 + throttle * 0.05 + rpm * 0.02 : 0, t, on ? 0.1 : 0.25);
  }

  /** Crissement des pneus : `amount` de 0 (rien) à 1 (gros dérapage). */
  setSkid(amount: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.skid) {
      if (amount <= 0) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2200;
      filter.Q.value = 6;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.sfxBus);
      src.start();
      this.skid = { filter, gain };
    }
    const t = ctx.currentTime;
    const a = THREE_clamp(amount, 0, 1);
    this.skid.gain.gain.setTargetAtTime(a * 0.09, t, 0.05);
    this.skid.filter.frequency.setTargetAtTime(1900 + a * 900 + this.rnd() * 150, t, 0.05);
  }

  /** Choc de tôle : coup sourd + bruit de carrosserie + petits tintements métalliques. */
  crash(strength: number, distance = 0): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const v = Math.min(0.55, 0.08 + strength * 0.03) / (1 + distance * 0.08);
    if (v < 0.01) return;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
    o.connect(this.env(t, v, 0.003, 0.28)).connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.35);
    const n = this.noiseSource(t, 0.35);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900 + this.rnd() * 500;
    bp.Q.value = 0.8;
    n.connect(bp).connect(this.env(t, v * 0.9, 0.002, 0.22)).connect(this.sfxBus);
    for (let i = 0; i < 3; i++) {
      const s = t + 0.01 + this.rnd() * 0.08;
      const p = ctx.createOscillator();
      p.type = 'triangle';
      p.frequency.value = 1400 + this.rnd() * 2200;
      p.connect(this.env(s, v * 0.18, 0.001, 0.12 + this.rnd() * 0.15)).connect(this.sfxBus);
      p.start(s);
      p.stop(s + 0.35);
    }
  }

  /** Klaxon de Johnny : sonne tant que le bouton est tenu (deux notes, façon années 60). */
  setHorn(on: boolean): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.hornVoice) {
      if (!on) return;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1600;
      lp.connect(gain).connect(this.sfxBus);
      for (const f of [311, 392]) {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = f;
        o.connect(lp);
        o.start();
      }
      this.hornVoice = { gain };
    }
    this.hornVoice.gain.gain.setTargetAtTime(on ? 0.07 : 0, ctx.currentTime, on ? 0.015 : 0.03);
  }

  /** Coup de klaxon d'une voiture du trafic, à `distance` mètres (gauche/droite : `pan`). */
  honk(distance: number, pan: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const vol = 0.09 / (1 + distance * 0.06);
    if (vol < 0.006) return;
    const t = ctx.currentTime;
    const p = ctx.createStereoPanner();
    p.pan.value = THREE_clamp(pan, -0.9, 0.9);
    p.connect(this.sfxBus);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1200;
    const g = ctx.createGain();
    // « Pouet-pouet » : deux coups brefs.
    g.gain.setValueAtTime(0.0001, t);
    for (const [s, e] of [[0, 0.16], [0.24, 0.5]]) {
      g.gain.setValueAtTime(0.0001, t + s);
      g.gain.exponentialRampToValueAtTime(vol, t + s + 0.02);
      g.gain.setValueAtTime(vol, t + e - 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + e);
    }
    lp.connect(g).connect(p);
    const base = 330 + this.rnd() * 80;
    for (const f of [base, base * 1.26]) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.connect(lp);
      o.start(t);
      o.stop(t + 0.55);
    }
  }

  /** Portière qui claque. */
  door(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.09);
    o.connect(this.env(t, 0.22, 0.002, 0.1)).connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.15);
    const n = this.noiseSource(t, 0.08);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2500;
    n.connect(lp).connect(this.env(t, 0.12, 0.001, 0.05)).connect(this.sfxBus);
  }

  /* ------------------------------------------------------------------ */
  /* Discrétion (jalon 4)                                                */
  /* ------------------------------------------------------------------ */

  /** Sonnerie d'alarme (cloche électrique des années 60) : sonne tant qu'elle est allumée. */
  setAlarm(on: boolean): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.alarmVoice) {
      if (!on) return;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      // Le marteau de la cloche : une modulation rapide de l'amplitude.
      const trem = ctx.createGain();
      trem.gain.value = 0.5;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 18;
      const depth = ctx.createGain();
      depth.gain.value = 0.5;
      lfo.connect(depth).connect(trem.gain);
      lfo.start();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2300;
      bp.Q.value = 1.2;
      trem.connect(bp).connect(gain).connect(this.sfxBus);
      for (const f of [1870, 2490, 3150]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        o.connect(trem);
        o.start();
      }
      this.alarmVoice = { gain };
    }
    this.alarmVoice.gain.gain.setTargetAtTime(on ? 0.09 : 0, ctx.currentTime, on ? 0.02 : 0.15);
  }

  /** Déclic de l'appareil photo (obturateur + avance du film). */
  shutter(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const [dt, vol, freq] of [[0, 0.22, 3200], [0.07, 0.14, 1800]]) {
      const n = this.noiseSource(t + dt, 0.04);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = freq;
      hp.Q.value = 1.5;
      n.connect(hp).connect(this.env(t + dt, vol, 0.001, 0.03)).connect(this.sfxBus);
    }
    // Petit « zzzt » d'avance du film.
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, t + 0.16);
    o.frequency.linearRampToValueAtTime(190, t + 0.34);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    o.connect(lp).connect(this.env(t + 0.16, 0.035, 0.02, 0.16)).connect(this.sfxBus);
    o.start(t + 0.16);
    o.stop(t + 0.4);
  }

  /** « Hein ? » d'un garde intrigué (deux notes qui montent, façon dessin animé). */
  guardHuh(distance = 0, pan = 0): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const vol = 0.12 / (1 + distance * 0.08);
    const t = ctx.currentTime;
    const p = ctx.createStereoPanner();
    p.pan.value = THREE_clamp(pan, -0.9, 0.9);
    p.connect(this.sfxBus);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(210, t);
    o.frequency.setValueAtTime(210, t + 0.1);
    o.frequency.exponentialRampToValueAtTime(390, t + 0.32);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    o.connect(lp).connect(this.env(t, vol, 0.02, 0.32)).connect(p);
    o.start(t);
    o.stop(t + 0.45);
  }

  /** Coup de sifflet : un garde a repéré Johnny. */
  whistle(distance = 0, pan = 0): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const vol = 0.1 / (1 + distance * 0.05);
    const t = ctx.currentTime;
    const p = ctx.createStereoPanner();
    p.pan.value = THREE_clamp(pan, -0.9, 0.9);
    p.connect(this.sfxBus);
    for (const [s, e] of [[0, 0.16], [0.22, 0.62]]) {
      const o = ctx.createOscillator();
      o.frequency.value = 2350;
      // La « bille » du sifflet : un trille rapide.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 32;
      const depth = ctx.createGain();
      depth.gain.value = 90;
      lfo.connect(depth).connect(o.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + s);
      g.gain.exponentialRampToValueAtTime(vol, t + s + 0.02);
      g.gain.setValueAtTime(vol, t + e - 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + e);
      o.connect(g).connect(p);
      o.start(t + s);
      lfo.start(t + s);
      o.stop(t + e + 0.02);
      lfo.stop(t + e + 0.02);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Bijouterie (jalon 5)                                                */
  /* ------------------------------------------------------------------ */

  /** Coup de pince coupante sur un fil. */
  snip(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const n = this.noiseSource(t, 0.05);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    n.connect(hp).connect(this.env(t, 0.25, 0.001, 0.04)).connect(this.sfxBus);
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(900, t);
    o.frequency.exponentialRampToValueAtTime(300, t + 0.05);
    o.connect(this.env(t, 0.05, 0.001, 0.05)).connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.08);
  }

  /** Déclic de la molette du coffre ; `loud` = le cliquetis plus net d'un bon chiffre. */
  dialClick(loud = false): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const n = this.noiseSource(t, 0.02);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = loud ? 1400 : 4200;
    bp.Q.value = loud ? 4 : 2;
    n.connect(bp).connect(this.env(t, loud ? 0.45 : 0.07, 0.001, loud ? 0.05 : 0.015)).connect(this.sfxBus);
    if (loud) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = 620;
      o.connect(this.env(t, 0.06, 0.001, 0.08)).connect(this.sfxBus);
      o.start(t);
      o.stop(t + 0.1);
    }
  }

  /** Le coffre s'ouvre : gros « clonk » du pêne puis grincement de la porte. */
  safeOpen(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.25);
    o.connect(this.env(t, 0.35, 0.002, 0.3)).connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.35);
    const creak = ctx.createOscillator();
    creak.type = 'sawtooth';
    creak.frequency.setValueAtTime(210, t + 0.3);
    creak.frequency.linearRampToValueAtTime(160, t + 1.3);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 23;
    const depth = ctx.createGain();
    depth.gain.value = 40;
    lfo.connect(depth).connect(creak.frequency);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 3;
    creak.connect(bp).connect(this.env(t + 0.3, 0.06, 0.2, 0.8)).connect(this.sfxBus);
    creak.start(t + 0.3);
    lfo.start(t + 0.3);
    creak.stop(t + 1.4);
    lfo.stop(t + 1.4);
  }

  /** Verre découpé puis vitre qu'on retire (petits tintements). */
  glassCut(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (let i = 0; i < 5; i++) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 2600 + this.rnd() * 2600;
      const at = t + i * 0.05 + this.rnd() * 0.03;
      o.connect(this.env(at, 0.05, 0.001, 0.25)).connect(this.sfxBus);
      o.start(at);
      o.stop(at + 0.3);
    }
  }

  /** Bip de la radio de Tony (avant une réplique). */
  radioBlip(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const n = this.noiseSource(t, 0.12);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 0.8;
    n.connect(bp).connect(this.env(t, 0.05, 0.005, 0.1)).connect(this.sfxBus);
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 1320;
    o.connect(this.env(t + 0.02, 0.025, 0.002, 0.06)).connect(this.sfxBus);
    o.start(t + 0.02);
    o.stop(t + 0.1);
  }

  /**
   * Sirène de police : `level` de 0 (éteinte) à 1 (voiture toute proche). Deux tons qui
   * alternent (« pin-pon » américain plus rapide en poursuite). Un booléen reste accepté.
   */
  setSiren(level: number | boolean): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const k = typeof level === 'boolean' ? (level ? 0.6 : 0) : Math.min(1, Math.max(0, level));
    if (!this.sirenVoice) {
      if (k <= 0) return;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = 760;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 1.6;
      const depth = ctx.createGain();
      depth.gain.value = 150;
      lfo.connect(depth).connect(o.frequency);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1900;
      o.connect(lp).connect(gain).connect(this.sfxBus);
      o.start();
      lfo.start();
      this.sirenVoice = { gain, lp };
    }
    const t = ctx.currentTime;
    this.sirenVoice.gain.gain.setTargetAtTime(k * 0.085, t, k > 0 ? 0.3 : 0.4);
    // Au loin, la sirène est étouffée (moins d'aigus).
    this.sirenVoice.lp?.frequency.setTargetAtTime(700 + k * 1700, t, 0.3);
  }

  /**
   * Voix au mégaphone (Harlow) : pas de vraies paroles, des « bla-bla » nasillards et saturés,
   * une syllabe par tranche de texte. `distance` atténue le son.
   */
  megaphone(syllables: number, distance = 0): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const vol = 0.11 * Math.max(0.15, 1 - distance / 70);
    let t = ctx.currentTime + 0.05;
    // Petit larsen au début (le mégaphone qui s'allume).
    const fb = ctx.createOscillator();
    fb.type = 'sine';
    fb.frequency.value = 2400;
    fb.connect(this.env(t, vol * 0.25, 0.01, 0.12)).connect(this.sfxBus);
    fb.start(t);
    fb.stop(t + 0.2);
    t += 0.12;
    const n = Math.max(3, Math.min(14, syllables));
    for (let i = 0; i < n; i++) {
      const len = 0.07 + this.rnd() * 0.08;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const f = 150 + this.rnd() * 60 - (i === n - 1 ? 30 : 0);
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * (0.85 + this.rnd() * 0.3), t + len);
      // Formant « nasillard » du mégaphone : passe-bande serré autour de 1,4 kHz.
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100 + this.rnd() * 700;
      bp.Q.value = 3;
      o.connect(bp).connect(this.env(t, vol, 0.01, len)).connect(this.sfxBus);
      o.start(t);
      o.stop(t + len + 0.1);
      t += len + 0.03 + (this.rnd() < 0.2 ? 0.1 : 0);
    }
  }

  /** Petite fanfare de cuivres : le coup a réussi. */
  fanfare(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const notes: [number, number, number][] = [[0, 67, 0.14], [0.16, 72, 0.14], [0.32, 76, 0.14], [0.5, 79, 0.6]];
    for (const [at, midi, dur] of notes) {
      for (const detune of [-6, 6]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
        o.detune.value = detune;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 2200;
        o.connect(lp).connect(this.env(t + at, 0.05, 0.02, dur)).connect(this.sfxBus);
        o.start(t + at);
        o.stop(t + at + dur + 0.1);
      }
    }
  }

  /** Petit « tic » de navigation dans les menus. */
  uiTick(confirm = false): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = confirm ? 1046 : 784;
    o.connect(this.env(t, 0.08, 0.002, confirm ? 0.12 : 0.05)).connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.2);
  }

  /* ------------------------------------------------------------------ */
  /* Construction du graphe audio                                       */
  /* ------------------------------------------------------------------ */

  private build(): void {
    const ctx = new AudioContext();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(comp).connect(ctx.destination);

    // Réverbération : réponse impulsionnelle générée (bruit qui décroît), façon petit club.
    const reverb = ctx.createConvolver();
    reverb.buffer = this.impulse(2.4);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.32;
    this.reverbSend.connect(reverb).connect(this.master);

    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 18000;
    this.musicFilter.connect(this.master);
    this.musicFilter.connect(this.reverbSend);
    this.musicBus = ctx.createGain();
    this.musicBus.connect(this.musicFilter);

    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.ambBus = ctx.createGain();
    this.ambBus.connect(this.master);

    // Le vibraphone a son propre trémolo (moteur rotatif), partagé par toutes ses notes.
    this.vibesBus = ctx.createGain();
    this.vibesBus.gain.value = 0.75;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.2;
    const depth = ctx.createGain();
    depth.gain.value = 0.25;
    lfo.connect(depth).connect(this.vibesBus.gain);
    lfo.start();
    this.vibesBus.connect(this.musicBus);

    // Bruit blanc réutilisé pour la batterie et les bruitages.
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.startHum();
    this.setVolumes(this.musicVolume, this.sfxVolume);
    this.nextBeat = ctx.currentTime + 0.15;
    this.nextBird = ctx.currentTime + 2;
    this.nextCricket = ctx.currentTime + 1;
    this.nextHorn = ctx.currentTime + 20;
  }

  private impulse(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 200 ? i / 200 : 1);
      }
    }
    return buf;
  }

  /** Rumeur de la ville : bruit brun filtré en boucle. */
  private startHum(): void {
    const ctx = this.ctx!;
    const seconds = 4;
    const buf = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buf.getChannelData(c);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        data[i] = last * 3.5;
      }
      // Fondu aux extrémités pour une boucle sans « clic ».
      for (let i = 0; i < 2000; i++) {
        const k = i / 2000;
        data[i] *= k;
        data[data.length - 1 - i] *= k;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0.1;
    src.connect(lp).connect(this.humGain).connect(this.ambBus);
    src.start();
  }

  /* ------------------------------------------------------------------ */
  /* Séquenceur jazz                                                    */
  /* ------------------------------------------------------------------ */

  private chordAt(bar: number, beat: number): Chord {
    const syms = this.tune.bars[bar % this.tune.bars.length];
    return parseChord(syms.length === 2 && beat >= 2 ? syms[1] : syms[0]);
  }

  private scheduleBeat(t: number): void {
    const tune = this.tune;
    const spb = 60 / tune.bpm;
    const beat = this.beat;
    const bar = this.bar;
    const chord = this.chordAt(bar, beat);
    const swingOff = spb * tune.swing; // position de la croche « en l'air »

    // --- Début de mesure : piano et vibraphone sont programmés pour toute la mesure ---
    if (beat === 0) {
      this.compBar(t, spb, bar);
      if (bar % 4 === 0) this.phrase = this.rnd() < (tune.ballad ? 0.5 : 0.62);
      if (this.phrase && bar % 4 < 2) this.melodyBar(t, spb, bar, bar % 4 === 1);
    }

    // --- Contrebasse ---
    if (!tune.ballad || beat % 2 === 0) {
      const next = this.chordAt(beat === 3 ? bar + 1 : bar, beat === 3 ? 0 : beat + 1);
      const note = this.walk(chord, next, beat);
      this.bass(t, note, tune.ballad ? spb * 1.9 : spb * 0.95, beat === 0 ? 0.55 : 0.45);
    }

    // --- Batterie ---
    if (tune.ballad) {
      this.brush(t, spb * 0.9, beat % 2 === 1 ? 0.05 : 0.035);
      if (beat % 2 === 1) this.chick(t, 0.035);
      if (this.rnd() < 0.35) this.ride(t + swingOff, 0.025);
    } else {
      this.ride(t, beat % 2 === 1 ? 0.06 : 0.045);
      if (beat % 2 === 1) {
        this.ride(t + swingOff, 0.035);
        this.chick(t, 0.05);
      }
      if (this.rnd() < 0.12) this.snareGhost(t + swingOff, 0.02);
      if (beat === 0 && this.rnd() < 0.5) this.kick(t, 0.12);
    }

    // --- Avance ---
    this.beat = (beat + 1) % 4;
    if (this.beat === 0) {
      this.bar++;
      // En fin de grille, on change d'ambiance si la nuit est tombée (ou le jour levé).
      if (this.bar % tune.bars.length === 0) {
        const want = this.night > 0.5 ? NIGHT_TUNE : DAY_TUNE;
        if (want !== this.tune) {
          this.tune = want;
          this.bar = 0;
        }
      }
    }
  }

  /** Ligne de basse « qui marche » : fondamentale au 1er temps, note d'approche au 4e. */
  private walk(chord: Chord, next: Chord, beat: number): number {
    const tones = QUALITY[chord.quality];
    const near = (pc: number, around: number) => {
      let n = around - ((around - pc) % 12 + 12) % 12;
      if (around - n > 6) n += 12;
      return n;
    };
    let target: number;
    if (beat === 0) target = near(chord.root, this.bassNote);
    else if (beat === 3) {
      // Approche chromatique (un demi-ton au-dessus ou au-dessous) de la prochaine fondamentale.
      const root = near(next.root, this.bassNote);
      target = root + (this.rnd() < 0.5 ? 1 : -1);
    } else {
      const pc = (chord.root + tones[1 + Math.floor(this.rnd() * 3)]) % 12;
      target = near(pc, this.bassNote + (this.rnd() < 0.5 ? 2 : -2));
    }
    while (target < 33) target += 12;
    while (target > 52) target -= 12;
    this.bassNote = target;
    return target;
  }

  /** Accords du piano électrique : voicings « sans fondamentale » (3ce, 7e, 9e), rythmes syncopés. */
  private compBar(t: number, spb: number, bar: number): void {
    const s = this.tune.swing;
    const patterns = this.tune.ballad
      ? [[[0, 3.6]], [[0, 1.8], [2, 1.8]], [[0.0 + s, 3.2]]]
      : [[[0, 1.2], [1 + s, 0.6]], [[s, 0.5], [2 + s, 0.9]], [[1 + s, 1.1], [3 + s, 0.4]], [[0, 0.6], [2, 0.6]], [[2 + s, 1.2]]];
    const pattern = patterns[Math.floor(this.rnd() * patterns.length)];
    for (const [start, dur] of pattern) {
      const chord = this.chordAt(bar, Math.floor(start));
      const q = QUALITY[chord.quality];
      const third = q[1];
      const seventh = q[3];
      const ninth = chord.quality === 'm7b5' ? 3 : 14;
      const voicing = (this.rnd() < 0.5 ? [third, seventh, ninth] : [seventh, third + 12, q[2] + 12]).map((iv) => {
        let n = 48 + chord.root + iv;
        while (n < 52) n += 12;
        while (n > 70) n -= 12;
        return n;
      });
      this.rhodes(t + start * spb, voicing, dur * spb, this.tune.ballad ? 0.09 : 0.11);
    }
  }

  /** Une mesure de mélodie au vibraphone, qui finit sur une note de l'accord. */
  private melodyBar(t: number, spb: number, bar: number, last: boolean): void {
    const s = this.tune.swing;
    const rhythms = this.tune.ballad
      ? [[[0, 1.5], [2, 2]], [[s, 1], [2, 1], [3, 1]], [[0, 3.5]]]
      : [[[0, 1], [1, s], [1 + s, 1 - s], [2, 2]], [[s, 1 - s], [1, 1], [2 + s, 1 - s], [3, 1]], [[0, s], [s, 1 - s], [1, s], [1 + s, 2]], [[1, 1], [2, s], [2 + s, 1.3]]];
    const rhythm = rhythms[Math.floor(this.rnd() * rhythms.length)];
    rhythm.forEach(([start, dur], i) => {
      const chord = this.chordAt(bar, Math.floor(start));
      const strong = Number.isInteger(start) && start % 2 === 0;
      const end = last && i === rhythm.length - 1;
      const pool = strong || end
        ? QUALITY[chord.quality].map((iv) => (chord.root + iv) % 12)
        : this.tune.scale;
      // On avance par petits pas vers une note de la gamme, sans sortir de la tessiture.
      const step = Math.round((this.rnd() * 2 - 1) * 3);
      let target = this.melodyNote + step;
      let best = target;
      let bestD = 99;
      for (let n = 64; n <= 86; n++) {
        if (!pool.includes(n % 12)) continue;
        const d = Math.abs(n - target);
        if (d < bestD) {
          bestD = d;
          best = n;
        }
      }
      target = best;
      this.melodyNote = target;
      this.vibes(t + start * spb, target, (end ? 2.5 : dur) * spb + 0.3, this.tune.ballad ? 0.15 : 0.17);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Instruments                                                        */
  /* ------------------------------------------------------------------ */

  private env(t: number, peak: number, attack: number, decay: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  private noiseSource(t: number, dur: number): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    src.start(t, Math.random() * 0.8);
    src.stop(t + dur);
    return src;
  }

  private bass(t: number, midi: number, dur: number, vel: number): void {
    const ctx = this.ctx!;
    const f = midiToHz(midi);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1100, t);
    lp.frequency.exponentialRampToValueAtTime(380, t + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + 0.012);
    g.gain.exponentialRampToValueAtTime(vel * 0.35, t + 0.22);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    lp.connect(g).connect(this.musicBus);
    for (const [type, mul, lvl] of [['sine', 1, 1], ['triangle', 2, 0.25]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mul;
      const lg = ctx.createGain();
      lg.gain.value = lvl;
      o.connect(lg).connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  /** Piano électrique en synthèse FM (son de cloche doux qui s'éteint). */
  private rhodes(t: number, notes: number[], dur: number, vel: number): void {
    const ctx = this.ctx!;
    for (const midi of notes) {
      const f = midiToHz(midi);
      const car = ctx.createOscillator();
      car.frequency.value = f;
      const mod = ctx.createOscillator();
      mod.frequency.value = f;
      const idx = ctx.createGain();
      idx.gain.setValueAtTime(f * 1.8, t);
      idx.gain.exponentialRampToValueAtTime(f * 0.3, t + 0.35);
      mod.connect(idx).connect(car.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vel, t + 0.006);
      g.gain.exponentialRampToValueAtTime(vel * 0.4, t + 0.5);
      g.gain.setTargetAtTime(0.0001, t + dur, 0.08);
      car.connect(g).connect(this.musicBus);
      const end = t + dur + 0.5;
      car.start(t);
      mod.start(t);
      car.stop(end);
      mod.stop(end);
    }
  }

  private vibes(t: number, midi: number, dur: number, vel: number): void {
    const ctx = this.ctx!;
    const f = midiToHz(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.6, dur) + 0.8);
    g.connect(this.vibesBus);
    const o = ctx.createOscillator();
    o.frequency.value = f;
    o.connect(g);
    // Partiel aigu du métal frappé, très bref.
    const o2 = ctx.createOscillator();
    o2.frequency.value = f * 4.0;
    const g2 = this.env(t, vel * 0.25, 0.002, 0.15);
    o2.connect(g2).connect(this.vibesBus);
    const end = t + dur + 1;
    o.start(t);
    o2.start(t);
    o.stop(end);
    o2.stop(t + 0.3);
  }

  private ride(t: number, vel: number): void {
    const ctx = this.ctx!;
    const src = this.noiseSource(t, 0.5);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5500;
    const bp = ctx.createBiquadFilter();
    bp.type = 'peaking';
    bp.frequency.value = 8000;
    bp.gain.value = 8;
    src.connect(hp).connect(bp).connect(this.env(t, vel, 0.002, 0.42)).connect(this.musicBus);
  }

  private chick(t: number, vel: number): void {
    const ctx = this.ctx!;
    const src = this.noiseSource(t, 0.08);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    src.connect(hp).connect(this.env(t, vel, 0.002, 0.04)).connect(this.musicBus);
  }

  private brush(t: number, dur: number, vel: number): void {
    const ctx = this.ctx!;
    const src = this.noiseSource(t, dur);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3200;
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.musicBus);
  }

  private snareGhost(t: number, vel: number): void {
    const ctx = this.ctx!;
    const src = this.noiseSource(t, 0.12);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    src.connect(bp).connect(this.env(t, vel, 0.002, 0.08)).connect(this.musicBus);
  }

  private kick(t: number, vel: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    o.connect(this.env(t, vel, 0.004, 0.16)).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.2);
  }

  /* ------------------------------------------------------------------ */
  /* Ambiance                                                           */
  /* ------------------------------------------------------------------ */

  private ambience(now: number): void {
    const day = 1 - this.night;
    // La rumeur monte et descend doucement, plus calme la nuit.
    if (this.rnd() < 0.01) this.humTarget = (0.06 + this.rnd() * 0.07) * (0.5 + day * 0.5);
    this.humGain.gain.setTargetAtTime(this.humTarget, now, 1.5);

    if (now > this.nextBird) {
      if (day > 0.4) this.bird(now, day);
      this.nextBird = now + 1.5 + this.rnd() * 5;
    }
    if (now > this.nextCricket) {
      if (this.night > 0.4) this.cricket(now, this.night);
      this.nextCricket = now + 0.5 + this.rnd() * 1.2;
    }
    if (now > this.nextHorn) {
      this.horn(now);
      this.nextHorn = now + 25 + this.rnd() * 40;
    }
  }

  private panner(): StereoPannerNode {
    const p = this.ctx!.createStereoPanner();
    p.pan.value = this.rnd() * 1.6 - 0.8;
    p.connect(this.ambBus);
    return p;
  }

  /** Gazouillis : quelques notes aiguës qui glissent. */
  private bird(t: number, vol: number): void {
    const ctx = this.ctx!;
    const pan = this.panner();
    const notes = 2 + Math.floor(this.rnd() * 4);
    const base = 2600 + this.rnd() * 1800;
    for (let i = 0; i < notes; i++) {
      const s = t + i * (0.09 + this.rnd() * 0.05);
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(base * (0.9 + this.rnd() * 0.3), s);
      o.frequency.exponentialRampToValueAtTime(base * (1.2 + this.rnd() * 0.4), s + 0.06);
      o.connect(this.env(s, 0.025 * vol, 0.005, 0.06)).connect(pan);
      o.start(s);
      o.stop(s + 0.1);
    }
  }

  /** Grillon : stridulation rapide autour de 4,5 kHz. */
  private cricket(t: number, vol: number): void {
    const ctx = this.ctx!;
    const pan = this.panner();
    const o = ctx.createOscillator();
    o.frequency.value = 4300 + this.rnd() * 500;
    const am = ctx.createGain();
    am.gain.value = 0;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 38 + this.rnd() * 10;
    const depth = ctx.createGain();
    depth.gain.value = 0.5;
    lfo.connect(depth).connect(am.gain);
    const g = ctx.createGain();
    const len = 0.12 + this.rnd() * 0.1;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.018 * vol, t + 0.02);
    g.gain.setValueAtTime(0.018 * vol, t + len);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.04);
    o.connect(am).connect(g).connect(pan);
    for (const n of [o, lfo]) {
      n.start(t);
      n.stop(t + len + 0.1);
    }
  }

  /** Klaxon « à l'ancienne », très lointain. */
  private horn(t: number): void {
    const ctx = this.ctx!;
    const pan = this.panner();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = ctx.createGain();
    const len = 0.25 + this.rnd() * 0.35;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.018, t + 0.03);
    g.gain.setValueAtTime(0.018, t + len);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.08);
    lp.connect(g).connect(pan);
    for (const f of [349, 440]) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.connect(lp);
      o.start(t);
      o.stop(t + len + 0.1);
    }
  }

  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
}
