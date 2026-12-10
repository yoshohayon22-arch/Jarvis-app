import * as THREE from 'three';
import type { Physics, RAPIER } from '../core/Physics';
import { toon } from '../core/Toon';
import { BRIDGE, CABIN, CARGO, FOREDECK, GANGWAY, HOUSE, ROOMS, SAILING, SEA_LANE } from '../data/bateau';
import { APRON_Y, WATER_Y } from '../data/port';
import { Builder, checkerTexture, Door, parquetTexture, textTexture } from '../heists/InteriorKit';
import { Furnishing } from '../heists/Furnishing';
import { registerNightEmissive } from '../world/NightLights';
import { hullGeometry, paintedText } from '../world/Port';
import type { ExtraInteraction, HeistActions, InteriorContext, MissionInterior, Waypoint } from './types';
import type { Stealth } from '../stealth/Stealth';

/**
 * Le cargo « SILVER GULL » et son rouf (jalon 19), branchés par `buildInterior` dans `bateau.ts`.
 *
 * Tout le navire est construit ici : la coque, le pont et son pavois, la passerelle, le château
 * arrière, le rouf (coursive, carré, cabine du capitaine, soute), le pont avant (panneau de cale,
 * grue, caisses). Ce qui est propre au casse :
 *  - la soute est fermée à clé : la clé est sur la table de nuit du capitaine, qui dort ;
 *  - le cargo n'est à quai que de 19 h à 5 h. Il arrive du large en glissant vers l'ouest et
 *    repart vers l'est ; à quai seulement, ses collisions et ses trois matelots sont là.
 *    Il attend que Johnny soit descendu (et que la mission soit finie) pour partir.
 *
 * Les collisions de tout le navire passent par un « enregistreur » : on les coupe toutes quand
 * le cargo n'est pas à quai.
 */

/** Les butins construits ici (le coffre du capitaine passe par `Furnishing`). */
const OWN = new Set(['or', 'pieces', 'chrono']);

const D = CARGO.deck;
const LEN = CARGO.x1 - CARGO.x0;
const CX = (CARGO.x0 + CARGO.x1) / 2;
/** Où l'effilement de la proue commence (comme `hullGeometry`). */
const BOW_X = CARGO.x1 - LEN * CARGO.bow;
const R = CARGO.rail;
const WHITE = '#f1ece2';
const HULL = '#1f4a3f';
const NIGHT_GLASS = '#ffd98a';

/** Une ouverture dans un mur : de `a` à `b` le long du mur, de `y0` à `y1`. */
interface Hole {
  a: number;
  b: number;
  y0: number;
  y1: number;
}

/** Les collisions du navire : créées comme d'habitude, mais gardées pour les couper d'un coup. */
class ColliderLog {
  readonly list: RAPIER.Collider[] = [];
  constructor(private readonly physics: Physics) {}

  addStaticBox(center: THREE.Vector3Like, half: THREE.Vector3Like, rotY = 0): RAPIER.Collider {
    const c = this.physics.addStaticBox(center, half, rotY);
    this.list.push(c);
    return c;
  }

  addStaticCylinder(center: THREE.Vector3Like, halfHeight: number, radius: number): RAPIER.Collider {
    const c = this.physics.addStaticCylinder(center, halfHeight, radius);
    this.list.push(c);
    return c;
  }
}

/** Une boîte posée (pratique pour le décor extérieur). */
function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

