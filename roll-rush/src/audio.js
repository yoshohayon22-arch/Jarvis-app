// Sons et musiques générés en direct avec Web Audio (aucun fichier audio à télécharger).
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Grilles musicales : 16 pas par mesure, 4 mesures en boucle.
const STYLES = {
  // Genève : électro
  electro: {
    bpm: 124, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
    kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], bassSteps: [0, 2, 3, 6, 8, 10, 11, 14],
    arp: true, arpWave: 'sawtooth', bassWave: 'sawtooth', lead: null,
  },
  // Ville rétro : hip-hop / funk
  funk: {
    bpm: 94, chords: [[52, 55, 59, 62], [57, 60, 64, 67], [50, 53, 57, 60], [55, 59, 62, 65]],
    kick: [0, 3, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bassSteps: [0, 3, 6, 8, 10, 13],
    stab: [2, 7, 11], bassWave: 'square', swing: 0.12,
  },
  // Jungle : aventure orchestrale
  orchestral: {
    bpm: 100, chords: [[50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64], [45, 52, 57, 61]],
    taiko: [0, 3, 6, 8, 11, 14], pad: true, ostinato: true,
    melody: [74, null, 72, 74, 77, null, 76, 74, 72, null, 69, null, 70, 72, 74, null],
  },
  // Zones bonus : chiptune
  chiptune: {
    bpm: 150, chords: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [64, 67, 71]],
    kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bassSteps: [0, 4, 8, 12],
    arp: true, arpWave: 'square', bassWave: 'triangle', chip: true,
  },
};

export class Sound {
  constructor() {
    this.ctx = null;
    this.musicVol = 0.55;
    this.sfxVol = 0.8;
    this.style = null;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
  }

