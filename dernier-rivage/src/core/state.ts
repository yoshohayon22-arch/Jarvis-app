import { CONFIG, itemDef, type ItemId, type RecipeId, type StructureType, type ToolId } from './config';

export interface CookSlot { item: ItemId; t: number }
export interface FireState { id: number; x: number; y: number; z: number; fuel: number; lit: boolean; strokes: number; rainTimer: number; cook: CookSlot[] }
export interface StructureState { id: number; type: StructureType; x: number; y: number; z: number; rot: number; eau: number }
export type Stock = Partial<Record<ItemId, number>>;
/** Pour chaque denrée périssable : le moment (en jours) où chaque exemplaire a été obtenu, du plus ancien au plus récent. */
export type Freshness = Partial<Record<ItemId, number[]>>;

export type BoltOrder = 'suis' | 'reste' | 'recolte';
export type BoltMood = 'content' | 'curieux' | 'inquiet' | 'triste' | 'alerte';
/** Bolt, de l'épave à l'atelier puis en compagnon. */
export interface BoltState {
  /** pièces remontées de l'épave */
  found: ItemId[];
  /** l'atelier, là où le châssis a été posé */
  site: { x: number; y: number; z: number; rot: number } | null;
  placed: ItemId[];
  strokes: number;
  active: boolean;
  x: number; y: number; z: number; yaw: number;
  order: BoltOrder;
  lamp: 'auto' | 'on' | 'off';
  energy: number;
  /** ce qu'il transporte dans sa soute */
  hold: Stock;
  /** centre de la zone de récolte */
  home: { x: number; z: number };
  messages: { time: number; text: string }[];
  /** sujet → moment (en jours) où il en a parlé pour la dernière fois */
  told: Record<string, number>;
  /** carte dressée par ses capteurs : un bit par case explorée */
  map: number[];
}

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
  inventory: Stock;
  fresh: Freshness;
  /** outils portés : nombre d'usages restants */
  tools: Partial<Record<ToolId, number>>;
  equipped: ToolId | null;
  structures: StructureState[];
  nextStructureId: number;
  /** ce qui est rangé à l'abri : on ne le perd pas en mourant */
  reserve: Stock;
  reserveFresh: Freshness;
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
  bolt: BoltState;
  /** recettes connues : celles du départ, puis les plans transmis par Bolt */
  plans: RecipeId[];
}

export const newBoltState = (): BoltState => ({
  found: [], site: null, placed: [], strokes: 0, active: false, x: 0, y: 0, z: 0, yaw: 0,
  order: 'suis', lamp: 'auto', energy: CONFIG.bolt.startEnergy, hold: {}, home: { x: 0, z: 0 }, messages: [], told: {}, map: [],
});

export function newGameState(spawn: { x: number; y: number; z: number }): GameState {
  const time = CONFIG.time.startHour / 24;
  return {
    version: CONFIG.save.version,
    time,
    player: { x: spawn.x, y: spawn.y, z: spawn.z, yaw: Math.PI, pitch: 0 },
    gauges: { faim: 62, soif: 48, sante: 78, energie: 70 },
    inventory: {}, fresh: {}, tools: {}, equipped: null, structures: [], nextStructureId: 1, reserve: {}, reserveFresh: {},
    collected: {},
    fires: [],
    nextFireId: 1,
    weather: { rain: 0, fog: 0, heat: 0, cloud: 0.25, wind: 0.4, raining: false, rainUntil: 0, nextRainCheck: time + 0.3 },
    flags: {},
    stats: { morts: 0, distance: 0, feux: 0 },
    journal: [],
    quality: 'auto',
    introDone: false,
    bolt: newBoltState(),
    plans: [...CONFIG.plans.base] as RecipeId[],
  };
}

export const stockWeight = (stock: Stock) => (Object.entries(stock) as [ItemId, number][]).reduce((a, [id, n]) => a + itemDef(id).poids * n, 0);

/** Poids total porté, outils compris. */
export function carriedWeight(s: GameState): number {
  let w = stockWeight(s.inventory);
  for (const t of Object.keys(s.tools) as ToolId[]) w += CONFIG.tools[t].poids;
  return w;
}

/** Complète une sauvegarde d'une version antérieure avec les champs apparus depuis. */
export function upgradeState(s: GameState): GameState {
  const d = newGameState({ x: 0, y: 0, z: 0 });
  for (const k of ['fresh', 'tools', 'equipped', 'structures', 'nextStructureId', 'reserve', 'reserveFresh'] as const) {
    if (s[k] === undefined) (s as unknown as Record<string, unknown>)[k] = d[k];
  }
  for (const f of s.fires) f.cook ??= [];
  s.bolt ??= newBoltState();
  // avant Bolt, toutes les recettes étaient connues : on ne retire rien à une partie en cours
  s.plans ??= Object.keys(CONFIG.recipes) as RecipeId[];
  s.version = CONFIG.save.version;
  return s;
}
