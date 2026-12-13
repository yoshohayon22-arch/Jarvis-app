// Mission 1 — La Villa Castellane.
// Villa moderniste de 1962 sur les hauteurs de Sunset City : toit plat débordant à
// sous-face en teck, baies vitrées sur l'océan, mur de pierre avec cheminée, sols en
// terrazzo et marbre, galerie à puits de lumière, patio intérieur, piscine.
//
// Repère : +X = est, -Z = nord, la mer est au sud (+Z). Unités : mètres.

import * as THREE from 'three';
import type { MissionContext, MissionModule } from '../types';
import type { Builder, V3 } from '../../world/Builder';
import type { Surface } from '../../core/Audio';

const F = 0.15;      // niveau du sol intérieur et de la terrasse
const CEIL = 3.35;   // plafond
const TOP = 3.4;     // haut des murs (dessous du toit)
const EXT = 0.25;    // épaisseur des murs extérieurs
const INT = 0.15;    // épaisseur des cloisons
const PI = Math.PI;

/** Lumière du feu de cheminée (mise en cache pour l'animation). */
let fire: THREE.PointLight | null | undefined;

const mission: MissionModule = {
  materials: [
    'terrazzo', 'marble', 'parquet', 'plaster', 'ceiling', 'stucco', 'stone', 'teak', 'walnut',
    'patio', 'poolTile', 'grass', 'gravel', 'hill', 'rock', 'rug', 'palmBark', 'frameMetal', 'brass',
    'chrome', 'blackPaint', 'whitePaint', 'roofTop', 'fabricCream', 'fabricOlive', 'fabricMustard',
    'linen', 'fireBlack', 'glass', 'water', 'sea', 'pedestal', 'canvasWhite',
  ],

  landscape: { plateau: 0, lot: [-60, -45, 60, 24.5], seaLevel: -150, seaAzimuth: 180 },

  viewpoints: {
    gate: { pos: [9, 0.05, -37], yaw: PI, pitch: -0.02 },
    terrace: { pos: [-9, F, 12], yaw: -0.98, pitch: -0.06 },
    salon: { pos: [-2.6, F, 0.9], yaw: -1.25, pitch: -0.08 },
    fireplace: { pos: [6.5, F, 1.2], yaw: 0, pitch: -0.1 },
    gallery: { pos: [-4.6, F, -5.2], yaw: 1.5, pitch: -0.05 },
    bureau: { pos: [-10.9, F, 1.4], yaw: 0.85, pitch: -0.12 },
    chambre: { pos: [-4.8, F, 1.3], yaw: 1.05, pitch: -0.12 },
    ocean: { pos: [3, 0, 18.5], yaw: PI + 0.35, pitch: -0.08 },
    poolside: { pos: [15.5, F, 12.4], yaw: 1.02, pitch: -0.07 },
    hall: { pos: [-2, F, -13], yaw: PI - 0.1, pitch: -0.05 },
  },

  surfaceAt(x: number, z: number, zone: string): Surface {
    if (zone === 'hall' || zone === 'galerie') return 'stone';
    if (zone === 'salon') return 'tile';
    if (zone === 'bureau' || zone === 'chambre') return 'wood';
    if (x > 5.5 && x < 12.5 && z < -8 && z > -32) return 'gravel';
    if (x > -19 && x < 16 && z > -14 && z < 13) return 'stone';
    return 'grass';
  },

  async build(ctx: MissionContext): Promise<void> {
    const b = ctx.builder;
    fire = undefined;
    zones(b);
    floors(b);
    walls(b);
    fireplace(b);
    roof(b);
    pool(b);
    grounds(b, ctx);
    furniture(b, ctx);
    garden(ctx);
    probes(ctx);
    if (ctx.data.times[ctx.time].interiorLights) nightLights(ctx);
    else dayLights(ctx);
  },

  update(dt: number, ctx: MissionContext): void {
    // Flamme de la cheminée : intensité qui vacille.
    fire ??= (ctx.scene.getObjectByName('feu') as THREE.PointLight | undefined) ?? null;
    if (fire) {
      const t = performance.now() / 1000;
      fire.intensity = fire.userData.base * (0.8 + 0.12 * Math.sin(t * 13) + 0.08 * Math.sin(t * 31 + 1.3) + 0.05 * Math.sin(t * 7.7));
    }
    void dt;
  },
};

export default mission;

// ---------------------------------------------------------------------------

function zones(b: Builder): void {
  b.zone('hall', [-6, -1, -14], [2, 3.4, -8]);
  b.zone('salon', [-4, -1, -8], [14, 3.4, 2]);
  b.zone('galerie', [-18, -1, -8], [-4, 3.4, -4]);
  b.zone('bureau', [-18, -1, -4], [-10, 3.4, 2]);
  b.zone('chambre', [-10, -1, -4], [-4, 3.4, 2]);
}

