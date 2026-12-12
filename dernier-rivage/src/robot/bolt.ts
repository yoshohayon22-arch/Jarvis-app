import { CONFIG, itemDef, type ItemId, type RecipeId } from '../core/config';
import type { EventBus } from '../core/events';
import { clamp } from '../core/rng';
import { stockWeight, type BoltMood, type BoltOrder, type GameState } from '../core/state';
import { hourOf } from '../core/time';

export interface Spot { id: string; type: string; x: number; y: number; z: number }

/** Ce que Bolt perçoit du monde. Fourni par le jeu : ce module ne connaît ni le rendu ni la physique. */
export interface BoltWorld {
  heightAt(x: number, z: number): number;
  /** composante verticale de la normale du sol : 1 = plat */
  flatness(x: number, z: number): number;
  /** tronc ou rocher qui gêne à cet endroit */
  obstacle(x: number, z: number): { x: number; z: number; r: number } | null;
  /** eau de mer ou rivière : Bolt n'est pas étanche */
  wet(x: number, z: number): boolean;
  nearestItem(x: number, z: number, radius: number, types: readonly string[], skip: ReadonlySet<string>): Spot | null;
  collect(spot: Spot): void;
}

export interface BoltSenses {
  player: { x: number; y: number; z: number };
  playerSpeed: number;
  /** 0 = nuit noire, 1 = plein soleil */
  daylight: number;
  /** vrai s'il est sous un toit : pas de recharge solaire */
  covered: boolean;
}

export type BoltCommand = BoltOrder | 'eclaire' | 'scanne';
export const ORDERS: { id: BoltCommand; nom: string }[] = [
  { id: 'suis', nom: 'Suis-moi' },
  { id: 'reste', nom: 'Reste ici' },
  { id: 'eclaire', nom: 'Éclaire' },
  { id: 'scanne', nom: 'Scanne' },
  { id: 'recolte', nom: 'Récolte' },
];

const B = CONFIG.bolt;
const PART_NAMES = () => B.parts.map((p) => itemDef(p as ItemId).nom.toLowerCase());

/**
 * Bolt : assemblage, énergie, déplacement, ordres, humeur et conseils.
 * Logique pure, testable sans rendu. Il parle par bips ; le texte émis est la traduction de la montre.
 */
export class Bolt {
  /** vrai pendant qu'il roule : sert à l'animation et au son */
  moving = false;
  mood: BoltMood = 'content';
  /** secondes de scan restantes (0 = pas de scan en cours) */
  scanning = 0;

  private side = 1; private stuck = 0; private lastX = 0; private lastZ = 0;
  private following = false; private idle = 0; private wander: { x: number; z: number } | null = null;
  private target: Spot | null = null; private pick = 0; private skip = new Set<string>();
  private suggest = 8; private mapTimer = 0; private away = false; private worried = false;

  constructor(private state: GameState, private bus: EventBus, private random: () => number = Math.random) {}
  setState(state: GameState): void { this.state = state; this.target = null; this.wander = null; this.scanning = 0; this.moving = false; }

  private get b() { return this.state.bolt; }

  // ——— Épave et assemblage ———

  /** Une pièce remontée de l'épave. */
  found(id: ItemId): void { if (!this.b.found.includes(id)) this.b.found.push(id); }
  /** Les pièces perdues (mort en les portant) retournent au fond, près de l'épave. */
  lose(ids: ItemId[]): void { this.b.found = this.b.found.filter((p) => !ids.includes(p)); }

  /** La prochaine pièce du sac qu'on peut monter. Le châssis d'abord, le reste dans l'ordre qu'on veut. */
  nextPart(): ItemId | null {
    const b = this.b, inv = this.state.inventory;
    if (b.active) return null;
    if (!b.placed.includes('boltChassis')) return inv.boltChassis ? 'boltChassis' : null;
    return (B.parts as readonly ItemId[]).find((p) => !b.placed.includes(p) && (inv[p] ?? 0) > 0) ?? null;
  }
  missingParts(): string[] { return PART_NAMES().filter((_, i) => !this.b.placed.includes(B.parts[i] as ItemId)); }
  get complete(): boolean { return this.b.placed.length === B.parts.length; }

