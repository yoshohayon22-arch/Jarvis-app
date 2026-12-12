import type { QualitySetting } from './state';

export interface QualityLevel { nom: string; pixels: number; ombres: number; arbres: number; sousBois: number; densite: number; bloom: boolean }

export const LEVELS: QualityLevel[] = [
  { nom: 'Basse', pixels: 0.5, ombres: 0, arbres: 420, sousBois: 40, densite: 0.3, bloom: false },
  { nom: 'Moyenne', pixels: 0.7, ombres: 1024, arbres: 650, sousBois: 90, densite: 0.55, bloom: false },
  { nom: 'Haute', pixels: 0.85, ombres: 2048, arbres: 900, sousBois: 150, densite: 0.8, bloom: true },
  { nom: 'Ultra', pixels: 1, ombres: 2048, arbres: 1150, sousBois: 230, densite: 1, bloom: true },
];

/**
 * Qualité automatique : on mesure les images par seconde et on ajuste.
 * On baisse vite quand ça rame, on remonte prudemment, et on se souvient des essais ratés
 * pour ne pas osciller sans fin entre deux niveaux.
 */
export class AutoQuality {
  level = 2;
  private frames = 0; private elapsed = 0; private good = 0; private cooldown = 3;
  private retryAfter = [0, 0, 0, 0]; private clock = 0; private penalty = [45, 45, 45, 45];
  fps = 60;

  constructor(private apply: (level: QualityLevel) => void, private setting: QualitySetting) { this.set(setting); }

  set(setting: QualitySetting): void {
    this.setting = setting;
    if (setting !== 'auto') this.level = setting;
    this.apply(LEVELS[this.level]);
  }

  label(): string { return this.setting === 'auto' ? `Auto (${LEVELS[this.level].nom})` : LEVELS[this.level].nom; }

  /** dt réel ; à n'appeler que lorsque le jeu tourne vraiment (pas en pause, pas en arrière-plan). */
  sample(dt: number): void {
    if (dt > 0.5) return; // onglet resté en arrière-plan : mesure sans valeur
    this.frames++; this.elapsed += dt; this.clock += dt;
    if (this.elapsed < 2.5) return;
    this.fps = this.frames / this.elapsed;
    this.frames = 0; this.elapsed = 0;
    if (this.setting !== 'auto') return;
    if (this.cooldown > 0) { this.cooldown -= 2.5; return; }
    if (this.fps < 48 && this.level > 0) {
      this.retryAfter[this.level] = this.clock + this.penalty[this.level];
      this.penalty[this.level] *= 2;
      this.level--; this.good = 0; this.cooldown = 4;
      this.apply(LEVELS[this.level]);
    } else if (this.fps > 57.5 && this.level < LEVELS.length - 1) {
      if (++this.good >= 4 && this.clock > this.retryAfter[this.level + 1]) { this.level++; this.good = 0; this.cooldown = 4; this.apply(LEVELS[this.level]); }
    } else this.good = 0;
  }
}
