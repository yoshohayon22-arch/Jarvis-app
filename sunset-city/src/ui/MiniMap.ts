import * as THREE from 'three';
import { BUILDINGS, DISTRICTS, LANDMARKS, LAYOUT } from '../data/downtown';
import { STEALTH_ZONES } from '../data/stealth';
import { MONTCLAIR } from '../data/heights';
import { COAST, PORT } from '../data/port';
import type { City } from '../world/City';
import { hint, key, pad } from './Glyphs';

/**
 * Mini-carte (en bas à gauche) et plan complet de la ville (M / pavé tactile).
 *
 * Le plan est dessiné une seule fois dans un canvas (vue de dessus : rues, trottoirs, bâtiments
 * à leur couleur). À chaque image, la mini-carte en recopie un morceau, tourné pour que le haut
 * corresponde à la direction de la caméra (comme dans les GTA), avec Johnny au centre.
 */

/** Pixels par mètre du plan de base. */
const PPM = 3;
/** Étendue dessinée (mètres) : toute la ville et un peu de marge ; au sud, le port et la mer (jalon 14). */
const EXT = { x0: LAYOUT.ring.x0 - 30, x1: LAYOUT.ring.x1 + 30, z0: LAYOUT.ring.z0 - 30, z1: 205 };
const EXT_W = EXT.x1 - EXT.x0;
const EXT_H = EXT.z1 - EXT.z0;
/** Rayon de la zone visible sur la mini-carte, en mètres. */
const MINI_RANGE = 75;

/** Marqueur de la voiture de Johnny. */
export const CAR_MARKER = { icon: '🚗', color: '#e8b931', label: 'Ta voiture' };

interface Landmark {
  x: number;
  z: number;
  label: string;
  icon: string;
  color: string;
}

export class MiniMap {
  private base: HTMLCanvasElement;
  private wrap: HTMLElement;
  private mini: HTMLCanvasElement;
  private miniCtx: CanvasRenderingContext2D;
  private clock: HTMLElement;
  private full: HTMLElement;
  private fullCanvas: HTMLCanvasElement;
  private fullCtx: CanvasRenderingContext2D;
  private landmarks: Landmark[];
  private frame = 0;
  isOpen = false;
  /** Marqueurs mobiles (la voiture de Johnny quand il n'est pas dedans), mis à jour par le jeu. */
  markers: Landmark[] = [];
  /** Petits points des voitures qui roulent (trafic), mis à jour par le jeu. */
  carDots: { x: number; z: number }[] = [];
  /** Gardes et caméras marqués à l'appareil photo (jalon 4), mis à jour par le jeu. */
  threats: { x: number; z: number; kind: 'guard' | 'camera' | 'item'; alert: boolean }[] = [];
  /** Police (jalon 6) : voitures et agents (points rouge / bleu qui clignotent). */
  police: { x: number; z: number; foot: boolean }[] = [];
  /** Zone de recherche de la police : cercle rouge translucide (ou null). */
  search: { x: number; z: number; r: number } | null = null;

