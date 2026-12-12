import { clamp } from '../core/rng';

export interface AudioFrame {
  listener: { x: number; y: number; z: number; fx: number; fy: number; fz: number };
  shore: { x: number; z: number; distance: number } | null;
  river: { x: number; y: number; z: number; distance: number; rapid: number } | null;
  fire: { x: number; y: number; z: number; heat: number } | null;
  wind: number; rain: number; jungle: number; daylight: number;
  underwater: boolean; tired: number; storm: number;
}

type Ground = 'sable' | 'herbe' | 'roche' | 'eau';

/**
 * Sons de nature, sans aucune musique. Tout est synthétisé en direct (bruit filtré, oscillateurs) :
 * pas de fichier à charger, et chaque source est placée dans l'espace.
 * Si des enregistrements existent dans /assets/audio, ils remplacent la synthèse correspondante.
 */
export class AudioSystem {
  private ctx!: AudioContext;
  private master!: GainNode; private tone!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private started = false;
  private g: Record<string, GainNode> = {};
  private pan: Record<string, PannerNode> = {};
  private birdTimer = 2; private frogTimer = 5; private t = 0;
  private samples: Record<string, AudioBuffer> = {};

  get running(): boolean { return this.started; }

  /** À appeler depuis un geste de l'utilisateur (clic, touche) : les navigateurs l'exigent. */
  async start(): Promise<void> {
    if (this.started) { void this.ctx.resume(); return; }
    this.ctx = new AudioContext();
    this.started = true;
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0;
    this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 20000;
    this.master.connect(this.tone).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.55 + b * 6; }
    await this.loadSamples(['ocean', 'jungle', 'nuit', 'pluie', 'feu', 'riviere']);

