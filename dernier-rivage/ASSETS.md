# Assets — sources et licences

Tout ce qui est listé ici est libre de droits. Rien de protégé n'est utilisé.

## Textures (Poly Haven — licence CC0)

Téléchargées en 1k (JPG) par `npm run assets` (`scripts/fetch-assets.mjs`) dans `public/assets/textures/`.
Pour chaque texture : couleur (`_diff.jpg`) et relief (`_nor.jpg`, normale OpenGL).

| Fichier | Usage dans le jeu | Source |
| --- | --- | --- |
| `sand_01` | plages, fond du lagon | https://polyhaven.com/a/sand_01 |
| `brown_mud_leaves_01` | sol de la jungle | https://polyhaven.com/a/brown_mud_leaves_01 |
| `leafy_grass` | clairières, herbe | https://polyhaven.com/a/leafy_grass |
| `rock_face` | falaises, montagne | https://polyhaven.com/a/rock_face |
| `burned_ground_01` | sol volcanique | https://polyhaven.com/a/burned_ground_01 |
| `palm_tree_bark` | troncs de palmiers | https://polyhaven.com/a/palm_tree_bark |
| `bark_brown_02` | troncs des arbres de jungle | https://polyhaven.com/a/bark_brown_02 |
| `mossy_rock` | rochers | https://polyhaven.com/a/mossy_rock |

Licence : CC0 1.0 (domaine public) — https://polyhaven.com/license

## Créé par le code du projet (aucune source externe)

- **Île** : relief, biomes, rivière — générés de façon déterministe (`src/world/island.ts`).
- **Végétation** : formes des palmiers, arbres, bananiers, fougères, buissons, herbe, et leurs textures de feuilles dessinées sur canvas (`src/world/foliage.ts`).
- **Océan, ciel, étoiles, lune, pluie, feu** : shaders et géométries du projet.
- **Objets, outils et constructions (phase 2)** : pierres, lianes, palmes, bambous, taros, crabes (`src/world/items.ts`), couteau et hache tenus en main (`src/player/hands.ts`), abri, cabane en bambou et collecteur de pluie (`src/world/campFx.ts`) — géométries du projet, sans modèle ni texture externe.
- **Bolt et l'épave (phase 3)** : le robot et ses pièces détachées (`src/robot/boltFx.ts`), le voilier coulé et ses débris (`src/world/wreck.ts`), les balises du scan — géométries du projet. Les bips de Bolt sont synthétisés en direct (`src/audio/audio.ts`).
- **Sons** : vagues, vent, feuillage, pluie, rivière, feu, grillons, oiseaux, grenouilles, pas — synthétisés en direct avec WebAudio (`src/audio/audio.ts`). Aucun fichier audio n'est livré.

## Sons enregistrés (optionnel, pas encore présents)

Si des fichiers sont déposés dans `public/assets/audio/` (`ocean.mp3`, `jungle.mp3`, `nuit.mp3`, `pluie.mp3`, `feu.mp3`, `riviere.mp3`), le jeu les utilise à la place de la synthèse. Chaque fichier ajouté devra être noté ici avec sa source et sa licence.

## Sources prévues mais non utilisées

- ambientCG (CC0) : inaccessible depuis l'environnement de développement, donc rien n'en provient pour l'instant.