  /** Pose le châssis : c'est là que sera l'atelier. */
  startSite(x: number, y: number, z: number, rot: number): void { this.b.site = { x, y, z, rot }; this.b.placed = ['boltChassis']; }
  place(id: ItemId): void { if (!this.b.placed.includes(id)) this.b.placed.push(id); }

  /** Un geste d'assemblage. Renvoie true quand Bolt s'éveille. */
  assemble(): boolean {
    const b = this.b;
    if (b.active || !b.site || !this.complete) return false;
    if (++b.strokes < B.assembleStrokes) return false;
    Object.assign(b, { active: true, x: b.site.x, y: b.site.y, z: b.site.z, yaw: b.site.rot, order: 'suis', energy: B.startEnergy, home: { x: b.site.x, z: b.site.z } });
    this.bus.emit('boltAwake', {});
    this.say('Bzz… bip ? Bip-bip-BIP ! Systèmes en ligne. Unité BOLT, prototype de terrain. Ravi de te revoir, ingénieur.', 'content');
    return true;
  }

  // ——— Parole ———

  /** Bipe ; la montre traduit. */
  say(text: string, mood: BoltMood): void {
    this.mood = mood;
    const m = this.b.messages;
    m.push({ time: this.state.time, text });
    if (m.length > 30) m.splice(0, m.length - 30);
    this.bus.emit('bolt', { text, mood });
  }

  /** Dit quelque chose au plus une fois par période (en jours). */
  private tell(key: string, text: string, mood: BoltMood, repeatDays: number = B.repeatDays): boolean {
    const last = this.b.told[key];
    if (last !== undefined && this.state.time - last < repeatDays) return false;
    this.b.told[key] = this.state.time;
    this.say(text, mood);
    return true;
  }

  // ——— Ordres ———

  get lit(): boolean {
    const b = this.b;
    if (!b.active || b.energy <= 0 || b.lamp === 'off') return false;
    return b.lamp === 'on' || (this.dark && b.energy > B.lowEnergy);
  }
  private dark = false;

  command(c: BoltCommand): void {
    const b = this.b;
    if (!b.active) return;
    if (b.energy <= 0) { this.say('… bi…p. (Batterie vide : il faut tourner la manivelle.)', 'triste'); return; }
    if (c === 'eclaire') {
      b.lamp = this.lit ? 'off' : 'on';
      this.say(b.lamp === 'on' ? 'Bip ! Projecteur allumé.' : 'Bip. Projecteur éteint.', 'content');
    } else if (c === 'scanne') {
      if (this.scanning > 0) return;
      if (b.energy < B.scanCost) { this.say('Bip… Pas assez d\'énergie pour un scan.', 'triste'); return; }
      b.energy -= B.scanCost;
      this.scanning = B.scanSeconds;
      this.say('Bziiii… Scan en cours.', 'curieux');
    } else {
      b.order = c;
      this.target = null; this.wander = null; this.pick = 0; this.skip.clear();
      if (c === 'recolte') {
        b.home = { x: b.x, z: b.z };
        this.say(this.holdFull() ? 'Bip-bip. Ma soute est pleine : vide-la d\'abord.' : 'Bip-bip ! Je ramasse ce qui traîne dans le coin.', this.holdFull() ? 'inquiet' : 'content');
      } else this.say(c === 'suis' ? 'Bip ! Je te suis.' : 'Bip. Je monte la garde ici.', 'content');
    }
  }

  /** Un tour de manivelle : la dynamo recharge la batterie. */
  crank(): void {
    const b = this.b, was = b.energy;
    b.energy = clamp(b.energy + B.crankPerStroke, 0, 100);
    if (was <= 0 && b.energy > 0) this.say('Bz… bip ! Ça repart. Merci.', 'content');
  }

  holdWeight(): number { return stockWeight(this.b.hold); }
  private holdFull(): boolean { return this.holdWeight() > B.holdKg - 0.5; }

  // ——— Plans de fabrication ———