    this.layer('ocean', 'lowpass', 620, 0.6, true);
    this.layer('ocean2', 'bandpass', 2600, 0.5, true, 'ocean');
    this.layer('vent', 'bandpass', 420, 0.5, false);
    this.layer('feuilles', 'highpass', 3200, 0.4, false);
    this.layer('pluie', 'highpass', 1900, 0.3, false);
    this.layer('riviere', 'bandpass', 1500, 0.55, true);
    this.layer('feu', 'bandpass', 900, 0.8, true);
    this.layer('souffle', 'bandpass', 1300, 1.4, false);
    if (this.samples.jungle) this.layer('jungle', 'allpass', 1000, 0.5, false);
    if (this.samples.nuit) this.layer('nuit', 'allpass', 1000, 0.5, false);
    else this.crickets();
    this.master.gain.setTargetAtTime(0.9, c.currentTime, 1.5);
  }

  private async loadSamples(names: string[]): Promise<void> {
    await Promise.all(names.map(async (n) => {
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}assets/audio/${n}.mp3`);
        if (!r.ok || !(r.headers.get('content-type') ?? '').includes('audio')) return;
        this.samples[n] = await this.ctx.decodeAudioData(await r.arrayBuffer());
      } catch { /* pas d'enregistrement : on garde la synthèse */ }
    }));
  }

  /** Une couche continue : enregistrement en boucle s'il existe, sinon bruit filtré. */
  private layer(name: string, type: BiquadFilterType, freq: number, q: number, spatial: boolean, panOf?: string): void {
    const c = this.ctx, src = c.createBufferSource();
    const sample = this.samples[name];
    src.buffer = sample ?? this.noise; src.loop = true;
    if (!sample) src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = c.createBiquadFilter();
    f.type = sample ? 'allpass' : type; f.frequency.value = freq; f.Q.value = q;
    const gain = c.createGain(); gain.gain.value = 0;
    src.connect(f).connect(gain);
    if (spatial) {
      const p = panOf ? this.pan[panOf] : this.panner(30, 1.2);
      if (!panOf) { this.pan[name] = p; p.connect(this.master); }
      gain.connect(p);
    } else gain.connect(this.master);
    src.start(0, Math.random() * 2);
    this.g[name] = gain;
  }

  private panner(ref: number, rolloff: number): PannerNode {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = rolloff; p.maxDistance = 2000;
    return p;
  }

  private crickets(): void {
    const c = this.ctx, out = c.createGain(); out.gain.value = 0;
    for (const [f, rate, pan] of [[4300, 13, -0.5], [4750, 17, 0.6], [3900, 9, 0.1]] as const) {
      const o = c.createOscillator(); o.frequency.value = f;
      const am = c.createGain(); am.gain.value = 0;
      const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = rate;
      const depth = c.createGain(); depth.gain.value = 0.5;
      const slow = c.createOscillator(); slow.frequency.value = 0.23 + rate * 0.01;
      const slowDepth = c.createGain(); slowDepth.gain.value = 0.5;
      lfo.connect(depth).connect(am.gain); slow.connect(slowDepth).connect(am.gain);
      const sp = c.createStereoPanner(); sp.pan.value = pan;
      o.connect(am).connect(sp).connect(out);
      o.start(); lfo.start(); slow.start();
    }
    out.connect(this.master);
    this.g.nuit = out;
  }

  private set(name: string, v: number, tc = 0.4): void { this.g[name]?.gain.setTargetAtTime(Math.max(0, v), this.ctx.currentTime, tc); }
  private place(p: PannerNode, x: number, y: number, z: number): void {
    const t = this.ctx.currentTime;
    p.positionX.setTargetAtTime(x, t, 0.1); p.positionY.setTargetAtTime(y, t, 0.1); p.positionZ.setTargetAtTime(z, t, 0.1);
  }

  update(dt: number, f: AudioFrame): void {
    if (!this.started) return;
    const c = this.ctx, L = c.listener, l = f.listener;
    this.t += dt;
    if (L.positionX) {
      L.positionX.value = l.x; L.positionY.value = l.y; L.positionZ.value = l.z;
      L.forwardX.value = l.fx; L.forwardY.value = l.fy; L.forwardZ.value = l.fz;
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else { L.setPosition(l.x, l.y, l.z); L.setOrientation(l.fx, l.fy, l.fz, 0, 1, 0); }
    this.tone.frequency.setTargetAtTime(f.underwater ? 420 : 20000, c.currentTime, 0.08);

    // Mer : le ressac respire, plus fort par gros temps, et vient du rivage le plus proche
    if (f.shore) {
      const swell = Math.pow(0.5 + 0.5 * Math.sin(this.t * 0.83), 2) * 0.6 + Math.pow(0.5 + 0.5 * Math.sin(this.t * 0.51 + 1), 2) * 0.4;
      const near = clamp(1 - f.shore.distance / 420, 0, 1);
      const amp = (0.25 + 0.75 * swell) * (0.5 + f.wind * 0.5 + f.storm) * near * near;
      this.set('ocean', this.samples.ocean ? near * 0.9 : amp * 0.5, 0.3);
      this.set('ocean2', this.samples.ocean ? 0 : swell * swell * near * near * 0.1, 0.25);
      this.place(this.pan.ocean, f.shore.x, 0, f.shore.z);
    }
    this.set('vent', (0.03 + f.wind * 0.16 + f.storm * 0.3) * (f.underwater ? 0 : 1), 0.8);
    this.set('feuilles', f.jungle * (0.01 + f.wind * 0.045) * (0.6 + 0.4 * Math.sin(this.t * 0.37)), 0.6);
    this.set('pluie', f.rain * (this.samples.pluie ? 0.8 : 0.3), 0.6);
    if (f.river) {
      const near = clamp(1 - f.river.distance / 90, 0, 1);
      this.set('riviere', near * near * (0.12 + f.river.rapid * 0.5), 0.4);
      this.place(this.pan.riviere, f.river.x, f.river.y, f.river.z);
    } else this.set('riviere', 0);
    if (f.fire) {
      this.set('feu', f.fire.heat * (0.25 + 0.25 * Math.random()), 0.06);
      this.place(this.pan.feu, f.fire.x, f.fire.y, f.fire.z);
      if (f.fire.heat > 0.2 && Math.random() < dt * 5) this.crackle(f.fire);
    } else this.set('feu', 0);
    const breath = f.tired * (0.5 + 0.5 * Math.sin(this.t * 7.5));
    this.set('souffle', breath * breath * 0.09, 0.05);

    const dayAmb = f.daylight * (1 - f.rain * 0.8);
    this.set('jungle', dayAmb * (0.25 + 0.75 * f.jungle) * 0.6, 1.5);
    this.set('nuit', (1 - f.daylight) * (1 - f.rain * 0.7) * (this.samples.nuit ? 0.6 : 0.035) * (0.4 + 0.6 * f.jungle), 2);

    if (!this.samples.jungle && !f.underwater) {
      this.birdTimer -= dt * dayAmb * (0.35 + f.jungle);
      if (this.birdTimer <= 0) { this.birdTimer = 0.8 + Math.random() * 3.5; this.bird(l); }
    }
    if (f.river && f.river.distance < 60 && f.daylight < 0.3) {
      this.frogTimer -= dt;
      if (this.frogTimer <= 0) { this.frogTimer = 1.5 + Math.random() * 5; this.frog(f.river); }
    }
  }

  private at(x: number, y: number, z: number, ref: number): PannerNode {
    const p = this.panner(ref, 1.4);
    p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z;
    p.connect(this.master);
    return p;
  }

  /** Chants d'oiseaux synthétiques, lancés autour du joueur. */
  private bird(l: AudioFrame['listener']): void {
    const c = this.ctx, t0 = c.currentTime, a = Math.random() * 6.283, d = 12 + Math.random() * 45;
    const out = this.at(l.x + Math.cos(a) * d, l.y + 4 + Math.random() * 10, l.z + Math.sin(a) * d, 9);
    const kind = Math.random();
    const voice = (start: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine') => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t0 + start); o.frequency.exponentialRampToValueAtTime(f1, t0 + start + dur);
      g.gain.setValueAtTime(0, t0 + start); g.gain.linearRampToValueAtTime(vol, t0 + start + dur * 0.25); g.gain.linearRampToValueAtTime(0, t0 + start + dur);
      o.connect(g).connect(out); o.start(t0 + start); o.stop(t0 + start + dur + 0.02);
    };
    if (kind < 0.4) { const f = 2100 + Math.random() * 1300, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) voice(i * 0.17, f, f * (1.25 + Math.random() * 0.3), 0.11, 0.2); }
    else if (kind < 0.7) { const f = 3300 + Math.random() * 1500; for (let i = 0; i < 9; i++) voice(i * 0.055, f * (i % 2 ? 1.12 : 1), f * 1.05, 0.045, 0.15); }
    else if (kind < 0.88) { const f = 1500 + Math.random() * 500; voice(0, f, f * 0.72, 0.45, 0.22); voice(0.6, f * 0.95, f * 0.68, 0.5, 0.2); }
    else { for (let i = 0; i < 3; i++) voice(i * 0.24, 950 + Math.random() * 200, 1500, 0.16, 0.1, 'sawtooth'); } // perroquet
    setTimeout(() => out.disconnect(), 2500);
  }

  private frog(r: NonNullable<AudioFrame['river']>): void {
    const c = this.ctx, t0 = c.currentTime, out = this.at(r.x + (Math.random() - 0.5) * 20, r.y, r.z + (Math.random() - 0.5) * 20, 6);
    for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(190, t0 + i * 0.28); o.frequency.linearRampToValueAtTime(310, t0 + i * 0.28 + 0.12);
      g.gain.setValueAtTime(0, t0 + i * 0.28); g.gain.linearRampToValueAtTime(0.06, t0 + i * 0.28 + 0.03); g.gain.linearRampToValueAtTime(0, t0 + i * 0.28 + 0.14);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      o.connect(lp).connect(g).connect(out); o.start(t0 + i * 0.28); o.stop(t0 + i * 0.28 + 0.16);
    }
    setTimeout(() => out.disconnect(), 2500);
  }

  private burst(dest: AudioNode, type: BiquadFilterType, freq: number, q: number, dur: number, vol: number, delay = 0): void {
    const c = this.ctx, t0 = c.currentTime + delay, src = c.createBufferSource();
    src.buffer = this.noise; src.playbackRate.value = 0.8 + Math.random() * 0.5;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq * (0.85 + Math.random() * 0.3); f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t0, Math.random() * 2, dur + 0.05);
  }

  private crackle(f: NonNullable<AudioFrame['fire']>): void {
    const p = this.pan.feu;
    this.burst(p, 'bandpass', 2500 + Math.random() * 3000, 3, 0.03 + Math.random() * 0.04, 0.5 * f.heat);
  }

  footstep(ground: Ground, run: boolean): void {
    if (!this.started) return;
    const v = run ? 1.5 : 1, m = this.master;
    if (ground === 'sable') { this.burst(m, 'lowpass', 750, 0.5, 0.13, 0.2 * v); this.burst(m, 'bandpass', 3000, 0.6, 0.09, 0.03 * v, 0.02); }
    else if (ground === 'herbe') { this.burst(m, 'lowpass', 500, 0.6, 0.09, 0.16 * v); this.burst(m, 'bandpass', 4200, 0.8, 0.16, 0.05 * v, 0.01); }
    else if (ground === 'roche') { this.burst(m, 'bandpass', 1700, 2.5, 0.05, 0.2 * v); this.burst(m, 'lowpass', 400, 0.7, 0.07, 0.14 * v); }
    else { this.burst(m, 'bandpass', 1100, 0.7, 0.3, 0.2 * v); this.burst(m, 'highpass', 3500, 0.5, 0.22, 0.05 * v, 0.04); }
  }

  splash(): void { if (this.started) { this.burst(this.master, 'bandpass', 800, 0.5, 0.7, 0.5); this.burst(this.master, 'highpass', 2500, 0.4, 0.9, 0.15, 0.05); } }

  /** Petit son sourd quand on ramasse ou qu'on mange. */
  tap(kind: 'prendre' | 'manger' | 'frotter' | 'coup' | 'casse'): void {
    if (!this.started) return;
    if (kind === 'coup') { this.burst(this.master, 'lowpass', 520, 1.1, 0.06, 0.5); this.burst(this.master, 'bandpass', 1900, 2.5, 0.03, 0.22); return; }
    if (kind === 'casse') { this.burst(this.master, 'bandpass', 3100, 3, 0.05, 0.4); this.burst(this.master, 'lowpass', 300, 1, 0.12, 0.4, 0.04); return; }
    if (kind === 'prendre') this.burst(this.master, 'lowpass', 900, 0.8, 0.09, 0.22);
    else if (kind === 'frotter') { this.burst(this.master, 'bandpass', 2400, 1.5, 0.08, 0.14); this.burst(this.master, 'bandpass', 5200, 2, 0.04, 0.06, 0.03); }
    else for (let i = 0; i < 3; i++) this.burst(this.master, 'bandpass', 1400, 1.2, 0.07, 0.16, i * 0.19);
  }

  /** Les bips de Bolt : une petite phrase de notes, différente selon son humeur, entendue là où il se trouve. */
  bip(mood: 'content' | 'curieux' | 'inquiet' | 'triste' | 'alerte', x: number, y: number, z: number): void {
    if (!this.started) return;
    const c = this.ctx, p = this.panner(3, 1.1);
    p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z;
    p.connect(this.master);
    const seq: Record<string, [number, number, number][]> = {
      content: [[880, 0.07, 1.2], [1320, 0.07, 1.1], [1760, 0.11, 1.25]],
      curieux: [[990, 0.06, 1.3], [1480, 0.05, 0.9], [1180, 0.05, 1.2], [1660, 0.1, 1.35]],
      inquiet: [[700, 0.1, 0.85], [620, 0.1, 0.85], [560, 0.14, 0.8]],
      triste: [[520, 0.17, 0.8], [390, 0.26, 0.7]],
      alerte: [[1500, 0.06, 1], [1500, 0.06, 1], [1500, 0.06, 1], [1900, 0.1, 1]],
    };
    let t = c.currentTime + 0.02;
    for (const [f, d, glide] of seq[mood]) {
      const o = c.createOscillator(); o.type = 'square';
      const jitter = 0.94 + Math.random() * 0.12;
      o.frequency.setValueAtTime(f * jitter, t); o.frequency.exponentialRampToValueAtTime(f * jitter * glide, t + d);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.006); g.gain.setValueAtTime(0.16, t + d - 0.012); g.gain.linearRampToValueAtTime(0, t + d);
      o.connect(lp).connect(g).connect(p); o.start(t); o.stop(t + d + 0.01);
      t += d + 0.035;
    }
    setTimeout(() => p.disconnect(), 2000);
  }

  setPaused(paused: boolean): void { if (this.started) this.master.gain.setTargetAtTime(paused ? 0.25 : 0.9, this.ctx.currentTime, 0.2); }
}