function floors(b: Builder): void {
  b.box('marble', 'hall', [-6, 0, -14], [2, F, -8]);
  b.box('terrazzo', 'salon', [-4, 0, -8], [14, F, 2]);
  b.box('marble', 'galerie', [-18, 0, -8], [-4, F, -4]);
  b.box('parquet', 'bureau', [-18, 0, -4], [-10, F, 2]);
  b.box('parquet', 'chambre', [-10, 0, -4], [-4, F, 2]);
  // Patio intérieur (atrium) et abri voiture.
  b.box('patio', 'outside', [-18, 0, -14], [-6, F, -8]);
  b.box('gravel', 'outside', [2, 0, -14], [14, 0.04, -8]);

  // Plafonds (le salon a un plafond en lames de teck, typique de l'époque).
  b.box('ceiling', 'hall', [-6, CEIL, -14], [2, TOP, -8], { collide: false });
  b.box('teak', 'salon', [-4, CEIL, -8], [14, TOP, 2], { collide: false, tile: 1.1 });
  b.box('ceiling', 'bureau', [-18, CEIL, -4], [-10, TOP, 2], { collide: false });
  b.box('ceiling', 'chambre', [-10, CEIL, -4], [-4, TOP, 2], { collide: false });
  // Galerie : plafond percé d'un puits de lumière (z -6.7 à -5.3, x -16 à -6).
  b.box('ceiling', 'galerie', [-18, CEIL, -8], [-4, TOP, -6.7], { collide: false });
  b.box('ceiling', 'galerie', [-18, CEIL, -5.3], [-4, TOP, -4], { collide: false });
  b.box('ceiling', 'galerie', [-18, CEIL, -6.7], [-16, TOP, -5.3], { collide: false });
  b.box('ceiling', 'galerie', [-6, CEIL, -6.7], [-4, TOP, -5.3], { collide: false });
  // Parois du puits de lumière.
  for (const [mn, mx] of [
    [[-16, CEIL, -6.75], [-6, 3.72, -6.7]], [[-16, CEIL, -5.3], [-6, 3.72, -5.25]],
    [[-16.05, CEIL, -6.7], [-16, 3.72, -5.3]], [[-6, CEIL, -6.7], [-5.95, 3.72, -5.3]],
  ] as [V3, V3][]) b.box('ceiling', 'galerie', mn, mx, { collide: false });
  b.box('glass', 'outside', [-16, 3.7, -6.7], [-6, 3.712, -5.3], { collide: false, cast: false });

  // Plinthes en teck dans le salon.
  b.box('teak', 'salon', [-3.925, F, -3.9], [-3.9, F + 0.1, 1.9], { collide: false });
}

