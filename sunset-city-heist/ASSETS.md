# ASSETS — sources et licences

Règle du projet : uniquement des assets sous licence libre, CC0 de préférence. Chaque asset téléchargé est listé ici avec sa source et sa licence. Les fichiers sont produits par `npm run assets` (`tools/fetch-assets.mjs`, liste dans `tools/assets.config.mjs`) : téléchargement depuis Poly Haven, conversion des textures en **KTX2 (Basis Universal)**, des modèles en **GLB compressé Meshopt** avec textures KTX2, simplification automatique au-delà de 40 000 triangles, et version basse définition (LOD) pour les plus gros.

## Ciels HDRI (Poly Haven — CC0)

| Usage | Asset | Source | Licence |
|---|---|---|---|
| Jour | qwantani_late_afternoon_puresky | https://polyhaven.com/a/qwantani_late_afternoon_puresky | CC0 1.0 |
| Nuit | qwantani_night_puresky | https://polyhaven.com/a/qwantani_night_puresky | CC0 1.0 |

## Textures PBR (Poly Haven — CC0)

Couleur en KTX2 ETC1S (sRGB), normales en UASTC + RDO + Zstandard, rugosité/AO/métal (ARM) en ETC1S linéaire. 2K max pour les grandes surfaces, 1K pour le reste.

| Asset | Résolution | Source | Licence |
|---|---|---|---|
| terrazzo_tiles | 2k | https://polyhaven.com/a/terrazzo_tiles | CC0 1.0 |
| herringbone_parquet | 2k | https://polyhaven.com/a/herringbone_parquet | CC0 1.0 |
| marble_tiles | 2k | https://polyhaven.com/a/marble_tiles | CC0 1.0 |
| white_plaster_02 | 1k | https://polyhaven.com/a/white_plaster_02 | CC0 1.0 |
| stacked_stone_wall | 2k | https://polyhaven.com/a/stacked_stone_wall | CC0 1.0 |
| white_stucco | 1k | https://polyhaven.com/a/white_stucco | CC0 1.0 |
| teak_veneer | 1k | https://polyhaven.com/a/teak_veneer | CC0 1.0 |
| patio_tiles | 2k | https://polyhaven.com/a/patio_tiles | CC0 1.0 |
| black_walnut_veneer_01 | 1k | https://polyhaven.com/a/black_walnut_veneer_01 | CC0 1.0 |
| blue_floor_tiles_01 | 1k | https://polyhaven.com/a/blue_floor_tiles_01 | CC0 1.0 |
| aerial_grass_rock | 2k | https://polyhaven.com/a/aerial_grass_rock | CC0 1.0 |
| gravel_floor | 1k | https://polyhaven.com/a/gravel_floor | CC0 1.0 |
| leafy_grass | 2k | https://polyhaven.com/a/leafy_grass | CC0 1.0 |
| poly_wool_herringbone | 1k | https://polyhaven.com/a/poly_wool_herringbone | CC0 1.0 |
| brown_leather | 1k | https://polyhaven.com/a/brown_leather | CC0 1.0 |
| rock_wall_08 | 1k | https://polyhaven.com/a/rock_wall_08 | CC0 1.0 |
| palm_bark | 1k | https://polyhaven.com/a/palm_bark | CC0 1.0 |
| quatrefoil_jacquard_fabric | 1k | https://polyhaven.com/a/quatrefoil_jacquard_fabric | CC0 1.0 |
| coast_sand_01 | 1k | https://polyhaven.com/a/coast_sand_01 | CC0 1.0 |

## Modèles 3D (Poly Haven — CC0)

