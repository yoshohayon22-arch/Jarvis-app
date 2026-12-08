# Sources des assets

Règle : uniquement des paquets npm connus et des assets sous licence libre (CC0 de préférence).
Chaque asset ajouté au projet doit être listé ici avec sa source et sa licence.

## Polices

| Asset | Source | Licence | Usage |
|---|---|---|---|
| Bungee (David Jonathan Ross) | npm `@fontsource/bungee` (Google Fonts) | SIL Open Font License 1.1 | Titres, logo, enseignes de la ville |
| Righteous (Astigmatic) | npm `@fontsource/righteous` (Google Fonts) | SIL Open Font License 1.1 | Textes de l'interface |

Les polices sont empaquetées par Vite : aucun appel réseau à Google pendant le jeu.

## Modèles 3D, textures, sons

**Jalon 1 : aucun fichier externe.** Tout est généré par le code :

- Johnny, les bâtiments, les voitures vintage, les palmiers et le mobilier urbain sont construits à partir de formes géométriques Three.js (`src/player/JohnnyModel.ts`, `src/world/`, `src/vehicles/`).
- Les textures (enseignes, stores rayés, tissu à rayures, dalles, asphalte, vitres) sont dessinées dans un `<canvas>` (`src/core/CanvasTextures.ts`).

Sources libres envisagées pour la suite (musique, sons, modèles plus détaillés) : Kenney (CC0), Quaternius (CC0), Poly Pizza (filtrer CC0), freesound.org (filtrer CC0).
