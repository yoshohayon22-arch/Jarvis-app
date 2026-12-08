import * as THREE from 'three';
import { drawSign } from '../core/CanvasTextures';
import { registerNightBrightness } from './NightLights';

/**
 * Atlas d'enseignes : toutes les enseignes de la ville sont peintes dans quelques grandes
 * textures partagées, au lieu d'une texture (et d'un appel de dessin) par enseigne.
 * Deux enseignes identiques (même texte, mêmes couleurs, même format) partagent la même case.
 *
 * Rangement « en étagères » : on remplit une ligne de gauche à droite, puis on passe à la suivante.
 * Si une page est pleine, on en ouvre une autre.
 */
export interface SignStyleDef {
  text: string;
  fg: string;
  bg: string;
  border?: string;
}

interface Page {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  material: THREE.MeshBasicMaterial;
  x: number;
  y: number;
  rowH: number;
}

interface Slot {
  page: Page;
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

const PAGE_W = 4096;
const PAGE_H = 2048;
/** Largeur en pixels d'une enseigne dans l'atlas (la hauteur suit les proportions). */
const SIGN_W = 760;
const PAD = 6;

export class SignAtlas {
  private pages: Page[] = [];
  private slots = new Map<string, Slot>();

  /** Plan texturé prêt à poser, de taille `width` × `height` mètres. */
  createFace(def: SignStyleDef, width: number, height: number): THREE.Mesh {
    // Format arrondi au demi-point : des enseignes de tailles proches partagent leur case.
    const aspect = Math.max(1, Math.round((width / height) * 2) / 2);
    const slot = this.slot(def, aspect);
    const geo = new THREE.PlaneGeometry(width, height);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, THREE.MathUtils.lerp(slot.u0, slot.u1, uv.getX(i)), THREE.MathUtils.lerp(slot.v0, slot.v1, uv.getY(i)));
    }
    const face = new THREE.Mesh(geo, slot.page.material);
    face.userData.noShadow = true;
    return face;
  }

  /** À appeler une fois toutes les enseignes créées : envoie les textures à la carte graphique. */
  finish(): void {
    for (const p of this.pages) p.texture.needsUpdate = true;
  }

  get pageCount(): number {
    return this.pages.length;
  }

  private slot(def: SignStyleDef, aspect: number): Slot {
    const key = `${def.text}|${def.fg}|${def.bg}|${def.border ?? ''}|${aspect}`;
    const existing = this.slots.get(key);
    if (existing) return existing;

    const w = SIGN_W;
    const h = Math.max(48, Math.min(300, Math.round(w / aspect)));
    let page = this.pages[this.pages.length - 1] ?? this.newPage();
    if (page.x + w + PAD * 2 > PAGE_W) this.newRow(page);
    if (page.y + h + PAD * 2 > PAGE_H) page = this.newPage();

    const x = page.x + PAD;
    const y = page.y + PAD;
    // Marge remplie avec le fond : pas de « bavure » de l'enseigne voisine quand la texture est réduite.
    page.ctx.fillStyle = def.bg;
    page.ctx.fillRect(x - PAD, y - PAD, w + PAD * 2, h + PAD * 2);
    drawSign(page.ctx, x, y, w, h, def.text, { ...def, glow: true });
    page.x += w + PAD * 2;
    page.rowH = Math.max(page.rowH, h + PAD * 2);

    const slot: Slot = {
      page,
      u0: (x + 0.5) / PAGE_W,
      u1: (x + w - 0.5) / PAGE_W,
      // La texture est retournée verticalement (flipY) : v = 1 en haut du canvas.
      v0: 1 - (y + h - 0.5) / PAGE_H,
      v1: 1 - (y + 0.5) / PAGE_H,
    };
    this.slots.set(key, slot);
    return slot;
  }

  private newRow(page: Page): void {
    page.x = 0;
    page.y += page.rowH;
    page.rowH = 0;
  }

  private newPage(): Page {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d')!;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const material = new THREE.MeshBasicMaterial({ map: texture });
    // Enseignes peintes le jour, rétro-éclairées la nuit.
    registerNightBrightness(material, 1.0, 1.35);
    const page: Page = { canvas, ctx, texture, material, x: 0, y: 0, rowH: 0 };
    this.pages.push(page);
    return page;
  }
}
