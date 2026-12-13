// Liste des assets à télécharger depuis Poly Haven (tous CC0).
// Le script tools/fetch-assets.mjs lit cette liste, télécharge, compresse
// (KTX2 pour les textures, Meshopt pour la géométrie) et range dans public/assets.

// Ciels HDRI : un pour le jour, un pour la nuit.
export const HDRIS = [
  { id: 'qwantani_late_afternoon_puresky', res: '2k', as: 'day' },
  { id: 'qwantani_night_puresky', res: '2k', as: 'night' },
];

// Textures de matériaux (diffuse + normale + ARM = occlusion/rugosité/métal).
// res : 2k pour les grandes surfaces, 1k pour les petites.
export const TEXTURES = [
  { id: 'terrazzo_tiles', res: '2k' },          // sol du salon
  { id: 'marble_tiles', res: '2k' },            // hall et galerie
  { id: 'herringbone_parquet', res: '2k' },     // bureau et chambre
  { id: 'white_plaster_02', res: '1k' },        // murs intérieurs
  { id: 'white_stucco', res: '1k' },            // murs extérieurs
  { id: 'stacked_stone_wall', res: '2k' },      // murs de pierre années 60
  { id: 'teak_veneer', res: '1k' },             // lambris, portes, sous-face du toit
  { id: 'black_walnut_veneer_01', res: '1k' },  // mobilier sur mesure
  { id: 'patio_tiles', res: '2k' },             // terrasse de la piscine
  { id: 'blue_floor_tiles_01', res: '1k' },     // bassin
  { id: 'leafy_grass', res: '2k' },             // pelouse
  { id: 'gravel_floor', res: '1k' },            // allée de la voiture
  { id: 'aerial_grass_rock', res: '2k' },       // colline au loin
  { id: 'rock_wall_08', res: '1k' },            // falaise
  { id: 'brown_leather', res: '1k' },           // gants de Johnny
  { id: 'poly_wool_herringbone', res: '1k' },   // manche du costume
  { id: 'quatrefoil_jacquard_fabric', res: '1k' }, // tapis
  { id: 'coast_sand_01', res: '1k' },           // plage au loin
  { id: 'palm_bark', res: '1k' },               // troncs des palmiers procéduraux
];

// Modèles 3D (glTF). lod: true = on génère aussi une version simplifiée.
export const MODELS = [
  // Salon
  'sofa_02', 'sofa_03', 'mid_century_lounge_chair', 'modern_coffee_table_01', 'ArmChair_01',
  'Ottoman_01', 'side_table_01', 'modern_ceiling_lamp_01', 'Television_01', 'mantel_clock_01',
  'brass_vase_01', 'brass_vase_03', 'ceramic_vase_02', 'throw_pillows_01',
  'vintage_cabinet_01', 'tea_set_01', 'potted_plant_02', 'potted_plant_04', 'ClassicConsole_01',
  // Salle à manger
  'dining_table', 'dining_chair_02', 'Chandelier_01', 'brass_candleholders', 'wine_bottles_01',
  // Bureau
  'wooden_table_02', 'desk_lamp_arm_01', 'GreenChair_01', 'wooden_bookshelf_worn',
  'vintage_grandfather_clock_01', 'fancy_picture_frame_01', 'vintage_telephone_wall_clock',
  'office_notepads', 'vintage_lighter', 'cigarette_case', 'round_spectacles', 'magnifying_glass_01',
  // Galerie
  'marble_bust_01', 'horse_statue_01', 'bronze_whale_statue', 'carved_wooden_elephant',
  'antique_ceramic_vase_01', 'fancy_picture_frame_02', 'hanging_picture_frame_01',
  'hanging_picture_frame_02', 'hanging_picture_frame_03',
  // Chambre
  'ClassicNightstand_01', 'ornate_mirror_01', 'vintage_suitcase', 'vintage_pocket_watch',
  // Extérieur
  'covered_car', 'jacaranda_tree', 'shrub_02', 'shrub_03', 'fern_02', 'shrub_sorrel_01',
  'planter_box_02', 'planter_pot_clay', 'planter_box_01', 'outdoor_table_chair_set_01', 'street_lamp_01',
  'security_camera_01', 'large_iron_gate', 'lifebuoy',
  // Vue FPS
  'vintage_flashlight',
];

// Modèles dont on génère un niveau de détail simplifié (les plus lourds).
export const LOD_MODELS = new Set([
  'jacaranda_tree', 'shrub_02', 'Chandelier_01', 'covered_car', 'large_iron_gate',
]);

// Au-delà de ce nombre de polygones, le modèle principal est simplifié automatiquement
// (cible : la machine visée a 8 Go de mémoire partagée).
export const MAX_POLYS = 40000;

// Modèles dont on n'utilise que la version simplifiée (feuillages en milliers de
// petites « cartes » que la simplification fine ne réduit pas).
export const LOW_ONLY = new Set(['jacaranda_tree', 'shrub_02']);

// Plafonds de polygones par modèle (accessoires répétés ou vus de loin) :
// la chaise est posée 8 fois, la grille et les lampadaires 2 fois chacun.
export const MODEL_MAX_POLYS = {
  dining_chair_02: 5000,
  potted_plant_02: 12000,
  large_iron_gate: 12000,
  street_lamp_01: 8000,
};
