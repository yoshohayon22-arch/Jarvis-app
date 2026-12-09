import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { RAPIER, Physics } from '../core/Physics';
import { toon } from '../core/Toon';
import { CharacterModel } from '../characters/CharacterModel';
import type { MissionDef } from '../missions/types';

/**
 * La camionnette « Russo TV — Réparations à domicile » de Tony, garée devant la cible du
 * moment, et Tony lui-même, appuyé à côté. C'est le point de départ des missions (jalon 5) :
 * on vient lui parler (E), il donne le plan et le déguisement. Pendant le coup, Tony
 * monte à l'arrière avec son matériel (on ne le voit plus) et parle à la radio.
 *
 * Jalon 8 : quand on choisit une autre cible au tableau des plans, la camionnette va se garer
 * au point de contact de cette mission (`MissionDef.contact`).
 *
 * La camionnette est orientée le long de +X (avant vers +X), comme les voitures.
 */
export class TonyVan {
  readonly root = new THREE.Group();
  readonly tony: CharacterModel;
  private readonly dish = new THREE.Group();
  private time = 0;
  private readonly collider: RAPIER.Collider;
  private restFacing = 0;

  constructor(scene: THREE.Scene, physics: Physics, styleId: string | null, contact: MissionDef['contact']) {
    this.root.name = 'camionnette-tony';
    this.root.add(buildVan(this.dish));
    scene.add(this.root);
    this.collider = physics.addStaticBox({ x: 0, y: 1.25, z: 0 }, { x: 2.6, y: 1.1, z: 1.05 });
    this.tony = new CharacterModel('tony', styleId);
    scene.add(this.tony.root);
    this.moveTo(contact);
  }

  /** Gare la camionnette (et Tony) au point de contact d'une mission. */
  moveTo(contact: MissionDef['contact']): void {
    const { van, tony } = contact;
    this.root.position.set(van.x, 0.0, van.z);
    this.root.rotation.y = van.rot;
    this.collider.setTranslation({ x: van.x, y: 1.25, z: van.z });
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), van.rot);
    this.collider.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    this.restFacing = tony.facing ?? 0;
    this.tony.root.position.set(tony.x, 0.15, tony.z);
    this.tony.root.rotation.y = this.restFacing;
  }

  /** Position de Tony (pour savoir si Johnny est assez près pour lui parler). */
  get tonyPos(): THREE.Vector3 {
    return this.tony.root.position;
  }

  /** Tony est-il dehors (avant et après la mission) ou à l'arrière de la camionnette ? */
  setTonyVisible(on: boolean): void {
    this.tony.root.visible = on;
  }

  /** Tony se tourne vers Johnny quand il est tout près. */
  update(dt: number, johnny: THREE.Vector3): void {
    this.time += dt;
    this.dish.rotation.y = Math.sin(this.time * 0.4) * 0.6;
    if (!this.tony.root.visible) return;
    const p = this.tony.root.position;
    const d = Math.hypot(johnny.x - p.x, johnny.z - p.z);
    const target = d < 6 ? Math.atan2(johnny.x - p.x, johnny.z - p.z) : this.restFacing;
    let delta = target - this.tony.root.rotation.y;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    this.tony.root.rotation.y += delta * (1 - Math.exp(-4 * dt));
    this.tony.animate(dt, { speed: 0, grounded: true, verticalVelocity: 0, running: false, crouching: false });
  }
}