function walls(b: Builder): void {
  const ext = (neg: [string, string], pos: [string, string], openings = [] as Parameters<Builder['wallX']>[3]['openings']) =>
    ({ y0: 0, y1: TOP, t: EXT, neg, pos, openings });
  const int = (neg: [string, string], pos: [string, string], openings = [] as Parameters<Builder['wallX']>[3]['openings']) =>
    ({ y0: F, y1: CEIL, t: INT, neg, pos, openings });

  // Hall : façade d'entrée en pierre, grande porte pivotante en teck.
  b.wallX(-14, -6, 2, ext(['stone', 'outside'], ['plaster', 'hall'], [{ c: -2, w: 1.9, y0: F, y1: 2.75, kind: 'door', leaf: 1.25 }]));
  b.wallZ(-6, -14, -8, ext(['stucco', 'outside'], ['plaster', 'hall'], [{ c: -11, w: 5.4, y0: F, y1: 3.1, kind: 'glazing', panes: 3 }]));
  b.wallZ(2, -14, -8, ext(['plaster', 'hall'], ['stucco', 'outside'], [{ c: -10.2, w: 0.95, y0: F, y1: 2.3, kind: 'door', leaf: 0.25 }]));
  b.wallX(-8, -6, -4, int(['plaster', 'hall'], ['plaster', 'galerie']));
  b.wallX(-8, -4, 2, int(['plaster', 'hall'], ['walnut', 'salon'], [{ c: -1, w: 3.4, y0: F, y1: 2.9, kind: 'void' }]));

  // Salon : mur nord en pierre (cheminée), grande baie vitrée au sud face à l'océan.
  b.wallX(-8, 2, 14, ext(['stucco', 'outside'], ['stone', 'salon']));
  b.wallX(2, -4, 14, ext(['plaster', 'salon'], ['stucco', 'outside'], [
    { c: 0.5, w: 8.9, y0: F, y1: 3.15, kind: 'glazing', panes: 4 },
    { c: 6.15, w: 2.4, y0: F, y1: 3.15, kind: 'void' },
    { c: 10.55, w: 6.4, y0: F, y1: 3.15, kind: 'glazing', panes: 3 },
  ]));
  b.wallZ(14, -8, 2, ext(['plaster', 'salon'], ['stucco', 'outside'], [
    { c: -5.2, w: 3.2, y0: 1.05, y1: 2.75, kind: 'window', panes: 2 },
    { c: -0.6, w: 1.0, y0: F, y1: 2.6, kind: 'glazing', panes: 1 },
  ]));
  b.wallZ(-4, -8, -4, int(['plaster', 'galerie'], ['walnut', 'salon'], [{ c: -6, w: 2.6, y0: F, y1: 2.9, kind: 'void' }]));
  b.wallZ(-4, -4, 2, int(['plaster', 'chambre'], ['walnut', 'salon']));

  // Galerie : grandes fenêtres sur le patio, cloison sud avec les portes du bureau et de la chambre.
  b.wallX(-8, -18, -6, ext(['stucco', 'outside'], ['plaster', 'galerie'], [{ c: -12, w: 10.4, y0: 0.6, y1: 3.0, kind: 'window', panes: 5 }]));
  b.wallZ(-18, -8, -4, ext(['stucco', 'outside'], ['plaster', 'galerie']));
  b.wallX(-4, -18, -10, int(['plaster', 'galerie'], ['walnut', 'bureau'], [{ c: -11, w: 1.0, y0: F, y1: 2.35, kind: 'door', leaf: 1.35 }]));
  b.wallX(-4, -10, -4, int(['plaster', 'galerie'], ['plaster', 'chambre'], [{ c: -5.2, w: 1.0, y0: F, y1: 2.35, kind: 'door', leaf: 1.2 }]));

  // Bureau (lambris de noyer) et chambre.
  b.wallZ(-10, -4, 2, int(['walnut', 'bureau'], ['plaster', 'chambre']));
  b.wallZ(-18, -4, 2, ext(['stucco', 'outside'], ['walnut', 'bureau'], [{ c: -0.6, w: 2.0, y0: 0.95, y1: 2.6, kind: 'window', panes: 2 }]));
  b.wallX(2, -18, -10, ext(['walnut', 'bureau'], ['stucco', 'outside'], [{ c: -14, w: 4.2, y0: 0.9, y1: 2.8, kind: 'window', panes: 3 }]));
  b.wallX(2, -10, -4, ext(['plaster', 'chambre'], ['stucco', 'outside'], [{ c: -7, w: 4.4, y0: F, y1: 3.0, kind: 'glazing', panes: 2 }]));

  // Patio intérieur : murs d'enceinte et porte de service.
  b.wallZ(-18, -14, -8, ext(['stucco', 'outside'], ['stucco', 'outside']));
  b.wallX(-14, -18, -6, ext(['stucco', 'outside'], ['stucco', 'outside'], [{ c: -15, w: 1.0, y0: 0, y1: 2.35, kind: 'door', leaf: null }]));
  // Chaperons des murs du patio (non couverts par le toit).
  b.box('pedestal', 'outside', [-18.15, TOP, -14.15], [-17.85, TOP + 0.06, -7.9], { collide: false });
  b.box('pedestal', 'outside', [-18.15, TOP, -14.15], [-6, TOP + 0.06, -13.85], { collide: false });

  // Abri voiture : poteaux en acier.
  for (const x of [8, 13.9]) b.box('blackPaint', 'outside', [x - 0.07, 0, -14.07], [x + 0.07, TOP, -13.93]);
}

function fireplace(b: Builder): void {
  // Massif de pierre en saillie devant le mur nord du salon (x = 6.5).
  const z0 = -7.875, z1 = -7.35;
  b.box('stone', 'salon', [4.9, F, z0], [5.7, CEIL, z1]);
  b.box('stone', 'salon', [7.3, F, z0], [8.1, CEIL, z1]);
  b.box('stone', 'salon', [5.7, 1.35, z0], [7.3, CEIL, z1]);
  b.box('stone', 'salon', [5.7, F, z0], [7.3, 0.5, z1]);
  b.box('fireBlack', 'salon', [5.7, 0.5, z0], [7.3, 1.35, z0 + 0.3]);
  // Âtre surélevé en marbre (banquette) et tablette de cheminée en teck.
  b.box('pedestal', 'salon', [3.9, F, -7.35], [9.1, 0.48, -6.85]);
  b.box('teak', 'salon', [4.8, 1.48, -7.5], [8.2, 1.55, -7.2], { collide: false });
  // Bûches.
  for (const [x, r] of [[6.2, 0.2], [6.75, -0.15]] as const) {
    const g = new THREE.CylinderGeometry(0.07, 0.08, 0.75, 10);
    g.rotateZ(PI / 2);
    g.rotateY(r);
    g.translate(x, 0.58, -7.68);
    b.add('palmBark', 'salon', g);
  }
}

function roof(b: Builder): void {
  // Toit plat en trois couches : sous-face en teck, dalle (bandeau blanc), gravillons.
  const rects: [number, number, number, number][] = [
    [-19, -5.3, 15, 3.8],
    [-19, -6.7, -16, -5.3],
    [-6, -6.7, 15, -5.3],
    [-19, -8, 15, -6.7],
    [-6, -15, 15, -8],
  ];
  for (const [x0, z0, x1, z1] of rects) {
    b.box('teak', 'outside', [x0, TOP, z0], [x1, TOP + 0.06, z1], { collide: false, tile: 1.1 });
    b.box('whitePaint', 'outside', [x0, TOP + 0.06, z0], [x1, TOP + 0.32, z1]);
    b.box('roofTop', 'outside', [x0 + 0.08, TOP + 0.32, z0 + 0.08], [x1 - 0.08, TOP + 0.34, z1 - 0.08], { collide: false, faces: 'py' });
  }
}

