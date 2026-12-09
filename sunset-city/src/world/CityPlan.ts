import {
  BUILDINGS, GEN_AWNINGS, GEN_COLORS, GEN_TRIMS, LAYOUT, ROOF_SIGNS, SHOP_SIGNS,
} from '../data/downtown';
import { HEIGHTS_EDGE } from '../data/heights';
import { PORT, PORT_WALK, GATES } from '../data/port';
import type { BuildingDef, BuildingStyle, Facing } from './Buildings';

/**
 * Plan de la ville (données pures, sans 3D) : îlots, rues, carrefours, parcelles générées
 * et réseau de trottoirs des piétons. Utilisé par la construction 3D, les piétons et la carte.
 */

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Block extends Rect {
  /** 'block' : îlot entouré de rues ; 'frame' : bande de façades au-delà du boulevard. */
  kind: 'block' | 'frame';
}

export interface Intersection {
  x: number;
  z: number;
  /** Rues qui partent du carrefour vers le nord, le sud, l'est, l'ouest. */
  arms: { n: boolean; s: boolean; e: boolean; w: boolean };
}

/** Nœud du réseau piéton (un angle de trottoir) et ses voisins. */
export interface WalkNode {
  x: number;
  z: number;
  /** Voisins : index du nœud + vrai si l'on traverse une rue pour l'atteindre. */
  links: { to: number; crossing: boolean }[];
}

const { columns, rows, ring, frameDepth, roadWidth: RW, sidewalk: SW } = LAYOUT;

/** Les façades extérieures sont des immeubles à l'est de cette ligne, des villas à l'ouest. */
export const HEIGHTS_FRAME_X = -134;

/** Distance entre le bord du trottoir et la ligne de marche des piétons. */
export const WALK_INSET = 2.1;

let seed = 7741;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)];

export class CityPlan {
  readonly blocks: Block[] = [];
  /** Axes des rues nord-sud (x) et est-ouest (z), boulevard compris. */
  readonly roadXs: number[];
  readonly roadZs: number[];
  readonly intersections: Intersection[] = [];
  readonly generated: BuildingDef[];
  readonly walk: WalkNode[];

  constructor() {
    // Les pâtés de Palm Heights (jalon 11) viennent en dernier : l'ordre des tirages au hasard
    // du reste de la ville (immeubles, mobilier) ne change pas, la ville reste la même.
    const heights: Block[] = [];
    for (const [x0, x1] of columns) {
      for (const [z0, z1] of rows) (x1 < HEIGHTS_EDGE ? heights : this.blocks).push({ x0, x1, z0, z1, kind: 'block' });
    }
    const fd = frameDepth;
    this.blocks.push(
      { x0: ring.x0 - fd, x1: ring.x1 + fd, z0: ring.z0 - fd, z1: ring.z0, kind: 'frame' },
      // Jalon 14 : la bande sud s'interrompt devant le port (il n'en reste que le trottoir).
      { x0: ring.x0 - fd, x1: PORT.x0, z0: ring.z1, z1: ring.z1 + fd, kind: 'frame' },
      { x0: PORT.x0, x1: PORT.x1, z0: ring.z1, z1: PORT.z0, kind: 'frame' },
      { x0: PORT.x1, x1: ring.x1 + fd, z0: ring.z1, z1: ring.z1 + fd, kind: 'frame' },
      { x0: ring.x0 - fd, x1: ring.x0, z0: ring.z0, z1: ring.z1, kind: 'frame' },
      { x0: ring.x1, x1: ring.x1 + fd, z0: ring.z0, z1: ring.z1, kind: 'frame' },
      ...heights,
    );

    // Axes des rues : entre deux colonnes d'îlots, plus le boulevard tout autour.
    this.roadXs = [ring.x0 + RW / 2, ...columns.slice(1).map(([x0], i) => (columns[i][1] + x0) / 2), ring.x1 - RW / 2];
    this.roadZs = [ring.z0 + RW / 2, ...rows.slice(1).map(([z0], i) => (rows[i][1] + z0) / 2), ring.z1 - RW / 2];
    for (const x of this.roadXs) {
      for (const z of this.roadZs) {
        const probe = RW / 2 + 3;
        this.intersections.push({
          x, z,
          arms: {
            n: this.isRoad(x, z - probe), s: this.isRoad(x, z + probe),
            e: this.isRoad(x + probe, z), w: this.isRoad(x - probe, z),
          },
        });
      }
    }

    this.generated = this.generateBuildings();
    this.walk = this.buildWalkGraph();
  }

