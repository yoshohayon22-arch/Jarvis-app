import * as THREE from 'three';
import { GLOW_LAYER } from '../world/NightLights';

/**
 * Bulles au-dessus des gardes et des caméras (toujours face à la caméra, visibles à travers
 * les murs) :
 *  - « ? » : une bulle crème qui se remplit de jaune à mesure que le garde soupçonne Johnny ;
 *  - « ! » : bulle rouge, il l'a repéré ;
 *  - ◆ : losange doré au-dessus de ce que Johnny a marqué avec son appareil photo.
 * Dessinées dans un `<canvas>`, sans fichier d'image.
 */

function makeTexture(draw: (g: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  draw(g, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Bulle ronde avec une petite pointe vers le bas, et un signe au centre. */
function bubble(glyph: string): THREE.CanvasTexture {
  return makeTexture((g, s) => {
    const cx = s / 2;
    const cy = s * 0.44;
    const r = s * 0.34;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.moveTo(cx - r * 0.35, cy + r * 0.85);
    g.lineTo(cx, s * 0.95);
    g.lineTo(cx + r * 0.35, cy + r * 0.85);
    g.closePath();
    g.fillStyle = '#fff6df';
    g.fill();
    g.lineWidth = s * 0.07;
    g.strokeStyle = '#1c1630';
    g.lineJoin = 'round';
    g.stroke();
    g.fillStyle = '#1c1630';
    g.font = `${Math.round(s * 0.5)}px Bungee, system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(glyph, cx, cy + s * 0.03);
  });
}

function diamond(): THREE.CanvasTexture {
  return makeTexture((g, s) => {
    g.beginPath();
    g.moveTo(s / 2, s * 0.12);
    g.lineTo(s * 0.8, s * 0.48);
    g.lineTo(s / 2, s * 0.9);
    g.lineTo(s * 0.2, s * 0.48);
    g.closePath();
    g.fillStyle = '#fff6df';
    g.fill();
    g.lineWidth = s * 0.08;
    g.strokeStyle = '#1c1630';
    g.lineJoin = 'round';
    g.stroke();
  });
}

let textures: { question: THREE.Texture; bang: THREE.Texture; mark: THREE.Texture } | null = null;
function tex() {
  if (!textures) textures = { question: bubble('?'), bang: bubble('!'), mark: diamond() };
  return textures;
}

const vertexShader = /* glsl */ `
  uniform float uSize;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    // Taille fixe dans le monde de près, puis grossit un peu de loin pour rester lisible.
    float s = uSize * max(1.0, -mv.z / 14.0);
    mv.xy += position.xy * s;
    gl_Position = projectionMatrix * mv;
  }`;
const fragmentShader = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uLevel;
  uniform vec3 uFill;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(uTex, vUv);
    // Les pixels clairs de la bulle se remplissent de bas en haut.
    float light = step(0.6, c.r);
    float filled = step(vUv.y, uLevel * 0.82 + 0.06);
    c.rgb = mix(c.rgb, uFill, light * filled);
    gl_FragColor = vec4(c.rgb, c.a * uOpacity);
    if (gl_FragColor.a < 0.02) discard;
  }`;

/** Une bulle « ? / ! » ou un losange de marquage. */
export class Bubble {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private pop = 0;
  private shown = 0;
  private kind: 'question' | 'bang' | 'mark';

  constructor(scene: THREE.Scene, kind: 'question' | 'bang' | 'mark', private readonly size: number) {
    this.kind = kind;
    this.mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uTex: { value: tex()[kind] },
        uLevel: { value: 0 },
        uFill: { value: new THREE.Color('#ffd23f') },
        uOpacity: { value: 0 },
        uSize: { value: size },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.layers.set(GLOW_LAYER);
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Change de symbole (« ? » → « ! ») avec un petit rebond. */
  setKind(kind: 'question' | 'bang' | 'mark'): void {
    if (kind === this.kind) return;
    this.kind = kind;
    this.mat.uniforms.uTex.value = tex()[kind];
    this.pop = 1;
  }

  /**
   * `visible` : affichée ou non (fondu) ; `level` : remplissage (0 à 1) ;
   * `fill` : couleur de remplissage.
   */
  update(dt: number, pos: THREE.Vector3, visible: boolean, level: number, fill: THREE.Color): void {
    const was = this.shown > 0.5;
    this.shown = THREE.MathUtils.damp(this.shown, visible ? 1 : 0, visible ? 14 : 6, dt);
    if (!was && visible) this.pop = 1;
    this.mesh.visible = this.shown > 0.01;
    if (!this.mesh.visible) return;
    this.pop = Math.max(0, this.pop - dt * 3.5);
    const bounce = 1 + Math.sin(this.pop * Math.PI) * 0.35;
    this.mesh.position.copy(pos);
    this.mesh.position.y += Math.sin(this.pop * Math.PI) * 0.15;
    const u = this.mat.uniforms;
    u.uSize.value = this.size * bounce;
    u.uLevel.value = level;
    (u.uFill.value as THREE.Color).copy(fill);
    u.uOpacity.value = this.shown;
  }
}
