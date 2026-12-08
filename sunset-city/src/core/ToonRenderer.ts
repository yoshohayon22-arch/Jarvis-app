import * as THREE from 'three';
import { CONFIG, PALETTE } from '../data/palette';

/**
 * Rendu cartoon en deux passes + composition :
 *  1. la scène normale (couleurs toon + ombres) dans une texture, avec sa profondeur ;
 *  2. la scène en « normales » (orientation des surfaces) dans une seconde texture ;
 *  3. un shader plein écran détecte les arêtes (sauts de profondeur ou de normale)
 *     et dessine des contours foncés, puis applique tone mapping + vignette.
 *
 * Avantage par rapport aux contours « coque inversée » : fonctionne avec tout
 * (objets instanciés, plans, personnages animés) pour un coût fixe.
 */
export class ToonRenderer {
  readonly renderer: THREE.WebGLRenderer;
  private colorRT: THREE.WebGLRenderTarget;
  private normalRT: THREE.WebGLRenderTarget;
  private normalMaterial = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  /**
   * Même chose, mais écrit 0 dans le canal alpha : les pixels marqués ainsi ne reçoivent
   * aucun contour (styles de personnage en aplats, sans trait).
   */
  private maskMaterial = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide, opacity: 0, blending: THREE.NoBlending });
  /** Objets dessinés sans contour (par ex. un personnage de style low-poly). */
  noOutline: THREE.Object3D[] = [];
  private composite: THREE.ShaderMaterial;
  private quadScene = new THREE.Scene();
  private quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, CONFIG.maxPixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Les ombres ne sont recalculées qu'une fois par image (pas pendant la passe des normales).
    this.renderer.shadowMap.autoUpdate = false;
    // Statistiques cumulées sur les 3 passes (affichées avec F3).
    this.renderer.info.autoReset = false;
    container.appendChild(this.renderer.domElement);

    this.colorRT = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: 4,
      depthTexture: new THREE.DepthTexture(1, 1),
    });
    this.normalRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType });

    this.composite = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.colorRT.texture },
        tDepth: { value: this.colorRT.depthTexture },
        tNormal: { value: this.normalRT.texture },
        texel: { value: new THREE.Vector2() },
        cameraNear: { value: 0.1 },
        cameraFar: { value: 1000 },
        thickness: { value: CONFIG.outlineThickness },
        outlineColor: { value: new THREE.Color(PALETTE.outline) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        #include <packing>
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform sampler2D tNormal;
        uniform vec2 texel;
        uniform float cameraNear;
        uniform float cameraFar;
        uniform float thickness;
        uniform vec3 outlineColor;
        varying vec2 vUv;

        // Profondeur linéaire (en mètres) devant la caméra.
        float viewDepth(vec2 uv) {
          float d = texture2D(tDepth, uv).x;
          return -perspectiveDepthToViewZ(d, cameraNear, cameraFar);
        }
        vec3 viewNormal(vec2 uv) { return texture2D(tNormal, uv).xyz * 2.0 - 1.0; }

        void main() {
          vec4 color = texture2D(tColor, vUv);
          vec2 o = texel * thickness;

          float d0 = viewDepth(vUv);
          float dl = viewDepth(vUv - vec2(o.x, 0.0));
          float dr = viewDepth(vUv + vec2(o.x, 0.0));
          float dd = viewDepth(vUv - vec2(0.0, o.y));
          float du = viewDepth(vUv + vec2(0.0, o.y));

          // Laplacien de 1/profondeur : nul sur une surface plane, fort sur une silhouette.
          float i0 = 1.0 / d0;
          float lap = abs((1.0/dl + 1.0/dr + 1.0/dd + 1.0/du) - 4.0 * i0) / i0;
          float depthEdge = smoothstep(0.035, 0.09, lap);

          vec3 n0 = viewNormal(vUv);
          float nEdge = 0.0;
          nEdge = max(nEdge, 1.0 - dot(n0, viewNormal(vUv - vec2(o.x, 0.0))));
          nEdge = max(nEdge, 1.0 - dot(n0, viewNormal(vUv + vec2(o.x, 0.0))));
          nEdge = max(nEdge, 1.0 - dot(n0, viewNormal(vUv - vec2(0.0, o.y))));
          nEdge = max(nEdge, 1.0 - dot(n0, viewNormal(vUv + vec2(0.0, o.y))));
          float normalEdge = smoothstep(0.25, 0.55, nEdge);

          float edge = max(depthEdge, normalEdge);
          // Pas de contour sur (ni autour) d'un objet marqué « sans contour » (alpha = 0).
          float mask = texture2D(tNormal, vUv).a;
          mask = min(mask, texture2D(tNormal, vUv - vec2(o.x, 0.0)).a);
          mask = min(mask, texture2D(tNormal, vUv + vec2(o.x, 0.0)).a);
          mask = min(mask, texture2D(tNormal, vUv - vec2(0.0, o.y)).a);
          mask = min(mask, texture2D(tNormal, vUv + vec2(0.0, o.y)).a);
          edge *= mask;
          // Les contours s'estompent au loin pour garder la profondeur atmosphérique.
          edge *= 1.0 - smoothstep(55.0, 150.0, d0);
          color.rgb = mix(color.rgb, outlineColor, edge * 0.82);

          // Vignette douce façon carte postale.
          vec2 c = vUv - 0.5;
          color.rgb *= 1.0 - dot(c, c) * 0.55;

          gl_FragColor = vec4(color.rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.composite);
    quad.frustumCulled = false;
    this.quadScene.add(quad);

    this.setSize(window.innerWidth, window.innerHeight);
  }

  get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  setSize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.colorRT.setSize(size.x, size.y);
    this.normalRT.setSize(size.x, size.y);
    this.composite.uniforms.texel.value.set(1 / size.x, 1 / size.y);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const r = this.renderer;
    r.info.reset();
    this.composite.uniforms.cameraNear.value = camera.near;
    this.composite.uniforms.cameraFar.value = camera.far;

    // Passe 1 : couleurs + ombres.
    r.shadowMap.needsUpdate = true;
    r.setRenderTarget(this.colorRT);
    r.render(scene, camera);

    // Passe 2 : normales (sans brouillard, matériau unique). Les halos lumineux (calque 1)
    // n'y figurent pas : ils ne doivent pas recevoir de contour.
    const fog = scene.fog;
    const layers = camera.layers.mask;
    camera.layers.set(0);
    scene.fog = null;
    scene.overrideMaterial = this.normalMaterial;
    r.setRenderTarget(this.normalRT);
    r.setClearColor(0x8080ff, 1);
    r.clear();
    // Les objets « sans contour » sont d'abord cachés, puis redessinés avec le masque.
    const masked = this.noOutline.filter((o) => o.visible);
    for (const o of masked) o.visible = false;
    r.render(scene, camera);
    if (masked.length) {
      // (overrideMaterial ne vaut que pour une Scene : on échange les matériaux à la main.)
      const autoClear = r.autoClear;
      r.autoClear = false;
      for (const o of masked) {
        o.visible = true;
        const saved: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
        o.traverse((m) => {
          if (m instanceof THREE.Mesh) {
            saved.push([m, m.material]);
            m.material = this.maskMaterial;
          }
        });
        r.render(o, camera);
        for (const [m, mat] of saved) m.material = mat;
      }
      r.autoClear = autoClear;
    }
    scene.overrideMaterial = null;
    scene.fog = fog;
    camera.layers.mask = layers;
    r.setClearColor(0x000000, 1);

    // Passe 3 : composition à l'écran.
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCamera);
  }
}