  /** Bolt regarde le camp et le sac, et transmet à la montre les plans qui deviennent utiles. */
  proposePlans(): void {
    const s = this.state, has = (t: string) => s.structures.some((x) => x.type === t);
    const shelter = has('abri') || has('cabane');
    const give = (id: RecipeId, why: string) => {
      if (s.plans.includes(id)) return;
      s.plans.push(id);
      const nom = CONFIG.recipes[id].nom;
      this.say(`Bip-bip ! ${why} Plan transmis à ta montre : ${nom.toLowerCase()}.`, 'curieux');
      this.bus.emit('planLearned', { id, nom });
    };
    if (shelter || s.weather.raining || (s.inventory.coque ?? 0) >= 2) give('collecteur', 'Avec du bambou et des coques, on récupère l\'eau de pluie.');
    if (has('abri') || (s.inventory.bambou ?? 0) >= 4) give('cabane', 'Le bambou est assez solide pour de vrais murs.');
  }

  // ——— Vie de tous les jours ———

  /**
   * @param dt secondes réelles (déplacement)
   * @param dtGame secondes de jeu (énergie : le temps file quand on dort)
   */
  step(dt: number, dtGame: number, w: BoltWorld, senses: BoltSenses): void {
    const b = this.b;
    this.moving = false;
    if (!b.active) return;
    const h = hourOf(this.state.time);
    this.dark = senses.daylight < 0.3;
    if (h > 6 && h < 7 && b.lamp !== 'auto') b.lamp = 'auto';

    // Énergie : le soleil recharge, rouler et éclairer consomment
    const sun = senses.covered ? 0 : clamp((senses.daylight - 0.25) / 0.6, 0, 1) * (1 - 0.7 * this.state.weather.cloud);
    const before = b.energy;
    b.energy = clamp(b.energy + (B.solarPerSec * sun - B.idlePerSec - (this.lit ? B.lampPerSec : 0)) * dtGame, 0, 100);
    if (before > B.lowEnergy && b.energy <= B.lowEnergy) this.tell('faible', 'Bip… bip… Batterie faible. Du soleil, ou un coup de manivelle ?', 'inquiet', 0.1);
    if (before > 0 && b.energy <= 0) { this.say('Bi… ip… Batterie vide. La manivelle… dans mon dos…', 'triste'); return; }
    if (b.energy <= 0) return;

    const p = senses.player, dist = Math.hypot(p.x - b.x, p.z - b.z);

    if (this.scanning > 0) {
      this.scanning -= dt;
      b.yaw += dt * 3.2;
      if (this.scanning <= 0) { this.scanning = 0; this.bus.emit('boltScan', {}); this.proposePlans(); }
      return;
    }

    // Retrouvailles
    if (dist > 45) this.away = true;
    else if (dist < 8 && this.away) { this.away = false; this.tell('revoila', this.worried ? 'BIP ! Tu es vivant ! J\'ai eu peur pour mes circuits.' : 'Bip-bip ! Te revoilà.', 'content', 0.03); this.worried = false; }

    if (b.order === 'suis') this.follow(dt, w, senses, dist);
    else if (b.order === 'recolte') this.harvest(dt, w);

    if (this.moving) b.energy = Math.max(0, b.energy - B.movePerSec * dt);

    if ((this.mapTimer += dt) > 1) { this.mapTimer = 0; this.reveal(); }
    if ((this.suggest -= dt) <= 0) { this.suggest = B.suggestEverySec; if (dist < 25) this.advise(senses); }
  }

  /** Le joueur vient de mourir et de se réveiller au camp. */
  playerFell(): void { this.worried = true; this.away = true; }