| Asset | LOD | Source | Licence |
|---|---|---|---|
| sofa_02 | — | https://polyhaven.com/a/sofa_02 | CC0 1.0 |
| jacaranda_tree | oui | https://polyhaven.com/a/jacaranda_tree | CC0 1.0 |
| modern_coffee_table_01 | — | https://polyhaven.com/a/modern_coffee_table_01 | CC0 1.0 |
| sofa_03 | — | https://polyhaven.com/a/sofa_03 | CC0 1.0 |
| mid_century_lounge_chair | — | https://polyhaven.com/a/mid_century_lounge_chair | CC0 1.0 |
| ArmChair_01 | — | https://polyhaven.com/a/ArmChair_01 | CC0 1.0 |
| Ottoman_01 | — | https://polyhaven.com/a/Ottoman_01 | CC0 1.0 |
| side_table_01 | — | https://polyhaven.com/a/side_table_01 | CC0 1.0 |
| modern_ceiling_lamp_01 | — | https://polyhaven.com/a/modern_ceiling_lamp_01 | CC0 1.0 |
| Television_01 | — | https://polyhaven.com/a/Television_01 | CC0 1.0 |
| mantel_clock_01 | — | https://polyhaven.com/a/mantel_clock_01 | CC0 1.0 |
| brass_vase_01 | — | https://polyhaven.com/a/brass_vase_01 | CC0 1.0 |
| brass_vase_03 | — | https://polyhaven.com/a/brass_vase_03 | CC0 1.0 |
| ceramic_vase_02 | — | https://polyhaven.com/a/ceramic_vase_02 | CC0 1.0 |
| throw_pillows_01 | — | https://polyhaven.com/a/throw_pillows_01 | CC0 1.0 |
| vintage_cabinet_01 | — | https://polyhaven.com/a/vintage_cabinet_01 | CC0 1.0 |
| tea_set_01 | — | https://polyhaven.com/a/tea_set_01 | CC0 1.0 |
| potted_plant_02 | — | https://polyhaven.com/a/potted_plant_02 | CC0 1.0 |
| potted_plant_04 | — | https://polyhaven.com/a/potted_plant_04 | CC0 1.0 |
| ClassicConsole_01 | — | https://polyhaven.com/a/ClassicConsole_01 | CC0 1.0 |
| dining_table | — | https://polyhaven.com/a/dining_table | CC0 1.0 |
| dining_chair_02 | — | https://polyhaven.com/a/dining_chair_02 | CC0 1.0 |
| Chandelier_01 | oui | https://polyhaven.com/a/Chandelier_01 | CC0 1.0 |
| wooden_table_02 | — | https://polyhaven.com/a/wooden_table_02 | CC0 1.0 |
| brass_candleholders | — | https://polyhaven.com/a/brass_candleholders | CC0 1.0 |
| wine_bottles_01 | — | https://polyhaven.com/a/wine_bottles_01 | CC0 1.0 |
| desk_lamp_arm_01 | — | https://polyhaven.com/a/desk_lamp_arm_01 | CC0 1.0 |
| GreenChair_01 | — | https://polyhaven.com/a/GreenChair_01 | CC0 1.0 |
| wooden_bookshelf_worn | — | https://polyhaven.com/a/wooden_bookshelf_worn | CC0 1.0 |
| fancy_picture_frame_01 | — | https://polyhaven.com/a/fancy_picture_frame_01 | CC0 1.0 |
| vintage_telephone_wall_clock | — | https://polyhaven.com/a/vintage_telephone_wall_clock | CC0 1.0 |
| vintage_grandfather_clock_01 | — | https://polyhaven.com/a/vintage_grandfather_clock_01 | CC0 1.0 |
| cigarette_case | — | https://polyhaven.com/a/cigarette_case | CC0 1.0 |
| vintage_lighter | — | https://polyhaven.com/a/vintage_lighter | CC0 1.0 |
| office_notepads | — | https://polyhaven.com/a/office_notepads | CC0 1.0 |
| round_spectacles | — | https://polyhaven.com/a/round_spectacles | CC0 1.0 |
| magnifying_glass_01 | — | https://polyhaven.com/a/magnifying_glass_01 | CC0 1.0 |
| marble_bust_01 | — | https://polyhaven.com/a/marble_bust_01 | CC0 1.0 |
| horse_statue_01 | — | https://polyhaven.com/a/horse_statue_01 | CC0 1.0 |
| bronze_whale_statue | — | https://polyhaven.com/a/bronze_whale_statue | CC0 1.0 |
| carved_wooden_elephant | — | https://polyhaven.com/a/carved_wooden_elephant | CC0 1.0 |
| antique_ceramic_vase_01 | — | https://polyhaven.com/a/antique_ceramic_vase_01 | CC0 1.0 |
| hanging_picture_frame_01 | — | https://polyhaven.com/a/hanging_picture_frame_01 | CC0 1.0 |
| fancy_picture_frame_02 | — | https://polyhaven.com/a/fancy_picture_frame_02 | CC0 1.0 |
| ClassicNightstand_01 | — | https://polyhaven.com/a/ClassicNightstand_01 | CC0 1.0 |
| hanging_picture_frame_02 | — | https://polyhaven.com/a/hanging_picture_frame_02 | CC0 1.0 |
| hanging_picture_frame_03 | — | https://polyhaven.com/a/hanging_picture_frame_03 | CC0 1.0 |
| ornate_mirror_01 | — | https://polyhaven.com/a/ornate_mirror_01 | CC0 1.0 |
| vintage_suitcase | — | https://polyhaven.com/a/vintage_suitcase | CC0 1.0 |
| vintage_pocket_watch | — | https://polyhaven.com/a/vintage_pocket_watch | CC0 1.0 |
| covered_car | oui | https://polyhaven.com/a/covered_car | CC0 1.0 |
| shrub_03 | — | https://polyhaven.com/a/shrub_03 | CC0 1.0 |
| shrub_02 | oui | https://polyhaven.com/a/shrub_02 | CC0 1.0 |
| fern_02 | — | https://polyhaven.com/a/fern_02 | CC0 1.0 |
| shrub_sorrel_01 | — | https://polyhaven.com/a/shrub_sorrel_01 | CC0 1.0 |
| planter_box_02 | — | https://polyhaven.com/a/planter_box_02 | CC0 1.0 |
| planter_box_01 | — | https://polyhaven.com/a/planter_box_01 | CC0 1.0 |
| planter_pot_clay | — | https://polyhaven.com/a/planter_pot_clay | CC0 1.0 |
| street_lamp_01 | — | https://polyhaven.com/a/street_lamp_01 | CC0 1.0 |
| outdoor_table_chair_set_01 | — | https://polyhaven.com/a/outdoor_table_chair_set_01 | CC0 1.0 |
| security_camera_01 | — | https://polyhaven.com/a/security_camera_01 | CC0 1.0 |
| lifebuoy | — | https://polyhaven.com/a/lifebuoy | CC0 1.0 |
| vintage_flashlight | — | https://polyhaven.com/a/vintage_flashlight | CC0 1.0 |
| large_iron_gate | oui | https://polyhaven.com/a/large_iron_gate | CC0 1.0 |

