import type * as THREE from 'three';
import type { Physics } from '../core/Physics';
import type { StealthZoneDef } from '../data/stealth';
import type { Approach } from '../ui/Newspaper';
import type { Door } from '../heists/InteriorKit';
import type { Stealth } from '../stealth/Stealth';
import type { AudioSystem } from '../core/Audio';

/**
 * Le format d'une mission (jalon 8). Une mission = UN fichier dans `src/missions/` qui exporte
 * un `MissionDef`, puis une ligne dans `src/missions/index.ts`. Le moteur (`src/heists/Heist.ts`)
 * lit ces données : il ne connaît aucune mission en particulier.
 *
 * Mode d'emploi complet : `src/missions/README.md`.
 *
 * Repère : X = est, Z = sud, Y = haut, en mètres. Angles (`facing`) : 0 = regarde vers +Z (sud),
 * π/2 = vers +X (est), π = nord, -π/2 = ouest.
 */

export interface Spot {
  x: number;
  z: number;
  /** Direction du regard (voir l'en-tête). */
  facing?: number;
}

/** Ce qui donne à manger à Johnny : la cible principale et les bonus. */
export type LootKind =
  /** Coffre-fort : mini-jeu de la molette, puis on prend ce qu'il y a dedans. */
  | 'safe'
  /** Vitrine basse (comptoir vitré) : on découpe le verre en maintenant E. */
  | 'showcase'
  /** Objet seul sous une cloche de verre, sur une colonne : on découpe le verre. */
  | 'pedestal'
  /** À ramasser (bac, tiroir, étagère) : on maintient E, pas de verre à casser. */
  | 'grab'
  /** Tableau accroché au mur (jalon 12) : on découpe la toile en maintenant E ; le cadre reste. */
  | 'painting';

/** Ce qu'on voit dans la vitrine, sur le socle ou dans le coffre (intérieur standard). */
export type ItemKind = 'jewels' | 'diamond' | 'sax' | 'records' | 'cash' | 'gold' | 'trophy'
  /** Jalon 12 : un œuf d'or émaillé (socle), et deux toiles pour les tableaux. */
  | 'egg' | 'portrait' | 'seascape';

export interface LootDef {
  id: string;
  kind: LootKind;
  /** Nom affiché, en minuscules (« la vitrine des bagues », « le Saxophone d'or »). */
  label: string;
  x: number;
  z: number;
  /** Valeur en dollars, avant le partage avec Tony. */
  value: number;
  /** La cible du coup : on la rapporte à la planque pour réussir (exactement une par mission). */
  target?: boolean;
  /** Secondes à maintenir E (défaut : 1,5 pour une vitrine, 2,2 pour un socle, 1,0 à ramasser). */
  hold?: number;
  /** Distance à laquelle on peut agir (défaut selon le type). */
  reach?: number;
  /** Coffre : côté de la porte (le coffre est adossé au mur derrière). Défaut : 0 (porte au sud).
   *  Tableau : le côté vers lequel il regarde (il est accroché au mur derrière). */
  facing?: number;
  /** Tableau : largeur et hauteur de la toile, en mètres (défaut 1,2 × 1,5). */
  size?: [number, number];
  /** Intérieur standard : ce qu'on voit dedans. */
  item?: ItemKind;
  /** Nom sur la photo de repérage et le plan du tableau (sans lui, on ne peut pas le photographier). */
  mark?: string;
}

/** Une porte ou un passage dans un mur. `x` (ou `z` pour un mur est / ouest) = milieu de la porte. */
export interface Opening {
  at: number;
  width: number;
  height: number;
}

/** Cloison intérieure, parallèle à la façade, avec un passage. */
export interface Partition {
  /** Position de la cloison (z si la façade est au nord ou au sud). */
  at: number;
  /** Passage du personnel dans la cloison. */
  door: Opening;
  /** Panneau au-dessus du passage (facultatif). */
  sign?: string;
}

export type FloorStyle = 'damier' | 'parquet' | 'beton' | 'moquette';