/** Construit la camionnette (une poignée de formes simples, façon dessin animé). */
function buildVan(dish: THREE.Group): THREE.Group {
  const g = new THREE.Group();
  const body = toon('#e8dcc0');
  const stripe = toon('#d0503a');
  const dark = toon('#2a2733');
  const chrome = toon('#d9dde6');
  const glass = toon('#9fd3e8', { emissive: '#5c8ea3', emissiveIntensity: 0.25 });
  const place = (m: THREE.Mesh, x: number, y: number, z: number) => {
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  // Caisse (arrière haut) et cabine (avant, plus basse), sur un châssis sombre.
  place(new THREE.Mesh(new RoundedBoxGeometry(3.4, 1.9, 2.05, 3, 0.18), body), -0.75, 1.5, 0);
  place(new THREE.Mesh(new RoundedBoxGeometry(1.75, 1.45, 2.0, 3, 0.25), body), 1.65, 1.25, 0);
  place(new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.35, 1.9), dark), 0.05, 0.55, 0);
  // Bande rouge sur les flancs et le capot.
  place(new THREE.Mesh(new THREE.BoxGeometry(5.05, 0.22, 2.08), stripe), 0.05, 1.05, 0);
  // Pare-brise et vitres latérales de la cabine.
  const wind = place(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 1.7), glass), 2.5, 1.62, 0);
  wind.rotation.z = -0.25;
  for (const s of [-1, 1]) place(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.04), glass), 1.6, 1.65, s * 1.0);
  // Pare-chocs chromés et phares.
  place(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 2.0), chrome), 2.55, 0.62, 0);
  place(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 2.0), chrome), -2.47, 0.62, 0);
  for (const s of [-1, 1]) {
    const lamp = place(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 14).rotateZ(Math.PI / 2), toon('#fff4c8', { emissive: '#fff1a8', emissiveIntensity: 0.5 })), 2.55, 0.95, s * 0.7);
    lamp.castShadow = false;
  }
  // Roues.
  const wheel = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 18).rotateX(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.18, 0.18, 0.32, 12).rotateX(Math.PI / 2);
  for (const x of [-1.5, 1.6]) {
    for (const s of [-1, 1]) {
      place(new THREE.Mesh(wheel, dark), x, 0.42, s * 0.92);
      place(new THREE.Mesh(hub, chrome), x, 0.42, s * 0.93);
    }
  }
  // Inscription « RUSSO TV » des deux côtés.
  const sign = new THREE.MeshBasicMaterial({ map: vanTexture() });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.2), sign);
    p.position.set(-0.75, 1.65, s * 1.035);
    if (s < 0) p.rotation.y = Math.PI;
    g.add(p);
  }
  // Petite parabole sur le toit (elle tourne doucement : Tony « écoute »).
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 8), chrome);
  mast.position.y = 0.25;
  dish.add(mast);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), chrome);
  bowl.rotation.z = Math.PI / 2 + 0.4;
  bowl.position.set(0.05, 0.55, 0);
  dish.add(bowl);
  dish.position.set(-1.2, 2.45, 0);
  g.add(dish);
  // Échelle sur l'arrière.
  for (const z of [-0.35, 0.35]) place(new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.7, 0.05), chrome), -2.48, 1.55, z);
  for (let y = 0.9; y < 2.3; y += 0.35) place(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.75), chrome), -2.48, y, 0);
  return g;
}

/** Peinture du flanc : « RUSSO TV » et un petit téléviseur. */
function vanTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 205;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e8dcc0';
  g.fillRect(0, 0, 512, 205);
  // Téléviseur.
  g.fillStyle = '#2d2366';
  g.fillRect(24, 44, 120, 92);
  g.fillStyle = '#7ff0ff';
  g.fillRect(38, 56, 92, 66);
  g.strokeStyle = '#2d2366';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(64, 44);
  g.lineTo(48, 14);
  g.moveTo(104, 44);
  g.lineTo(120, 14);
  g.stroke();
  g.fillStyle = '#d0503a';
  g.textAlign = 'left';
  g.font = '64px Bungee, sans-serif';
  g.fillText('RUSSO', 168, 100);
  g.fillStyle = '#2d2366';
  g.font = '44px Bungee, sans-serif';
  g.fillText('TV', 400, 100);
  g.font = '22px Righteous, sans-serif';
  g.fillText('RÉPARATIONS À DOMICILE', 168, 140);
  g.fillText('TÉL. SUNSET 4-1955', 168, 172);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
