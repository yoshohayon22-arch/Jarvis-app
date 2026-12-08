import * as THREE from 'three';

/**
 * Éclairage : une lumière directionnelle (le soleil le jour, la lune la nuit) avec ombres,
 * + une lumière d'ambiance ciel/sol pour que les ombres restent colorées, jamais noires.
 * Couleurs, intensités et direction sont pilotées par `TimeOfDay`.
 */
export class Lighting {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  /** Direction VERS la source de lumière (soleil ou lune). */
  readonly sunDirection = new THREE.Vector3(-0.72, 0.36, 0.6).normalize();
  private readonly shadowExtent = 55;

  constructor(scene: THREE.Scene) {
    this.hemi = new THREE.HemisphereLight('#d2baf0', '#f7b48c', 1.6);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight('#ffcf9e', 2.6);
    this.sun.castShadow = true;
    const cam = this.sun.shadow.camera;
    cam.left = -this.shadowExtent;
    cam.right = this.shadowExtent;
    cam.top = this.shadowExtent;
    cam.bottom = -this.shadowExtent;
    cam.near = 1;
    cam.far = 300;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3;
    scene.add(this.sun, this.sun.target);
  }

  /** La zone d'ombre suit le joueur, alignée sur les texels pour éviter le scintillement. */
  follow(target: THREE.Vector3): void {
    const texel = (this.shadowExtent * 2) / this.sun.shadow.mapSize.x;
    const center = new THREE.Vector3(
      Math.round(target.x / texel) * texel,
      0,
      Math.round(target.z / texel) * texel,
    );
    this.sun.target.position.copy(center);
    this.sun.position.copy(center).addScaledVector(this.sunDirection, 150);
    this.sun.target.updateMatrixWorld();
  }
}