/** Éléments de décor du catalogue de l'intérieur standard (voir `heists/StandardInterior.ts`). */
export type PropKind =
  | 'counter' | 'register' | 'shelf' | 'recordBin' | 'crate' | 'desk' | 'plant' | 'poster'
  | 'speaker' | 'rug' | 'sofa' | 'lamp'
  // Jalon 12 : le mobilier de la villa.
  | 'piano' | 'bookcase' | 'armchair' | 'table' | 'lowTable' | 'statue' | 'fireplace' | 'stove'
  | 'fridge' | 'cabinet' | 'stairs' | 'chandelier' | 'frame' | 'window' | 'console';

export interface PropDef {
  kind: PropKind;
  x: number;
  z: number;
  /** Rotation (radians) : 0 = face vers le sud. */
  rot?: number;
  /** Longueur (comptoir, étagère, bac, tapis…). */
  length?: number;
  /** Couleur principale (sinon celle du catalogue). */
  color?: string;
  /** Affiche : le texte imprimé dessus. */
  text?: string;
}

/** Plan du rez-de-chaussée (les murs, les portes, les sols). L'emprise vient du bâtiment. */
export interface ShellDef {
  /** Épaisseur des murs extérieurs. */
  wall: number;
  /** Sol (niveau du trottoir) et plafond du rez-de-chaussée. */
  floor: number;
  ceiling: number;
  /** Porte de service, dans le mur arrière (celui opposé à la façade). */
  serviceDoor: Opening;
  /** Cloison entre la boutique (côté façade) et l'arrière-boutique. */
  partition?: Partition;
  /** Sols : boutique et arrière-boutique. */
  floors?: { shop: FloorStyle; back: FloorStyle };
  /** Couleurs des murs : boutique et arrière-boutique. */
  colors?: { shop: string; back: string; trim: string };
  /** Plafonniers (positions x, z). */
  lamps?: [number, number][];
}

/** Les répliques radio. Toutes ont une valeur par défaut, sauf `intro` (voir `heists/lines.ts`). */
export interface MissionLines {
  intro: string[];
  replay: string[];
  disguise: string[];
  disguiseNight: string[];
  recognized: string[];
  nearShop: string[];
  nightClosed: string[];
  alarmBox: string[];
  alarmCut: string[];
  wrongWire: string[];
  doorOpen: string[];
  doorRefused: string[];
  doorFar: string[];
  safe: string[];
  /** Quand Johnny prend la cible. */
  safeOpen: string[];
  showcase: string[];
  camerasCut: string[];
  camerasBack: string[];
  diversionDay: string[];
  diversionNight: string[];
  scan: string[];
  busy: string[];
  police: string[];
  hideoutHot: string[];
  busted: string[];
  caught: string[];
  /** Jalon 19 : la cible est partie (le bateau a appareillé) avant qu'on l'ait prise. */
  missed: string[];
  /** Jalon 19 : on parle à Tony quand la cible n'est pas là (hors de `window`). */
  gone: string[];
  home: string[];
  harlow: string[];
  /** Après le coup, Tony signale que Harlow traîne sur les lieux. */
  harlowHint: string[];
  /** Objectifs affichés en haut à droite (voir `Heist.updateObjective`). */
  objDisguised: string;
  objUndisguised: string;
  objArmed: string;
  objCut: string;
  /** Jalon 19 : le compte à rebours d'une mission à `window` (`{t}` = le temps qui reste). */
  objClock: string;
}

/** Une du journal pour une manière de faire. `{n}` = nombre de fois (pour `repeat`). */
export interface Headline {
  title: string;
  sub: string;
  body: string;
}

/**
 * Une action qu'un intérieur sur mesure propose en plus de celles du moteur (jalon 12 : la
 * grille des jardiniers de la villa). `hold` = secondes à maintenir E (0 = un simple appui).
 */
export interface ExtraInteraction {
  id: string;
  label: string;
  hold: number;
  run: () => void;
}

/**
 * L'emprise d'une mission quand elle n'est pas une boutique de `downtown.ts` (jalon 12 : la
 * villa). `facing` dit seulement de quel côté est l'arrière : la porte de service et le boîtier
 * d'alarme sont sur le mur opposé (au sud si `facing` = 'N').
 */
export interface Footprint {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  facing: 'N' | 'S';
}

/** Pourquoi un coup est raté : arrêté, pris par un garde, ou la cible est partie (jalon 19). */
export type FailReason = 'busted' | 'caught' | 'missed';

