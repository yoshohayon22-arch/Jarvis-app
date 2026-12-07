#!/usr/bin/env python3
"""Effets sonores de l'épisode 2, synthétisés (originaux, libres de droits) : public/music/*.mp3"""
import subprocess, wave, os
import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "music")
rng = np.random.default_rng(7)

def hz(m): return 440.0 * 2 ** ((m - 69) / 12)

def save(name, x, peak=0.8):
    x = x / (np.max(np.abs(x)) + 1e-9) * peak
    wav = os.path.join(OUT, name + ".wav")
    with wave.open(wav, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-b:a", "160k", os.path.join(OUT, name + ".mp3")], check=True)
    os.remove(wav); print("ok", name)

def reverb(x, seconds=1.8, mix=0.3):
    n = int(SR * seconds); t = np.arange(n) / SR
    ir = np.stack([rng.standard_normal(n), rng.standard_normal(n)], 1) * np.exp(-t * 3.5)[:, None]
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    wet = np.stack([np.fft.irfft(np.fft.rfft(x[:, c], size) * np.fft.rfft(ir[:, c], size), size)[: len(x)] for c in range(2)], 1)
    wet /= np.max(np.abs(wet)) + 1e-9
    return x * (1 - mix) + wet * mix * np.max(np.abs(x))

def place(mix, sig, at, gain=1.0, pan=0.0):
    i = int(at * SR); sig = sig[: max(0, len(mix) - i)]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    mix[i:i + len(sig), 0] += sig * gain * l; mix[i:i + len(sig), 1] += sig * gain * r

def brass(f, dur):
    t = np.arange(int(SR * dur)) / SR
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(t / 0.3, 1)
    x = sum((1 / h ** 0.9) * np.sin(2 * np.pi * f * h * vib * t) for h in range(1, 12))
    env = np.minimum(t / 0.04, 1) * np.minimum((dur - t) / 0.08, 1)
    return np.tanh(x * 0.8) * env

# Fanfare de deux trompettes (D majeur, arpège + note tenue)
x = np.zeros((int(SR * 3.6), 2))
for i, (m, at, d) in enumerate([(62, 0, 0.22), (66, 0.24, 0.22), (69, 0.48, 0.22), (74, 0.72, 1.6), (69, 2.4, 0.18), (74, 2.6, 0.9)]):
    place(x, brass(hz(m), d), at, 0.5, -0.3)
    place(x, brass(hz(m - 5 if i == 3 else m), d), at + 0.015, 0.35, 0.3)
save("sfx_trompettes", reverb(x, 2.2, 0.35), 0.7)

# Murmure de la foule (bruit filtré modulé)
n = int(SR * 4)
x = np.zeros((n, 2))
for c in range(2):
    noise = rng.standard_normal(n)
    sm = np.convolve(noise, np.ones(30) / 30, mode="same")
    sm -= np.convolve(sm, np.ones(400) / 400, mode="same")
    mod = 0.6 + 0.4 * np.sin(np.arange(n) / SR * 2 * np.pi * (1.7 + c * 0.6))
    env = np.minimum(np.arange(n) / (SR * 0.6), 1) * np.minimum((n - np.arange(n)) / (SR * 1.2), 1)
    x[:, c] = sm * mod * env
save("sfx_foule", x, 0.45)

# Ovation (foule qui acclame)
n = int(SR * 4.5); x = np.zeros((n, 2))
for c in range(2):
    noise = rng.standard_normal(n)
    sm = np.convolve(noise, np.ones(8) / 8, mode="same")
    env = np.minimum(np.arange(n) / (SR * 0.4), 1) * np.exp(-np.maximum(np.arange(n) / SR - 1.8, 0) * 1.2)
    x[:, c] = sm * env * (0.8 + 0.2 * np.sin(np.arange(n) / SR * 9))
save("sfx_ovation", reverb(x, 1.2, 0.3), 0.5)
