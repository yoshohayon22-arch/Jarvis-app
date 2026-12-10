#!/usr/bin/env python3
"""Synthétise la musique d'ambiance et les petits effets sonores.

Tout est généré par ce script (aucun sample externe) : la musique est donc
originale et libre de droits. Sorties : public/music/*.mp3
"""
import subprocess, wave, os
import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "music")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(41)

def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)

def reverb(x, seconds=2.6, mix=0.35):
    n = int(SR * seconds)
    t = np.arange(n) / SR
    ir = np.stack([rng.standard_normal(n), rng.standard_normal(n)], 1) * np.exp(-t * 3.2)[:, None]
    ir[: int(0.012 * SR)] = 0
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    wet = np.stack([
        np.fft.irfft(np.fft.rfft(x[:, c], size) * np.fft.rfft(ir[:, c], size), size)[: len(x)]
        for c in range(2)], 1)
    wet /= np.max(np.abs(wet)) + 1e-9
    return x * (1 - mix) + wet * mix * np.max(np.abs(x))

def pluck(freq, dur, bright=0.5):
    """Corde pincée (Karplus-Strong) : couleur harpe / oud."""
    n = int(SR * dur)
    period = int(SR / freq)
    buf = rng.uniform(-1, 1, period)
    k = np.ones(3) / 3
    for _ in range(int(4 * (1 - bright)) + 1):
        buf = np.convolve(buf, k, mode="same")
    out = np.empty(n)
    for i in range(0, n, period):
        seg = buf[: min(period, n - i)]
        out[i : i + len(seg)] = seg
        buf = 0.996 * 0.5 * (buf + np.roll(buf, 1))
    return out * np.exp(-np.arange(n) / SR * 1.4)

def pad(freq, dur, detune=0.004):
    t = np.arange(int(SR * dur)) / SR
    x = np.zeros_like(t)
    for h, a in [(1, 1.0), (2, 0.45), (3, 0.22), (4, 0.1), (5, 0.05)]:
        for d in (-detune, 0, detune):
            x += a * np.sin(2 * np.pi * freq * h * (1 + d) * t + rng.uniform(0, 6.28))
    return x / 5

def place(mix, sig, at, gain=1.0, pan=0.0):
    i = max(0, int(at * SR))
    sig = sig[: max(0, len(mix) - i)]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    mix[i : i + len(sig), 0] += sig * gain * l
    mix[i : i + len(sig), 1] += sig * gain * r

def save(name, x, peak=0.8):
    x = x / (np.max(np.abs(x)) + 1e-9) * peak
    wav = os.path.join(OUT, name + ".wav")
    with wave.open(wav, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-b:a", "160k",
                    os.path.join(OUT, name + ".mp3")], check=True)
    os.remove(wav)
    print("ok", name, round(len(x) / SR, 2), "s")


# --- Thème « Yaakov » (épisode 4) : ré mineur, grave et lent, sans tambour ---
SCALE = [50, 52, 53, 55, 57, 58, 60]  # ré mi fa sol la sib do (une octave plus bas)
BAR = 5.0  # 48 bpm
BARS = 12
L = BAR * BARS
mix = np.zeros((int(SR * (L + 5)), 2))
chords = [(26, 33, 41), (22, 29, 38), (24, 31, 40), (26, 33, 41), (22, 29, 38), (21, 28, 37)]
for b in range(0, BARS, 2):
    lo, mid, hi = chords[(b // 2) % len(chords)]
    env_len = BAR * 2 + 2.0
    t = np.arange(int(SR * env_len)) / SR
    env = np.minimum(t / 2.5, 1) * np.minimum((env_len - t) / 2.5, 1)
    place(mix, pad(hz(lo + 12), env_len) * env, b * BAR, 0.55, -0.1)
    place(mix, pad(hz(mid + 12), env_len) * env, b * BAR, 0.32, 0.1)
    place(mix, pad(hz(hi + 12), env_len) * env, b * BAR, 0.18, 0.0)
motif = [4, 3, 2, 1, 2, 0, 4, 5, 4, 2, 1, 0]
for b in range(BARS):
    base = motif[b % len(motif)]
    for step, (off, beat) in enumerate([(0, 0.0), (-1, 1.5), (1, 3.0)]):
        if rng.random() < 0.35 and step > 0:
            continue
        deg = (base + off) % 7
        note = SCALE[deg] + 12
        place(mix, pluck(hz(note), 4.0, 0.4), b * BAR + beat + rng.uniform(-0.015, 0.015),
              0.3 * (1.0 if step == 0 else 0.6), rng.uniform(-0.35, 0.35))
mix = reverb(mix, 3.4, 0.45)
n = int(SR * L)
tail = mix[n:]
mix[: len(tail)] += tail
save("theme_yaakov", mix[:n], 0.65)