function pool(b: Builder): void {
  // Bassin : 12 x 5 m, profondeur 1,5 m, escalier romain à l'ouest.
  const x0 = -1, x1 = 11, z0 = 5, z1 = 10, bot = -1.4;
  b.box('poolTile', 'outside', [x0, bot - 0.1, z0], [x1, bot, z1]);
  b.box('poolTile', 'outside', [x0 - 0.2, bot, z0 - 0.2], [x1 + 0.2, F, z0]);
  b.box('poolTile', 'outside', [x0 - 0.2, bot, z1], [x1 + 0.2, F, z1 + 0.2]);
  b.box('poolTile', 'outside', [x0 - 0.2, bot, z0], [x0, F, z1]);
  b.box('poolTile', 'outside', [x1, bot, z0], [x1 + 0.2, F, z1]);
  for (let k = 1; k <= 4; k++) b.box('poolTile', 'outside', [x0, bot, z0], [x0 + 0.45 * (5 - k), bot + 0.31 * k, z0 + 1.8]);
  // Margelle en pierre claire.
  const c = 0.38;
  b.box('pedestal', 'outside', [x0 - c, F, z0 - c], [x1 + c, F + 0.04, z0]);
  b.box('pedestal', 'outside', [x0 - c, F, z1], [x1 + c, F + 0.04, z1 + c]);
  b.box('pedestal', 'outside', [x0 - c, F, z0], [x0, F + 0.04, z1]);
  b.box('pedestal', 'outside', [x1, F, z0], [x1 + c, F + 0.04, z1]);
  // Eau (pas de collision : on peut tomber dedans).
  const w = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1);
  w.rotateX(-PI / 2);
  w.translate((x0 + x1) / 2, F - 0.12, (z0 + z1) / 2);
  const uv = w.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 2.5);
  b.add('water', 'outside', w, false, false);

  // Terrasse dallée autour de la piscine.
  b.box('patio', 'outside', [-19, 0, 2], [16, F, z0 - c]);
  b.box('patio', 'outside', [-19, 0, z1 + c], [16, F, 13]);
  b.box('patio', 'outside', [-19, 0, z0 - c], [x0 - c, F, z1 + c]);
  b.box('patio', 'outside', [x1 + c, 0, z0 - c], [16, F, z1 + c]);
  // Terrasse étroite au nord (devant le hall) et à l'est.
  b.box('patio', 'outside', [-6, 0, -16], [2, F, -14]);
  b.box('patio', 'outside', [14, 0, -8], [16, F, 2]);
}

function grounds(b: Builder, ctx: MissionContext): void {
  // Pelouse du domaine et bande de terrain hors les murs.
  b.box('grass', 'outside', [-60, -0.4, -45], [60, 0, 24.5]);
  // Allée de gravier jusqu'à l'abri voiture.
  b.box('gravel', 'outside', [5.5, 0, -45], [12.5, 0.03, -14]);
  // Murs d'enceinte (2,6 m), portail au nord, parapet bas au sud (vue sur la mer).
  const wall = { y0: 0, y1: 2.6, t: 0.3, neg: ['stucco', 'outside'] as [string, string], pos: ['stucco', 'outside'] as [string, string] };
  b.wallX(-30, -40, 40, { ...wall, openings: [{ c: 9, w: 6, y0: 0, y1: 2.6, kind: 'void' }] });
  b.wallZ(-40, -30, 22, wall);
  b.wallZ(40, -30, 22, wall);
  b.wallX(22, -40, 40, { ...wall, y1: 1.0 });
  // Chaperons en pierre claire.
  b.box('pedestal', 'outside', [-40.2, 2.6, -30.2], [40.2, 2.66, -29.8], { collide: false });
  b.box('pedestal', 'outside', [-40.2, 2.6, -30.2], [-39.8, 2.66, 22.2], { collide: false });
  b.box('pedestal', 'outside', [39.8, 2.6, -30.2], [40.2, 2.66, 22.2], { collide: false });
  b.box('pedestal', 'outside', [-40.25, 1.0, 21.78], [40.25, 1.07, 22.22], { collide: false });
  // Piliers du portail.
  b.box('stone', 'outside', [5.4, 0, -30.4], [6.0, 3.0, -29.6]);
  b.box('stone', 'outside', [12.0, 0, -30.4], [12.6, 3.0, -29.6]);
  b.box('pedestal', 'outside', [5.3, 3.0, -30.5], [6.1, 3.1, -29.5], { collide: false });
  b.box('pedestal', 'outside', [11.9, 3.0, -30.5], [12.7, 3.1, -29.5], { collide: false });
  // Limites invisibles du terrain jouable.
  const p = ctx.physics;
  p.addBox([-61, -1, -46], [-60, 4, 25]);
  p.addBox([60, -1, -46], [61, 4, 25]);
  p.addBox([-61, -1, -46], [61, 4, -45]);
  p.addBox([-61, -1, 23.6], [61, 4, 24.6]);

  // Transats en teck le long de la piscine (fabriqués ici, pas de modèle libre adapté).
  for (const x of [1.4, 4.0, 6.6]) lounger(b, x, 11.9);
  // Bain de soleil côté est.
  lounger(b, 13.6, 7.5, -PI / 2);
}