  // À appeler après un geste de l'utilisateur (exigence de Safari/iOS).
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain(); this.master.connect(c.destination);
      this.comp = c.createDynamicsCompressor(); this.comp.connect(this.master);
      this.musicBus = c.createGain(); this.musicBus.gain.value = this.musicVol * 0.5; this.musicBus.connect(this.comp);
      this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.sfxVol; this.sfxBus.connect(this.comp);
      const len = c.sampleRate * 1.5;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this._initRoll();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setVolumes(music, sfx) {
    this.musicVol = music; this.sfxVol = sfx;
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(music * 0.5, this.ctx.currentTime, 0.05);
    this.sfxBus.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05);
  }

  // ---------- briques de synthèse ----------
  _env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  _tone(bus, t, freq, dur, type = 'sine', vol = 0.3, slideTo = null, attack = 0.005) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    this._env(g, t, attack, vol, dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + attack + dur + 0.05);
    return o;
  }
  _noise(bus, t, dur, vol, type = 'highpass', freq = 6000, q = 0.7) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    this._env(g, t, 0.002, vol, dur);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  _filtered(bus, t, freq, dur, type, vol, cutoff, attack = 0.01) {
    const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 2;
    this._env(g, t, attack, vol, dur);
    o.connect(f); f.connect(g); g.connect(bus); o.start(t); o.stop(t + attack + dur + 0.05);
  }

  // ---------- bruitages ----------
  sfx(name) {
    if (!this.ctx) return;
    const b = this.sfxBus, t = this.ctx.currentTime + 0.005;
    switch (name) {
      case 'jump': this._tone(b, t, 300, 0.16, 'square', 0.12, 620); break;
      case 'jump2': this._tone(b, t, 420, 0.18, 'square', 0.12, 900); break;
      case 'land': this._noise(b, t, 0.08, 0.15, 'lowpass', 900); break;
      case 'slide': this._noise(b, t, 0.3, 0.12, 'bandpass', 1800, 1.2); break;
      case 'lane': this._noise(b, t, 0.07, 0.07, 'bandpass', 3000, 2); break;
      case 'coin': this._tone(b, t, 1318, 0.06, 'sine', 0.13); this._tone(b, t + 0.05, 1976, 0.12, 'sine', 0.11); break;
      case 'trick': this._noise(b, t, 0.35, 0.16, 'bandpass', 1200, 0.8); this._tone(b, t, 500, 0.3, 'triangle', 0.08, 1100); break;
      case 'combo': [0, 4, 7, 12].forEach((n, i) => this._tone(b, t + i * 0.05, NOTE(76 + n), 0.1, 'square', 0.07)); break;
      case 'fail': this._tone(b, t, 400, 0.25, 'sawtooth', 0.08, 150); break;
      case 'power': [0, 4, 7, 12, 16].forEach((n, i) => this._tone(b, t + i * 0.06, NOTE(72 + n), 0.12, 'triangle', 0.14)); break;
      case 'hit': this._noise(b, t, 0.3, 0.4, 'lowpass', 700); this._tone(b, t, 160, 0.3, 'square', 0.15, 60); break;
      case 'crash': this._noise(b, t, 0.7, 0.6, 'lowpass', 1200); this._tone(b, t, 120, 0.6, 'sawtooth', 0.2, 40); break;
      case 'roar': {
        const o = this._tone(b, t, 110, 0.7, 'sawtooth', 0.18, 70, 0.05);
        const lfo = this.ctx.createOscillator(), lg = this.ctx.createGain();
        lfo.frequency.value = 18; lg.gain.value = 25; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + 0.8);
        this._noise(b, t, 0.6, 0.12, 'bandpass', 500, 1);
        break;
      }
      case 'tick': this._tone(b, t, 2200, 0.03, 'square', 0.05); break;
      case 'click': this._tone(b, t, 880, 0.05, 'triangle', 0.1); break;
      case 'buy': [0, 7, 12].forEach((n, i) => this._tone(b, t + i * 0.07, NOTE(79 + n), 0.15, 'sine', 0.15)); break;
      case 'level': [0, 4, 7, 12, 7, 12].forEach((n, i) => this._tone(b, t + i * 0.09, NOTE(72 + n), 0.16, 'square', 0.09)); break;
      default: break;
    }
  }

  // Roulement des rollers : bruit filtré continu, dont le volume suit la vitesse.
  _initRoll() {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 400; f.Q.value = 0.8;
    g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.sfxBus); s.start();
    this.rollGain = g; this.rollFilter = f;
  }
  setRoll(level, speedFrac, grind = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.rollGain.gain.setTargetAtTime(level * (0.05 + speedFrac * 0.06) * (grind ? 2.2 : 1), t, 0.05);
    this.rollFilter.frequency.setTargetAtTime(grind ? 3200 : 300 + speedFrac * 500, t, 0.05);
  }

  // ---------- musique ----------
  playMusic(styleName) {
    if (!this.ctx) return;
    if (this.style === STYLES[styleName]) return;
    this.style = STYLES[styleName] || null;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    if (!this.timer) this.timer = setInterval(() => this._schedule(), 25);
  }
  stopMusic() { this.style = null; }

  _schedule() {
    if (!this.ctx || !this.style) return;
    const st = this.style, spb = 60 / st.bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.12) {
      const step = this.step % 16, bar = Math.floor(this.step / 16) % 4;
      let t = this.nextTime;
      if (st.swing && step % 2 === 1) t += spb * st.swing;
      this._playStep(st, step, bar, t, spb);
      this.nextTime += spb;
      this.step++;
    }
  }

  _playStep(st, step, bar, t, spb) {
    const b = this.musicBus, chord = st.chords[bar];
    if (st.kick && st.kick.includes(step)) this._tone(b, t, 150, 0.14, 'sine', 0.9, 42);
    if (st.snare && st.snare.includes(step)) {
      this._noise(b, t, 0.14, 0.32, 'highpass', 1800);
      this._tone(b, t, 220, 0.08, 'triangle', 0.18, 160);
    }
    if (st.hat && st.hat.includes(step)) this._noise(b, t, st.chip ? 0.02 : 0.04, st.chip ? 0.12 : 0.1, 'highpass', 8000);
    if (st.bassSteps && st.bassSteps.includes(step)) {
      const root = chord[0] - 24 + (step === 14 ? 7 : 0);
      if (st.chip) this._tone(b, t, NOTE(root + 12), spb * 3, 'triangle', 0.35);
      else this._filtered(b, t, NOTE(root), spb * 1.6, st.bassWave, 0.32, st.bassWave === 'square' ? 700 : 900);
    }
    if (st.arp) {
      const n = chord[step % chord.length] + 12 + (step >= 8 ? 12 : 0);
      if (st.chip) this._tone(b, t, NOTE(n), spb * 0.8, 'square', 0.06);
      else this._filtered(b, t, NOTE(n), spb * 0.9, st.arpWave, 0.07, 1800 + 1200 * Math.sin(this.step / 20));
    }
    if (st.stab && st.stab.includes(step)) chord.forEach((n) => this._filtered(b, t, NOTE(n + 12), 0.12, 'sawtooth', 0.05, 2500));
    if (st.taiko && st.taiko.includes(step)) {
      this._tone(b, t, step === 0 ? 90 : 120, 0.3, 'sine', step === 0 ? 0.9 : 0.55, 50);
      this._noise(b, t, 0.08, 0.12, 'lowpass', 500);
    }
    if (st.pad && step === 0) chord.forEach((n) => {
      this._filtered(b, t, NOTE(n), spb * 15, 'sawtooth', 0.05, 900, 0.4);
      this._filtered(b, t, NOTE(n) * 1.005, spb * 15, 'sawtooth', 0.04, 900, 0.4);
    });
    if (st.ostinato && step % 2 === 0) this._filtered(b, t, NOTE(chord[(step / 2) % chord.length] + 12), spb * 1.5, 'sawtooth', 0.05, 1600);
    if (st.melody && bar % 2 === 1) {
      const m = st.melody[step];
      if (m) this._filtered(b, t, NOTE(m - (bar === 3 ? 2 : 0)), spb * 1.8, 'sawtooth', 0.08, 2200, 0.03);
    }
  }
}

export const sound = new Sound();
