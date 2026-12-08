import * as THREE from 'three';

/**
 * Textures dessinées à la volée dans un <canvas> : enseignes, rayures, carrelage…
 * Avantage : aucun fichier image à télécharger, et tout reste dans la palette du jeu.
 */

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  return [canvas, ctx];
}

function finish(canvas: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export interface SignStyle {
  bg: string;
  fg: string;
  border?: string;
  font?: string;
  /** Halo lumineux façon néon autour des lettres. */
  glow?: boolean;
  width?: number;
  height?: number;
}

/** Enseigne rétro : fond coloré, double liseré, texte centré qui s'adapte à la largeur. */
export function signTexture(text: string, style: SignStyle): THREE.CanvasTexture {
  const w = style.width ?? 1024;
  const h = style.height ?? 256;
  const [canvas, ctx] = makeCanvas(w, h);
  drawSign(ctx, 0, 0, w, h, text, style);
  return finish(canvas);
}

/**
 * Dessine une enseigne dans une zone d'un canvas (utilisé aussi par l'atlas d'enseignes,
 * qui range toutes les enseignes de la ville dans une seule grande texture).
 */
export function drawSign(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, text: string, style: SignStyle): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.fillStyle = style.bg;
  ctx.fillRect(0, 0, w, h);
  if (style.border) {
    ctx.strokeStyle = style.border;
    ctx.lineWidth = h * 0.045;
    ctx.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
    ctx.lineWidth = h * 0.015;
    ctx.strokeRect(h * 0.13, h * 0.13, w - h * 0.26, h - h * 0.26);
  }
  const family = style.font ?? 'Bungee';
  let size = h * 0.56;
  ctx.font = `${size}px ${family}`;
  const maxW = w * 0.84;
  const measured = ctx.measureText(text).width;
  if (measured > maxW) size *= maxW / measured;
  ctx.font = `${size}px ${family}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (style.glow) {
    ctx.shadowColor = style.fg;
    ctx.shadowBlur = h * 0.12;
  }
  ctx.fillStyle = style.fg;
  ctx.fillText(text, w / 2, h / 2 + size * 0.06);
  ctx.restore();
}

/** Rayures verticales (stores bannes, toiles). */
export function stripeTexture(c1: string, c2: string, stripes = 8): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 64);
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? c1 : c2;
    ctx.fillRect(i * sw, 0, sw, 64);
  }
  return finish(canvas);
}

/** Tissu à fines rayures (costume de Johnny). */
export function pinstripeTexture(base: string, stripe: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = stripe;
  ctx.fillRect(14, 0, 2, 64);
  ctx.fillRect(46, 0, 2, 64);
  const tex = finish(canvas, true);
  tex.repeat.set(4, 2);
  return tex;
}

/** Dalles de trottoir (répétées à l'échelle du monde). */
export function tileTexture(base: string, line: string, tiles = 2): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = line;
  ctx.lineWidth = 3;
  const s = 128 / tiles;
  for (let i = 0; i <= tiles; i++) {
    ctx.beginPath();
    ctx.moveTo(i * s, 0);
    ctx.lineTo(i * s, 128);
    ctx.moveTo(0, i * s);
    ctx.lineTo(128, i * s);
    ctx.stroke();
  }
  return finish(canvas, true);
}

/** Asphalte légèrement moucheté. */
export function asphaltTexture(base: string, speck: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = speck;
  // Générateur pseudo-aléatoire déterministe : même rendu à chaque partie.
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) {
    const s = 1 + rnd() * 2.5;
    ctx.globalAlpha = 0.25 + rnd() * 0.35;
    ctx.fillRect(rnd() * 256, rnd() * 256, s, s);
  }
  ctx.globalAlpha = 1;
  return finish(canvas, true);
}

/** Vitre de magasin : dégradé + reflets en diagonale (lisible comme du verre). */
export function glassTexture(top: string, bottom: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (const [x, w] of [[30, 16], [58, 6]]) {
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x + w, 128);
    ctx.lineTo(x + w + 60, 0);
    ctx.lineTo(x + 60, 0);
    ctx.fill();
  }
  return finish(canvas, true);
}

/** Enseigne « barber » : spirale rouge / blanc / bleu. */
export function barberTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 256);
  const colors = ['#e63946', '#ffffff', '#3a6ea5', '#ffffff'];
  for (let i = -8; i < 16; i++) {
    ctx.fillStyle = colors[((i % 4) + 4) % 4];
    ctx.beginPath();
    ctx.moveTo(0, i * 32);
    ctx.lineTo(128, i * 32 + 64);
    ctx.lineTo(128, i * 32 + 96);
    ctx.lineTo(0, i * 32 + 32);
    ctx.fill();
  }
  return finish(canvas, true);
}