  constructor(root: HTMLElement, city: City) {
    this.landmarks = LANDMARKS.flatMap((l) => {
      // Le domaine Montclair (jalon 11) n'est pas un immeuble : son emprise vient de heights.ts.
      const b = l.id === MONTCLAIR.id ? MONTCLAIR : BUILDINGS.find((d) => d.id === l.id);
      return b ? [{ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, label: l.label, icon: l.icon, color: l.color }] : [];
    });
    this.base = this.drawBase(city);

    this.wrap = document.createElement('div');
    this.wrap.className = 'minimap-wrap';
    this.wrap.innerHTML = '<div class="minimap"><canvas></canvas></div><div class="clock"><span class="clock-icon"></span><span class="clock-time"></span></div>';
    root.querySelector('#hud')!.appendChild(this.wrap);
    this.mini = this.wrap.querySelector('canvas')!;
    const size = 190 * Math.min(2, window.devicePixelRatio || 1);
    this.mini.width = this.mini.height = size;
    this.miniCtx = this.mini.getContext('2d')!;
    this.clock = this.wrap.querySelector('.clock')!;

    this.full = document.createElement('div');
    this.full.className = 'bigmap hidden';
    this.full.innerHTML = `
      <div class="bigmap-card">
        <div class="bigmap-title">PLAN DE SUNSET CITY</div>
        <canvas></canvas>
        <div class="bigmap-legend">${this.landmarks.map((l) => `<span><i style="background:${l.color}">${l.icon}</i>${l.label}</span>`).join('')}<span><i style="background:${CAR_MARKER.color}">${CAR_MARKER.icon}</i>${CAR_MARKER.label}</span><span><i class="zone-swatch"></i>Zone privée</span><span><i style="background:#ff3b4f">●</i>Garde / caméra marqués</span></div>
        <div class="bigmap-hint">${hint(key('M') + ' ou ' + key('Échap') + ' fermer', pad('touchpad') + ' ou ' + pad('circle') + ' fermer')}</div>
      </div>`;
    root.appendChild(this.full);
    this.fullCanvas = this.full.querySelector('canvas')!;
    this.fullCtx = this.fullCanvas.getContext('2d')!;
  }

  /* ------------------------------------------------------------------ */
  /* Plan de base (dessiné une fois)                                     */
  /* ------------------------------------------------------------------ */

  private drawBase(city: City): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = EXT_W * PPM;
    c.height = EXT_H * PPM;
    const g = c.getContext('2d')!;
    const X = (x: number) => (x - EXT.x0) * PPM;
    const Z = (z: number) => (z - EXT.z0) * PPM;
    const { ring, bound } = LAYOUT;
    const rect = (x0: number, z0: number, x1: number, z1: number) => g.fillRect(X(x0), Z(z0), (x1 - x0) * PPM, (z1 - z0) * PPM);