/**
 * Ce que le moteur prête à un intérieur sur mesure (jalon 13) : un intérieur qui gère lui-même
 * son butin (le fourgon blindé) passe par ici pour que les comptes, la fanfare, l'alarme et la
 * police restent ceux du moteur.
 */
export interface HeistActions {
  /** La mission de cet intérieur est en cours. */
  active(): boolean;
  /** Heure du jeu (0 → 24). */
  hours(): number;
  /** Johnny prend le butin `id` (de `loot`) : compte, fanfare pour la cible, répliques. */
  take(id: string): void;
  /** Délit en `x, z` : vrai si un témoin l'a vu (flagrant délit : alarme). */
  crime(x: number, z: number): boolean;
  /** Alarme de la zone de la mission, sans témoin (la police arrive). */
  alarm(x: number, z: number): void;
  /** Une réplique radio (Tony par défaut). */
  radio(lines: string[], speaker?: string): void;
  toast(html: string, ms?: number): void;
  /** Johnny : position (pieds ou voiture) et s'il conduit. */
  johnny(): { pos: THREE.Vector3; driving: boolean };
  /** Positions des voitures de la ville (pour qu'un véhicule de mission s'arrête derrière). */
  cars(): THREE.Vector3[];
  /** Un obstacle que le trafic doit respecter (le trafic s'arrête derrière). */
  blockTraffic(b: TrafficBlocker): void;
  /** Jalon 19 : la cible s'en va (le bateau appareille) : la mission est ratée. */
  miss(): void;
}

/** Un obstacle mobile pour le trafic : position, cap et demi-dimensions. */
export interface TrafficBlocker {
  pos: THREE.Vector3;
  /** Cap, comme celui du trafic : 0 = vers +X, π/2 = vers -Z (nord). */
  yaw: number;
  halfLength: number;
  halfWidth: number;
  /** Faux : le trafic l'ignore (fourgon caché au garage). */
  enabled: boolean;
}

/** Ce que reçoit un intérieur sur mesure (hook `buildInterior`). */
export interface InteriorContext {
  scene: THREE.Scene;
  physics: Physics;
  mission: MissionDef;
  /** Jalon 13 : la discrétion (pour les gardes de la zone), le son et les actions du moteur. */
  stealth: Stealth;
  audio: AudioSystem;
  heist: HeistActions;
}

/** Repère sur la mini-carte. */
export interface Waypoint {
  x: number;
  z: number;
  icon: string;
  label: string;
}

/**
 * Ce que le moteur demande à un intérieur. L'intérieur standard le fait tout seul depuis les
 * données ; un intérieur sur mesure (la bijouterie) l'implémente à la main.
 */
export interface MissionInterior {
  /** Porte de service (absente pour une mission sans bâtiment : le fourgon). */
  readonly serviceDoor?: Door;
  /** Boutique ouverte (lumières fortes, porte d'entrée ouverte) ou fermée (veilleuses). */
  setOpen(open: boolean): void;
  /** Butin déjà pris ? */
  isTaken(id: string): boolean;
  take(id: string): void;
  /** Coffre ouvert ? */
  isUnlocked(id: string): boolean;
  unlock(id: string): void;
  /** Voyant du boîtier d'alarme. */
  setAlarmCut(cut: boolean): void;
  /** Tout remettre en place (nouvelle tentative). */
  reset(): void;
  update(dt: number): void;
  /** Action propre à cet intérieur, là où se tient Johnny (pendant la mission seulement). */
  interaction?(p: THREE.Vector3): ExtraInteraction | null;

  // ---- Jalon 13 : pour une mission sans bâtiment (le fourgon). Tout est facultatif. ----
  /** Pas de physique fixe (1/60 s) : déplacer un véhicule de mission. */
  fixedUpdate?(dt: number): void;
  /** Objectif affiché tant que la cible n'est pas prise (null : celui du moteur). */
  objective?(): string | null;
  /** Repère de la mini-carte tant que la cible n'est pas prise (null : celui du moteur). */
  waypoint?(): Waypoint | null;
  /** La zone de discrétion est-elle privée à cet endroit ? (sinon : toujours) */
  isPrivate?(p: THREE.Vector3): boolean;
  /** La voiture de Johnny a percuté quelque chose (force du choc, position). */
  onCarImpact?(strength: number, x: number, z: number): void;
  /** Centre actuel de la cible (pour les conseils de Tony) : un fourgon bouge. */
  center?(): THREE.Vector3;
}