  /** Vrai sur la chaussée (dans la ville et hors des trottoirs). */
  isRoad(x: number, z: number): boolean {
    if (x <= ring.x0 || x >= ring.x1 || z <= ring.z0 || z >= ring.z1) return false;
    return !this.blocks.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
  }

  /* ------------------------------------------------------------------ */
  /* Parcelles générées                                                  */
  /* ------------------------------------------------------------------ */

  private generateBuildings(): BuildingDef[] {
    const out: BuildingDef[] = [];
    const taken: Rect[] = BUILDINGS.map((b) => ({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 }));
    // Le port (jalon 14) : pas de façades générées sur son emprise.
    taken.push({ x0: PORT.x0, x1: PORT.x1, z0: PORT.z0, z1: PORT.z1 });

    for (const b of this.blocks) {
      // Palm Heights : pas d'immeubles, des villas (world/Villas.ts).
      if (b.kind === 'block' && b.x1 > HEIGHTS_EDGE) {
        const zone = { x0: b.x0 + SW, x1: b.x1 - SW, z0: b.z0 + SW, z1: b.z1 - SW };
        for (const side of ['N', 'S', 'W', 'E'] as Facing[]) this.fillSide(zone, side, 14, false, taken, out);
      }
    }
    // Façades extérieures, tournées vers le boulevard : plus hautes, elles ferment l'horizon.
    // Côté Palm Heights (à l'ouest de HEIGHTS_FRAME_X), ce sont des villas : voir `Villas`.
    const b = LAYOUT.bound;
    const d = 16;
    const x0 = HEIGHTS_FRAME_X;
    this.fillSide({ x0, x1: b.x1, z0: b.z0 - d, z1: b.z0 }, 'S', d, true, taken, out);
    this.fillSide({ x0, x1: b.x1, z0: b.z1, z1: b.z1 + d }, 'N', d, true, taken, out);
    this.fillSide({ x0: b.x1, x1: b.x1 + d, z0: b.z0, z1: b.z1 }, 'W', d, true, taken, out);
    return out;
  }

