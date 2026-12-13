# Sunset City Heist

FPS de braquage réaliste, par missions, années 60, dans le navigateur
(TypeScript, Vite, Three.js, Rapier, Web Audio). Manette PS5 en priorité.
Le document de conception complet est dans [`GAME_DESIGN.md`](GAME_DESIGN.md).

## Lancer le jeu

```bash
cd sunset-city-heist
npm install
npm run dev
```

Ouvrir l'adresse affichée (http://localhost:5173) dans **Safari** ou **Chrome**, brancher la
manette en USB ou Bluetooth, appuyer sur un bouton pour qu'elle soit détectée.

Les assets convertis (`public/assets/`, ~120 Mo) sont versionnés dans le dépôt. Pour les
régénérer depuis Poly Haven (long : une vingtaine de minutes) : `npm run assets`.

Version optimisée : `npm run build` puis `npm run preview`.

### Paramètres d'URL utiles

| Paramètre | Effet |
|---|---|
| `?mission=villa-castellane&time=night` | lance directement une mission (jour/nuit) |
| `?entry=mur-jardin` | choisit l'entrée |
| `?cam=salon` | place la caméra sur un point de vue nommé de la mission |
| `?quality=performance` | force le mode performance |
| `?shots` | mode capture (sans interface), utilisé par `tools/screenshots.mjs` |

## Captures du jalon 1

Dans [`docs/screenshots/`](docs/screenshots/) : la villa de jour et de nuit (terrasse, salon,
cheminée, galerie, bureau, vue sur la baie).

## Vérification visuelle

```bash
npm run dev                         # dans un terminal
node tools/screenshots.mjs          # captures jour + nuit dans shots-tmp/
```

## Organisation

```
src/
  core/      moteur : rendu, entrées, audio, physique, assets, réglages, boucle (Game, Session)
  player/    contrôleur FPS, mains gantées et lampe (vue FPS)
  world/     construction des décors, matériaux, sondes de lumière, ciel, paysage, végétation
  missions/  une mission = un dossier (voir src/missions/README.md)
  ui/        menus, HUD, écran de chargement, icônes PlayStation
  data/      dialogues (data/dialogues.json)
  ai/ systems/ hub/ vehicles/   jalons suivants (voir les README de chaque dossier)
tools/       pipeline d'assets et captures d'écran
```