/** Tôle peinte de la soute : plaques rivetées. */
function steelPlateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#6b737a';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#5a6168';
  g.fillRect(0, 62, 128, 4);
  g.fillRect(62, 0, 4, 128);
  g.fillStyle = '#8a9298';
  for (let i = 8; i < 128; i += 16) {
    for (const k of [56, 72]) {
      g.beginPath();
      g.arc(i, k, 2, 0, Math.PI * 2);
      g.arc(k, i, 2, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

type Presence = 'away' | 'arriving' | 'docked' | 'leaving';

export class CargoInterior implements MissionInterior {
  readonly serviceDoor: Door;
  /** La porte d'acier de la soute, fermée à clé. */
  private readonly soute: Door;
  private readonly b: Builder;
  private readonly f: Furnishing;
  private readonly heist: HeistActions;
  private readonly stealth: Stealth;
  private readonly log: ColliderLog;
  /** Tout le navire (il glisse sur l'eau quand il arrive et repart). */
  private readonly ship = new THREE.Group();
  /** Ce qui n'existe qu'à quai : la passerelle, les amarres. */
  private readonly moored = new THREE.Group();
  /** Les butins faits ici : ce qui disparaît quand on les prend. */
  private readonly own = new Map<string, { item: THREE.Object3D; taken: boolean }>();
  private readonly key: THREE.Object3D;
  private readonly snore: THREE.Sprite;
  /** Bouche la brèche du mur invisible du quai quand le cargo n'est pas là (pas de chute à l'eau). */
  private readonly quayGap: RAPIER.Collider;
  private hasKey = false;
  private presence: Presence = 'away';
  /** Décalage vers l'est (m) : 0 = à quai. */
  private offset = SEA_LANE;
  private first = true;
  private time = 0;

  constructor({ scene, physics, mission, heist, stealth }: InteriorContext) {
    this.heist = heist;
    this.stealth = stealth;
    this.log = new ColliderLog(physics);
    this.b = new Builder(scene, this.log as unknown as Physics, 'cargo-silver-gull');
    this.f = new Furnishing(this.b, D);
    scene.add(this.ship);
    this.ship.add(this.b.root);
    this.ship.add(this.moored);

    this.buildHull();
    this.buildGangway();
    this.buildBridge();
    this.buildForedeck();
    this.buildHouse();
    this.buildMess();
    const cabin = this.buildCabin();
    this.key = cabin.key;
    this.snore = cabin.snore;
    this.buildHold();
    this.serviceDoor = this.buildServiceDoor();
    this.soute = this.buildHoldDoor();
    for (const l of mission.loot) if (!OWN.has(l.id)) this.f.add(l);
    // Le boîtier d'alarme, sur la tôle du rouf, face au quai (au nord).
    this.f.alarmBox(mission.alarm!, Math.PI);
    this.b.finish();
    this.serviceDoor.set(false, true);
    this.soute.set(false, true);
    this.setOpen(false);
    // (Hors du journal des collisions : elle fait l'inverse du reste du navire.)
    this.quayGap = physics.addStaticBox({ x: GANGWAY.x, y: 10, z: GANGWAY.z0 + 0.5 }, { x: GANGWAY.width / 2 + 0.05, y: 20, z: 0.5 });
    // Au départ, le cargo est au large (le premier `update` le met à sa place selon l'heure).
    this.setColliders(false);
    this.ship.visible = false;
  }

  /* ------------------------------------------------------------------ */
  /* Murs (comme l'entrepôt : on découpe les pans autour des ouvertures) */
  /* ------------------------------------------------------------------ */

  private slabs(from: number, to: number, y0: number, y1: number, holes: Hole[], put: (a: number, c: number, ya: number, yb: number) => void): void {
    let at = from;
    for (const h of [...holes].sort((p, q) => p.a - q.a)) {
      if (h.a > at) put(at, h.a, y0, y1);
      if (h.y0 > y0) put(h.a, h.b, y0, h.y0);
      if (h.y1 < y1) put(h.a, h.b, h.y1, y1);
      at = h.b;
    }
    if (at < to) put(at, to, y0, y1);
  }

  /** Mur le long de X (épaisseur de z0 à z1) : face nord `north`, face sud `south`. */
  private wallX(z0: number, z1: number, x0: number, x1: number, y1: number, north: THREE.Material, south: THREE.Material, holes: Hole[] = []): void {
    const zm = (z0 + z1) / 2;
    this.slabs(x0, x1, D, y1, holes, (a, c, ya, yb) => {
      this.b.block(a, c, ya, yb, z0, zm, north, false);
      this.b.block(a, c, ya, yb, zm, z1, south, false);
      this.log.addStaticBox({ x: (a + c) / 2, y: (ya + yb) / 2, z: zm }, { x: (c - a) / 2, y: (yb - ya) / 2, z: (z1 - z0) / 2 });
    });
  }

  /** Mur le long de Z (épaisseur de x0 à x1) : face ouest `west`, face est `east`. */
  private wallZ(x0: number, x1: number, z0: number, z1: number, y1: number, west: THREE.Material, east: THREE.Material, holes: Hole[] = []): void {
    const xm = (x0 + x1) / 2;
    this.slabs(z0, z1, D, y1, holes, (a, c, ya, yb) => {
      this.b.block(x0, xm, ya, yb, a, c, west, false);
      this.b.block(xm, x1, ya, yb, a, c, east, false);
      this.log.addStaticBox({ x: xm, y: (ya + yb) / 2, z: (a + c) / 2 }, { x: (x1 - x0) / 2, y: (yb - ya) / 2, z: (c - a) / 2 });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Coque, pont, pavois                                                 */
  /* ------------------------------------------------------------------ */

  private buildHull(): void {
    const s = this.ship;
    const B = CARGO.beam;
    const bottom = WATER_Y - 3;
    // Coque vert sombre, carène rouge sous la flottaison, liseré blanc au ras du pont.
    const hull = new THREE.Mesh(hullGeometry(LEN, B, D - 0.1 - bottom, CARGO.bow), toon(HULL));
    hull.position.set(CX, bottom, CARGO.z);
    s.add(hull);
    const keel = new THREE.Mesh(hullGeometry(LEN + 0.3, B + 0.3, 0.9, CARGO.bow), toon('#a63a3a'));
    keel.position.set(CX, WATER_Y - 0.35, CARGO.z);
    s.add(keel);
    const sheer = new THREE.Mesh(hullGeometry(LEN + 0.2, B + 0.2, 0.3, CARGO.bow), toon(WHITE));
    sheer.position.set(CX, D - 0.45, CARGO.z);
    s.add(sheer);
    // Le pont : tôle vert-de-gris.
    const deck = new THREE.Mesh(hullGeometry(LEN - 0.6, B - 0.6, 0.1, CARGO.bow), toon('#6f7f63'));
    deck.position.set(CX, D - 0.1, CARGO.z);
    s.add(deck);
    // Le nom, des deux côtés de la proue et sur la poupe.
    const name = new THREE.MeshBasicMaterial({ map: paintedText(CARGO.name, '', WHITE), transparent: true });
    for (const k of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.7), name);
      p.position.set(BOW_X - 5.5, D - 1.4, CARGO.z + k * (B / 2 + 0.03));
      p.rotation.y = k > 0 ? 0 : Math.PI;
      s.add(p);
    }
    const stern = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.7), new THREE.MeshBasicMaterial({ map: paintedText(CARGO.name, CARGO.port, WHITE), transparent: true }));
    stern.position.set(CARGO.x0 - 0.05 - B * 0.06 * 0.5, D - 1.5, CARGO.z);
    stern.rotation.y = -Math.PI / 2;
    s.add(stern);

    // Collision du pont (un bloc plein jusqu'à l'eau : on ne passe pas au travers).
    const half = (x0: number, x1: number, z0: number, z1: number) => {
      this.log.addStaticBox({ x: (x0 + x1) / 2, y: (WATER_Y + D) / 2, z: (z0 + z1) / 2 }, { x: (x1 - x0) / 2, y: (D - WATER_Y) / 2, z: (z1 - z0) / 2 });
    };
    half(R.stern - 0.1, BOW_X, R.north, R.south);
    half(BOW_X, BOW_X + 3.5, R.north + 0.8, R.south - 0.8);
    half(BOW_X + 3.5, BOW_X + 6.5, R.north + 2.3, R.south - 2.3);
    half(BOW_X + 6.5, CARGO.x1 - 0.4, R.north + 3.9, R.south - 3.9);

    // Le pavois : blanc, une lisse sombre ; la collision est plus haute (on ne saute pas par-dessus).
    const white = toon(WHITE);
    const cap = toon('#2b3a4a');
    const h = R.height;
    const g0 = GANGWAY.x - GANGWAY.width / 2;
    const g1 = GANGWAY.x + GANGWAY.width / 2;
    const rail = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const rot = Math.atan2(-(z1 - z0), x1 - x0);
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const wall = box(len, h, 0.15, white, cx, D + h / 2, cz);
      wall.rotation.y = rot;
      s.add(wall);
      const top = box(len, 0.08, 0.24, cap, cx, D + h + 0.04, cz);
      top.rotation.y = rot;
      s.add(top);
      this.log.addStaticBox({ x: cx, y: D + 0.8, z: cz }, { x: len / 2, y: 0.8, z: 0.1 }, rot);
    };
    rail(R.stern, R.north, g0, R.north);
    rail(g1, R.north, BOW_X, R.north);
    rail(R.stern, R.south, BOW_X, R.south);
    rail(R.stern, R.north, R.stern, R.south);
    rail(BOW_X, R.north, CARGO.x1 - 0.4, CARGO.z);
    rail(BOW_X, R.south, CARGO.x1 - 0.4, CARGO.z);

    // Les amarres, de la proue et de la poupe aux bittes du quai (à quai seulement).
    const rope = toon('#d9c79a');
    for (const [qx, sx] of [[73, R.stern + 1], [109, BOW_X + 0.5]] as const) {
      const a = new THREE.Vector3(qx, APRON_Y + 0.75, 148.9);
      const c = new THREE.Vector3(sx, D + h, R.north + 0.4);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, a.distanceTo(c), 6), rope);
      m.position.copy(a).add(c).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize());
      this.moored.add(m);
    }
    s.traverse((o) => {
      o.castShadow = true;
    });
  }

  /** La passerelle : sept marches du quai au pont, deux mains courantes. */
  private buildGangway(): void {
    const g = this.moored;
    const x0 = GANGWAY.x - GANGWAY.width / 2;
    const x1 = GANGWAY.x + GANGWAY.width / 2;
    const n = GANGWAY.steps;
    const run = (R.north - GANGWAY.z0) / n;
    const rise = (D - APRON_Y) / n;
    const tread = toon('#d9c79a');
    const steel = toon('#4a4e5c');
    for (let k = 0; k < n; k++) {
      const top = APRON_Y + rise * (k + 1);
      const z = GANGWAY.z0 + run * (k + 0.5);
      g.add(box(GANGWAY.width, 0.08, run + 0.04, tread, GANGWAY.x, top - 0.04, z));
      // Une collision mince par marche (Johnny monte les marches comme un trottoir).
      this.log.addStaticBox({ x: GANGWAY.x, y: top - 0.15, z }, { x: GANGWAY.width / 2, y: 0.15, z: run / 2 });
    }
    // Les deux limons (en pente) et les mains courantes.
    const len = Math.hypot(R.north - GANGWAY.z0, D - APRON_Y);
    const slope = Math.atan2(D - APRON_Y, R.north - GANGWAY.z0);
    for (const x of [x0 - 0.05, x1 + 0.05]) {
      const side = box(0.08, 0.3, len, steel, x, (APRON_Y + D) / 2 - 0.05, (GANGWAY.z0 + R.north) / 2);
      side.rotation.x = -slope;
      g.add(side);
      const hand = box(0.06, 0.06, len, toon(WHITE), x, (APRON_Y + D) / 2 + 0.95, (GANGWAY.z0 + R.north) / 2);
      hand.rotation.x = -slope;
      g.add(hand);
      for (let k = 0; k <= n; k += 2) {
        const z = GANGWAY.z0 + run * k;
        const y = APRON_Y + rise * k;
        g.add(box(0.05, 1.0, 0.05, steel, x, y + 0.5, z));
      }
      this.log.addStaticBox({ x, y: (APRON_Y + D) / 2 + 0.8, z: (GANGWAY.z0 + R.north) / 2 }, { x: 0.05, y: 1.4, z: (R.north - GANGWAY.z0) / 2 });
    }
    g.traverse((o) => {
      o.castShadow = true;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Château arrière, pont avant                                          */
  /* ------------------------------------------------------------------ */

  private buildBridge(): void {
    const s = this.ship;
    const { x0, x1, z0, z1 } = BRIDGE;
    const white = toon(WHITE);
    const glass = toon('#2b3a4a', { emissive: NIGHT_GLASS, emissiveIntensity: 0 });
    registerNightEmissive(glass, NIGHT_GLASS, 0.9);
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    // Deux étages de cabines, la timonerie au-dessus (plus large : les ailerons).
    s.add(box(x1 - x0, 4.6, z1 - z0, white, cx, D + 2.3, cz));
    s.add(box(x1 - x0 - 0.6, 2.2, z1 - z0 + 2.0, white, cx, D + 5.7, cz));
    s.add(box(x1 - x0 - 0.3, 0.25, z1 - z0 + 2.4, toon('#c8243a'), cx, D + 6.9, cz));
    // Les vitres de la timonerie (face à la proue) et les hublots des cabines.
    s.add(box(0.06, 0.9, z1 - z0 + 1.6, glass, x1 - 0.28, D + 5.9, cz));
    const port = new THREE.CircleGeometry(0.22, 14);
    for (let f = 0; f < 2; f++) {
      for (let z = z0 + 1.2; z < z1 - 0.8; z += 1.6) {
        const m = new THREE.Mesh(port, glass);
        m.position.set(x1 + 0.01, D + 1.5 + f * 2.2, z);
        m.rotation.y = Math.PI / 2;
        s.add(m);
      }
      for (let x = x0 + 1; x < x1 - 0.5; x += 1.6) {
        for (const k of [-1, 1]) {
          const m = new THREE.Mesh(port, glass);
          m.position.set(x, D + 1.5 + f * 2.2, k > 0 ? z1 + 0.01 : z0 - 0.01);
          m.rotation.y = k > 0 ? 0 : Math.PI;
          s.add(m);
        }
      }
    }
    // La porte du château (fermée), côté pont.
    s.add(box(0.06, 2.0, 1.0, toon('#3a4a5a'), x1 + 0.03, D + 1.0, cz - 2));
    // La cheminée : rouge, bande blanche, « SG ».
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 3.6, 16), toon('#c8243a'));
    funnel.scale.z = 0.75;
    funnel.position.set(x0 + 1.6, D + 8.6, cz);
    s.add(funnel);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.2, 0.7, 16), toon(WHITE));
    band.scale.z = 0.75;
    band.position.set(x0 + 1.6, D + 9.3, cz);
    s.add(band);
    s.add(box(0.12, 0.25, 0.12, toon('#1c1a22'), x0 + 1.6, D + 10.5, cz));
    // Le mât radar sur la timonerie, et son feu.
    s.add(box(0.18, 3.2, 0.18, white, cx + 1, D + 8.4, cz));
    s.add(box(2.0, 0.12, 0.3, toon('#2b3a4a'), cx + 1, D + 9.6, cz));
    const lamp = toon('#fff1c8', { emissive: '#fff1c8', emissiveIntensity: 0 });
    registerNightEmissive(lamp, '#fff1c8', 1.2);
    s.add(box(0.25, 0.25, 0.25, lamp, cx + 1, D + 10.1, cz));
    this.log.addStaticBox({ x: cx, y: D + 3.5, z: cz }, { x: (x1 - x0) / 2, y: 3.5, z: (z1 - z0) / 2 });
  }

  private buildForedeck(): void {
    const s = this.ship;
    const hz = FOREDECK.hatch;
    // Le panneau de cale : un grand couvercle vert, nervuré ; on se cache derrière.
    const hatch = toon('#2b5f4a');
    s.add(box(hz.x1 - hz.x0, hz.height, hz.z1 - hz.z0, hatch, (hz.x0 + hz.x1) / 2, D + hz.height / 2, (hz.z0 + hz.z1) / 2));
    for (let z = hz.z0 + 0.5; z < hz.z1; z += 1.0) {
      s.add(box(hz.x1 - hz.x0 + 0.06, 0.08, 0.1, toon('#244f3d'), (hz.x0 + hz.x1) / 2, D + hz.height + 0.04, z));
    }
    this.log.addStaticBox({ x: (hz.x0 + hz.x1) / 2, y: D + hz.height / 2, z: (hz.z0 + hz.z1) / 2 }, { x: (hz.x1 - hz.x0) / 2, y: hz.height / 2, z: (hz.z1 - hz.z0) / 2 });
    // La grue de pont : un fût, une flèche relevée vers la proue, un crochet.
    const yellow = toon('#e8b931');
    const c = FOREDECK.crane;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 5, 12), yellow);
    post.position.set(c.x, D + 2.5, c.z);
    s.add(post);
    s.add(box(1.2, 0.9, 1.0, yellow, c.x, D + 5.2, c.z));
    const jib = box(6.5, 0.3, 0.3, yellow, c.x + 2.6, D + 6.4, c.z);
    jib.rotation.z = 0.45;
    s.add(jib);
    s.add(box(0.04, 2.6, 0.04, toon('#2a2833'), c.x + 5.3, D + 6.4, c.z));
    s.add(box(0.3, 0.3, 0.3, toon('#2a2833'), c.x + 5.3, D + 5.0, c.z));
    this.log.addStaticCylinder({ x: c.x, y: D + 2.5, z: c.z }, 2.5, 0.5);
    // Caisses arrimées (on se cache derrière aussi).
    const wood = toon('#b98a55');
    const slat = toon('#5b3a29');
    for (const cr of FOREDECK.crates) {
      const size = 1.1;
      for (let k = 0; k < cr.high; k++) {
        s.add(box(size, size, size, wood, cr.x, D + size / 2 + k * size, cr.z));
        s.add(box(size + 0.04, 0.1, size + 0.04, slat, cr.x, D + size * (k + 1) - 0.1, cr.z));
      }
      this.log.addStaticBox({ x: cr.x, y: D + (cr.high * size) / 2, z: cr.z }, { x: size / 2, y: (cr.high * size) / 2, z: size / 2 });
    }
    // Le guindeau (le treuil de l'ancre) et sa chaîne, le mât de proue et son feu.
    const iron = toon('#2a2833');
    const w = FOREDECK.windlass;
    s.add(box(1.0, 0.6, 1.4, iron, w.x, D + 0.3, w.z));
    for (const k of [-1, 1]) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 12).rotateX(Math.PI / 2), toon('#8a4f3a'));
      drum.position.set(w.x, D + 0.7, w.z + k * 0.5);
      s.add(drum);
    }
    s.add(box(1.4, 0.06, 0.16, iron, w.x + 0.9, D + 0.03, w.z));
    this.log.addStaticBox({ x: w.x, y: D + 0.4, z: w.z }, { x: 0.5, y: 0.4, z: 0.75 });
    s.add(box(0.22, 6, 0.22, toon(WHITE), CARGO.x1 - 2.6, D + 3, CARGO.z));
    const lamp = toon('#fff1c8', { emissive: '#fff1c8', emissiveIntensity: 0 });
    registerNightEmissive(lamp, '#fff1c8', 1.2);
    s.add(box(0.3, 0.3, 0.3, lamp, CARGO.x1 - 2.6, D + 6.1, CARGO.z));
    this.log.addStaticCylinder({ x: CARGO.x1 - 2.6, y: D + 1.5, z: CARGO.z }, 1.5, 0.2);
  }

  /* ------------------------------------------------------------------ */
  /* Le rouf : murs, sols, coursive                                       */
  /* ------------------------------------------------------------------ */

  private buildHouse(): void {
    const { b } = this;
    const H = HOUSE;
    const top = D + H.height;
    const t = H.wall;
    const outside = toon(WHITE);
    const corridor = b.mat('#d9cfb8', 0.45);
    const carre = b.mat('#c7604a', 0.35);
    const cabin = b.mat('#3f5a8a', 0.35);
    const hold = b.mat('#ffffff', 0.3, (() => {
      const tex = steelPlateTexture();
      tex.repeat.set(2, 1);
      return tex;
    })());
    const sd = H.serviceDoor;
    const doorHole: Hole = { a: sd.x - sd.width / 2, b: sd.x + sd.width / 2, y0: D, y1: D + sd.height };
    // Les murs extérieurs : tôle blanche dehors, chaque pièce sa couleur dedans.
    this.wallX(H.z0, H.z0 + t, H.x0, H.x1, top, outside, corridor, [doorHole]);
    this.wallX(H.z1 - t, H.z1, H.x0, H.walls[0], top, carre, outside);
    this.wallX(H.z1 - t, H.z1, H.walls[0], H.walls[1], top, cabin, outside);
    this.wallX(H.z1 - t, H.z1, H.walls[1], H.x1, top, hold, outside);
    this.wallZ(H.x0, H.x0 + t, H.z0 + t, H.corridor.z, top, outside, corridor);
    this.wallZ(H.x0, H.x0 + t, H.corridor.z, H.z1 - t, top, outside, carre);
    this.wallZ(H.x1 - t, H.x1, H.z0 + t, H.corridor.z, top, corridor, outside);
    this.wallZ(H.x1 - t, H.x1, H.corridor.z, H.z1 - t, top, hold, outside);
    // La cloison de la coursive et ses trois portes.
    const c = H.corridor;
    const doorY = D + 2.05;
    const holes = Object.values(H.doors).map((d): Hole => ({ a: d.x0, b: d.x1, y0: D, y1: doorY }));
    this.slabs(H.x0 + t, H.x1 - t, D, top, holes, (a, cc, ya, yb) => {
      const zm = c.z + c.thick / 2;
      b.block(a, cc, ya, yb, c.z, zm, corridor, false);
      const back = cc <= H.walls[0] ? carre : cc <= H.walls[1] ? cabin : hold;
      b.block(a, cc, ya, yb, zm, c.z + c.thick, back, false);
      this.log.addStaticBox({ x: (a + cc) / 2, y: (ya + yb) / 2, z: zm }, { x: (cc - a) / 2, y: (yb - ya) / 2, z: c.thick / 2 });
    });
    // Les cloisons entre les pièces.
    this.wallZ(H.walls[0], H.walls[0] + H.thin, c.z + c.thick, H.z1 - t, top, carre, cabin);
    this.wallZ(H.walls[1], H.walls[1] + H.thin, c.z + c.thick, H.z1 - t, top, cabin, hold);
    // Encadrements des portes (laiton) et plaques.
    const brass = b.mat('#c9a227', 0.35);
    for (const [id, d] of Object.entries(H.doors)) {
      for (const x of [d.x0 - 0.06, d.x1]) b.block(x, x + 0.06, D, doorY + 0.06, c.z - 0.03, c.z + c.thick + 0.03, brass, false);
      b.block(d.x0 - 0.06, d.x1 + 0.06, doorY, doorY + 0.06, c.z - 0.03, c.z + c.thick + 0.03, brass, false);
      const label = { carre: 'CARRÉ', cabine: 'CAPITAINE', soute: 'SOUTE' }[id] ?? id;
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), new THREE.MeshBasicMaterial({ map: textTexture(label, '#2b2b33', '#e8d9a8', 256, 64) }));
      b.add(plate, (d.x0 + d.x1) / 2, doorY + 0.25, c.z - 0.02).rotation.y = Math.PI;
    }
    // Sols : linoléum de la coursive, damier du carré, parquet de la cabine, tôle de la soute.
    const floor = (x0: number, x1: number, z0: number, z1: number, m: THREE.Material) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), m);
      b.add(p, (x0 + x1) / 2, D + 0.004, (z0 + z1) / 2);
    };
    floor(H.x0 + t, H.x1 - t, H.z0 + t, c.z, b.mat('#4f6b7a', 0.3));
    const check = checkerTexture('#efe6d2', '#2b5f4a');
    check.repeat.set((ROOMS.carre.x1 - ROOMS.carre.x0) / 1.2, (ROOMS.z1 - ROOMS.z0) / 1.2);
    floor(ROOMS.carre.x0, ROOMS.carre.x1, ROOMS.z0, ROOMS.z1, b.mat('#ffffff', 0.3, check));
    const parquet = parquetTexture();
    parquet.repeat.set((ROOMS.cabine.x1 - ROOMS.cabine.x0) / 2, (ROOMS.z1 - ROOMS.z0) / 2);
    floor(ROOMS.cabine.x0, ROOMS.cabine.x1, ROOMS.z0, ROOMS.z1, b.mat('#ffffff', 0.3, parquet));
    floor(ROOMS.soute.x0, ROOMS.soute.x1, ROOMS.z0, ROOMS.z1, b.mat('#5b6168', 0.3));
    // Plafond, toit (avec sa main courante), canot de sauvetage sur ses bossoirs.
    b.block(H.x0 + t, H.x1 - t, top - 0.04, top, H.z0 + t, H.z1 - t, b.mat('#efe6d2', 0.4), false);
    const roof = toon('#d9cfb8');
    this.ship.add(box(H.x1 - H.x0 + 0.3, 0.2, H.z1 - H.z0 + 0.3, roof, (H.x0 + H.x1) / 2, top + 0.1, (H.z0 + H.z1) / 2));
    const steel = toon('#4a4e5c');
    for (const z of [H.z0 + 0.1, H.z1 - 0.1]) {
      this.ship.add(box(H.x1 - H.x0, 0.05, 0.05, steel, (H.x0 + H.x1) / 2, top + 1.0, z));
      for (let x = H.x0 + 0.1; x <= H.x1; x += 2) this.ship.add(box(0.05, 0.8, 0.05, steel, x, top + 0.6, z));
    }
    const boat = new THREE.Mesh(hullGeometry(5, 1.8, 0.9, 0.3), toon('#ff6a2a'));
    boat.position.set(91, top + 0.55, (H.z0 + H.z1) / 2 + 1.2);
    this.ship.add(boat);
    this.ship.add(box(4.6, 0.12, 1.4, toon(WHITE), 91, top + 1.48, (H.z0 + H.z1) / 2 + 1.2));
    for (const x of [89, 93]) this.ship.add(box(0.12, 1.6, 0.12, steel, x, top + 0.9, (H.z0 + H.z1) / 2 + 2.1));
    // Hublots, dehors (ils s'allument la nuit) et dedans.
    const glass = toon('#2b3a4a', { emissive: NIGHT_GLASS, emissiveIntensity: 0 });
    registerNightEmissive(glass, NIGHT_GLASS, 0.8);
    const port = new THREE.CircleGeometry(0.2, 14);
    const ring = new THREE.RingGeometry(0.2, 0.27, 14);
    const inGlass = b.mat('#7fa8c9', 0.6);
    for (const x of [86, 88, 92.5, 96.5]) {
      for (const [z, rot] of [[H.z0 - 0.01, Math.PI], [H.z1 + 0.01, 0]] as const) {
        if (Math.abs(x - sd.x) < 1 && z < H.z0) continue;
        const m = new THREE.Mesh(port, glass);
        m.position.set(x, D + 1.6, z);
        m.rotation.y = rot;
        this.ship.add(m);
        const r = new THREE.Mesh(ring, toon('#c9a227'));
        r.position.set(x, D + 1.6, z + (rot === 0 ? 0.005 : -0.005));
        r.rotation.y = rot;
        this.ship.add(r);
      }
      // Côté intérieur (les pièces au sud, la coursive au nord).
      for (const [z, rot] of [[H.z0 + t + 0.01, 0], [H.z1 - t - 0.01, Math.PI]] as const) {
        if (Math.abs(x - sd.x) < 1 && rot === 0) continue;
        const m = new THREE.Mesh(port, inGlass);
        m.position.set(x, D + 1.6, z);
        m.rotation.y = rot;
        b.add(m, x, D + 1.6, z);
      }
    }
    // Lampes du plafond : coursive et pièces.
    const disc = new THREE.CircleGeometry(0.22, 16).rotateX(Math.PI / 2);
    const lamps: [number, number][] = [[86, 156.1], [90.5, 156.1], [95.5, 156.1], [86.8, 159.5], [91.5, 159.3], [95.7, 159.5]];
    for (const [x, z] of lamps) {
      b.block(x - 0.25, x + 0.25, top - 0.1, top - 0.04, z - 0.25, z + 0.25, b.mat('#c9a227', 0.35), false);
      b.add(new THREE.Mesh(disc, b.lampMat), x, top - 0.11, z);
    }
    // Dans la coursive : bouée, extincteur, carte du port.
    const ringMat = new THREE.MeshBasicMaterial({ map: textTexture('SILVER GULL', '#ffffff', '#ff6a2a', 256, 64) });
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.08, 8, 18), b.mat('#ff6a2a', 0.4));
    b.add(buoy, 85.2, D + 1.6, H.z0 + t + 0.1);
    b.add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.12), ringMat), 85.2, D + 1.2, H.z0 + t + 0.03);
    const ext = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 10), b.mat('#c8243a', 0.4));
    b.add(ext, 97.6, D + 0.55, 155.6);
    const chart = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), new THREE.MeshBasicMaterial({ map: textTexture('ROUTE : SUNSET → ???', '#2b2b33', '#e8d9a8', 512, 128) }));
    chart.rotation.y = Math.PI;
    b.add(chart, 93.2, D + 1.5, c.z - 0.01);
  }

  /* ------------------------------------------------------------------ */
  /* Carré, cabine, soute                                                */
  /* ------------------------------------------------------------------ */

  /** Le carré : une longue table, un banc, le fourneau et sa cafetière. */
  private buildMess(): void {
    const { b } = this;
    const wood = b.mat('#8a5a3c', 0.3);
    const dark = b.mat('#5b3a29', 0.3);
    b.block(84.5, 85.7, D + 0.7, D + 0.78, 158.2, 161.0, wood);
    for (const z of [158.3, 160.9]) b.block(84.9, 85.3, D, D + 0.7, z - 0.05, z + 0.05, dark, false);
    this.log.addStaticBox({ x: 85.1, y: D + 0.39, z: 159.6 }, { x: 0.6, y: 0.39, z: 1.4 });
    b.block(85.9, 86.3, D, D + 0.45, 158.2, 161.0, dark);
    // Assiettes, quarts de café, un jeu de cartes.
    const plate = new THREE.CylinderGeometry(0.13, 0.13, 0.02, 14);
    for (const z of [158.7, 159.6, 160.5]) {
      b.add(new THREE.Mesh(plate, b.mat('#f6f0e4', 0.4)), 85.3, D + 0.79, z);
      b.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 10), b.mat('#3f5a8a', 0.4)), 84.85, D + 0.83, z + 0.2);
    }
    // Le fourneau, contre la tôle du fond.
    b.block(87.0, 88.2, D, D + 0.9, 161.15, 161.78, b.mat('#2b2b33', 0.3));
    b.block(87.05, 88.15, D + 0.9, D + 0.94, 161.2, 161.74, b.mat('#9aa3a8', 0.35), false);
    b.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.28, 12), b.mat('#c9a227', 0.4)), 87.4, D + 1.08, 161.45);
    // Étagère de conserves et affiche.
    b.block(84.25, 84.55, D + 1.5, D + 1.54, 158.4, 160.6, dark, false);
    const cans = b.mat('#c7604a', 0.4);
    for (let z = 158.55; z < 160.5; z += 0.25) b.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10), cans), 84.4, D + 1.61, z);
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.7), new THREE.MeshBasicMaterial({ map: textTexture('SILVER GULL', '#ffffff', '#2b5f4a', 256, 128) }));
    poster.rotation.y = Math.PI / 2;
    b.add(poster, 84.22, D + 1.9, 159.6);
  }

  /** La cabine du capitaine : il dort ; la clé de la soute est sur la table de nuit. */
  private buildCabin(): { key: THREE.Object3D; snore: THREE.Sprite } {
    const { b } = this;
    const k = CABIN.bunk;
    const wood = b.mat('#6b4a32', 0.3);
    // La couchette, un matelas, la couverture sur le capitaine endormi.
    b.block(k.x0, k.x1, D, D + 0.45, k.z0, k.z1, wood);
    b.block(k.x0 + 0.05, k.x1 - 0.05, D + 0.45, D + 0.6, k.z0 + 0.05, k.z1 - 0.05, b.mat('#efe6d2', 0.4), false);
    b.block(k.x0 - 0.05, k.x0 + 0.05, D, D + 1.0, k.z0, k.z1, wood, false);
    const blanket = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.1, 4, 10).rotateZ(Math.PI / 2), b.mat('#3f5a8a', 0.35));
    blanket.scale.set(1, 0.65, 1);
    b.add(blanket, (k.x0 + k.x1) / 2 + 0.15, D + 0.75, (k.z0 + k.z1) / 2);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), b.mat('#f0c39a', 0.4));
    b.add(head, k.x0 + 0.32, D + 0.78, (k.z0 + k.z1) / 2);
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), b.mat('#f6f0e4', 0.45));
    b.add(beard, k.x0 + 0.38, D + 0.72, (k.z0 + k.z1) / 2 - 0.1);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.6), b.mat('#ffffff', 0.45));
    b.add(pillow, k.x0 + 0.22, D + 0.66, (k.z0 + k.z1) / 2);
    // La casquette de capitaine, accrochée au mur.
    const capMat = b.mat('#1c1a22', 0.35);
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.1, 14), b.mat(WHITE, 0.45));
    b.add(capTop, 90.2, D + 1.65, k.z1 + 0.0);
    b.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.1), capMat), 90.2, D + 1.58, k.z1 - 0.12);
    // Les « Z » du ronflement, qui flottent au-dessus de lui.
    const snore = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture('Z z z', '#ffffff', 'rgba(0,0,0,0)', 256, 96), transparent: true, depthWrite: false }));
    snore.scale.set(0.7, 0.26, 1);
    b.add(snore, k.x0 + 0.5, D + 1.3, (k.z0 + k.z1) / 2);
    // La table de nuit, sa lampe et la clé.
    const n = CABIN.nightstand;
    b.block(n.x - 0.3, n.x + 0.3, D, D + 0.55, n.z - 0.3, n.z + 0.3, wood);
    b.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.25, 10), b.mat('#c9a227', 0.4)), n.x + 0.15, D + 0.68, n.z + 0.1);
    b.add(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.16, 12, 1, true), b.mat('#e8d9a8', 0.6)), n.x + 0.15, D + 0.86, n.z + 0.1);
    const key = new THREE.Group();
    const gold = new THREE.MeshToonMaterial({ color: '#f2c14e', emissive: '#c9a227', emissiveIntensity: 0.6 });
    key.add(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 14).rotateX(Math.PI / 2), gold));
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.025), gold);
    shaft.position.x = 0.12;
    key.add(shaft);
    const bit = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.06), gold);
    bit.position.set(0.18, 0, 0.03);
    key.add(bit);
    b.add(key, n.x - 0.12, D + 0.57, n.z - 0.05);
    // Le bureau contre la cloison du carré : cartes marines, et le chronomètre (butin).
    b.block(89.6, 90.35, D + 0.72, D + 0.78, 158.0, 159.5, wood);
    b.block(89.62, 89.7, D, D + 0.72, 158.05, 159.45, wood, false);
    this.log.addStaticBox({ x: 89.97, y: D + 0.39, z: 158.75 }, { x: 0.38, y: 0.39, z: 0.75 });
    const map = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8).rotateX(-Math.PI / 2), b.mat('#e8d9a8', 0.4));
    b.add(map, 89.92, D + 0.785, 159.0);
    const chrono = new THREE.Group();
    chrono.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.22), b.mat('#6b4a32', 0.35)));
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 16), gold);
    dial.position.y = 0.07;
    chrono.add(dial);
    b.add(chrono, 90.15, D + 0.84, 158.45);
    this.own.set('chrono', { item: chrono, taken: false });
    return { key, snore };
  }

  /** La soute : des caisses d'or ouvertes (la cible), d'autres fermées, un sac de pièces. */
  private buildHold(): void {
    const { b } = this;
    const wood = b.mat('#c49a64', 0.3);
    const dark = b.mat('#5b3a29', 0.3);
    const stencil = new THREE.MeshBasicMaterial({ map: textTexture('RÉSERVE · SUNSET', '#2b2b33', '#c49a64', 512, 96) });
    const gold = new THREE.MeshToonMaterial({ color: '#f2c14e', emissive: '#c9a227', emissiveIntensity: 0.6 });
    // Les caisses fermées, contre les cloisons (deux de haut).
    const crate = (x: number, z: number, y: number, s: number) => {
      b.block(x - s / 2, x + s / 2, y, y + s, z - s / 2, z + s / 2, wood, false);
      b.block(x - s / 2 - 0.02, x + s / 2 + 0.02, y + s - 0.1, y + s - 0.02, z - s / 2 - 0.02, z + s / 2 + 0.02, dark, false);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.85, s * 0.2), stencil);
      p.rotation.y = -Math.PI / 2;
      b.add(p, x - s / 2 - 0.012, y + s * 0.55, z);
    };
    for (const z of [157.8, 158.75, 159.7, 160.65]) {
      crate(97.3, z, D, 0.85);
      if (z < 160) crate(97.3, z, D + 0.85, 0.85);
    }
    this.log.addStaticBox({ x: 97.3, y: D + 0.85, z: 159.2 }, { x: 0.45, y: 0.85, z: 1.9 });
    // La cible : une palette de caisses ouvertes, pleines de lingots.
    const tx = 95.7;
    const tz = 160.95;
    b.block(tx - 0.95, tx + 0.95, D, D + 0.12, tz - 0.6, tz + 0.6, b.mat('#8f6a42', 0.25), false);
    const item = new THREE.Group();
    const bar = new THREE.BoxGeometry(0.26, 0.09, 0.13);
    for (const ox of [-0.45, 0.45]) {
      const x = tx + ox;
      const y = D + 0.12;
      b.block(x - 0.42, x + 0.42, y, y + 0.06, tz - 0.5, tz + 0.5, wood, false);
      for (const [x0, x1, z0, z1] of [[-0.42, 0.42, -0.5, -0.44], [-0.42, 0.42, 0.44, 0.5], [-0.42, -0.36, -0.5, 0.5], [0.36, 0.42, -0.5, 0.5]]) {
        b.block(x + x0, x + x1, y, y + 0.55, tz + z0, tz + z1, wood, false);
      }
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.16), stencil);
      b.add(p, x, y + 0.3, tz - 0.512).rotation.y = Math.PI;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          for (let k = 0; k < 2; k++) {
            const m = new THREE.Mesh(bar, gold);
            m.position.set(ox - 0.26 + c * 0.26, 0.4 + k * 0.09, -0.3 + r * 0.3);
            m.rotation.y = k * 0.08;
            item.add(m);
          }
        }
      }
    }
    b.add(item, tx, D + 0.12, tz);
    this.log.addStaticBox({ x: tx, y: D + 0.35, z: tz }, { x: 0.9, y: 0.35, z: 0.55 });
    this.own.set('or', { item, taken: false });
    // Le sac de pièces, contre la cloison de la cabine.
    const sack = new THREE.Group();
    const burlap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), b.mat('#b8925a', 0.35));
    burlap.scale.set(1, 1.15, 1);
    burlap.position.y = 0.32;
    sack.add(burlap);
    const coin = new THREE.CylinderGeometry(0.05, 0.05, 0.015, 12);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(coin, gold);
      m.position.set(0.25 + (i % 3) * 0.1, 0.01 + Math.floor(i / 3) * 0.016, -0.1 + (i % 2) * 0.12);
      sack.add(m);
    }
    b.add(sack, 94.1, D, 158.6);
    this.own.set('pieces', { item: sack, taken: false });
  }

  /** La porte de service du rouf (mur nord) : acier, hublot, elle s'ouvre vers la coursive. */
  private buildServiceDoor(): Door {
    const sd = HOUSE.serviceDoor;
    const h = sd.height;
    const leaf = new THREE.Group();
    leaf.add(new THREE.Mesh(new THREE.BoxGeometry(sd.width - 0.04, h - 0.02, 0.08), this.b.mat('#3a4a5a', 0.3)));
    const port = new THREE.Mesh(new THREE.CircleGeometry(0.14, 14), this.b.mat('#7fa8c9', 0.6));
    port.position.set(0, 0.45, -0.045);
    port.rotation.y = Math.PI;
    leaf.add(port);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.06), this.b.mat('#9aa3a8', 0.35));
    lever.position.set(sd.width / 2 - 0.15, -0.1, -0.07);
    leaf.add(lever);
    const zc = HOUSE.z0 + HOUSE.wall / 2;
    // Angle négatif : le vantail pivote vers +Z (dans la coursive).
    return new Door(
      this.b.root, new THREE.Vector3(sd.x - sd.width / 2, D, zc), sd.width, h, -(Math.PI / 2) * 0.92, leaf,
      this.log.addStaticBox({ x: sd.x, y: D + h / 2, z: zc }, { x: sd.width / 2, y: h / 2, z: 0.1 }),
    );
  }

  /** La porte de la soute : acier épais, volant de verrouillage ; elle s'ouvre vers la soute. */
  private buildHoldDoor(): Door {
    const d = HOUSE.doors.soute;
    const w = d.x1 - d.x0;
    const h = 2.05;
    const leaf = new THREE.Group();
    leaf.add(new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, h - 0.02, 0.12), this.b.mat('#5b6168', 0.3)));
    for (const y of [-0.7, 0, 0.7]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.06, 0.04), this.b.mat('#4a5056', 0.3));
      rib.position.set(0, y, -0.08);
      leaf.add(rib);
    }
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 16), this.b.mat('#c8243a', 0.4));
    wheel.position.set(0, 0.05, -0.1);
    leaf.add(wheel);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.05), this.b.mat('#c9a227', 0.45));
    lock.position.set(w / 2 - 0.14, -0.1, -0.09);
    leaf.add(lock);
    const zc = HOUSE.corridor.z + HOUSE.corridor.thick / 2;
    return new Door(
      this.b.root, new THREE.Vector3(d.x0, D, zc), w, h, -(Math.PI / 2) * 0.9, leaf,
      this.log.addStaticBox({ x: (d.x0 + d.x1) / 2, y: D + h / 2, z: zc }, { x: w / 2, y: h / 2, z: 0.1 }),
    );
  }

  /* ------------------------------------------------------------------ */
  /* Arrivée et départ du cargo                                           */
  /* ------------------------------------------------------------------ */

  /** Le cargo doit-il être à quai ? (aux heures, pendant la mission, ou si Johnny est à bord) */
  private wanted(): boolean {
    const h = this.heist.hours();
    const due = SAILING.arrives > SAILING.departs
      ? h >= SAILING.arrives || h < SAILING.departs
      : h >= SAILING.arrives && h < SAILING.departs;
    return due || this.heist.active() || this.aboard();
  }

  /** Johnny est sur le cargo ou sur la passerelle. */
  private aboard(): boolean {
    const { pos } = this.heist.johnny();
    return pos.x > CARGO.x0 - 1 && pos.x < CARGO.x1 + 1 && pos.z > GANGWAY.z0 + 0.05 && pos.z < R.south + 1;
  }

  private setColliders(on: boolean): void {
    for (const c of this.log.list) c.setEnabled(on);
    // Les portes gardent leur état (ouverte : pas de collision).
    if (on) {
      this.serviceDoor.set(this.serviceDoor.isOpen, true);
      this.soute.set(this.soute.isOpen, true);
    }
  }

  /** À quai : collisions, passerelle, matelots. Au large : plus rien. */
  private setDocked(on: boolean): void {
    this.setColliders(on);
    this.quayGap.setEnabled(!on);
    this.moored.visible = on;
    // Les matelots sont « présents boutique fermée » : on « ouvre » la zone pour les renvoyer.
    this.stealth.setOpen('bateau', !on);
  }

  private updatePresence(dt: number): void {
    const want = this.wanted();
    if (this.first) {
      // Au chargement : le cargo est déjà à sa place (pas d'arrivée en direct).
      this.first = false;
      this.presence = want ? 'docked' : 'away';
      this.offset = want ? 0 : SEA_LANE;
      this.setDocked(want);
    } else if (want && (this.presence === 'away' || this.presence === 'leaving')) {
      this.presence = 'arriving';
    } else if (!want && this.presence === 'docked') {
      this.presence = 'leaving';
      this.setDocked(false);
    } else if (!want && this.presence === 'arriving') {
      this.presence = 'leaving';
    }
    if (this.presence === 'arriving') {
      // Il ralentit en approchant du quai.
      this.offset = Math.max(0, this.offset - dt * (1.2 + this.offset * 0.35));
      if (this.offset <= 0.02) {
        this.offset = 0;
        this.presence = 'docked';
        this.setDocked(true);
      }
    } else if (this.presence === 'leaving') {
      // Il prend de la vitesse en s'éloignant.
      this.offset += dt * (1.0 + this.offset * 0.25);
      if (this.offset >= SEA_LANE) {
        this.offset = SEA_LANE;
        this.presence = 'away';
      }
    }
    this.ship.visible = this.presence !== 'away';
    this.ship.position.x = this.offset;
    // Il tangue à peine (les collisions ne bougent pas : l'écart est minuscule).
    this.ship.position.y = Math.sin(this.time * 0.5) * 0.025;
  }

  /** À quai (pour les tests). */
  get docked(): boolean {
    return this.presence === 'docked';
  }

  /* ------------------------------------------------------------------ */
  /* MissionInterior                                                     */
  /* ------------------------------------------------------------------ */

  /** Le cargo ne reçoit jamais de public : veilleuses, toujours. */
  setOpen(open: boolean): void {
    this.b.setLevel(open);
  }

  isTaken(id: string): boolean {
    const o = this.own.get(id);
    return o ? o.taken : this.f.isTaken(id);
  }

  take(id: string): void {
    const o = this.own.get(id);
    if (!o) {
      this.f.take(id);
      return;
    }
    o.taken = true;
    o.item.visible = false;
  }

  isUnlocked(id: string): boolean {
    return this.f.isUnlocked(id);
  }

  unlock(id: string): void {
    this.f.unlock(id);
  }

  setAlarmCut(cut: boolean): void {
    this.f.setAlarmCut(cut);
  }

  reset(): void {
    this.f.reset();
    for (const o of this.own.values()) {
      o.taken = false;
      o.item.visible = true;
    }
    this.hasKey = false;
    this.key.visible = true;
    this.serviceDoor.set(false, true);
    this.soute.set(false, true);
    if (this.presence !== 'docked') this.setColliders(false);
  }

  update(dt: number): void {
    this.time += dt;
    this.updatePresence(dt);
    this.serviceDoor.update(dt);
    this.soute.update(dt);
    this.f.update(dt);
    // Le capitaine ronfle : les « Z » montent doucement et s'effacent.
    const k = (this.time * 0.4) % 1;
    this.snore.position.y = D + 1.15 + k * 0.5;
    (this.snore.material as THREE.SpriteMaterial).opacity = Math.sin(k * Math.PI);
  }

  /** Dans le rouf (l'emprise de la mission). */
  private inside(p: THREE.Vector3): boolean {
    return p.x > HOUSE.x0 && p.x < HOUSE.x1 && p.z > HOUSE.z0 && p.z < HOUSE.z1;
  }

  objective(): string | null {
    if (!this.heist.active()) return null;
    const { pos, driving } = this.heist.johnny();
    if (driving || !this.inside(pos) || this.soute.isOpen) return null;
    if (this.hasKey) return 'Ouvre la <b>soute</b> avec la clé, au bout de la coursive.';
    return 'Trouve la <b>clé de la soute</b> : le capitaine dort dans sa cabine (pas un bruit).';
  }

  waypoint(): Waypoint | null {
    if (!this.heist.active() || this.soute.isOpen) return null;
    const { pos } = this.heist.johnny();
    if (!this.inside(pos)) return null;
    if (!this.hasKey) return { x: CABIN.keySpot.x, z: CABIN.keySpot.z, icon: '🔑', label: 'Clé de la soute' };
    const d = HOUSE.doors.soute;
    return { x: (d.x0 + d.x1) / 2, z: HOUSE.corridor.z - 0.5, icon: '🚪', label: 'Soute' };
  }

  /** La clé sur la table de nuit, et la porte de la soute. */
  interaction(p: THREE.Vector3): ExtraInteraction | null {
    if (!this.heist.active() || this.presence !== 'docked') return null;
    const near = (x: number, z: number, r: number) => Math.hypot(p.x - x, p.z - z) < r;
    const ks = CABIN.keySpot;
    if (!this.hasKey && near(ks.x, ks.z, 1.0)) {
      return {
        id: 'cle',
        label: 'Prendre la <b>clé de la soute</b> (doucement…)',
        hold: 1.4,
        run: () => {
          this.hasKey = true;
          this.key.visible = false;
          this.heist.toast('🔑 <b>Clé de la soute</b> : prise', 2400);
          this.heist.radio(['Il n\'a même pas bougé. La soute, maintenant : la porte d\'acier au bout de la coursive.']);
        },
      };
    }
    const d = HOUSE.doors.soute;
    const dx = (d.x0 + d.x1) / 2;
    if (!this.soute.isOpen && near(dx, HOUSE.corridor.z - 0.55, 1.1) && p.z < HOUSE.corridor.z) {
      if (!this.hasKey) {
        return {
          id: 'soute-fermee',
          label: 'Porte de la <b>soute</b> : fermée à clé',
          hold: 0,
          run: () => this.heist.radio(['Fermée à clé. La clé, c\'est le capitaine qui l\'a : sa cabine est juste à côté.']),
        };
      }
      return {
        id: 'soute',
        label: 'Ouvrir la <b>soute</b> avec la clé',
        hold: 1.0,
        run: () => {
          this.soute.set(true);
          this.heist.radio(['Ça y est ! Les caisses du fond, Johnny. Et regarde l\'heure.']);
        },
      };
    }
    return null;
  }
}

/** Le hook `buildInterior` de la mission. */
export function buildCargoInterior(ctx: InteriorContext): MissionInterior {
  return new CargoInterior(ctx);
}
