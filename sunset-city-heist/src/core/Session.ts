// Une partie en cours sur une mission : charge tout ce qu'il faut (assets, décor,
// physique, lumière précalculée), fait tourner la simulation, et libère toute la
// mémoire en sortant. Le moteur ne connaît rien de la mission : il lit mission.json
// et appelle mission.ts (voir missions/README.md).

import * as THREE from 'three';
import { Assets } from './Assets';
import { Physics } from './Physics';
import type { Graphics } from './Graphics';
import type { Input } from './Input';
import type { Audio } from './Audio';
import { settings, type TimeOfDay } from './Settings';
import { MaterialLib } from '../world/Materials';
import { Builder } from '../world/Builder';
import { Props } from '../world/Props';
import { Vegetation } from '../world/Vegetation';
import { Probes } from '../world/Probes';
import { Sky } from '../world/Sky';
import { Landscape } from '../world/Landscape';
import { PlayerController } from '../player/PlayerController';
import { ViewModel } from '../player/ViewModel';
import { missionData, loadMissionModule } from '../missions/registry';
import type { MissionContext, MissionData, MissionModule, Spawn } from '../missions/types';

export interface SessionOptions {
  missionId: string;
  time: TimeOfDay;
  entry?: string;
  onProgress: (ratio: number, label: string) => void;
}

const _v = new THREE.Vector3();
const _q = new THREE.Vector3();

export class Session {
  readonly scene = new THREE.Scene();
  readonly physics = new Physics();
  readonly assets: Assets;
  readonly data: MissionData;
  module!: MissionModule;
  ctx!: MissionContext;
  player!: PlayerController;
  view!: ViewModel;
  sky!: Sky;
  landscape?: Landscape;
  builder!: Builder;
  probes!: Probes;
  zone = 'outside';
  private lights: THREE.Light[] = [];
  private sunVis = 1;
  private shirt?: THREE.MeshStandardMaterial;

  constructor(private gfx: Graphics, private input: Input, private audio: Audio, readonly opts: SessionOptions) {
    this.assets = new Assets(gfx.renderer);
    this.data = missionData(opts.missionId);
  }

  get time(): TimeOfDay {
    return this.opts.time;
  }

  /** Chargement complet de la mission (asynchrone, avec progression). */
  async load(): Promise<void> {
    const { opts, assets, scene, physics, gfx } = this;
    const step = (r: number, l: string) => opts.onProgress(r, l);
    const quality = settings.value.quality;
    const tick = () => new Promise((r) => setTimeout(r, 0)); // laisse respirer l'interface

    step(0.02, 'Ouverture du dossier');
    await assets.init();
    this.module = await loadMissionModule(opts.missionId);
    const mod = this.module;

    // Les textures et modèles comptent pour 85 % de la barre.
    assets.onProgress = (r, l) => step(0.05 + r * 0.8, l);
    const lib = new MaterialLib(assets);
    await lib.preload([...new Set([...mod.materials, 'leather', 'wool'])]);

    const preset = this.data.times[opts.time].sky;
    this.sky = new Sky(gfx.renderer);
    const hdr = await assets.hdri(preset.hdri);
    this.sky.apply(scene, hdr, preset, quality === 'quality' ? 4096 : 2048);

    if (mod.landscape) {
      this.landscape = new Landscape(lib);
      scene.add(this.landscape.build({ ...mod.landscape, night: opts.time === 'night' }));
    }

    this.builder = new Builder(lib, physics);
    const props = new Props(assets, lib, physics, this.builder);
    const vegetation = new Vegetation(lib, physics);
    this.probes = new Probes(gfx.renderer);
    this.ctx = {
      data: this.data, time: opts.time, quality, scene, assets, physics, lib,
      builder: this.builder, props, vegetation, probes: [],
      addLight: (l) => {
        this.lights.push(l);
        scene.add(l);
      },
    };
    await mod.build(this.ctx);
    scene.add(this.builder.finalize());
    await props.build();
    scene.add(props.group, vegetation.group);

    // Vue FPS : mains gantées + lampe torche.
    this.shirt = assets.own(new THREE.MeshStandardMaterial({ color: '#efece6', roughness: 0.9, name: 'chemise' }));
    this.view = new ViewModel(lib.get('leather'), lib.get('wool'), this.shirt);
    scene.add(this.view.beam, this.view.beam.target);

    const spawn = this.spawnPoint();
    this.player = new PlayerController(physics, spawn);
    this.player.onStep = (i) => {
      const p = this.player.position;
      const surf = mod.surfaceAt?.(p.x, p.z, this.zone) ?? 'stone';
      this.audio.footstep(surf, i);
    };
    this.player.onLand = (i) => {
      this.audio.footstep('stone', 1 + i);
      this.input.rumble(0.2 * i, 0.5 * i, 120);
    };

    step(0.88, 'Éclairage précalculé');
    await tick();
    gfx.setup(scene, this.player.camera, this.view.scene, this.view.camera);
    // Ombres statiques : calculées une seule fois, avant les sondes.
    scene.updateMatrixWorld(true);
    gfx.renderer.shadowMap.needsUpdate = true;
    gfx.renderer.render(scene, this.player.camera);
    step(0.92, 'Lumière indirecte des pièces');
    await tick();
    this.probes.bake(scene, lib, this.ctx.probes, quality === 'quality' ? 128 : 64, 2);
    step(0.97, 'Compilation des shaders');
    await tick();
    await gfx.renderer.compileAsync(scene, this.player.camera);
    step(1, 'Prêt');
  }

