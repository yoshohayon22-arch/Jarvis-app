#!/usr/bin/env python3
"""Analyse les répliques (public/audio/sXX/*.mp3) et écrit src/data/audio.json.

Pour chaque fichier : durée + ouverture de bouche (0..1) image par image à 30 i/s,
calculée sur l'énergie de la voix. Les scènes lisent ce fichier pour caler leur
durée sur les voix et animer les lèvres.
Nom des fichiers : sXX_NN_personnage.mp3
"""
import json, os, subprocess, glob
import numpy as np

FPS = 30
SR = 24000
ROOT = os.path.join(os.path.dirname(__file__), "..")
out = {}
for path in sorted(glob.glob(os.path.join(ROOT, "public", "audio", "s*", "*.mp3"))):
    pcm = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-ac", "1", "-ar", str(SR),
                          "-f", "s16le", "-"], check=True, capture_output=True).stdout
    x = np.frombuffer(pcm, "<i2").astype(np.float64) / 32768
    hop = SR // FPS
    n = int(np.ceil(len(x) / hop))
    x = np.pad(x, (0, n * hop - len(x)))
    rms = np.sqrt((x.reshape(n, hop) ** 2).mean(1))
    ref = np.percentile(rms, 95) + 1e-9
    m = np.clip((rms / ref - 0.08) / 0.92, 0, 1) ** 0.6
    # lissage léger : attaque rapide, relâchement doux
    sm = np.zeros(n)
    for i in range(n):
        prev = sm[i - 1] if i else 0
        sm[i] = m[i] if m[i] > prev else prev * 0.55 + m[i] * 0.45
    key = os.path.splitext(os.path.basename(path))[0]
    scene, idx, who = key.split("_", 2)
    out[key] = {
        "file": os.path.relpath(path, os.path.join(ROOT, "public")).replace(os.sep, "/"),
        "scene": scene, "speaker": who,
        "durationInFrames": n,
        "mouth": [round(float(v), 2) for v in sm],
    }
    print(key, n, "images")
# Répliques pas encore enregistrées (scripts/script.json) : durée estimée d'après le texte,
# pas de son, pour pouvoir quand même monter et vérifier les scènes.
script = json.load(open(os.path.join(os.path.dirname(__file__), "script.json"), encoding="utf-8"))
for key, line in script.items():
    if key in out:
        continue
    scene, idx, who = key.split("_", 2)
    n = int(round((len(line["text"]) / 14.0 + 0.4) * FPS))
    out[key] = {"file": "", "scene": scene, "speaker": who, "durationInFrames": n, "mouth": [], "pending": True}
    print(key, n, "images (EN ATTENTE : pas de voix)")
os.makedirs(os.path.join(ROOT, "src", "data"), exist_ok=True)
with open(os.path.join(ROOT, "src", "data", "audio.json"), "w") as f:
    json.dump(out, f, separators=(",", ":"))
