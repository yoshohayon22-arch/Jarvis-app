# Ajouter une mission

Une mission est **un dossier** dans `src/missions/<id>/`. Le moteur le découvre tout seul
(`registry.ts` scanne les dossiers au moment de la compilation) : on n'ajoute **jamais**
de code dans le moteur pour créer une mission.

```
src/missions/
  types.ts              contrat moteur ↔ mission (à lire en premier)
  registry.ts           découverte automatique
  villa-castellane/     mission 1 (exemple complet)
    mission.json        données : titre, heures, entrées, objectifs, gardes, score…
    mission.ts          construction de la scène et événements propres à la mission
```

## 1. `mission.json` — les données

Champs obligatoires (voir `MissionData` dans `types.ts`) :

| Champ | Rôle |
|---|---|
| `id` | identique au nom du dossier |
| `order` | numéro de la mission dans la campagne |
| `title`, `location`, `objective` | textes affichés (menu, chargement, pause, plan) |
| `intro` | identifiants de répliques jouées au début (`src/data/dialogues.json`) |
| `times.day` / `times.night` | ciel (HDRI, position du soleil/de la lune, intensités, brouillard), lumières intérieures allumées ou non, nombre de gardes et de civils |
| `entries` | au moins 3 entrées : `id`, libellé, description, heures possibles, point d'apparition `spawn` |
| `exfil` | moyens de fuite |
| `rooms` | pièces : `id`, libellé, `rect` `[x0, z0, x1, z1]` pour le plan (pavé tactile) |

Les autres champs (objectifs, coffre, rondes des gardes, caméras, score, indices pour Harlow)
sont libres et lus par les systèmes de jeu au fur et à mesure des jalons.

## 2. `mission.ts` — la scène

Exporter par défaut un objet `MissionModule` :

```ts
import type { MissionModule } from '../types';

const mission: MissionModule = {
  // Matériaux de la bibliothèque (src/world/Materials.ts) à précharger.
  materials: ['marble', 'plaster', 'glass'],
  // Paysage autour (facultatif) : terrain plat du lieu, mer, ville au loin.
  landscape: { plateau: 0, lot: [-60, -45, 60, 25], seaLevel: -150, seaAzimuth: 180 },

  async build(ctx) {
    const b = ctx.builder;
    b.zone('hall', [-6, -1, -14], [2, 3.4, -8]);          // pièce = zone de lumière
    b.box('marble', 'hall', [-6, 0, -14], [2, 0.15, -8]);  // sol (collision incluse)
    b.wallX(-14, -6, 2, { y0: 0, y1: 3.4, neg: ['stone', 'outside'], pos: ['plaster', 'hall'],
      openings: [{ c: -2, w: 1.9, y0: 0.15, y1: 2.75, kind: 'door', leaf: 1.2 }] });
    ctx.props.place('sofa_02', { pos: [0, 0.15, -10], rotY: Math.PI });  // modèle GLB
    ctx.probes.push({ zone: 'hall', pos: [-2, 1.6, -11] });              // lumière indirecte
  },

  surfaceAt: (x, z, zone) => (zone === 'hall' ? 'stone' : 'grass'),   // bruits de pas
  viewpoints: { entree: { pos: [0, 0.15, -16], yaw: 0 } },            // captures / débogage
};
export default mission;
```

Outils fournis dans `ctx` :

- **`builder`** (`world/Builder.ts`) : sols, murs avec portes / fenêtres / baies vitrées,
  boîtes. UV en coordonnées monde (motifs à l'échelle réelle) et fusion par
  (matériau, pièce) : quelques dizaines d'appels de dessin pour un bâtiment entier.
- **`props`** (`world/Props.ts`) : modèles GLB du manifeste, instanciés automatiquement à
  partir de 3 exemplaires, LOD si `lodDistance`, collision par boîte orientée.
- **`vegetation`** : palmiers, cyprès, haies procéduraux.
- **`probes`** : une sonde par pièce = lumière indirecte et reflets précalculés au chargement.
- **`addLight(light)`** : lumières dynamiques (les garder peu nombreuses : ~10 la nuit).
- `scene`, `physics`, `lib` (matériaux), `assets`, `data`, `time`, `quality`.

## 3. Assets

Ajouter les identifiants Poly Haven (ou autres sources CC0) dans `tools/assets.config.mjs`,
lancer `npm run assets`, puis noter la source et la licence dans `ASSETS.md`.

## 4. Vérifier

```bash
npm run dev
node tools/screenshots.mjs --mission <id> --cams <points de vue>
```

Le jeu doit charger sans erreur dans la console. Les ressources de la mission sont libérées
en la quittant (`Session.dispose()`).