## Polices (SIL Open Font License 1.1)

| Police | Usage | Source | Licence |
|---|---|---|---|
| Bodoni Moda (variable, romain + italique) | Titres | https://fonts.google.com/specimen/Bodoni+Moda | OFL 1.1 |
| Josefin Sans (variable) | Texte de l'interface | https://fonts.google.com/specimen/Josefin+Sans | OFL 1.1 |

## Code tiers embarqué

| Élément | Source | Licence |
|---|---|---|
| Transcodeur Basis Universal (`public/basis/`) | Copié depuis three.js (`examples/jsm/libs/basis`) | Apache 2.0 |

## Fabriqué dans le projet (procédural, aucune licence tierce)

- Architecture de la villa (murs, sols, menuiseries, toit, cheminée, piscine) : `src/missions/villa-castellane/mission.ts`.
- Palmiers, cyprès, haies : `src/world/Vegetation.ts` (texture de palme dessinée en canvas).
- Paysage, mer, ville au loin : `src/world/Landscape.ts`.
- Mains gantées et manches (vue FPS) : `src/player/HandModel.ts`.
- Transats, lit, vitrine à bijoux : `mission.ts`.
- Sons provisoires (pas, clic de lampe, vent, grillons) : synthèse Web Audio dans `src/core/Audio.ts`.

## Assets manquants (à fournir ou à générer)

Aucun modèle libre de qualité suffisante n'existe pour ces éléments importants. Ils peuvent être générés en `.glb` par IA puis déposés dans `public/assets/models/` (et ajoutés au manifeste) :

| Élément | Jalon | Remarque |
|---|---|---|
| **Bras FPS gantés** (gants de cuir noir, manches de costume sombre), riggés et animés | 1 → 4 | Actuellement mains procédurales. Un GLB riggé (squelette de main, ~15 k triangles) donnerait le rendu « AAA » attendu, surtout pour les armes. |
| Voiture américaine fin des années 50 (berline ou coupé), carrosserie + intérieur | 5 | Pour la fuite. Dans l'abri voiture, une voiture bâchée (Poly Haven) fait illusion pour l'instant. |
| Gardes, policiers, invités, Johnny, Harlow (personnages riggés, costumes années 60) | 3 | Indispensable pour l'IA. |
| Armes d'époque (revolver, pistolet automatique, fusil à pompe, mitraillette) | 4 | |
| Coffre mural, perceuse de coffre, sacs de butin, bijoux détaillés | 5 | |
| Voix (Johnny, Harlow, gardes…) | 9 | Déposer `public/audio/voices/<id>.mp3` ; les identifiants sont dans `src/data/dialogues.json`. |
| Bruitages réels et musique (CC0, ex. freesound.org en CC0) | 2 → 9 | Remplaceront les sons synthétisés. |

Le modèle `decorative_book_set_01` (Poly Haven) a été retiré : pas de version glTF 1K disponible.
