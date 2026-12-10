# Roll Rush (nom provisoire)

Jeu de course infinie sur rollers, en 3D (Three.js), jouable dans le navigateur sur MacBook, iPhone et à la manette.
Projet indépendant de l’app Friyday : il a son propre `package.json`.

## Lancer le jeu

```bash
cd roll-rush
npm install
npm run dev        # http://localhost:5173 (et l’adresse réseau affichée, pour l’iPhone sur le même Wi-Fi)
npm run build      # version finale dans dist/ (fichiers statiques, à ouvrir via n’importe quel hébergeur)
```

## Contrôles

| Action | Clavier | iPhone | Manette |
|---|---|---|---|
| Changer de couloir | ← → (ou A/D, Q/D) | glisser à gauche / droite | stick ou croix |
| Sauter, double saut | ↑ ou Espace (deux fois) | glisser vers le haut | A |
| Glissade (ou chute rapide en l’air) | ↓ | glisser vers le bas | B |
| Figure en l’air | X ou Maj | toucher l’écran pendant un saut | X |
| Pause | Échap ou P | bouton ❚❚ | Start |

## Ce qui est fait

**Étape 1 — prototype** : Genève, 3 couloirs, saut, double saut, glissade, hauteurs (toits des trams, voitures, rampes), obstacles, objets, créature, score.

**Étape 2 — Version 1** :
- 3 mondes : Genève (électro), Ville rétro années 60 (funk / hip-hop), Jungle (orchestral), chacun avec ses décors, obstacles, objets et sa musique.
- 3 personnages (Lou, Sami, Jade — noms provisoires) avec 3 tenues chacun.
- Power-ups : super saut, vol (avec pièces en l’air), score x2 — durées améliorables en boutique.
- Figures en l’air (360, backflip, grab, corkscrew, heelflip) et grinds sur les rambardes, avec jauge de combo et multiplicateur (jusqu’à x5). Atterrir au milieu d’une figure la fait rater et casse le combo.
- Créature « Tictac » (monstre-horloge) : après un choc léger elle se rapproche ; un deuxième choc rapproché ou un choc frontal contre un véhicule met fin à la partie.
- Menu complet : jouer, mondes, personnages, boutique, récompenses (bonus quotidien + niveaux XP), trophées (12), réglages (langue FR/EN, volumes, qualité graphique).
- Sauvegarde locale (localStorage), meilleur score personnel, pas de pub, pas d’achat réel.
- Sons et musiques générés en direct (Web Audio), aucun fichier à télécharger.

**En avance sur la V1.5** : zones bonus (passages remplis d’objets, musique chiptune).

## Pas encore fait (prochaines étapes du document)

- V1.5 : changement d’époque par portail, course sur les murs, phases de boss, tunnels et grottes.
- V2 : vrais modèles 3D (Meshy), saisons et fêtes, coffres, défis de la semaine, missions.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `src/main.js` | Rendu, menus, boutique, récompenses, trophées, enchaînement des parties |
| `src/game.js` | Une partie : physique, collisions, figures, combos, créature, caméra, effets |
| `src/track.js` | Génération infinie de la piste (motifs d’obstacles, pièces, power-ups, zones bonus) |
| `src/worlds.js` | Les 3 mondes : couleurs, musique, décors |
| `src/builders.js` | Tous les modèles 3D construits en code (à remplacer par les modèles Meshy) |
| `src/audio.js` | Bruitages et musiques synthétisés |
| `src/input.js` | Clavier, tactile, manette |
| `src/save.js`, `src/i18n.js` | Sauvegarde locale, textes FR/EN |

Pour remplacer un modèle par un modèle Meshy (format `.glb`), il suffit de changer la fonction correspondante dans `builders.js` (par exemple `buildCharacter`, `buildTram`, `buildCollectible`) pour qu’elle renvoie le modèle chargé avec `GLTFLoader`.
