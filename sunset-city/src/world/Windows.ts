import * as THREE from 'three';
import { toon } from '../core/Toon';
import { addWindowLights } from './NightLights';

/**
 * Collecte toutes les fenêtres de la ville puis les dessine en 3 maillages instanciés
 * (vitre, cadre, rebord). Des milliers de fenêtres pour 3 appels de dessin.
 * La nuit, chaque vitre peut s'allumer (lampe chaude ou lueur de télé) : voir `addWindowLights`.
 */
interface WindowSpec {
  position: THREE.Vector3;
  rotY: number;
  width: number;
  height: number;
  glass: THREE.Color;
  frame: THREE.Color;
  /** Seuil d'allumage nocturne (0 à 1 = lampe, 1 à 2 = télé, au-delà = jamais). */
  lit: number;
}

export class WindowCollector {
  private specs: WindowSpec[] = [];

  add(position: THREE.Vector3, rotY: number, width: number, height: number, glass: THREE.ColorRepresentation, frame: THREE.ColorRepresentation, lit = 5): void {
    this.specs.push({ position, rotY, width, height, glass: new THREE.Color(glass), frame: new THREE.Color(frame), lit });
  }

  get count(): number {
    return this.specs.length;
  }

  build(scene: THREE.Scene): THREE.InstancedMesh {
    const n = this.specs.length;
    const box = new THREE.BoxGeometry(1, 1, 1);
    const glassMat = toon('#ffffff').clone();
    addWindowLights(glassMat);
    const glass = new THREE.InstancedMesh(box.clone(), glassMat, n);
    const lit = new Float32Array(n);
    const frame = new THREE.InstancedMesh(box, toon('#ffffff'), n);
    const sill = new THREE.InstancedMesh(box, toon('#ffffff'), n);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const offset = new THREE.Vector3();
    this.specs.forEach((w, i) => {
      q.setFromAxisAngle(up, w.rotY);
      m.compose(w.position, q, new THREE.Vector3(w.width, w.height, 0.1));
      glass.setMatrixAt(i, m);
      glass.setColorAt(i, w.glass);
      lit[i] = w.lit;
      offset.set(0, 0, -0.04).applyQuaternion(q);
      m.compose(w.position.clone().add(offset), q, new THREE.Vector3(w.width + 0.28, w.height + 0.28, 0.1));
      frame.setMatrixAt(i, m);
      frame.setColorAt(i, w.frame);
      offset.set(0, -w.height / 2 - 0.16, 0.06).applyQuaternion(q);
      m.compose(w.position.clone().add(offset), q, new THREE.Vector3(w.width + 0.5, 0.14, 0.3));
      sill.setMatrixAt(i, m);
      sill.setColorAt(i, w.frame);
    });
    glass.geometry.setAttribute('aLit', new THREE.InstancedBufferAttribute(lit, 1));
    for (const mesh of [glass, frame, sill]) {
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.computeBoundingSphere();
      scene.add(mesh);
    }
    this.specs = [];
    return glass;
  }
}
