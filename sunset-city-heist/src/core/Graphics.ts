// Rendu : WebGL2 + chaîne de post-traitement (bibliothèque « postprocessing »).
//
// Mode QUALITÉ    : AO (N8AO, demi-résolution), bloom léger, SMAA, tone mapping ACES filmique,
//                   vignette, profondeur de champ en visée, ombres 4096.
// Mode PERFORMANCE: SMAA + tone mapping seulement, ombres 2048, résolution ×1.
//
// Les mains (vue FPS) sont rendues dans une scène à part, après effacement de la
// profondeur : elles ne traversent jamais les murs et gardent leur propre FOV.

import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, ClearPass,
  SMAAEffect, SMAAPreset, BloomEffect, ToneMappingEffect, ToneMappingMode,
  VignetteEffect, DepthOfFieldEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { settings, type QualityMode } from './Settings';

export class Graphics {
  readonly renderer: THREE.WebGLRenderer;
  composer!: EffectComposer;
  /** Passe d'occlusion ambiante (mode qualité). */
  ao?: InstanceType<typeof N8AOPostPass>;
  private bloom?: BloomEffect;
  private dof?: DepthOfFieldEffect;
  private dofPass?: EffectPass;
  private toneMapping!: ToneMappingEffect;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private viewScene?: THREE.Scene;
  private viewCamera?: THREE.PerspectiveCamera;
  mode: QualityMode;
  exposure = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false, // l'anticrénelage est fait en post (SMAA)
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: new URLSearchParams(location.search).has('shots'),
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // fait par ToneMappingEffect
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Le décor est statique : les ombres sont calculées une fois, puis à la demande.
    this.renderer.shadowMap.autoUpdate = false;
    this.mode = settings.value.quality;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  get pixelRatio(): number {
    // Qualité : on vise la 1080p nette sur écran Retina sans exploser le coût.
    const dpr = Math.min(devicePixelRatio, 2);
    if (this.mode === 'performance') return 1;
    const w = innerWidth * dpr;
    return w > 1920 ? 1920 / innerWidth : dpr;
  }

  resize(): void {
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.composer?.setSize(innerWidth, innerHeight);
    for (const c of [this.camera, this.viewCamera]) {
      if (!c) continue;
      c.aspect = innerWidth / innerHeight;
      c.updateProjectionMatrix();
    }
  }

  /** Construit la chaîne de rendu pour une scène + la vue FPS. */
  setup(scene: THREE.Scene, camera: THREE.PerspectiveCamera, viewScene: THREE.Scene, viewCamera: THREE.PerspectiveCamera): void {
    this.scene = scene;
    this.camera = camera;
    this.viewScene = viewScene;
    this.viewCamera = viewCamera;
    this.composer?.dispose();
    this.ao = this.bloom = this.dof = this.dofPass = undefined;
    const quality = this.mode === 'quality';
    this.renderer.setPixelRatio(this.pixelRatio);

    const composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    composer.addPass(new RenderPass(scene, camera));

    if (quality) {
      const ao = new N8AOPostPass(scene, camera, innerWidth, innerHeight);
      ao.configuration.aoRadius = 1.2;
      ao.configuration.distanceFalloff = 0.6;
      ao.configuration.intensity = 2.2;
      ao.configuration.halfRes = true;
      ao.configuration.gammaCorrection = false;
      ao.setQualityMode('Medium');
      composer.addPass(ao);
      this.ao = ao;
    }

    // Vue FPS : on efface la profondeur puis on dessine les mains par-dessus.
    composer.addPass(new ClearPass(false, true, false));
    const vp = new RenderPass(viewScene, viewCamera);
    vp.clearPass.enabled = false;
    vp.ignoreBackground = true;
    composer.addPass(vp);

    if (quality) {
      this.dof = new DepthOfFieldEffect(camera, { focusDistance: 0.02, focalLength: 0.06, bokehScale: 2.5, height: 540 });
      this.dofPass = new EffectPass(camera, this.dof);
      this.dofPass.enabled = false;
      composer.addPass(this.dofPass);
    }

    const effects = [];
    if (quality) {
      this.bloom = new BloomEffect({ intensity: 0.55, luminanceThreshold: 1.1, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.7 });
      effects.push(this.bloom);
    }
    this.toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    effects.push(this.toneMapping);
    effects.push(new SMAAEffect({ preset: quality ? SMAAPreset.HIGH : SMAAPreset.MEDIUM }));
    if (quality) effects.push(new VignetteEffect({ offset: 0.32, darkness: 0.42 }));
    composer.addPass(new EffectPass(camera, ...effects));
    this.composer = composer;
    this.resize();
  }

  setMode(mode: QualityMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    if (this.scene && this.camera && this.viewScene && this.viewCamera) this.setup(this.scene, this.camera, this.viewScene, this.viewCamera);
  }

  /** Profondeur de champ (0 = nette, 1 = visée complète). */
  setAimBlur(amount: number): void {
    if (!this.dof || !this.dofPass) return;
    this.dofPass.enabled = amount > 0.02;
    this.dof.bokehScale = 2.5 * amount;
  }

  render(dt: number): void {
    this.renderer.toneMappingExposure = this.exposure;
    // AgX dans postprocessing lit l'exposition du renderer.
    this.composer.render(dt);
  }

  /** Statistiques du dernier rendu (pour le mode debug). */
  get info(): THREE.WebGLInfo {
    return this.renderer.info;
  }

  dispose(): void {
    this.composer?.dispose();
  }
}
