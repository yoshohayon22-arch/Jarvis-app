// Contrat entre le moteur et une mission. Une mission = un dossier
// src/missions/<id>/ contenant mission.json (données) et mission.ts (construction
// de la scène + événements). Le moteur les découvre tout seul (registry.ts).

import type * as THREE from 'three';
import type { SkyPreset } from '../world/Sky';
import type { Builder } from '../world/Builder';
import type { Props } from '../world/Props';
import type { Vegetation } from '../world/Vegetation';
import type { MaterialLib } from '../world/Materials';
import type { Physics } from '../core/Physics';
import type { Assets } from '../core/Assets';
import type { ProbeDef } from '../world/Probes';
import type { LandscapeOpts } from '../world/Landscape';
import type { Surface } from '../core/Audio';
import type { TimeOfDay } from '../core/Settings';

export interface Spawn {
  pos: [number, number, number];
  yaw: number;
}

export interface MissionData {
  id: string;
  order: number;
  title: string;
  location: string;
  objective: string;
  intro?: string[];
  times: Record<TimeOfDay, { label: string; sky: SkyPreset; interiorLights: boolean; guards: number; civilians: number }>;
  entries: { id: string; label: string; description: string; times: TimeOfDay[]; spawn: Spawn }[];
  exfil: { id: string; label: string; pos: [number, number, number]; kind: string }[];
  rooms: { id: string; label: string; rect?: [number, number, number, number] }[];
  [key: string]: unknown;
}

export interface MissionContext {
  data: MissionData;
  time: TimeOfDay;
  quality: 'quality' | 'performance';
  scene: THREE.Scene;
  assets: Assets;
  physics: Physics;
  lib: MaterialLib;
  builder: Builder;
  props: Props;
  vegetation: Vegetation;
  /** Sondes de lumière à calculer (une par pièce). */
  probes: ProbeDef[];
  /** Ajoute une lumière (comptée dans le budget d'éclairage). */
  addLight(l: THREE.Light): void;
}

export interface MissionModule {
  /** Matériaux de la bibliothèque à précharger. */
  materials: string[];
  /** Paysage autour du lieu (facultatif). */
  landscape?: Omit<LandscapeOpts, 'night'>;
  /** Construit la scène (décor, accessoires, lumières, sondes). */
  build(ctx: MissionContext): Promise<void>;
  /** Type de sol sous les pieds (pour les bruits de pas). */
  surfaceAt?(x: number, z: number, zone: string): Surface;
  /** Événements spéciaux, appelés à chaque frame. */
  update?(dt: number, ctx: MissionContext): void;
  /** Points de vue nommés (captures d'écran, débogage). */
  viewpoints?: Record<string, Spawn & { pitch?: number }>;
}