/** Transat : cadre en lattes de teck, coussin écru, dossier relevé. */
function lounger(b: Builder, x: number, z: number, rot = 0): void {
  const parts: [string, V3, V3][] = [
    ['teak', [-0.34, 0, -0.95], [-0.3, 0.32, 0.95]],
    ['teak', [0.3, 0, -0.95], [0.34, 0.32, 0.95]],
    ['teak', [-0.34, 0.26, -0.95], [0.34, 0.31, 0.35]],
    ['fabricCream', [-0.31, 0.31, -0.92], [0.31, 0.38, 0.32]],
  ];
  const m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, F, z);
  for (const [mat, mn, mx] of parts) {
    const g = new THREE.BoxGeometry(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
    g.translate((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2);
    g.applyMatrix4(m);
    b.add(mat, 'outside', g);
  }
  // Dossier incliné.
  for (const [mat, w, th, y] of [['teak', 0.68, 0.04, 0], ['fabricCream', 0.62, 0.06, 0.05]] as const) {
    const g = new THREE.BoxGeometry(w, th, 0.75);
    g.translate(0, y, 0.375);
    g.rotateX(-0.75);
    g.translate(0, 0.33, 0.33);
    g.applyMatrix4(m);
    b.add(mat, 'outside', g);
  }
  const c = new THREE.Vector3(0, 0, 0).applyMatrix4(m);
  const h = rot ? [1.0, 0.36] : [0.36, 1.0];
  b.physics.addBox([c.x - h[0], F, c.z - h[1]], [c.x + h[0], F + 0.45, c.z + h[1]]);
}

function furniture(b: Builder, ctx: MissionContext): void {
  const P = ctx.props;
  const at = (id: string, x: number, y: number, z: number, rotY = 0, o: Partial<Parameters<typeof P.place>[1]> = {}) =>
    P.place(id, { pos: [x, y, z], rotY, ...o });

  // --- Salon : coin cheminée ---
  b.box('rug', 'salon', [3.6, F, -6.5], [9.4, F + 0.012, -1.5], { collide: false, cast: false });
  at('sofa_03', 6.5, F, -2.35, PI);
  at('modern_coffee_table_01', 6.5, F, -4.35, 0);
  at('mid_century_lounge_chair', 4.35, F, -4.6, PI / 2 - 0.25);
  at('mid_century_lounge_chair', 8.65, F, -4.6, -PI / 2 + 0.25);
  at('side_table_01', 4.6, F, -2.25, 0);
  at('side_table_01', 8.4, F, -2.25, 0);
  at('potted_plant_04', 4.6, F + 0.55, -2.25, 0, { collide: false });
  at('ceramic_vase_02', 8.45, F + 0.55, -2.2, 0, { collide: false });
  at('tea_set_01', 6.45, F + 0.39, -4.4, 0.3, { collide: false });
  at('throw_pillows_01', 6.5, F + 0.42, -2.45, PI, { collide: false });
  at('mantel_clock_01', 6.5, 1.55, -7.35, 0, { collide: false });
  at('brass_vase_03', 5.2, 1.55, -7.35, 0, { collide: false });
  at('brass_vase_03', 7.8, 1.55, -7.35, 0, { collide: false });
  at('Ottoman_01', 9.6, F, -3.0, 0.4);

  // --- Salon : coin océan ---
  b.box('rug', 'salon', [-2.4, F, -3.2], [2.6, F + 0.012, 0.9], { collide: false, cast: false });
  at('sofa_02', 0.1, F, -2.4, 0);
  at('ArmChair_01', -2.0, F, -0.6, PI / 2 - 0.3);
  at('ArmChair_01', 2.2, F, -0.6, -PI / 2 + 0.3);
  at('modern_coffee_table_01', 0.1, F, -0.65, 0);
  at('modern_ceiling_lamp_01', 0.1, CEIL - 0.95, -1.2, 0, { collide: false });
  at('modern_ceiling_lamp_01', 6.5, CEIL - 0.95, -4.3, 0, { collide: false });
  at('vintage_cabinet_01', -3.58, F, -2.6, PI / 2);
  at('ClassicConsole_01', -3.62, F, 0.65, PI / 2);
  at('Television_01', -3.65, F + 0.95, 0.65, PI / 2, { collide: false });
  at('potted_plant_02', -3.2, F, 1.45, 0);
  at('potted_plant_02', 13.3, F, 1.4, 1.2);

  // --- Salle à manger ---
  at('dining_table', 11.8, F, -3.3, PI / 2);
  for (const z of [-4.1, -3.3, -2.5]) {
    at('dining_chair_02', 10.85, F, z, PI / 2);
    at('dining_chair_02', 12.75, F, z, -PI / 2);
  }
  at('Chandelier_01', 11.8, CEIL - 0.82, -3.3, 0, { collide: false, lodDistance: 25 });
  at('brass_candleholders', 11.8, F + 0.88, -3.3, PI / 2, { collide: false, scale: 0.8 });
  at('ClassicConsole_01', 13.6, F, -6.6, -PI / 2);
  at('wine_bottles_01', 13.62, F + 0.95, -6.6, -PI / 2, { collide: false });

  // --- Hall ---
  at('ClassicConsole_01', 1.62, F, -11.2, -PI / 2);
  at('brass_vase_01', 1.62, F + 0.95, -11.75, 0, { collide: false, scale: 0.8 });
  at('ornate_mirror_01', 1.84, F + 1.1, -11.2, -PI / 2, { collide: false });
  b.box('pedestal', 'hall', [-5.45, F, -13.45], [-4.95, F + 1.05, -12.95]);
  at('marble_bust_01', -5.2, F + 1.05, -13.2, 0.6, { collide: false });
  at('potted_plant_02', 1.2, F, -13.35, 0);

  // --- Galerie : socles sous le puits de lumière ---
  const pedestal = (x: number, h: number) => b.box('pedestal', 'galerie', [x - 0.25, F, -6.25], [x + 0.25, F + h, -5.75]);
  pedestal(-14.5, 1.05); at('marble_bust_01', -14.5, F + 1.05, -6, PI, { collide: false });
  pedestal(-11.5, 0.9); at('horse_statue_01', -11.5, F + 0.9, -6, PI / 2 + 0.3, { collide: false, scale: 1.6 });
  pedestal(-8.5, 1.0); at('antique_ceramic_vase_01', -8.5, F + 1.0, -6, 0, { collide: false });
  at('bronze_whale_statue', -6.6, F, -7.2, 0.4, { scale: 0.7 });
  jewelryCase(b, -16.6, -6);
  // Tableaux (la cible principale est sur le mur ouest).
  at('fancy_picture_frame_02', -17.84, F + 1.35, -6, PI / 2, { collide: false });
  at('hanging_picture_frame_01', -15.9, F + 1.25, -4.1, PI, { collide: false });
  at('hanging_picture_frame_02', -13.2, F + 1.45, -4.1, PI, { collide: false });
  at('hanging_picture_frame_03', -8.4, F + 1.4, -4.1, PI, { collide: false });
  at('hanging_picture_frame_01', -7.0, F + 1.25, -4.1, PI, { collide: false, scale: 0.8 });
  at('carved_wooden_elephant', -16.6, F + 0.98, -4.25, PI, { collide: false });

  // --- Bureau ---
  b.box('rug', 'bureau', [-16.4, F, -2.4], [-11.6, F + 0.012, 1.4], { collide: false, cast: false });
  at('wooden_table_02', -14.0, F, -0.1, 0);
  at('GreenChair_01', -14.0, F, -1.05, PI);
  at('desk_lamp_arm_01', -14.45, F + 0.8, 0.05, 0.6, { collide: false });
  at('office_notepads', -13.9, F + 0.8, -0.2, 0.1, { collide: false, scale: 0.45 });
  at('vintage_lighter', -13.5, F + 0.8, 0.05, 0.4, { collide: false });
  at('cigarette_case', -13.6, F + 0.8, -0.3, -0.3, { collide: false });
  at('round_spectacles', -14.1, F + 0.8, 0.15, 0.2, { collide: false });
  at('magnifying_glass_01', -13.4, F + 0.8, 0.2, 1.4, { collide: false });
  at('wooden_bookshelf_worn', -17.2, F, -3.62, 0);
  at('wooden_bookshelf_worn', -15.75, F, -3.62, 0);
  at('fancy_picture_frame_01', -12.9, F + 1.35, -3.9, 0, { collide: false, scale: 1.25 });
  at('vintage_grandfather_clock_01', -17.5, F, 1.35, PI / 2);
  at('ArmChair_01', -11.2, F, -2.6, -PI / 2 - 0.5);

  // --- Chambre ---
  bed(b);
  at('ClassicNightstand_01', -9.62, F, -2.5, PI / 2);
  at('ClassicNightstand_01', -9.62, F, 0.5, PI / 2);
  at('brass_vase_03', -9.6, F + 0.7, 0.6, 0, { collide: false });
  at('ornate_mirror_01', -6.6, F + 1.15, -3.92, 0, { collide: false });
  at('vintage_suitcase', -4.45, F, -1.0, -PI / 2);
  at('ArmChair_01', -5.0, F, 0.9, -PI / 2 - 0.7);
  // Butin secret : la montre en or (position tirée parmi les candidates au jalon 9).
  const secret = (ctx.data.objectives as { secret: { candidates: V3[] } }).secret.candidates[0];
  at('vintage_pocket_watch', secret[0], secret[1], secret[2], 0.7, { collide: false });

  // --- Abri voiture ---
  at('covered_car', 8.0, 0.04, -11.3, 0, { lodDistance: 40 });

  // --- Terrasse ---
  at('outdoor_table_chair_set_01', -12.5, F, 8.0, 0.3);
  at('planter_box_02', -16.5, F, 3.2, 0);
  at('planter_box_02', 15.0, F, 3.2, PI / 2);
  at('shrub_sorrel_01', -16.5, F + 0.42, 3.2, 0, { collide: false, scale: 2.2 });
  at('shrub_sorrel_01', 15.0, F + 0.42, 3.2, 1.0, { collide: false, scale: 2.2 });

  // --- Patio intérieur ---
  at('jacaranda_tree', -12, F, -11, 0.5, { scale: 0.3, collide: false });
  b.box('gravel', 'outside', [-14.5, F, -12.8], [-9.5, F + 0.03, -9.2], { collide: false, cast: false });
  b.physics.addBox([-12.3, 0, -11.3], [-11.7, 3, -10.7]);
  at('fern_02', -16.4, F, -12.6, 0.4, { collide: false });
  at('fern_02', -7.6, F, -12.8, 2.0, { collide: false });
  at('fern_02', -16.6, F, -9.0, 4.0, { collide: false });

  // --- Domaine ---
  at('large_iron_gate', 6.1, 0, -28.55, PI / 2 + 0.15);
  at('large_iron_gate', 11.9, 0, -28.55, -PI / 2 - 0.15);
  at('street_lamp_01', 4.6, 0, -22, PI / 2, { onCreate: (o) => (o.userData.lamp = true) });
  at('street_lamp_01', 13.4, 0, -17, -PI / 2, { onCreate: (o) => (o.userData.lamp = true) });
  for (const [x, z] of [[-25, -27.6], [-12, -27.6], [24, -27.6], [-30, 19.6], [30, 19.6]]) at('shrub_02', x, 0, z, 0, { collide: true });
  for (const x of [-5, -3.6, 0, 1.4]) at('shrub_03', x, 0, -15.4, 0, { collide: false });

  // Caméras de surveillance (décor pour l'instant, fonctionnelles au jalon 3).
  for (const c of ctx.data.cameras as { pos: V3; yaw: number }[]) at('security_camera_01', c.pos[0], c.pos[1], c.pos[2], c.yaw, { collide: false });
}

/** Vitrine des bijoux : socle en marbre, cloche de verre, colliers et bagues. */
function jewelryCase(b: Builder, x: number, z: number): void {
  b.box('pedestal', 'galerie', [x - 0.35, F, z - 0.3], [x + 0.35, F + 0.95, z + 0.3]);
  b.box('blackPaint', 'galerie', [x - 0.3, F + 0.95, z - 0.25], [x + 0.3, F + 0.97, z + 0.25], { collide: false });
  b.box('glass', 'outside', [x - 0.3, F + 0.97, z - 0.25], [x + 0.3, F + 1.32, z + 0.25], { collide: false, cast: false });
  b.box('brass', 'galerie', [x - 0.31, F + 1.32, z - 0.26], [x + 0.31, F + 1.34, z + 0.26], { collide: false });
  // Collier de perles (tore de petites sphères) et bagues dorées.
  const pearls: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * PI * 2;
    const s = new THREE.SphereGeometry(0.007, 8, 6);
    s.translate(x - 0.1 + Math.cos(a) * 0.085, F + 0.985, z + Math.sin(a) * 0.065);
    pearls.push(s);
  }
  for (const s of pearls) b.add('linen', 'galerie', s, false);
  for (const [dx, dz] of [[0.12, -0.08], [0.16, 0.06], [0.06, 0.1]]) {
    const r = new THREE.TorusGeometry(0.012, 0.0025, 8, 20);
    r.rotateX(PI / 2 - 0.4);
    r.translate(x + dx, F + 0.985, z + dz);
    b.add('brass', 'galerie', r, false);
  }
}

