// Réglages du joueur, sauvegardés dans localStorage (avec gestion d'erreur :
// navigation privée, quota plein… le jeu continue avec les valeurs par défaut).

export type QualityMode = 'quality' | 'performance';
export type TimeOfDay = 'day' | 'night';

export interface Settings {
  quality: QualityMode;
  sensitivityX: number; // 1..10
  sensitivityY: number; // 1..10
  deadzone: number;     // 0.02..0.3
  invertY: boolean;
  aimAssist: boolean;
  vibration: boolean;
  subtitles: boolean;
  fov: number;          // champ de vision vertical en degrés
  showDebug: boolean;
  masterVolume: number; // 0..1
}

const KEY = 'sch.settings.v1';

export const DEFAULT_SETTINGS: Settings = {
  quality: 'quality',
  sensitivityX: 5,
  sensitivityY: 4,
  deadzone: 0.1,
  invertY: false,
  aimAssist: false,
  vibration: true,
  subtitles: true,
  fov: 68,
  showDebug: false,
  masterVolume: 0.8,
};

type Listener = (s: Settings) => void;

class SettingsStore {
  private data: Settings;
  private listeners = new Set<Listener>();

  constructor() {
    this.data = { ...DEFAULT_SETTINGS };
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.data = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch (e) {
      console.warn('Réglages illisibles, valeurs par défaut utilisées', e);
    }
    // Paramètre d'URL pratique pour les tests (?quality=performance).
    const q = new URLSearchParams(location.search).get('quality');
    if (q === 'performance' || q === 'quality') this.data.quality = q;
  }

  get value(): Readonly<Settings> {
    return this.data;
  }

  set<K extends keyof Settings>(key: K, v: Settings[K]): void {
    this.data[key] = v;
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('Impossible de sauvegarder les réglages', e);
    }
    this.listeners.forEach((l) => l(this.data));
  }

  onChange(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}

export const settings = new SettingsStore();
