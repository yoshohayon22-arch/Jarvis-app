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

# --- Thème « palais » : mode de ré phrygien dominant (couleur orientale douce) ---
SCALE = [62, 63, 66, 67, 69, 70, 72]  # ré mib fa# sol la sib do
BAR = 4.0  # 60 bpm
BARS = 16
L = BAR * BARS
mix = np.zeros((int(SR * (L + 4)), 2))
drones = [(38, 45), (38, 45), (43, 50), (38, 45), (39, 46), (38, 45), (43, 48), (38, 45)]
for b in range(BARS):
    lo, hi = drones[(b // 2) % len(drones)]
    if b % 2 == 0:
        env_len = BAR * 2 + 1.5
        t = np.arange(int(SR * env_len)) / SR
        env = np.minimum(t / 1.8, 1) * np.minimum((env_len - t) / 1.8, 1)
        place(mix, pad(hz(lo), env_len) * env, b * BAR, 0.5, -0.15)
        place(mix, pad(hz(hi), env_len) * env, b * BAR, 0.32, 0.15)
        place(mix, pad(hz(hi + 12 + (4 if lo != 39 else 3)), env_len) * env, b * BAR, 0.1, 0.0)
# Mélodie pincée, clairsemée
motif = [0, 2, 1, 0, 4, 3, 2, 1, 0, 1, 2, 4, 5, 4, 2, 0]
for b in range(BARS):
    base = motif[b % len(motif)]
    for step, (off, beat) in enumerate([(0, 0.0), (2, 1.0), (4, 1.5), (1, 2.5), (0, 3.25)]):
        if rng.random() < 0.22 and step > 0:
            continue
        deg = (base + off) % 7
        octv = 12 if (base + off) >= 7 else 0
        note = SCALE[deg] + octv
        place(mix, pluck(hz(note), 3.2, 0.55), b * BAR + beat + rng.uniform(-0.012, 0.012),
              0.34 * (1.0 if step == 0 else 0.7), rng.uniform(-0.45, 0.45))
    if b % 4 == 3:  # petit arpège montant
        for i, deg in enumerate([0, 2, 4, 6, 7]):
            place(mix, pluck(hz(SCALE[deg % 7] + 12 + (12 if deg >= 7 else 0)), 2.5, 0.7),
                  b * BAR + 2.0 + i * 0.16, 0.2, -0.4 + i * 0.2)
# Tambour sur cadre, très discret
for b in range(BARS):
    for beat, g in [(0, 1.0), (2.5, 0.5), (3.0, 0.7)]:
        n = int(SR * 0.5); t = np.arange(n) / SR
        thump = np.sin(2 * np.pi * (70 * t - 30 * t * t)) * np.exp(-t * 14)
        place(mix, thump, b * BAR + beat, 0.16 * g)
mix = reverb(mix)
# Boucle sans couture : la queue (4 s) est repliée sur le début
n = int(SR * L)
tail = mix[n:]
mix[: len(tail)] += tail
save("theme_palais", mix[:n], 0.7)

# --- Carillon de la lumière dorée ---
x = np.zeros((int(SR * 6), 2))
for i, deg in enumerate([0, 2, 4, 7, 9, 11, 14]):
    f = hz(SCALE[deg % 7] + 12 * (1 + deg // 7))
    n = int(SR * 4); t = np.arange(n) / SR
    bell = (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t * 2)
            + 0.2 * np.sin(2 * np.pi * f * 3.02 * t) * np.exp(-t * 4)) * np.exp(-t * 1.3)
    bell[: int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR))
    place(x, bell, 0.15 + i * 0.19, 0.5, -0.6 + i * 0.2)
t = np.arange(len(x)) / SR
shimmer = pad(hz(86), 6, 0.01) * np.minimum(t / 1.5, 1) * np.exp(-np.maximum(t - 2, 0) * 0.9)
x[:, 0] += shimmer * 0.12; x[:, 1] += shimmer * 0.12
save("sfx_lumiere", reverb(x, 3.0, 0.5), 0.6)

# --- Ouverture du médaillon de Rachi ---
x = np.zeros((int(SR * 2.2), 2))
n = int(SR * 0.45); t = np.arange(n) / SR
noise = np.cumsum(rng.standard_normal(n)); noise -= np.linspace(noise[0], noise[-1], n)
whoosh = np.diff(noise, prepend=0) * np.sin(np.pi * t / 0.45) ** 2
place(x, whoosh / (np.max(np.abs(whoosh)) + 1e-9), 0, 0.25)
for i, m in enumerate([74, 81]):
    n = int(SR * 1.6); t = np.arange(n) / SR
    place(x, np.sin(2 * np.pi * hz(m) * t) * np.exp(-t * 3.5), 0.25 + i * 0.09, 0.5, -0.2 + i * 0.4)
save("sfx_medaillon", reverb(x, 1.6, 0.3), 0.5)