    g.fillStyle = '#2a2440';
    g.fillRect(0, 0, c.width, c.height);
    // Chaussée.
    g.fillStyle = '#5b5172';
    rect(ring.x0, ring.z0, ring.x1, ring.z1);
    // Lignes jaunes au milieu des rues.
    g.strokeStyle = 'rgba(255, 210, 63, 0.55)';
    g.lineWidth = 1;
    g.setLineDash([6, 6]);
    for (const x of city.plan.roadXs) {
      g.beginPath();
      g.moveTo(X(x), Z(ring.z0));
      g.lineTo(X(x), Z(ring.z1));
      g.stroke();
    }
    for (const z of city.plan.roadZs) {
      g.beginPath();
      g.moveTo(X(ring.x0), Z(z));
      g.lineTo(X(ring.x1), Z(z));
      g.stroke();
    }
    g.setLineDash([]);
    // Le boulevard du Strip (jalon 9) : la chaussée des casinos est teintée de rose.
    g.fillStyle = 'rgba(255, 79, 154, 0.35)';
    const strip = city.plan.roadXs.find((x) => x > 200 && x < 210);
    if (strip !== undefined) rect(strip - LAYOUT.roadWidth / 2, ring.z0, strip + LAYOUT.roadWidth / 2, ring.z1);
    // Trottoirs.
    g.fillStyle = '#d9c7a6';
    for (const b of city.plan.blocks) rect(b.x0, b.z0, b.x1, b.z1);
    // Palm Heights (jalon 11) : pelouses, allées, maisons et piscines des villas.
    for (const v of city.villas.map) {
      g.fillStyle = v.color;
      rect(v.x0, v.z0, v.x1, v.z1);
    }
    // La mer et le port (jalon 14) : terre-plein, hangars, conteneurs, grues, cargo.
    g.fillStyle = '#2f8fa3';
    rect(EXT.x0, COAST, EXT.x1, EXT.z1);
    for (const p of city.port.map) {
      g.fillStyle = p.color;
      rect(p.x0, p.z0, p.x1, p.z1);
    }
    // Bâtiments : leur couleur, un peu assombrie, cernée d'encre.
    for (const b of city.buildings) {
      g.fillStyle = '#' + new THREE.Color(b.color).multiplyScalar(0.82).getHexString();
      rect(b.x0, b.z0, b.x1, b.z1);
      g.strokeStyle = '#1c1630';
      g.lineWidth = 1.5;
      g.strokeRect(X(b.x0), Z(b.z0), (b.x1 - b.x0) * PPM, (b.z1 - b.z0) * PPM);
    }
    // Zones privées (jalon 4) : hachures rouges.
    for (const z of STEALTH_ZONES) {
      g.save();
      g.beginPath();
      g.rect(X(z.x0), Z(z.z0), (z.x1 - z.x0) * PPM, (z.z1 - z.z0) * PPM);
      g.clip();
      g.fillStyle = 'rgba(255, 59, 79, 0.28)';
      g.fill();
      g.strokeStyle = 'rgba(255, 59, 79, 0.85)';
      g.lineWidth = 2;
      for (let x = X(z.x0) - 60; x < X(z.x1); x += 7) {
        g.beginPath();
        g.moveTo(x, Z(z.z1));
        g.lineTo(x + (z.z1 - z.z0) * PPM, Z(z.z0));
        g.stroke();
      }
      g.restore();
    }
    // Noms des quartiers, en grand, au-dessus de la ville.
    g.font = `${14 * PPM}px Bungee, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const d of DISTRICTS) {
      const x0 = Math.max(d.x0, ring.x0);
      const x1 = Math.min(d.x1, ring.x1);
      // Les bandes ont leur nom au-dessus de la ville ; le port, dans la mer sous son quai.
      const z = d.z0 !== undefined ? PORT.z1 + 30 : ring.z0 - 15;
      g.lineWidth = 4 * PPM;
      g.strokeStyle = 'rgba(28, 22, 48, 0.85)';
      g.strokeText(d.name.toUpperCase(), X((x0 + x1) / 2), Z(z));
      g.fillStyle = d.id === 'strip' ? '#ff8fb8' : d.id === 'heights' ? '#8fd16f' : d.id === 'port' ? '#9fe3ef' : '#f6e7c8';
      g.fillText(d.name.toUpperCase(), X((x0 + x1) / 2), Z(z));
    }
    // Hors de la ville (et du port) : voile sombre.
    g.fillStyle = 'rgba(28, 22, 48, 0.55)';
    g.beginPath();
    g.rect(0, 0, c.width, c.height);
    g.rect(X(bound.x0), Z(bound.z0), (bound.x1 - bound.x0) * PPM, (bound.z1 - bound.z0) * PPM);
    g.rect(X(PORT.x0), Z(bound.z1), (PORT.x1 - PORT.x0) * PPM, (PORT.z1 - bound.z1) * PPM);
    g.fill('evenodd');
    return c;
  }

  /* ------------------------------------------------------------------ */

  /**
   * @param player position de Johnny
   * @param facing orientation de Johnny (rotation Y du modèle)
   * @param forward direction de la caméra au sol (le haut de la mini-carte)
   */
  update(player: THREE.Vector3, facing: number, forward: THREE.Vector3, clock: string, night: number): void {
    // La mini-carte n'a pas besoin de 60 images/s : une sur deux suffit.
    if (this.frame++ % 2 === 0) this.drawMini(player, facing, forward);
    this.clock.querySelector('.clock-time')!.textContent = clock;
    this.clock.querySelector('.clock-icon')!.textContent = night > 0.5 ? '☾' : '☀';
    this.clock.classList.toggle('night', night > 0.5);
    if (this.isOpen) this.drawFull(player, facing);
  }

  private drawMini(player: THREE.Vector3, facing: number, forward: THREE.Vector3): void {
    const g = this.miniCtx;
    const S = this.mini.width;
    const R = S / 2;
    const k = R / MINI_RANGE; // pixels de mini-carte par mètre
    const rot = -Math.PI / 2 - Math.atan2(forward.z, forward.x);

    g.save();
    g.clearRect(0, 0, S, S);
    g.translate(R, R);
    g.save();
    g.rotate(rot);
    g.scale(k / PPM, k / PPM);
    g.drawImage(this.base, -(player.x - EXT.x0) * PPM, -(player.z - EXT.z0) * PPM);
    g.restore();

    // Lieux importants : icônes toujours droites, bloquées au bord si elles sont hors champ.
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const place = (x: number, z: number, margin: number) => {
      const dx = (x - player.x) * k;
      const dz = (z - player.z) * k;
      let sx = dx * cos - dz * sin;
      let sy = dx * sin + dz * cos;
      const d = Math.hypot(sx, sy);
      const max = R - margin;
      if (d > max) {
        sx *= max / d;
        sy *= max / d;
      }
      return [sx, sy] as const;
    };
    // Zone de recherche de la police : disque rouge translucide (découpé au bord de la carte).
    if (this.search) {
      const dx = (this.search.x - player.x) * k;
      const dz = (this.search.z - player.z) * k;
      g.save();
      g.beginPath();
      g.arc(0, 0, R, 0, Math.PI * 2);
      g.clip();
      this.searchZone(g, dx * cos - dz * sin, dx * sin + dz * cos, this.search.r * k);
      g.restore();
    }
    // Voitures qui roulent : petits points (seulement celles qui sont dans le cadre).
    g.fillStyle = '#1c1630';
    for (const c of this.carDots) {
      const dx = (c.x - player.x) * k;
      const dz = (c.z - player.z) * k;
      const sx = dx * cos - dz * sin;
      const sy = dx * sin + dz * cos;
      if (Math.hypot(sx, sy) > R - 4) continue;
      g.beginPath();
      g.arc(sx, sy, S * 0.018, 0, Math.PI * 2);
      g.fill();
    }
    for (const l of [...this.landmarks, ...this.markers]) {
      const [sx, sy] = place(l.x, l.z, S * 0.07);
      this.icon(g, sx, sy, S * 0.055, l.color, l.icon);
    }
    // Gardes et caméras marqués : points rouges (carré pour une caméra), seulement dans le cadre.
    for (const t of this.threats) {
      const dx = (t.x - player.x) * k;
      const dz = (t.z - player.z) * k;
      const sx = dx * cos - dz * sin;
      const sy = dx * sin + dz * cos;
      if (Math.hypot(sx, sy) > R - 4) continue;
      this.threat(g, sx, sy, S * 0.03, t);
    }
    // Police : bloquée au bord si hors champ (on veut savoir d'où elle arrive).
    for (const c of this.police) {
      const [sx, sy] = place(c.x, c.z, S * 0.04);
      this.cop(g, sx, sy, S * (c.foot ? 0.018 : 0.028));
    }
    // Le nord.
    const [nx, ny] = place(player.x, player.z - 10000, S * 0.06);
    g.fillStyle = '#1c1630';
    g.beginPath();
    g.arc(nx, ny, S * 0.05, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f6e7c8';
    g.font = `${Math.round(S * 0.06)}px Bungee`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('N', nx, ny + 1);

    // Johnny : flèche au centre, dans la direction où il regarde.
    this.arrow(g, 0, 0, Math.atan2(Math.cos(facing), Math.sin(facing)) + rot, S * 0.075);
    g.restore();
  }

  /** Disque rouge translucide au bord pointillé : la police fouille ici. */
  private searchZone(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    g.fillStyle = 'rgba(232, 54, 79, 0.18)';
    g.strokeStyle = 'rgba(232, 54, 79, 0.8)';
    g.lineWidth = 2;
    g.setLineDash([6, 4]);
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.setLineDash([]);
  }

  /** Point de police : alterne rouge et bleu comme un gyrophare. */
  private cop(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    const red = Math.floor(performance.now() / 250) % 2 === 0;
    g.fillStyle = '#1c1630';
    g.beginPath();
    g.arc(x, y, r + 2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = red ? '#ff2a3d' : '#2f6bff';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  private icon(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, glyph: string): void {
    g.fillStyle = '#1c1630';
    g.beginPath();
    g.arc(x, y, r + 2.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1c1630';
    g.font = `bold ${Math.round(r * 1.25)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(glyph, x, y + 1);
  }

