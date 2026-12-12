import { CONFIG, type ItemId } from './config';

export interface FireState { id: number; x: number; y: number; z: number; fuel: number; lit: boolean; strokes: number; rainTimer: number }

export interface WeatherState {
  rain: number; fog: number; heat: number; cloud: number; wind: number;
  raining: boolean; rainUntil: number; nextRainCheck: number;
}

export type QualitySetting = 'auto' | 0 | 1 | 2 | 3;

/** État central, entièrement sérialisable : c'est exactement ce qui est sauvegardé. */
export interface GameState {
  version: number;
  time: number; // en jours ; 0 = jour 1 à minuit
  player: { x: number; y: number; z: number; yaw: number; pitch: number };
  gauges: { faim: number; soif: number; sante: number; energie: number };
  inventory: Partial<Record<ItemId, number>>;
  /** identifiant d'objet ramassé → moment (en jours) où il réapparaît */
  collected: Record<string, number>;
  fires: FireState[];
  nextFireId: number;
  weather: WeatherState;
  flags: Record<string, boolean>;
  stats: { morts: number; distance: number; feux: number };
  journal: { time: number; text: string }[];
  quality: QualitySetting;
  introDone: boolean;
}

export function newGameState(spawn: { x: number; y: number; z: number }): GameState {
  const time = CONFIG.time.startHour / 24;
  return {
    version: CONFIG.save.version,
    time,
    player: { x: spawn.x, y: spawn.y, z: spawn.z, yaw: Math.PI, pitch: 0 },
    gauges: { faim: 62, soif: 48, sante: 78, energie: 70 },
    inventory: {},
    collected: {},
    fires: [],
    nextFireId: 1,
    weather: { rain: 0, fog: 0, heat: 0, cloud: 0.25, wind: 0.4, raining: false, rainUntil: 0, nextRainCheck: time + 0.3 },
    flags: {},
    stats: { morts: 0, distance: 0, feux: 0 },
    journal: [],
    quality: 'auto',
    introDone: false,
  };
}

export const inventoryCount = (s: GameState) => Object.values(s.inventory).reduce((a, b) => a + (b ?? 0), 0);