/** Lit bas des années 60 : plateau en noyer, tête de lit, matelas et couvre-lit. */
function bed(b: Builder): void {
  const x0 = -9.925, z0 = -1.95, z1 = -0.05;
  b.box('walnut', 'chambre', [x0, F, z0 - 0.1], [x0 + 0.08, 1.15, z1 + 0.1]);           // tête de lit
  b.box('walnut', 'chambre', [x0 + 0.08, F + 0.12, z0], [x0 + 2.2, F + 0.32, z1]);        // sommier
  b.box('blackPaint', 'chambre', [x0 + 0.2, F, z0 + 0.15], [x0 + 2.05, F + 0.12, z1 - 0.15], { collide: false });
  b.box('linen', 'chambre', [x0 + 0.1, F + 0.32, z0 + 0.03], [x0 + 2.15, F + 0.52, z1 - 0.03], { collide: false });
  b.box('fabricMustard', 'chambre', [x0 + 0.75, F + 0.5, z0 - 0.01], [x0 + 2.18, F + 0.56, z1 + 0.01], { collide: false });
  // Oreillers.
  for (const z of [-1.45, -0.55]) {
    const g = new THREE.SphereGeometry(1, 16, 10);
    g.scale(0.2, 0.07, 0.36);
    g.translate(x0 + 0.35, F + 0.58, z);
    b.add('linen', 'chambre', g);
  }
}

