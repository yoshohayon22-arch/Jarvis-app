import type { SlotSymbol } from '../data/casino';

/**
 * Les symboles des machines à sous (jalon 10), dessinés en SVG dans le style du jeu : formes
 * simples, gros contour encre. Ils servent à l'écran de jeu (HTML) et aux écrans des machines
 * dans la salle (dessinés dans un `<canvas>`). Pas d'emoji : leur rendu change d'un système à l'autre.
 */

const INK = '#1c1630';
const S = `stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;

const SHAPES: Record<SlotSymbol, string> = {
  cerise: `<path d="M38 64 C40 40 52 22 70 14 M62 64 C60 44 64 28 70 14" fill="none" ${S}/>
    <path d="M70 14 C78 8 90 12 92 20 C84 24 76 22 70 14Z" fill="#5fd67a" ${S}/>
    <circle cx="36" cy="70" r="17" fill="#e63946" ${S}/><circle cx="64" cy="72" r="17" fill="#e63946" ${S}/>
    <circle cx="30" cy="64" r="4" fill="#fff"/><circle cx="58" cy="66" r="4" fill="#fff"/>`,
  citron: `<path d="M14 52 C18 28 44 18 66 24 C80 28 90 40 88 52 C86 70 64 82 42 78 C24 75 12 66 14 52Z" fill="#ffe066" ${S}/>
    <path d="M88 52 L95 50 M14 52 L7 54" ${S}/><circle cx="36" cy="42" r="5" fill="#fff8c4"/>`,
  cloche: `<path d="M50 14 C30 14 26 34 26 50 C26 62 20 68 14 74 L86 74 C80 68 74 62 74 50 C74 34 70 14 50 14Z" fill="#e8b931" ${S}/>
    <circle cx="50" cy="82" r="8" fill="#e8b931" ${S}/><path d="M50 14 L50 7" ${S}/><path d="M38 30 C34 38 34 50 34 58" stroke="#fff3c4" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  etoile: `<path d="M50 8 L61 36 L91 38 L68 57 L76 87 L50 70 L24 87 L32 57 L9 38 L39 36Z" fill="#ffd23f" ${S}/>
    <circle cx="42" cy="44" r="4" fill="${INK}"/><circle cx="58" cy="44" r="4" fill="${INK}"/>
    <path d="M42 56 C46 61 54 61 58 56" fill="none" ${S}/>`,
  diamant: `<path d="M24 20 L76 20 L92 40 L50 90 L8 40Z" fill="#7fe3ff" ${S}/>
    <path d="M8 40 L92 40 M36 20 L28 40 L50 90 L72 40 L64 20 M28 40 L50 20 L72 40" fill="none" stroke="${INK}" stroke-width="3"/>`,
  sept: `<path d="M16 16 L84 16 L84 30 C66 46 56 66 52 88 L32 88 C36 66 46 46 62 32 L16 32Z" fill="#e63946" ${S}/>
    <path d="M22 22 L60 22" stroke="#ffb3b8" stroke-width="4" stroke-linecap="round"/>`,
  flamant: `<path d="M30 92 L34 70 M40 92 L40 70" ${S}/>
    <ellipse cx="38" cy="58" rx="24" ry="15" fill="#ff8fb8" ${S}/>
    <path d="M56 54 C70 46 62 28 56 20 C52 12 62 6 70 10" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
    <path d="M56 54 C70 46 62 28 56 20 C52 12 62 6 70 10" fill="none" stroke="#ff8fb8" stroke-width="6" stroke-linecap="round"/>
    <path d="M70 10 L84 16 L76 22Z" fill="#1c1630"/><circle cx="68" cy="12" r="2.5" fill="${INK}"/>
    <path d="M26 54 C32 60 42 62 50 58" fill="none" stroke="#ff4f9a" stroke-width="4" stroke-linecap="round"/>`,
};

/** Le symbole en SVG (carré de 100). */
export function symbolSvg(id: SlotSymbol): string {
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${SHAPES[id]}</svg>`;
}

/** Une image du symbole (pour dessiner dans un canvas), chargée une seule fois. */
const images = new Map<SlotSymbol, HTMLImageElement>();
export function symbolImage(id: SlotSymbol): HTMLImageElement {
  let img = images.get(id);
  if (!img) {
    img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(symbolSvg(id))}`;
    images.set(id, img);
  }
  return img;
}
