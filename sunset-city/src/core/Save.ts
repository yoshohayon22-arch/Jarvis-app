/**
 * Sauvegarde de la partie (jalon 7) dans le navigateur (localStorage).
 *
 * Une seule entrée JSON, versionnée. Si le stockage est indisponible (navigation privée,
 * quota plein), le jeu continue sans sauvegarder : `available` passe à faux et l'interface
 * peut le signaler. Les réglages du joueur restent à part (`Settings`).
 */

const KEY = 'sunset-city.save';
/** Ancienne sauvegarde du jalon 5 (bijouterie seulement), reprise une fois. */
const LEGACY_KEY = 'sunset-city.bijouterie';
const VERSION = 1;

export interface HeistRecord {
  /** Nombre de réussites. */
  count: number;
  /** Plus gros butin (avant partage). */
  best: number;
  /** Manières déjà réussies (discret, déguisé, en force). */
  approaches: string[];
}

export interface Clipping {
  heist: string;
  approach: string;
  loot: number;
  /** Numéro du jour de jeu. */
  day: number;
}

export interface SaveData {
  version: number;
  money: number;
  reputation: number;
  /** Soupçon de Harlow, 0 à 100. */
  suspicion: number;
  heists: Record<string, HeistRecord>;
  /** Unes du journal, de la plus ancienne à la plus récente. */
  clippings: Clipping[];
  /** Matériel acheté pour le prochain coup. */
  gear: string[];
  /** Améliorations de la planque. */
  upgrades: string[];
  /** Plan choisi au tableau (ou null). */
  plan: { heist: string; approach: string } | null;
  /** Coup ciblé au tableau (jalon 8) : Tony gare sa camionnette devant. */
  target: string;
  /** Jours de jeu écoulés (pour dater les unes). */
  day: number;
  /** Heure du jeu à la dernière sauvegarde. */
  hours: number;
  /** Première visite de la planque déjà faite. */
  visited: boolean;
  /** Teinte de la voiture de Johnny, repeinte au garage du QG (jalon 16 ; 0 = d'origine). */
  carPaint?: number;
}

export function freshSave(startMoney: number): SaveData {
  return {
    version: VERSION, money: startMoney, reputation: 0, suspicion: 0, heists: {}, clippings: [], gear: [], upgrades: [],
    plan: null, target: 'bijouterie', day: 1, hours: 18.5, visited: false,
  };
}

export class SaveStore {
  /** Faux si le navigateur refuse le stockage : on joue sans sauvegarde. */
  available = true;

  /** Charge la partie (ou en crée une neuve, en reprenant l'ancienne bijouterie si elle existe). */
  load(startMoney: number): { data: SaveData; isNew: boolean } {
    const data = freshSave(startMoney);
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SaveData>;
        if (parsed && typeof parsed === 'object') {
          // On ne garde que les champs connus, avec le bon type.
          Object.assign(data, sanitize(parsed, data));
          return { data, isNew: false };
        }
      }
      // Reprise de la sauvegarde du jalon 5 : le coup était réussi, on en garde la trace.
      const legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy) {
        const old = JSON.parse(legacy) as { done?: boolean; loot?: number; approach?: string };
        if (old.done) {
          const loot = Number(old.loot) || 42000;
          data.heists.bijouterie = { count: 1, best: loot, approaches: old.approach ? [old.approach] : [] };
          data.money += Math.round(loot * 0.75);
          data.reputation = 90;
          data.clippings.push({ heist: 'bijouterie', approach: old.approach ?? 'discret', loot, day: 1 });
        }
      }
    } catch (err) {
      console.warn('Sauvegarde illisible, nouvelle partie :', err);
    }
    return { data, isNew: true };
  }

  write(data: SaveData): boolean {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      this.available = true;
      return true;
    } catch {
      this.available = false;
      return false;
    }
  }

  /** Efface la partie (menu pause › Nouvelle partie). */
  clear(): void {
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(LEGACY_KEY);
    } catch {
      // Rien à faire : le stockage est indisponible.
    }
  }
}

/** Recopie les champs valides d'une sauvegarde lue (protège contre un fichier abîmé). */
function sanitize(p: Partial<SaveData>, base: SaveData): Partial<SaveData> {
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
  const heists: Record<string, HeistRecord> = {};
  if (p.heists && typeof p.heists === 'object') {
    for (const [id, r] of Object.entries(p.heists)) {
      if (!r || typeof r !== 'object') continue;
      heists[id] = { count: num(r.count, 0), best: num(r.best, 0), approaches: strs(r.approaches) };
    }
  }
  const clippings = Array.isArray(p.clippings)
    ? p.clippings.filter((c) => c && typeof c.heist === 'string').map((c) => ({
      heist: c.heist, approach: String(c.approach), loot: num(c.loot, 0), day: num(c.day, 1),
    }))
    : [];
  const plan = p.plan && typeof p.plan.heist === 'string' ? { heist: p.plan.heist, approach: String(p.plan.approach) } : null;
  return {
    money: Math.max(0, num(p.money, base.money)),
    reputation: Math.max(0, num(p.reputation, 0)),
    suspicion: Math.min(100, Math.max(0, num(p.suspicion, 0))),
    heists,
    clippings: clippings.slice(-12),
    gear: strs(p.gear),
    upgrades: strs(p.upgrades),
    plan,
    target: typeof p.target === 'string' ? p.target : base.target,
    day: Math.max(1, num(p.day, 1)),
    hours: num(p.hours, base.hours) % 24,
    visited: p.visited === true,
    carPaint: Math.max(0, Math.floor(num(p.carPaint, 0))),
  };
}