export interface MissionDef {
  /** Identifiant unique (sauvegarde, zone de discrétion). */
  id: string;
  /** Pour le tableau des plans et le bilan. */
  title: string;
  district: string;
  /** Le lieu, tel que Tony le nomme (« Diamond Row »). */
  place: string;
  /** Le butin annoncé sur la fiche (« Le Cœur de Sunset »). */
  prize: string;
  /** Réputation nécessaire pour que Tony propose ce coup. */
  rep: number;
  /** Icône de la cible sur la mini-carte. */
  icon: string;
  /** Les manières possibles (sans heures d'ouverture, pas de « jour, déguisé »). */
  approaches?: Approach[];

  /** Le bâtiment de `data/downtown.ts` (il doit avoir `interior`) : il donne l'emprise et la façade. */
  building?: string;
  /** … ou une emprise libre, hors du centre-ville (jalon 12 ; demande un `buildInterior`). */
  footprint?: Footprint;
  /**
   * Le plan punaisé au tableau (facultatif) : noms des côtés, pièces et cloisons à dessiner.
   * Par défaut : « RUE », « RUELLE », « boutique » et « réserve ».
   */
  plan?: {
    front?: string; back?: string; rooms?: { label: string; x: number; z: number }[]; walls?: [number, number, number, number][];
    /** Jalon 13 : un itinéraire (boucle de points x, z) et ses arrêts, dessinés à la place du bâtiment. */
    route?: [number, number][];
    stops?: { label: string; x: number; z: number }[];
    /** Jalon 13 : renommer une manière sur la fiche (« À l'arrêt, en douce » pour le fourgon). */
    approaches?: Partial<Record<Approach, { name?: string; desc?: string }>>;
  };
  /** Le rez-de-chaussée (absent pour une mission sans bâtiment : le fourgon, jalon 13). */
  shell?: ShellDef;
  /**
   * Jalon 19 : la cible n'est là qu'entre `from` et `to` (heures du jeu, peut passer minuit :
   * 19 → 5). Tony ne lance le coup que s'il reste au moins une heure ; si `to` sonne avant que
   * Johnny ait la cible, la mission est ratée (« missed »).
   */
  window?: { from: number; to: number };
  /** Heures d'ouverture. Sans elles, c'est toujours fermé (on ne vient que de nuit, en douce). */
  hours?: { opens: number; closes: number };
  /** Boutique ouverte : zones interdites au public (derrière le comptoir…). L'arrière-boutique l'est toujours. */
  privateAreas?: { x0: number; x1: number; z0: number; z1: number }[];

  /** Boîtier d'alarme, sur le mur extérieur, près de la porte de service (absent sans bâtiment). */
  alarm?: { x: number; y: number; z: number };
  loot: LootDef[];
  /** Gardes, caméras, veilleuses : une zone de discrétion (voir `data/stealth.ts`). */
  zone: StealthZoneDef;
  /** Décor de l'intérieur standard (ignoré avec `buildInterior`). */
  props?: PropDef[];

  /** Où Tony gare sa camionnette (orientée le long de +X si `rot` = 0) et où il attend. */
  contact: { van: { x: number; z: number; rot: number }; tony: Spot };
  /** Où l'inspecteur Harlow fait les cent pas après le coup. */
  harlow: Spot;
  /** Diversion de Tony : de jour (devant la vitrine) et la nuit (le point le plus loin de Johnny). */
  diversion: { day?: Spot; night: Spot[] };

  lines: Partial<MissionLines> & { intro: string[] };
  /** Unes du journal (les manières manquantes prennent un titre générique). */
  headlines?: Partial<Record<Approach, Headline>>;
  repeat?: Partial<Record<Approach, { title: string; sub: string }>>;

  /**
   * Hook facultatif : un intérieur entièrement sur mesure (la bijouterie). Sans lui, le moteur
   * construit l'intérieur standard à partir de `shell`, `loot`, `alarm` et `props`.
   */
  buildInterior?: (ctx: InteriorContext) => MissionInterior;
}