  private follow(dt: number, w: BoltWorld, senses: BoltSenses, dist: number): void {
    const p = senses.player, b = this.b;
    if (dist > B.followDist + 1.6) this.following = true; else if (dist < B.followDist) this.following = false;
    if (this.following) {
      this.idle = 0; this.wander = null;
      const r = this.moveTo(p.x, p.z, dt, w, B.followDist * 0.9, dist > 9 ? 1 : 0.75);
      if (r === 'eau') { this.following = false; this.tell('eau', 'Bip-bip-bip ! Pas étanche. Je t\'attends au sec.', 'inquiet', 0.08); }
      return;
    }
    // Curieux : quand on ne bouge plus, il va fureter tout près
    if (senses.playerSpeed > 0.5) { this.idle = 0; this.wander = null; }
    else if ((this.idle += dt) > 7 && !this.wander) {
      const a = this.random() * 6.283, d = 2.5 + this.random() * 4;
      this.wander = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d };
      if (w.wet(this.wander.x, this.wander.z)) this.wander = null;
      this.idle = -4 - this.random() * 6;
      this.mood = 'curieux';
    }
    if (this.wander && this.moveTo(this.wander.x, this.wander.z, dt, w, 0.6, 0.45) !== 'route') this.wander = null;
    if (!this.wander && !this.moving) {
      // tourne la tête (et le corps, doucement) vers son compagnon
      const want = Math.atan2(p.x - b.x, p.z - b.z);
      b.yaw += Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw)) * Math.min(1, dt * 2);
    }
  }

  private harvest(dt: number, w: BoltWorld): void {
    const b = this.b;
    const back = (text: string, mood: BoltMood) => { b.order = 'suis'; this.target = null; this.say(text, mood); };
    if (this.holdFull()) { back('Bip-bip ! Soute pleine. Je te rapporte tout ça.', 'content'); return; }
    if (!this.target) {
      this.target = w.nearestItem(b.home.x, b.home.z, B.harvestRadius, B.harvestTypes, this.skip);
      if (this.target && this.holdWeight() + itemDef(this.target.type as ItemId).poids > B.holdKg) { back('Bip-bip ! Soute pleine. Je te rapporte tout ça.', 'content'); return; }
      if (!this.target) { back(this.holdWeight() > 0 ? 'Bip. Plus rien à ramasser par ici. Je reviens avec ma récolte.' : 'Bip ? Rien à ramasser dans le coin.', this.holdWeight() > 0 ? 'content' : 'curieux'); return; }
      this.pick = 0;
    }
    const t = this.target;
    const r = this.moveTo(t.x, t.z, dt, w, 0.8, 0.85);
    if (r === 'eau' || this.stuck > 6) { this.skip.add(t.id); this.target = null; this.stuck = 0; return; } // hors d'atteinte : il passe au suivant
    if (r === 'arrive' && (this.pick += dt) >= B.pickSeconds) {
      w.collect(t);
      const id = t.type as ItemId;
      b.hold[id] = (b.hold[id] ?? 0) + 1;
      this.target = null;
    }
  }

  /** Roule vers un point en contournant les troncs. */
  private moveTo(tx: number, tz: number, dt: number, w: BoltWorld, stop: number, pace: number): 'arrive' | 'route' | 'eau' {
    const b = this.b;
    let dx = tx - b.x, dz = tz - b.z;
    const d = Math.hypot(dx, dz);
    if (d <= stop) { this.stuck = 0; return 'arrive'; }
    dx /= d; dz /= d;
    const o = w.obstacle(b.x + dx * 0.7, b.z + dz * 0.7);
    if (o) {
      // on longe l'obstacle par le côté choisi, en s'en écartant un peu
      const ax = b.x - o.x, az = b.z - o.z, al = Math.hypot(ax, az) || 1;
      const ox = dx * 0.25 - dz * this.side * 0.9 + (ax / al) * 0.5, oz = dz * 0.25 + dx * this.side * 0.9 + (az / al) * 0.5;
      const l = Math.hypot(ox, oz) || 1; dx = ox / l; dz = oz / l;
    }
    const speed = B.speed * pace * clamp((w.flatness(b.x, b.z) - 0.55) / 0.35, 0.25, 1) * Math.min(1, 0.35 + (d - stop) / 2);
    const nx = b.x + dx * speed * dt, nz = b.z + dz * speed * dt, ny = w.heightAt(nx, nz);
    if (w.wet(nx, nz)) return 'eau';
    b.x = nx; b.z = nz; b.y = ny;
    const want = Math.atan2(dx, dz);
    b.yaw += Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw)) * Math.min(1, dt * 7);
    this.moving = true;
    // Coincé ? on essaie l'autre côté
    this.stuck += dt;
    if (Math.hypot(b.x - this.lastX, b.z - this.lastZ) > 0.6) { this.lastX = b.x; this.lastZ = b.z; this.stuck = 0; }
    else if (this.stuck > 2.5 && this.stuck % 2.5 < dt) this.side = -this.side;
    return 'route';
  }

  private reveal(): void {
    const b = this.b, c = B.mapCell, n = 2048 / c, r = Math.ceil(B.mapRadius / c);
    const cx = Math.floor((b.x + 1024) / c), cz = Math.floor((b.z + 1024) / c);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (i * i + j * j > r * r) continue;
      const x = cx + i, z = cz + j;
      if (x < 0 || z < 0 || x >= n || z >= n) continue;
      const k = z * n + x;
      b.map[k >> 5] = (b.map[k >> 5] ?? 0) | (1 << (k & 31));
    }
  }

  /** Vrai si cette case de la carte a été relevée. */
  static mapped(map: number[], k: number): boolean { return ((map[k >> 5] ?? 0) >>> (k & 31) & 1) === 1; }

  /** Le fil conducteur : Bolt observe la situation et suggère quoi faire, sans rien imposer. */
  private advise(senses: BoltSenses): void {
    const s = this.state, g = s.gauges, b = this.b, h = hourOf(s.time), inv = s.inventory;
    const has = (t: string) => s.structures.some((x) => x.type === t);
    const shelter = has('abri') || has('cabane'), fire = s.fires.some((f) => f.lit);
    const collector = s.structures.find((x) => x.type === 'collecteur');
    this.proposePlans();
    if (g.sante < 30 && this.tell('sante', 'Bip… bip… Tes constantes sont basses. Mange, bois, et repose-toi au camp.', 'inquiet', 0.3)) return;
    if (g.soif < 30 && this.tell('soif', collector && collector.eau >= 1 ? 'Bip-bip ! Déshydratation détectée. Le collecteur du camp a de l\'eau.' : (inv.eauBouillie ?? 0) + (inv.coco ?? 0) > 0 ? 'Bip-bip ! Déshydratation détectée. Tu as de quoi boire dans ton sac.' : 'Bip-bip ! Déshydratation détectée. La rivière coule à l\'est de la plage ; fais bouillir l\'eau.', 'inquiet', 0.25)) return;
    if (g.faim < 30 && this.tell('faim', 'Bip ! Tes réserves d\'énergie sont basses. Un scan me dirait ce qui se mange par ici.', 'inquiet', 0.25)) return;
    if (!shelter && this.tell('abri', s.weather.raining ? 'Bip-bip-bip ! De l\'eau dans mes circuits ! Il nous faut un toit.' : 'Bip ? Aucun abri détecté. Objectif suggéré : un toit avant la prochaine pluie.', s.weather.raining ? 'alerte' : 'curieux')) return;
    if (h > 16.5 && h < 19 && !fire && this.tell('feu', 'Bip. Le soleil baisse. Objectif suggéré : un feu avant la nuit.', 'curieux')) return;
    if (shelter && !collector && this.tell('collecteur', 'Bip ! Objectif suggéré : un collecteur de pluie, pour ne plus dépendre de la rivière.', 'curieux')) return;
    if (has('abri') && this.tell('cabane', 'Bip-bip. L\'abri tient, mais une cabane en bambou tiendrait mieux. Il y a du bambou près de la rivière.', 'curieux', 2)) return;
    const worn = (Object.keys(s.tools) as (keyof typeof CONFIG.tools)[]).find((t) => (s.tools[t] ?? 0) < CONFIG.tools[t].usages * 0.15);
    if (worn && this.tell(`use${worn}`, `Bip. Ton outil est presque usé (${CONFIG.tools[worn].nom.toLowerCase()}). Prévois de quoi en refaire un.`, 'curieux', 0.5)) return;
    if (stockWeight(inv) > CONFIG.carry.comfortKg + 3 && this.tell('charge', 'Bip ! Tu es trop chargé. Ordonne-moi de récolter : j\'ai une soute.', 'curieux', 0.5)) return;
    if (this.dark && !fire && b.lamp === 'off' && this.tell('noir', 'Bip ? Il fait noir. Je peux éclairer, si tu veux.', 'curieux', 0.5)) return;
    if (senses.covered && b.energy < 40 && senses.daylight > 0.5) this.tell('ombre', 'Bip. Sous ce toit, mon panneau ne charge pas.', 'curieux', 0.5);
  }
}
