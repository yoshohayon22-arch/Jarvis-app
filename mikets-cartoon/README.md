# Mikets — dessin animé 2D (Remotion)

Bérechit 41, 15-38 avec Rachi. Script : https://claude.ai/artifact/5VxVMPkHPJtfRJp1sPKfyf

État : **scène 1 seule**, pour valider le style avant les scènes 0 et 2 à 9.

## Commandes

```bash
npm install
npm run studio            # aperçu interactif
npm run audio             # réanalyse public/audio/sXX/*.mp3 -> src/data/audio.json (durées + lèvres)
npm run render -- S01     # out/S01-{16x9,9x16}-HD.mp4 + versions 720p WhatsApp
```

## Organisation

- `src/scenes/SceneXX.tsx` : une composition par scène, en 1920×1080 et 1080×1920 (30 i/s).
  Même animation ; seules les clés de caméra changent selon le format.
- `src/lib/timeline.ts` : étapes `action` / `line` / `rachi`. La durée suit les voix ;
  pendant `rachi` le décor se fige.
- `src/components/RachiMedallion.tsx` : le médaillon, un seul composant réutilisé à chaque commentaire.
- `src/components/NameBubble.tsx` : petites bulles de présentation des personnages (police Fredoka, OFL).
- `src/components/` : personnages SVG découpés (tête, bras, yeux, bouche), décor, lumière dorée.
- `public/audio/sXX/sXX_NN_personnage.mp3` : une piste ElevenLabs par réplique.
- `scripts/make_music.py` : musique et effets synthétisés par le script (originaux, libres de droits).

## Voix ElevenLabs (modèle eleven_v4)

| Personnage | Voix | voice_id |
| --- | --- | --- |
| Pharaon | Olivier - Smooth and Commanding | gO1r4MmLnceuxMZ8USun |
| Yossef | Léonard Doré - Story Narrator | iOmUodMbuSf0s2gWzXHB |
| Rachi | Philippe - Calm and Refined | QuQObG8pZ7vgmU2F2RSB |

## État du film

Les dix scènes (S00 à S09) sont animées, une composition par scène et par format
(`S00-16x9`, `S00-9x16`, …), plus deux montages : `Film-…` (tout) et `Partie1-…` (scènes 0 à 4).

Rendu : `npm run render -- Partie1`, `npm run render -- Film` ou `npm run render -- S07`.

**Voix manquantes.** Le quota ElevenLabs s'est épuisé en cours de route : les scènes 0 à 4
ont toutes leurs voix ; il manque 18 répliques (s05_02, s05_04, s06_02, toute la scène 7,
la 8 et la 9). Leur texte et leur voix sont dans `scripts/script.json`.
Tant qu'un MP3 manque, `npm run audio` lui donne une durée estimée et la scène reste muette
à cet endroit (lèvres animées « à vide »). Pour finir :

1. générer chaque réplique manquante et la poser dans `public/audio/sXX/<clé>.mp3` ;
2. ajouter ses repères de mots dans `src/data/words.json` (facultatif : sans eux, les gestes
   se calent sur une proportion de la durée) ;
3. `npm run audio`, puis `npm run render -- Film`.
