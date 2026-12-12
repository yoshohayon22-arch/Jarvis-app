import type { EventBus } from '../core/events';
import { clamp, hash01, lerp } from '../core/rng';
import type { GameState } from '../core/state';
import { hourOf } from '../core/time';

/**
 * Météo tropicale : averses, brouillard du matin dans la jungle, canicule.
 * Tirages indexés sur le temps de jeu, donc reproductibles après un chargement.
 */
export class Weather {
  private last = '';

  constructor(private state: GameState, private bus: EventBus) {}
  setState(state: GameState): void { this.state = state; this.last = ''; }

  /** dtGame : secondes de jeu écoulées (accélérées pendant le sommeil). */
  step(dtGame: number, jungleFactor: number, daySeconds: number): void {
    const s = this.state, w = s.weather;
    const hour = hourOf(s.time), day = Math.floor(s.time);

    const heatDay = day >= 1 && hash01(day, 7) < 0.38;
    if (s.time >= w.nextRainCheck) {
      w.nextRainCheck = s.time + 0.045;
      const idx = Math.floor(s.time / 0.045);
      const heatNow = heatDay && hour > 10.5 && hour < 16.5;
      if (!w.raining && !heatNow && hash01(idx, 11) < 0.15) {
        w.raining = true;
        w.rainUntil = s.time + lerp(0.07, 0.19, hash01(idx, 23));
      }
    }
    if (w.raining && s.time >= w.rainUntil) w.raining = false;

    const heatTarget = heatDay && !w.raining && hour > 11 && hour < 16 ? 1 : 0;
    const fogStrength = lerp(0.45, 1, hash01(day, 3));
    const fogWindow = clamp((hour - 4.3) / 1.2, 0, 1) * clamp((9 - hour) / 1.5, 0, 1);
    const fogTarget = fogWindow * fogStrength * (0.3 + 0.7 * jungleFactor) * (w.raining ? 0.5 : 1);
    const cloudBase = 0.18 + 0.3 * hash01(Math.floor(s.time * 6), 5);
    const cloudTarget = w.raining ? 0.92 : heatTarget ? 0.04 : cloudBase;
    const windTarget = 0.3 + 0.25 * hash01(Math.floor(s.time * 12), 9) + (w.raining ? 0.45 : 0);

    const k = (rate: number) => 1 - Math.exp(-dtGame / (daySeconds * rate));
    w.rain = lerp(w.rain, w.raining ? 1 : 0, k(0.012));
    w.cloud = lerp(w.cloud, cloudTarget, k(0.01));
    w.fog = lerp(w.fog, fogTarget, k(0.012));
    w.heat = lerp(w.heat, heatTarget, k(0.02));
    w.wind = lerp(w.wind, windTarget, k(0.01));

    const kind = this.kind();
    if (kind !== this.last) {
      if (this.last !== '') this.bus.emit('weatherChanged', { kind });
      this.last = kind;
    }
  }

  kind(): 'pluie' | 'brouillard' | 'canicule' | 'clair' {
    const w = this.state.weather;
    if (w.raining) return 'pluie';
    if (w.heat > 0.5) return 'canicule';
    if (w.fog > 0.35) return 'brouillard';
    return 'clair';
  }

  label(): string {
    return { pluie: 'Pluie tropicale', brouillard: 'Brouillard', canicule: 'Canicule', clair: this.state.weather.cloud > 0.4 ? 'Nuageux' : 'Ciel dégagé' }[this.kind()];
  }
}