  /** Garde (rond) ou caméra (carré) marqué ; plus gros et clignotant en alerte. */
  private threat(g: CanvasRenderingContext2D, x: number, y: number, r: number, t: { kind: 'guard' | 'camera' | 'item'; alert: boolean }): void {
    const blink = t.alert && Math.floor(performance.now() / 250) % 2 === 0;
    const size = t.alert ? r * 1.35 : r;
    g.fillStyle = '#1c1630';
    g.strokeStyle = '#1c1630';
    g.lineWidth = 3;
    g.fillStyle = blink ? '#fff6df' : t.kind === 'item' ? '#ffd23f' : '#ff3b4f';
    g.beginPath();
    if (t.kind === 'camera') g.rect(x - size, y - size, size * 2, size * 2);
    else if (t.kind === 'item') {
      // Objet repéré (coffre, sortie, alarme) : petit losange jaune.
      g.moveTo(x, y - size * 1.2);
      g.lineTo(x + size, y);
      g.lineTo(x, y + size * 1.2);
      g.lineTo(x - size, y);
      g.closePath();
    }
    else g.arc(x, y, size, 0, Math.PI * 2);
    g.stroke();
    g.fill();
  }

  /** Flèche pointant vers `angle` (radians, repère du canvas). */
  private arrow(g: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number): void {
    g.save();
    g.translate(x, y);
    g.rotate(angle + Math.PI / 2);
    g.beginPath();
    g.moveTo(0, -size);
    g.lineTo(size * 0.7, size * 0.75);
    g.lineTo(0, size * 0.4);
    g.lineTo(-size * 0.7, size * 0.75);
    g.closePath();
    g.fillStyle = '#ff4f9a';
    g.strokeStyle = '#1c1630';
    g.lineWidth = Math.max(2, size * 0.18);
    g.lineJoin = 'round';
    g.stroke();
    g.fill();
    g.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Plan complet                                                        */
  /* ------------------------------------------------------------------ */

  open(): void {
    this.isOpen = true;
    this.full.classList.remove('hidden');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.min(window.innerWidth * 0.86, (window.innerHeight * 0.68 * EXT_W) / EXT_H);
    this.fullCanvas.style.width = `${w}px`;
    this.fullCanvas.style.height = `${(w * EXT_H) / EXT_W}px`;
    this.fullCanvas.width = Math.round(w * dpr);
    this.fullCanvas.height = Math.round(((w * EXT_H) / EXT_W) * dpr);
  }

  close(): void {
    this.isOpen = false;
    this.full.classList.add('hidden');
  }

  private drawFull(player: THREE.Vector3, facing: number): void {
    const g = this.fullCtx;
    const W = this.fullCanvas.width;
    const H = this.fullCanvas.height;
    const k = W / EXT_W;
    g.clearRect(0, 0, W, H);
    g.drawImage(this.base, 0, 0, W, H);
    const P = (x: number, z: number) => [(x - EXT.x0) * k, (z - EXT.z0) * k] as const;
    const r = Math.max(9, W * 0.014);
    if (this.search) {
      const [x, y] = P(this.search.x, this.search.z);
      this.searchZone(g, x, y, this.search.r * k);
    }
    for (const l of [...this.landmarks, ...this.markers]) {
      const [x, y] = P(l.x, l.z);
      this.icon(g, x, y, r, l.color, l.icon);
    }
    for (const t of this.threats) {
      const [x, y] = P(t.x, t.z);
      this.threat(g, x, y, r * 0.45, t);
    }
    for (const c of this.police) {
      const [x, y] = P(c.x, c.z);
      this.cop(g, x, y, r * (c.foot ? 0.35 : 0.55));
    }
    const [px, py] = P(player.x, player.z);
    // Petit halo qui pulse autour de Johnny pour le repérer d'un coup d'œil.
    const pulse = (performance.now() / 600) % 1;
    g.strokeStyle = `rgba(255, 79, 154, ${1 - pulse})`;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(px, py, r * (1 + pulse * 2.2), 0, Math.PI * 2);
    g.stroke();
    this.arrow(g, px, py, Math.atan2(Math.cos(facing), Math.sin(facing)), r * 1.3);
  }
}
