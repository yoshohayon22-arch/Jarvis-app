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

Le jeu se joue entièrement au clavier-souris **ou** à la manette PS5 (DualSense, en USB ou Bluetooth). Les icônes à l'écran suivent le dernier périphérique touché.

| Action | Clavier-souris | Manette PS5 |
|---|---|---|
| Se déplacer | ZQSD (AZERTY) ou WASD (QWERTY) / flèches | Stick gauche (analogique : à moitié = marcher lentement) |
| Caméra | Souris (cliquer dans le jeu pour la capturer) · molette = zoom | Stick droit |
| Courir | Maj (maintenue) | L3 (clic du stick gauche ; s'arrête quand on lâche le stick) |
| Sauter | Espace | ✕ |
| S'accroupir (discrétion) | C | ○ |
| Vue 1re / 3e personne | V | △ |
| Johnny ajuste son fedora | T | R3 |
| Menu pause et réglages | Échap ou P | Options |
| Afficher / masquer l'aide | H | Create |
| Images par seconde | F3 | — |
| Interagir / monter en voiture | E | □ — *jalon 3* |
| Plan de la ville | M | Pavé tactile — *jalon 2* |
| Viser · tirer · changer d'arme | clic droit · clic gauche · 1 / 2 | L2 · R2 · L1 / R1 — *jalon 7* |
| Roue de commandes de Tony | Tab | Croix directionnelle — *jalon 5* |

ZQSD et WASD marchent sans réglage : le jeu lit la *position* des touches, pas la lettre.

**Brancher la manette** : reliez la DualSense en USB (ou appairez-la en Bluetooth dans les réglages du Mac), puis appuyez sur un de ses boutons une fois la page ouverte : le navigateur ne la signale qu'à ce moment-là. Un badge « Manette PS5 » apparaît en haut à droite. Débrancher la manette en jeu met la partie en pause.

**Menu pause** (navigable à la manette, au clavier ou à la souris) : vue 1re/3e personne, sensibilité de la caméra, inversion de l'axe vertical, zone morte des sticks, vibrations, aide à l'écran. Les réglages sont gardés dans le navigateur.

Les vibrations fonctionnent dans Chrome et Edge (pas encore dans Safari ni Firefox) : à l'atterrissage d'un grand saut pour l'instant, puis pendant les tirs, les chocs en voiture et les alarmes aux jalons suivants.

## Ce qui existe (jalon 1)

- Un pâté de maisons du centre-ville coupé par une ruelle, entouré de 4 rues et des façades d'en face : Diamond Row (avec son diamant géant qui tourne), la banque à colonnes, Molly's Diner, le cinéma Royale (marquise à ampoules), l'Hôtel Coral, le commissariat du 1er district, la Sunset Gazette…
- Rendu cartoon : matériaux toon à 3 paliers, contours dessinés par un post-traitement (profondeur + normales), coucher de soleil avec ombres longues, brouillard chaud et silhouettes de gratte-ciel à l'horizon.
- Johnny en style « Formes fortes » : triangle inversé (épaules très larges, taille de guêpe, longues jambes fines), tête en médiator au menton pointu, grosses mains, gros yeux, sourire en coin et clins d'œil. Costume bleu nuit à rayures, chemise blanche, cravate fine, cheveux bruns en arrière, fedora à ruban porté penché.
- Animations : démarche chaloupée (il se déhanche, une main dans la poche), course, saut, atterrissage, accroupi, geste du chapeau, et sa **pose de référence** quand il attend : jambes croisées, main dans la poche, l'autre au bord du fedora.
- Caméra au choix : 3e personne lissée (se rapproche quand un mur s'interpose) ou 1re personne, avec bascule à tout moment.
- Manette PS5 complète, branchement et débranchement à chaud, zone morte réglable, vibrations, menus navigables à la manette.
- Rues barrées par des barrières de travaux en bordure de carte : la suite de la ville arrive au jalon 2.

## Architecture

```
src/
  main.ts                 démarrage (polices, physique, ville, affiche-titre)
  core/                   moteur : boucle de jeu, rendu toon, physique, caméra, textures,
                          entrées (Input = actions de jeu, Gamepad = DualSense), réglages
  world/                  ville : bâtiments, fenêtres, mobilier, ciel, éclairage
  player/                 Johnny : modèle + animations, contrôleur de déplacement
  vehicles/               modèle de voiture vintage (conduisible au jalon 3)
  ui/                     interface HTML/CSS (chargement, affiche, HUD, menu pause, icônes PS)
  data/                   palette, réglages, plan du centre-ville
```

Les dossiers `police/`, `heists/`, `missions/` et `crew/` prévus par le game design seront créés aux jalons concernés.

**Modifier la ville** : le plan est décrit dans `src/data/downtown.ts`. Chaque bâtiment est une simple ligne de données (emprise, hauteur, couleurs, style, enseigne, store). Changez un texte ou une couleur, et le jeu se recharge tout seul.

### Choix techniques

- **Contours cartoon en post-traitement** plutôt qu'en « coque inversée » : ils marchent aussi sur les objets instanciés et les palmes, pour un coût fixe.
- **Décors fusionnés** (`StaticBatcher`) et **instanciation** (fenêtres, palmiers, lampadaires, marquages) : environ 150 appels de dessin par passe pour toute la ville.
- **Physique à pas fixe** (60 Hz) avec interpolation à l'affichage : même comportement quel que soit l'écran (60 ou 120 Hz).
- **Entrées par « actions »** : le jeu demande `pressed('jump')`, jamais une touche. Ajouter ou changer une commande se fait dans `src/core/Input.ts` uniquement.
- **Manette lue par la Gamepad API** (correspondance « standard » de Chrome, Edge et Safari), zone morte radiale, course activée par L3.
- **Aucun fichier 3D externe** pour l'instant : tout est généré par le code, donc rien à télécharger et tout est dans la palette.
