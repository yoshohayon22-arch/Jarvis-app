# Sunset City 🌴

Jeu de braquage open world en 3D cartoon, jouable dans le navigateur. Johnny Ace, gentleman cambrioleur des années 60, dans une ville inspirée de Las Vegas et Miami.

- Game design complet : [`GAME_DESIGN.md`](GAME_DESIGN.md)
- Sources des assets : [`ASSETS.md`](ASSETS.md)
- Stack : TypeScript · Vite · Three.js · Rapier (physique)

## Lancer le jeu

Prérequis : Node.js 20 ou plus récent.

```bash
cd sunset-city
npm install
npm run dev
```

Puis ouvrir http://localhost:5173 dans Chrome, Safari ou Firefox.

Autres commandes : `npm run build` (version optimisée dans `dist/`), `npm run preview` (tester cette version), `npm run typecheck`.

## Commandes

| Touche | Action |
|---|---|
| ZQSD (AZERTY) ou WASD (QWERTY) / flèches | Se déplacer |
| Maj | Courir |
| Espace | Sauter |
| Souris | Tourner la caméra (cliquer dans le jeu pour la capturer) |
| Molette | Zoom |
| T | Johnny ajuste son fedora |
| H | Afficher / masquer l'aide |
| F3 | Images par seconde + appels de dessin |
| Échap | Libérer la souris |

ZQSD et WASD marchent sans réglage : le jeu lit la *position* des touches, pas la lettre.

## Ce qui existe (jalon 1)

- Un pâté de maisons du centre-ville coupé par une ruelle, entouré de 4 rues et des façades d'en face : Diamond Row (avec son diamant géant qui tourne), la banque à colonnes, Molly's Diner, le cinéma Royale (marquise à ampoules), l'Hôtel Coral, le commissariat du 1er district, la Sunset Gazette…
- Rendu cartoon : matériaux toon à 3 paliers, contours dessinés par un post-traitement (profondeur + normales), coucher de soleil avec ombres longues, brouillard chaud et silhouettes de gratte-ciel à l'horizon.
- Johnny avec son design définitif (costume bleu nuit à rayures, chemise blanche, cravate fine, cheveux bruns en arrière, fedora à ruban, sourire en coin), animé : marche, course, saut, atterrissage, respiration, geste du chapeau.
- Caméra 3e personne lissée, qui se rapproche quand un mur s'interpose.
- Rues barrées par des barrières de travaux en bordure de carte : la suite de la ville arrive au jalon 2.

## Architecture

```
src/
  main.ts                 démarrage (polices, physique, ville, affiche-titre)
  core/                   moteur : boucle de jeu, rendu toon, physique, entrées, caméra, textures
  world/                  ville : bâtiments, fenêtres, mobilier, ciel, éclairage
  player/                 Johnny : modèle + animations, contrôleur de déplacement
  vehicles/               modèle de voiture vintage (conduisible au jalon 3)
  ui/                     interface HTML/CSS (chargement, affiche, HUD)
  data/                   palette, réglages, plan du centre-ville
```

Les dossiers `police/`, `heists/`, `missions/` et `crew/` prévus par le game design seront créés aux jalons concernés.

**Modifier la ville** : le plan est décrit dans `src/data/downtown.ts`. Chaque bâtiment est une simple ligne de données (emprise, hauteur, couleurs, style, enseigne, store). Changez un texte ou une couleur, et le jeu se recharge tout seul.

### Choix techniques

- **Contours cartoon en post-traitement** plutôt qu'en « coque inversée » : ils marchent aussi sur les objets instanciés et les palmes, pour un coût fixe.
- **Décors fusionnés** (`StaticBatcher`) et **instanciation** (fenêtres, palmiers, lampadaires, marquages) : environ 150 appels de dessin par passe pour toute la ville.
- **Physique à pas fixe** (60 Hz) avec interpolation à l'affichage : même comportement quel que soit l'écran (60 ou 120 Hz).
- **Aucun fichier 3D externe** pour l'instant : tout est généré par le code, donc rien à télécharger et tout est dans la palette.