function garden(ctx: MissionContext): void {
  const v = ctx.vegetation;
  v.palms([
    { pos: [-24, 0, 16.5], height: 11 }, { pos: [-29.5, 0, 9], height: 9 }, { pos: [-19.5, 0, 19.5], height: 8.2 },
    { pos: [21.5, 0, 17], height: 10.5 }, { pos: [28, 0, 9.5], height: 12 }, { pos: [33.5, 0, 18], height: 9 },
    { pos: [-27, 0, -16], height: 10 }, { pos: [27, 0, -18], height: 11.5 }, { pos: [18.5, 0, -4], height: 9.5 },
    { pos: [-22, 0, -3], height: 8.5 },
  ]);
  const cyp = [];
  for (let z = -27; z <= -16; z += 3.6) cyp.push({ pos: [4.4, 0, z] as V3 }, { pos: [13.6, 0, z] as V3 });
  for (let z = -24; z <= 16; z += 6.5) cyp.push({ pos: [-37.6, 0, z] as V3 }, { pos: [37.6, 0, z] as V3 });
  v.cypresses(cyp);
  v.hedge([-39.75, 0, -29.6], [-38.95, 1.5, 21.6]);
  v.hedge([38.95, 0, -29.6], [39.75, 1.5, 21.6]);
  v.hedge([-39.6, 0, -29.75], [4.2, 1.2, -29.0]);
  v.hedge([13.8, 0, -29.75], [39.6, 1.2, -29.0]);
}

