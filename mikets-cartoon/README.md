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
| Yossef (ép. 1-2) | Léonard Doré - Story Narrator | iOmUodMbuSf0s2gWzXHB (désactivée par son auteur depuis) |
| Yossef (ép. 4) | Eliott - Chill | NzGxk2agdd6IuJsT5wZk |
| Rachi | Philippe - Calm and Refined | QuQObG8pZ7vgmU2F2RSB |
| Rabbi Yehouda (ép. 2) | Olivier D - Old man for cartoon & animation | GFj5Qf6cNQ3Lgp8VKBwc |
| Rabbi Yossé ben Dourmaskit (ép. 2) | Zion Aquila - Deep, Aged, Warm | t2969wgUwHbBoVCZNHRU |

## État du film

Les dix scènes (S00 à S09) sont animées, une composition par scène et par format
(`S00-16x9`, `S00-9x16`, …), plus deux montages : `Film-…` (tout) et `Partie1-…` (scènes 0 à 4).

Rendu : `npm run render -- Partie1`, `npm run render -- Film` ou `npm run render -- S07`.

Toutes les voix sont enregistrées (32 répliques, plus les 4 de la scène 1). Si un MP3 venait
à manquer, `npm run audio` lui donne une durée estimée d'après `scripts/script.json` et la
scène reste muette à cet endroit, ce qui permet de monter avant d'avoir toutes les voix.

## Épisode 2 (Bérechit 41, 39-52)

Code dans `src/ep2/` : scènes `E2S00` à `E2S08` (rappel en fresques, « personne n'est sage comme toi »,
l'anneau, le deuxième char et « Avrekh », « sans toi personne ne bouge », Tsafenat Panéa'h et Asnath,
les greniers, Menaché et Éphraïm, la leçon). Décors et accessoires : `sets.tsx`, `props.tsx`,
`procession.tsx`, `common.tsx`. Les deux sages du Midrach apparaissent dans le médaillon (`cast: 'sage0' | 'sage1'`).

Voix : 39 répliques dans `public/audio/e2s00` … `e2s08` (clés `e2s…` de `scripts/script.json`).
Bruitages : `python3 scripts/make_sfx_ep2.py`.

Rendu : `npm run render -- Ep2` (film entier, environ 7 min 08) ou `npm run render -- E2S05` (une scène).

## Épisode 4 (Bérechit 42, 19 – 43, 15)

L'épisode 3 (41, 53 – 42, 18) n'est pas encore fait.

Code dans `src/ep4/` : scènes `E4S00` à `E4S11` (rappel, le marché de Yossef, « nous sommes coupables »,
les larmes de Yossef et Chimon gardé, l'argent dans le sac, le récit à Yaakov, « vous m'avez privé de mes
enfants », la famine continue, la garantie de Yehouda, le cadeau et l'argent double, la prière de Yaakov,
le départ et la leçon). Personnages : `characters.tsx` (`Hebrew`, `FAMILY` : chaque frère a sa couleur de
manteau). Décors : `sets.tsx` (tente de Canaan, auberge de nuit, entrepôt, route du désert). Accessoires :
`props.tsx`, icônes des commentaires : `icons.tsx`.

Voix : 68 répliques dans `public/audio/e4s00` … `e4s11`. Nouvelles voix :

| Personnage | Voix | voice_id |
| --- | --- | --- |
| Yaakov | Voix grand père | t4fHUMAMZxaaV2inHOnb |
| Yehouda | Baptiste | sPMRpyUXHVZo5cFhkrBL |
| Reouven | Romain | IcwCKufwWtWEBFbnNWbF |
| Lévi | Zak | xU6On3LjUXqeTQyn96xT |
| Les frères | Max Doré (+ Jean et Gabriel mixés pour le chœur) | Xy5q4w05TJGcKXPWeWoz |

Musique : le thème du palais, et un thème plus grave pour les scènes chez Yaakov (E4S05 à E4S10),
avec fondus enchaînés (`python3 scripts/make_music_ep4.py`).

Rendu : `npm run render -- Ep4` (film entier, environ 12 min), ou en deux parties pour WhatsApp :
`Ep4a` (scènes 0 à 6) et `Ep4b` (scènes 7 à 11).