  /**
   * Remplit un côté d'une zone constructible avec des parcelles de largeurs variées.
   * Les parcelles s'arrêtent devant les bâtiments déjà présents (faits main ou générés).
   */
  private fillSide(zone: Rect, side: Facing, depth: number, frame: boolean, taken: Rect[], out: BuildingDef[]): void {
    // Repère « le long du côté » (a) et « en profondeur » (d, 0 = bord de rue).
    const alongX = side === 'N' || side === 'S';
    const a0 = alongX ? zone.x0 : zone.z0;
    const a1 = alongX ? zone.x1 : zone.z1;
    const toRect = (s: number, e: number, d0: number, d1: number): Rect => {
      switch (side) {
        case 'N': return { x0: s, x1: e, z0: zone.z0 + d0, z1: zone.z0 + d1 };
        case 'S': return { x0: s, x1: e, z0: zone.z1 - d1, z1: zone.z1 - d0 };
        case 'W': return { x0: zone.x0 + d0, x1: zone.x0 + d1, z0: s, z1: e };
        default: return { x0: zone.x1 - d1, x1: zone.x1 - d0, z0: s, z1: e };
      }
    };
    const overlaps = (r: Rect, o: Rect) => r.x0 < o.x1 - 0.01 && r.x1 > o.x0 + 0.01 && r.z0 < o.z1 - 0.01 && r.z1 > o.z0 + 0.01;
    const alongRange = (o: Rect): [number, number] => (alongX ? [o.x0, o.x1] : [o.z0, o.z1]);
    const depthStart = (o: Rect): number => {
      switch (side) {
        case 'N': return o.z0 - zone.z0;
        case 'S': return zone.z1 - o.z1;
        case 'W': return o.x0 - zone.x0;
        default: return zone.x1 - o.x1;
      }
    };

    let t = a0;
    let guard = 0;
    while (a1 - t >= 6 && guard++ < 200) {
      // 1. La façade (2 premiers mètres) est-elle libre ici ?
      const front = toRect(t, t + 0.5, 0, 2);
      const blocker = taken.find((o) => overlaps(front, o));
      if (blocker) {
        t = Math.max(t + 0.5, alongRange(blocker)[1]);
        continue;
      }
      // 2. Largeur : tirée au hasard, rognée par le prochain bâtiment sur la façade.
      let w = pick([8, 9, 10, 12, 12, 14, 16]);
      const ahead = taken
        .filter((o) => overlaps(toRect(t, a1, 0, 2), o))
        .map((o) => alongRange(o)[0])
        .filter((s) => s > t);
      const limit = Math.min(a1, ...ahead);
      if (limit - t < 6) {
        t = limit;
        continue;
      }
      if (limit - (t + w) < 6) w = limit - t; // pas de bout de parcelle ridicule
      w = Math.min(w, limit - t);
      if (w > 20) w = 12;

      // 3. Profondeur : rognée par ce qui se trouve derrière.
      let d = depth;
      for (const o of taken) {
        const [s, e] = alongRange(o);
        if (s >= t + w - 0.01 || e <= t + 0.01) continue;
        const ds = depthStart(o);
        if (ds > 0.01 && ds < d) d = ds;
      }
      if (d < 8) {
        t += w;
        continue;
      }
      const rect = toRect(t, t + w, 0, d);
      taken.push(rect);
      out.push(this.makeBuilding(rect, side, w, frame, out.length));
      t += w;
      // De temps en temps, une petite ruelle entre deux immeubles.
      if (!frame && rnd() < 0.06) t += 3;
    }
  }

  private makeBuilding(r: Rect, facing: Facing, width: number, frame: boolean, n: number): BuildingDef {
    const color = pick(GEN_COLORS);
    let trim = pick(GEN_TRIMS);
    if (trim === color) trim = '#ffffff';
    const def: BuildingDef = { id: `gen-${n}`, ...r, height: 8, color, trim, facing };
    const roll = rnd();
    let style: BuildingStyle = 'shop';
    if (roll < 0.14 && width >= 12) {
      // Tour Art déco.
      style = 'deco';
      def.height = 20 + rnd() * 12 + (frame ? 6 : 0);
      def.noStorefront = rnd() < 0.5;
    } else if (roll < 0.32) {
      // Immeuble de bureaux ou d'habitation, sans boutique.
      def.height = 10 + rnd() * 10 + (frame ? 8 : 0);
      def.noStorefront = true;
    } else {
      def.height = (rnd() < 0.7 ? 6.5 + rnd() * 5 : 12 + rnd() * 6) + (frame ? 6 + rnd() * 8 : 0);
    }
    def.style = style;
    if (!def.noStorefront) {
      def.sign = pick(SHOP_SIGNS);
      if (def.sign.text.includes('DINER')) def.style = 'diner';
      if (rnd() < 0.7) def.awning = pick(GEN_AWNINGS);
    }
    if (!def.noStorefront && width >= 12 && def.height < 13 && rnd() < 0.18) def.roofSign = pick(ROOF_SIGNS);
    return def;
  }

  /* ------------------------------------------------------------------ */
  /* Réseau des trottoirs (piétons)                                      */
  /* ------------------------------------------------------------------ */