function probes(ctx: MissionContext): void {
  ctx.probes.push(
    { zone: 'hall', pos: [-2, 1.6, -11], gain: 1.0 },
    { zone: 'salon', pos: [5, 1.6, -2.5], gain: 1.0 },
    { zone: 'galerie', pos: [-11, 1.7, -6], gain: 1.0 },
    { zone: 'bureau', pos: [-14, 1.6, -1], gain: 1.0 },
    { zone: 'chambre', pos: [-7, 1.6, -1], gain: 1.0 },
  );
}

/** Ampoule visible (pour le bloom) + lumière ponctuelle. */
function lamp(ctx: MissionContext, name: string, pos: V3, color: string, intensity: number, distance: number, shadow = false, bulb = 0.035): THREE.PointLight {
  const l = new THREE.PointLight(color, intensity, distance, 2);
  l.name = name;
  l.position.set(...pos);
  l.userData.base = intensity;
  if (shadow && ctx.quality === 'quality') {
    l.castShadow = true;
    l.shadow.mapSize.set(512, 512);
    l.shadow.bias = -0.002;
    l.shadow.normalBias = 0.03;
    l.shadow.radius = 4;
  }
  ctx.addLight(l);
  if (bulb > 0) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(bulb, 12, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(8), toneMapped: true }),
    );
    m.position.copy(l.position);
    ctx.scene.add(m);
  }
  return l;
}

function nightLights(ctx: MissionContext): void {
  // Intérieur : lumière chaude d'ampoules à incandescence (2700 K).
  lamp(ctx, 'feu', [6.5, 0.85, -7.3], '#ff8a3d', 9, 9, true, 0);
  lamp(ctx, 'lustre', [11.8, CEIL - 0.6, -3.3], '#ffc27a', 28, 12, true);
  lamp(ctx, 'suspension-salon', [0.1, CEIL - 0.85, -1.2], '#ffc98a', 16, 10, false, 0);
  lamp(ctx, 'lampe-bureau', [-14.25, F + 1.15, -0.05], '#ffcf8f', 7, 6, true, 0.02);
  lamp(ctx, 'galerie', [-11, CEIL - 0.25, -6], '#ffd6a6', 18, 11, false, 0);
  lamp(ctx, 'hall', [-2, CEIL - 0.3, -11], '#ffc98a', 10, 8, false, 0);
  lamp(ctx, 'chambre', [-9.6, F + 1.0, -2.5], '#ffbb77', 4, 5, false, 0.02);
  // Extérieur : projecteurs de la piscine et lampadaires de l'allée.
  lamp(ctx, 'piscine', [5, -0.9, 7.5], '#58e1ff', 22, 10, false, 0);
  lamp(ctx, 'lampadaire-1', [4.6, 3.55, -22], '#ffc47a', 22, 16, false, 0.06);
  lamp(ctx, 'lampadaire-2', [13.4, 3.55, -17], '#ffc47a', 22, 16, false, 0.06);
  // L'eau de la piscine s'illumine de l'intérieur.
  const water = ctx.lib.get('water');
  water.emissive = new THREE.Color('#0a5a6e');
  water.emissiveIntensity = 0.6;
}

function dayLights(ctx: MissionContext): void {
  // Pas de lampe le jour : le soleil, le ciel et les sondes font tout.
  void ctx;
}
