/**
 * Réglages du joueur, sauvegardés dans le navigateur (localStorage).
 * Si le stockage est indisponible (navigation privée stricte, iframe…), le jeu
 * fonctionne quand même avec les valeurs par défaut : on ne fait qu'avertir dans la console.
 */
export type ViewMode = 'third' | 'first';

export interface SettingsData {
  /** Zone morte des sticks, de 0 à 0,4 (part de la course ignorée près du centre). */
  deadzone: number;
  /** Multiplicateur de sensibilité de la caméra (souris et stick droit). */
  cameraSensitivity: number;
  /** Inverser l'axe vertical de la caméra. */
  invertY: boolean;
  /** Vibrations de la manette (si le navigateur les prend en charge). */
  vibration: boolean;
  /** Vue à la troisième ou à la première personne. */
  viewMode: ViewMode;
  /** Afficher le panneau d'aide des commandes (masqué par défaut ; H ou menu pause). */
  showHelp: boolean;
  /** Version des réglages par défaut déjà appliquée (voir `migrate`). */
  defaultsVersion?: number;
  /** Volume de la musique, de 0 à 1. */
  musicVolume: number;
  /** Volume des bruitages et de l'ambiance, de 0 à 1. */
  sfxVolume: number;
  /** Vitesse du temps : 0 arrêtée, 1 lente, 2 normale, 3 rapide (voir TimeOfDay). */
  timeSpeed: number;
  /** Afficher la mini-carte. */
  showMinimap: boolean;
  /** Style des personnages choisi par le joueur (null = pas encore choisi : écran de choix). */
  characterStyle: string | null;
}

const KEY = 'sunset-city.settings.v1';

const DEFAULTS: SettingsData = {
  deadzone: 0.15,
  cameraSensitivity: 1,
  invertY: false,
  vibration: true,
  viewMode: 'third',
  showHelp: false,
  musicVolume: 0.7,
  sfxVolume: 0.8,
  timeSpeed: 2,
  showMinimap: true,
  characterStyle: null,
};

export class Settings {
  readonly data: SettingsData;

  constructor() {
    this.data = { ...DEFAULTS };
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) Object.assign(this.data, JSON.parse(raw));
    } catch (err) {
      console.warn('Réglages : lecture impossible, valeurs par défaut utilisées.', err);
    }
    this.migrate();
  }

  /**
   * Nouveaux réglages par défaut appliqués une fois aux parties existantes.
   * v2 : le panneau des commandes ne s'affiche plus d'office (il encombrait l'écran).
   */
  private migrate(): void {
    if ((this.data.defaultsVersion ?? 1) < 2) {
      this.data.showHelp = false;
      this.data.defaultsVersion = 2;
      this.save();
    }
  }

  save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch (err) {
      console.warn('Réglages : sauvegarde impossible.', err);
    }
  }
}
