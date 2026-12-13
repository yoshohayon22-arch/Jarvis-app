// Audio (Web Audio API). En attendant les sons définitifs (listés dans ASSETS.md),
// les bruitages de base sont synthétisés : pas selon le sol, clic de lampe,
// ambiance (vent + oiseaux le jour, grillons la nuit).
// Les voix sont lues depuis audio/voices/<id>.mp3 si le fichier existe.

import { settings } from './Settings';

export type Surface = 'stone' | 'wood' | 'grass' | 'gravel' | 'carpet' | 'tile';

export class Audio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private ambience: AudioNode[] = [];
  private noiseBuf!: AudioBuffer;
  private voiceExists = new Map<string, Promise<boolean>>();

  /** Le navigateur exige un geste de l'utilisateur pour démarrer l'audio. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = settings.value.masterVolume;
    this.master.connect(this.ctx.destination);
    // 2 s de bruit blanc réutilisable.
    const len = this.ctx.sampleRate * 2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    settings.onChange((s) => (this.master.gain.value = s.masterVolume));
  }

  private noise(): AudioBufferSourceNode {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noiseBuf;
    return s;
  }

  /** Bruit de pas : un claquement filtré dont le timbre dépend du sol. */
  footstep(surface: Surface, intensity: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const presets: Record<Surface, { f: number; q: number; dur: number; gain: number; type: BiquadFilterType }> = {
      stone: { f: 2600, q: 0.9, dur: 0.07, gain: 0.5, type: 'bandpass' },
      tile: { f: 3200, q: 1.2, dur: 0.06, gain: 0.45, type: 'bandpass' },
      wood: { f: 900, q: 1.4, dur: 0.09, gain: 0.55, type: 'bandpass' },
      grass: { f: 1800, q: 0.4, dur: 0.16, gain: 0.25, type: 'highpass' },
      gravel: { f: 2400, q: 0.3, dur: 0.18, gain: 0.4, type: 'highpass' },
      carpet: { f: 500, q: 0.7, dur: 0.08, gain: 0.18, type: 'lowpass' },
    };
    const p = presets[surface];
    const src = this.noise();
    const filt = ctx.createBiquadFilter();
    filt.type = p.type;
    filt.frequency.value = p.f * (0.9 + Math.random() * 0.2);
    filt.Q.value = p.q;
    const g = ctx.createGain();
    const vol = p.gain * Math.min(1.2, intensity) * 0.35;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, t + p.dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t, Math.random() * 1.5, p.dur + 0.02);
    // Talon : petit coup sourd.
    if (surface !== 'grass' && surface !== 'carpet') {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(60, t + 0.05);
      const og = ctx.createGain();
      og.gain.setValueAtTime(vol * 0.6, t);
      og.gain.exponentialRampToValueAtTime(0.0005, t + 0.06);
      o.connect(og).connect(this.master);
      o.start(t);
      o.stop(t + 0.07);
    }
  }

  /** Clic mécanique (interrupteur de la lampe, menus). */
  click(pitch = 1, vol = 0.25): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = this.noise();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 3500 * pitch;
    f.Q.value = 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, 0, 0.04);
  }

  /** Ambiance d'extérieur continue. */
  startAmbience(night: boolean): void {
    this.stopAmbience();
    const ctx = this.ctx;
    if (!ctx) return;
    // Vent / ressac lointain : bruit filtré, modulé lentement.
    const src = this.noise();
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = night ? 420 : 650;
    const g = ctx.createGain();
    g.gain.value = night ? 0.05 : 0.07;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.03;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(lp).connect(g).connect(this.master);
    src.start();
    lfo.start();
    this.ambience.push(src, lfo);
    if (night) this.crickets();
  }

  private crickets(): void {
    const ctx = this.ctx!;
    // Stridulations : porteuse aiguë hachée par une modulation rapide.
    for (const [freq, rate, pan] of [[4300, 32, -0.6], [4700, 28, 0.5], [3900, 36, 0.1]]) {
      const o = ctx.createOscillator();
      o.frequency.value = freq;
      const am = ctx.createGain();
      am.gain.value = 0;
      const chop = ctx.createOscillator();
      chop.type = 'square';
      chop.frequency.value = rate;
      const chopGain = ctx.createGain();
      chopGain.gain.value = 0.5;
      const slow = ctx.createOscillator();
      slow.frequency.value = 0.4 + Math.random() * 0.3;
      const slowGain = ctx.createGain();
      slowGain.gain.value = 0.5;
      chop.connect(chopGain).connect(am.gain);
      const vol = ctx.createGain();
      vol.gain.value = 0.006;
      slow.connect(slowGain).connect(vol.gain);
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      o.connect(am).connect(vol).connect(p).connect(this.master);
      o.start();
      chop.start();
      slow.start();
      this.ambience.push(o, chop, slow);
    }
  }

  stopAmbience(): void {
    for (const n of this.ambience) {
      try {
        (n as OscillatorNode).stop();
      } catch {
        /* déjà arrêté */
      }
      n.disconnect();
    }
    this.ambience = [];
  }

  /** Vrai si la voix enregistrée existe (audio/voices/<id>.mp3). */
  hasVoice(id: string): Promise<boolean> {
    let p = this.voiceExists.get(id);
    if (!p) {
      p = fetch(`${import.meta.env.BASE_URL}audio/voices/${id}.mp3`, { method: 'HEAD' })
        .then((r) => r.ok && (r.headers.get('content-type') ?? '').includes('audio'))
        .catch(() => false);
      this.voiceExists.set(id, p);
    }
    return p;
  }

  /** Joue une voix ; renvoie sa durée (s), ou null si le fichier n'existe pas. */
  async playVoice(id: string): Promise<number | null> {
    if (!(await this.hasVoice(id))) return null;
    const a = new window.Audio(`${import.meta.env.BASE_URL}audio/voices/${id}.mp3`);
    a.volume = settings.value.masterVolume;
    await a.play().catch(() => {});
    return await new Promise((res) => {
      if (a.duration) res(a.duration);
      else a.addEventListener('loadedmetadata', () => res(a.duration), { once: true });
    });
  }
}