  /** Point d'entrée : celui demandé, sinon le premier disponible à cette heure. */
  private spawnPoint(): Spawn {
    const ok = this.data.entries.filter((e) => e.times.includes(this.opts.time));
    const e = ok.find((x) => x.id === this.opts.entry) ?? ok[0] ?? this.data.entries[0];
    return e.spawn;
  }

  /** Place la caméra sur un point de vue nommé (captures, débogage). */
  viewpoint(name: string): boolean {
    const v = this.module.viewpoints?.[name];
    if (!v) return false;
    this.player.teleport(v.pos, v.yaw);
    this.player.pitch = v.pitch ?? 0;
    this.player.update(0.0001, this.input);
    return true;
  }

  update(dt: number, paused: boolean): void {
    const { player, view, gfx } = this;
    player.enabled = !paused;
    if (!paused) {
      player.update(dt, this.input);
      this.physics.step(Math.min(dt, 1 / 30));
      if (this.input.pressed('lamp')) {
        view.toggleLamp();
        this.audio.click(view.lampOn ? 1.2 : 0.9);
        this.input.rumble(0.25, 0, 40);
      }
    }
    this.zone = this.builder.zoneAt(_v.copy(player.position).setY(player.position.y + 1));
    this.module.update?.(dt, this.ctx);
    this.landscape?.update(dt);

    // --- Éclairage de la vue FPS ---
    const cam = player.camera;
    cam.updateMatrixWorld();
    // Le soleil touche-t-il les mains ? (rayon vers l'astre depuis la caméra)
    const sd = this.sky.sunDir;
    const hit = this.physics.raycast(cam.position, sd, 150, player.excludeCollider);
    this.sunVis += ((hit === null ? 1 : 0) - this.sunVis) * (1 - Math.exp(-dt * 6));
    _q.copy(sd).transformDirection(cam.matrixWorldInverse);
    const env = this.probes.textures.get(this.zone) ?? this.sky.envMap ?? null;
    view.setLighting(_q, this.sky.sun.color, this.sky.sun.intensity * this.sunVis * 0.9, env, this.scene.environmentIntensity);

    // Distance au mur devant (pour replier la main).
    _v.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const wall = this.physics.raycast(cam.position, _v, 1.2, player.excludeCollider) ?? 1.2;
    view.update(dt, player.motion, cam, wall, this.scene);
    gfx.setAimBlur(0);
  }

  /** Libère toute la mémoire GPU et la physique de la mission. */
  dispose(): void {
    this.audio.stopAmbience();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const l = o as THREE.Light;
      if (l.isLight) (l as THREE.DirectionalLight).shadow?.map?.dispose();
    });
    this.view?.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.landscape?.dispose();
    this.probes?.dispose();
    this.sky?.dispose();
    this.assets.dispose();
    this.physics.dispose();
    this.gfx.dispose();
    this.gfx.renderer.renderLists.dispose();
  }
}