  private buildWalkGraph(): WalkNode[] {
    const nodes: WalkNode[] = [];
    const add = (x: number, z: number): number => {
      const found = nodes.findIndex((n) => Math.abs(n.x - x) < 0.01 && Math.abs(n.z - z) < 0.01);
      if (found >= 0) return found;
      nodes.push({ x, z, links: [] });
      return nodes.length - 1;
    };
    const link = (a: number, b: number, crossing: boolean) => {
      if (a === b || nodes[a].links.some((l) => l.to === b)) return;
      nodes[a].links.push({ to: b, crossing });
      nodes[b].links.push({ to: a, crossing });
    };
    const i = WALK_INSET;

    // Tour de chaque îlot : 4 angles reliés en boucle.
    for (const b of this.blocks.filter((k) => k.kind === 'block')) {
      const c = [add(b.x0 + i, b.z0 + i), add(b.x1 - i, b.z0 + i), add(b.x1 - i, b.z1 - i), add(b.x0 + i, b.z1 - i)];
      for (let k = 0; k < 4; k++) link(c[k], c[(k + 1) % 4], false);
    }

    // Trottoir extérieur du boulevard : une grande boucle, avec un nœud en face de chaque îlot.
    const ox = [ring.x0 - i, ring.x1 + i];
    const oz = [ring.z0 - i, ring.z1 + i];
    const xs = [ox[0], ...this.blocks.filter((b) => b.kind === 'block').flatMap((b) => [b.x0 + i, b.x1 - i]), ox[1]];
    const zs = [oz[0], ...this.blocks.filter((b) => b.kind === 'block').flatMap((b) => [b.z0 + i, b.z1 - i]), oz[1]];
    const uniq = (v: number[]) => [...new Set(v.map((n) => Math.round(n * 100) / 100))].sort((a, b) => a - b);
    // Jalon 14 : le trottoir sud a aussi un nœud devant chaque portail du port.
    const gates = GATES.map((g) => g.x);
    for (const z of oz) {
      const line = uniq(z > 0 ? [...xs, ...gates] : xs).map((x) => add(x, z));
      for (let k = 0; k + 1 < line.length; k++) link(line[k], line[k + 1], false);
    }
    for (const x of ox) {
      const line = uniq(zs).map((z) => add(x, z));
      for (let k = 0; k + 1 < line.length; k++) link(line[k], line[k + 1], false);
    }

    // Le port : la route de service et l'allée du quai, reliées entre les hangars et aux portails.
    const W = PORT_WALK;
    const across = [W.west, -14, ...gates, 89, W.east];
    const xsPort = uniq(across);
    const service = xsPort.map((x) => add(x, W.service));
    const quay = xsPort.filter((x) => x !== -41).map((x) => add(x, W.quay));
    for (let k = 0; k + 1 < service.length; k++) link(service[k], service[k + 1], false);
    for (let k = 0; k + 1 < quay.length; k++) link(quay[k], quay[k + 1], false);
    for (const x of xsPort) {
      const s = nodes.findIndex((n) => n.x === x && n.z === W.service);
      const q = nodes.findIndex((n) => n.x === x && n.z === W.quay);
      if (q >= 0) link(s, q, false);
    }
    for (const x of gates) {
      const out = nodes.findIndex((n) => Math.abs(n.x - x) < 0.01 && Math.abs(n.z - oz[1]) < 0.01);
      const s = nodes.findIndex((n) => n.x === x && n.z === W.service);
      if (out >= 0 && s >= 0) link(out, s, false);
    }

    // Passages piétons : deux angles alignés de part et d'autre d'une rue.
    const gap = RW + 2 * i;
    for (let a = 0; a < nodes.length; a++) {
      for (let b = a + 1; b < nodes.length; b++) {
        const dx = Math.abs(nodes[a].x - nodes[b].x);
        const dz = Math.abs(nodes[a].z - nodes[b].z);
        const aligned = (dx < 0.01 && Math.abs(dz - gap) < 0.05) || (dz < 0.01 && Math.abs(dx - gap) < 0.05);
        if (!aligned) continue;
        const mx = (nodes[a].x + nodes[b].x) / 2;
        const mz = (nodes[a].z + nodes[b].z) / 2;
        if (this.isRoad(mx, mz)) link(a, b, true);
      }
    }
    return nodes;
  }
}
