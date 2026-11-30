import * as THREE from 'three';
import type { Terrain } from './terrain';
import { BEACON, HQ } from './terrain';
import type { Player } from '../game/player';
import type { Input } from '../game/input';
import type { AudioEngine } from '../audio/audio';
import type { HQBase } from './hq';
import { buildVael, buildMemory, type Person } from '../people/cast';
import type { Action, Emotion } from '../species/rig';

// Les premiers jours de l'acte 2 : l'encerclement, la rencontre des trois clans et des Nomades,
// le souvenir d'Ilse et le premier conseil. Les Vaëls parlent par la lumière : le scanner de R-12
// traduit en sous-titres, la couleur de leurs gravures montre leur émotion.

export const STORY_KEY = 'dernier-signal:a2:histoire';
/** Forme des Vaëls utilisée dans la vallée tant que le choix de l'atelier n'est pas fait (0 Lyre, 1 Faune, 2 Oracle). */
export const VAEL_FORM = 1;

type Clan = 'racines' | 'hauteurs' | 'eaux' | 'nomades';
type Step = 'intro' | 'encerclement' | 'clans' | 'nomades' | 'ilse' | 'conseil' | 'libre';
interface State {
  step: Step;
  trust: Record<Clan, number>;
  choice: string | null;
  met: Clan[];                       // clans dont la mission est terminée
  sub: Record<string, number>;       // avancement des missions en cours
  travel: string[];                  // lieux du voyage rapide
  gifts: string[];
  villagesDay?: number;              // jour où les villages sont établis
  villagesSeen?: boolean;            // l'annonce a été faite
  govStart?: boolean;                // partie commencée directement au gouvernement
}
const fresh = (): State => ({ step: 'intro', trust: { racines: 0, hauteurs: 0, eaux: 0, nomades: 0 }, choice: null, met: [], sub: {}, travel: ['qg'], gifts: [] });

// ---------- lieux ----------
export const PLACES: Record<string, { name: string; x: number; z: number }> = {
  qg: { name: 'Quartier général', x: HQ.x + 0.5, z: HQ.z + 11 },
  balise: { name: 'Plaine de la balise', x: BEACON.x + 6, z: BEACON.y + 8 },
  racines: { name: 'Forêt des Racines', x: -72, z: -14 },
  hauteurs: { name: 'Falaises des Hauteurs', x: 116, z: -22 },
  eaux: { name: 'Lac des Eaux', x: -78, z: 70 },
  nomades: { name: 'Camp nomade', x: 40, z: 104 },
};
const CHIEF: Record<Clan, { name: string; clan: number; home: string }> = {
  racines: { name: 'Ysalé', clan: 0, home: 'racines' },
  hauteurs: { name: 'Korrun', clan: 1, home: 'hauteurs' },
  eaux: { name: 'Méva', clan: 2, home: 'eaux' },
  nomades: { name: 'Iloë', clan: 3, home: 'nomades' },
};
const CLAN_NAME: Record<Clan, string> = { racines: 'Clan des Racines', hauteurs: 'Clan des Hauteurs', eaux: 'Clan des Eaux', nomades: 'Nomades' };
const LOOKOUT = new THREE.Vector3(141, 0, -66);           // rocher du guet (course contre Korrun)
const TREES = [[-86, -30], [-96, 4], [-70, -44]];         // arbres-lumière blessés
const FILTER = new THREE.Vector3(-101, 0, 96);           // module de filtration tombé dans la rivière

// ---------- personnages dans la vallée ----------
class NPC {
  pos = new THREE.Vector3();
  yaw = 0;
  target: THREE.Vector3 | null = null;
  speed = 1.4;
  action: Action = 'repos';
  emotion: Emotion = 'calme';
  face: THREE.Vector3 | null = null;
  onArrive: (() => void) | null = null;
  props: THREE.Object3D[] = [];
  constructor(public p: Person, public name: string, private terrain: Terrain) {}
  place(x: number, z: number, yaw = 0) { this.pos.set(x, this.terrain.heightAt(x, z), z); this.yaw = yaw; this.target = null; this.sync(); }
  goTo(x: number, z: number, speed = 1.4, done: (() => void) | null = null) { this.target = new THREE.Vector3(x, 0, z); this.speed = speed; this.onArrive = done; }
  private sync() { this.p.group.position.copy(this.pos); this.p.group.rotation.y = this.yaw; }
  update(dt: number, t: number, cam: THREE.Vector3) {
    const far = this.pos.distanceTo(cam) > 95;
    this.p.group.visible = !far;
    let moving = false;
    if (this.target) {
      const d = new THREE.Vector3(this.target.x - this.pos.x, 0, this.target.z - this.pos.z);
      const L = d.length();
      if (L < 0.4) { this.target = null; const f = this.onArrive; this.onArrive = null; f?.(); }
      else {
        moving = true;
        d.divideScalar(L);
        this.pos.addScaledVector(d, Math.min(L, this.speed * dt));
        this.pos.y = this.terrain.heightAt(this.pos.x, this.pos.z);
        this.turn(Math.atan2(d.x, d.z), dt);
      }
    }
    if (!moving && this.face) this.turn(Math.atan2(this.face.x - this.pos.x, this.face.z - this.pos.z), dt);
    this.sync();
    if (!far) this.p.update(dt, t, moving ? (this.speed > 3 ? 'course' : 'marche') : 'repos', this.emotion);
  }
  private turn(want: number, dt: number) { let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 5); }
  dispose() {
    this.p.group.removeFromParent();
    this.p.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((x) => x.dispose()); });
  }
}

function spear(len = 1.9) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, len, 6), new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.8 }));
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.2, 5), new THREE.MeshStandardMaterial({ color: 0xc9774a, metalness: 1, roughness: 0.3 }));
  tip.position.y = len / 2 + 0.1; g.add(shaft, tip);
  g.traverse((o) => { (o as THREE.Mesh).castShadow = true; });
  return g;
}

// ---------- texte ----------
interface Line { who: string; text: string; emo?: Emotion; r12?: boolean; thought?: boolean; dur?: number }
const EMO_CSS: Record<Emotion, string> = { calme: '#4fb8ff', colere: '#ff4a2e', joie: '#ffc23a', tristesse: '#b46bff', respect: '#f2f4ff', menace: '#ff4a2e' };

export interface StoryHost {
  scene: THREE.Scene; terrain: Terrain; player: Player; input: Input; audio: AudioEngine; hq: HQBase; camera: THREE.PerspectiveCamera;
  setCam: (p: THREE.Vector3 | null, l?: THREE.Vector3) => void;
  setHour: (h: number) => void; getHour: () => number; getDay: () => number;
  villages: (on: boolean) => void;
  toast: (title: string, sub?: string) => void;
  save: (reason: string) => void;
  setMenu: (on: boolean) => void;
  patch: () => void;
}

export class Story {
  s: State;
  private npcs: Partial<Record<Clan, NPC>> = {};
  private extras: NPC[] = [];
  private villagers: NPC[] = [];
  private villagersBusy = false;
  private ilse: NPC | null = null;
  private lines: Line[] = [];
  private lineT = 0;
  private after: (() => void) | null = null;
  private cut: ((dt: number, t: number) => void) | null = null;
  private busy = false;
  private markers: THREE.Object3D[] = [];
  private wasEstablished = false;
  private stuck = 0;
  private race: { t: number; started: boolean; korrunAt: number } | null = null;
  private loading = false;
  subEl: HTMLElement; choiceEl: HTMLElement; markEl: HTMLElement; objEl: HTMLElement;
  constructor(private h: StoryHost) {
    let st: State | null = null;
    try { st = JSON.parse(localStorage.getItem(STORY_KEY) ?? 'null'); } catch { /* */ }
    this.s = st && st.step ? { ...fresh(), ...st } : fresh();
    this.subEl = document.createElement('div'); this.subEl.id = 'ssub'; document.body.appendChild(this.subEl);
    this.choiceEl = document.createElement('div'); this.choiceEl.id = 'schoice'; this.choiceEl.hidden = true; document.body.appendChild(this.choiceEl);
    this.markEl = document.createElement('div'); this.markEl.id = 'smark'; this.markEl.innerHTML = '<i></i><span></span>'; document.body.appendChild(this.markEl);
    this.objEl = document.querySelector('#vhud .obj span') as HTMLElement;
    this.subEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.next(); });
  }
  private add(...o: THREE.Object3D[]) { this.h.scene.add(...o); this.h.patch(); }
  get isNew() { return this.s.step === 'intro'; }
  get cutscene() { return this.busy; }
  get choosing() { return !this.choiceEl.hidden; }
  private persist() { try { localStorage.setItem(STORY_KEY, JSON.stringify(this.s)); } catch { /* */ } }

  /** Personnages présents dès le chargement selon l'avancement. */
  async init() {
    const st = this.s.step;
    if (st === 'intro' || st === 'encerclement') { this.s.step = 'intro'; this.objective('Sortir de la capsule'); return; }
    await this.spawnChiefs(true);
    this.resume();
    if (this.s.govStart) { // partie commencée directement au gouvernement
      this.s.govStart = false; this.persist();
      setTimeout(() => this.say([
        { who: 'R-12', r12: true, thought: true, text: 'Neuf jours depuis ma chute. Les quatre peuples ont bâti leurs villages autour de la capsule.' },
        { who: 'R-12', r12: true, thought: true, text: 'Les clans m’ont confié une place au conseil. À moi d’aller les voir, et de les aider à décider ensemble.' },
      ], () => this.h.toast('Le gouvernement commence', 'L’écran de gouverneur est au poste de commande de la capsule. Voyage rapide vers les villages : menu Pause.')), 1500);
    }
  }

  private async makeChief(c: Clan) {
    const p = await buildVael(VAEL_FORM, CHIEF[c].clan, () => undefined);
    this.add(p.group);
    const n = new NPC(p, CHIEF[c].name, this.h.terrain);
    this.npcs[c] = n;
    return n;
  }
  private async spawnChiefs(atHome: boolean) {
    this.loading = true;
    for (const c of ['racines', 'hauteurs', 'eaux'] as Clan[]) {
      const n = this.npcs[c] ?? await this.makeChief(c);
      if (atHome) { const pl = PLACES[CHIEF[c].home]; n.place(pl.x, pl.z, Math.atan2(HQ.x - pl.x, HQ.z - pl.z)); }
    }
    if (['ilse', 'conseil', 'libre'].includes(this.s.step) || (this.s.step === 'nomades')) {
      const n = this.npcs.nomades ?? await this.makeChief('nomades');
      const pl = PLACES.nomades; n.place(pl.x, pl.z, Math.atan2(BEACON.x - pl.x, BEACON.y - pl.z));
    }
    this.loading = false;
  }

  // ---------- dialogues ----------
  private say(lines: Line[], then: (() => void) | null = null) {
    this.lines = lines.slice(); this.after = then; this.lineT = 0; this.show();
  }
  private show() {
    const l = this.lines[0];
    if (!l) { this.subEl.classList.remove('show'); const f = this.after; this.after = null; f?.(); return; }
    const col = l.r12 ? '#7fe3ff' : EMO_CSS[l.emo ?? 'calme'];
    const tag = l.r12 ? (l.thought ? 'R-12 · pensée' : 'R-12') : `${l.who} · traduit par le scanner`;
    this.subEl.innerHTML = `<b style="color:${col}">${tag}</b><span${l.thought ? ' class="th"' : ''}>${l.text}</span><small>${this.h.input.device === 'gamepad' ? 'B' : this.h.input.device === 'touch' ? 'Touche le texte' : 'E'} : suite</small>`;
    this.subEl.classList.add('show');
    this.lineT = l.dur ?? Math.max(3.2, l.text.length * 0.06);
    if (l.r12 && !l.thought) this.h.audio.beep('question', this.h.player.pos);
    // l'émotion du personnage qui parle colore ses gravures
    for (const n of Object.values(this.npcs)) if (n && n.name === l.who && l.emo) n.emotion = l.emo;
  }
  private next() { if (!this.lines.length) return; this.lines.shift(); this.show(); }

  private choose(title: string, opts: [string, string, () => void][]) {
    this.choiceEl.innerHTML = `<h3>${title}</h3>`;
    for (const [label, sub, f] of opts) {
      const b = document.createElement('button'); b.className = 'big';
      b.innerHTML = `${label}<small>${sub}</small>`;
      b.onclick = () => { this.choiceEl.hidden = true; this.h.setMenu(false); f(); };
      this.choiceEl.appendChild(b);
    }
    this.choiceEl.hidden = false; this.h.setMenu(true);
  }

  private objective(text: string) {
    if (this.objEl) this.objEl.textContent = text;
    const o = this.objEl?.parentElement; if (o) { o.classList.remove('new'); void o.offsetWidth; o.classList.add('new'); }
  }
  private unlock(place: string) {
    if (!this.s.travel.includes(place)) { this.s.travel.push(place); this.h.toast('Voyage rapide', `Nouveau lieu : ${PLACES[place].name} (menu Pause).`); }
  }
  private trust(c: Clan, d: number) { this.s.trust[c] = THREE.MathUtils.clamp(this.s.trust[c] + d, -100, 100); }

  /** Où pointe le losange d'objectif. */
  private goal(): THREE.Vector3 | null {
    const s = this.s, P = (k: string) => new THREE.Vector3(PLACES[k].x, 0, PLACES[k].z);
    if (s.step === 'clans') {
      if (s.sub.racines === 1 && !s.met.includes('racines')) { const i = TREES.findIndex((_, k) => !((s.sub.trees ?? 0) & (1 << k))); if (i >= 0) return new THREE.Vector3(TREES[i][0], 0, TREES[i][1]); return P('racines'); }
      if (s.sub.hauteurs === 1 && this.race) return LOOKOUT.clone();
      if (s.sub.eaux === 1) return FILTER.clone();
      if (s.sub.eaux === 2) return new THREE.Vector3(HQ.x - 5, 0, HQ.z);
      const left = (['racines', 'hauteurs', 'eaux'] as Clan[]).filter((c) => !s.met.includes(c));
      const me = this.h.player.pos;
      left.sort((a, b) => P(a).distanceTo(me) - P(b).distanceTo(me));
      return left.length ? P(left[0]) : null;
    }
    if (s.step === 'nomades') return P('nomades');
    if (s.step === 'ilse') return new THREE.Vector3(BEACON.x, 0, BEACON.y);
    if (s.step === 'conseil') return new THREE.Vector3(HQ.x - 5, 0, HQ.z);
    return null;
  }

  private resume() {
    const s = this.s;
    if (s.step === 'clans') {
      const left = (['racines', 'hauteurs', 'eaux'] as Clan[]).filter((c) => !s.met.includes(c));
      const on = (c: Clan) => !s.met.includes(c);
      if (on('racines') && s.sub.racines === 1) this.objective(`Scanner les arbres-lumière blessés (${this.treesDone()}/3)`);
      else if (on('racines') && s.sub.racines === 2) this.objective('Retourner voir Ysalé');
      else if (on('eaux') && s.sub.eaux === 1) this.objective('Repêcher le module de filtration dans la rivière');
      else if (on('eaux') && s.sub.eaux === 2) this.objective('Installer le filtre dans la capsule');
      else this.objective(`Rencontrer les clans : ${left.map((c) => CHIEF[c].name + ' (' + PLACES[CHIEF[c].home].name + ')').join(', ')}`);
      this.markTrees();
    } else if (s.step === 'nomades') this.objective('Une caravane passe au sud : rencontrer les Nomades');
    else if (s.step === 'ilse') this.objective('Scanner le cristal de la balise');
    else if (s.step === 'conseil') this.objective('Retourner au QG pour le premier conseil');
    else if (s.step === 'libre') this.objective(this.established ? 'Gouverner : écran du QG, visites aux villages' : `Les clans construisent leurs villages (prêts au jour ${s.villagesDay ?? '?'})`);
    this.persist();
  }
  private treesDone() { let n = 0; for (let k = 0; k < 3; k++) if ((this.s.sub.trees ?? 0) & (1 << k)) n++; return n; }

  // arbres blessés : lueur orange, qui devient bleu-vert une fois soignée
  private markTrees() {
    for (const m of this.markers) { m.removeFromParent(); }
    this.markers = [];
    if (this.s.sub.racines !== 1) return;
    TREES.forEach(([x, z], k) => {
      const ok = ((this.s.sub.trees ?? 0) & (1 << k)) !== 0;
      const g = new THREE.Group();
      const col = ok ? new THREE.Color(0.3, 1.6, 1.3) : new THREE.Color(2.2, 0.7, 0.15);
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 2), new THREE.MeshBasicMaterial({ color: col }));
      orb.position.y = 1.4; g.add(orb);
      const l = new THREE.PointLight(col.clone().multiplyScalar(0.4), 4, 9, 1.6); l.position.y = 1.6; g.add(l);
      g.position.set(x, this.h.terrain.heightAt(x, z), z);
      g.userData.k = k; this.add(g); this.markers.push(g);
    });
  }

  // ---------- étapes ----------
  /** Appelé quand R-12 lance un scan. */
  onScan() {
    const s = this.s, me = this.h.player.pos;
    if (s.step === 'clans' && s.sub.racines === 1) {
      TREES.forEach(([x, z], k) => {
        if ((s.sub.trees ?? 0) & (1 << k)) return;
        if (Math.hypot(me.x - x, me.z - z) < 10) {
          s.sub.trees = (s.sub.trees ?? 0) | (1 << k);
          this.h.toast('Arbre-lumière soigné', 'Le scanner a refermé la brûlure : la sève lumineuse coule de nouveau.');
          this.markTrees();
          if (this.treesDone() === 3) { s.sub.racines = 2; this.objective('Retourner voir Ysalé'); }
          else this.objective(`Scanner les arbres-lumière blessés (${this.treesDone()}/3)`);
          this.persist();
        }
      });
    }
    if (s.step === 'ilse' && Math.hypot(me.x - BEACON.x, me.z - BEACON.y) < 14 && !this.busy) this.ilseScene().catch((e) => { console.error(e); this.release(); this.s.step = 'conseil'; this.resume(); });
  }

  /** Invite d'interaction proposée par l'histoire. */
  prompt(): { label: string; go: () => void } | null {
    if (this.busy || this.loading || this.lines.length) return null;
    const s = this.s, me = this.h.player.pos;
    const near = (n?: NPC) => !!n && n.pos.distanceTo(me) < 3.6;
    if (s.step === 'clans') {
      const R = this.npcs.racines, H = this.npcs.hauteurs, E = this.npcs.eaux;
      if (near(R) && !s.met.includes('racines') && s.sub.racines !== 1) return { label: 'Parler à Ysalé', go: () => this.racines() };
      if (near(H) && !s.met.includes('hauteurs') && !this.race) return { label: 'Parler à Korrun', go: () => this.hauteurs() };
      if (near(E) && !s.met.includes('eaux') && !s.sub.eaux) return { label: 'Parler à Méva', go: () => this.eaux() };
      if (s.sub.eaux === 1 && Math.hypot(me.x - FILTER.x, me.z - FILTER.z) < 4) return { label: 'Repêcher le module de filtration', go: () => { s.sub.eaux = 2; this.h.toast('Module de filtration', 'Encore intact. Il faut le remettre en place dans la capsule.'); this.resume(); this.dropFilterMark(); } };
      if (s.sub.eaux === 2 && this.h.hq.contains(me)) return { label: 'Installer le filtre', go: () => this.filterDone() };
    }
    if (s.step === 'nomades' && near(this.npcs.nomades)) return { label: 'Parler à Iloë', go: () => this.nomades() };
    return null;
  }
  /** Au poste de commande : le premier conseil remplace l'ouverture de l'écran. */
  consoleOverride(): (() => void) | null {
    return this.s.step === 'conseil' && !this.busy && !this.lines.length ? () => this.conseil() : null;
  }

  // 0 · encerclement
  private async encircle() {
    this.s.step = 'encerclement'; this.busy = true;
    const pl = this.h.player;
    if (this.h.getHour() > 17.6 || this.h.getHour() < 6) this.h.setHour(17.3); // fin d'après-midi, lumière rasante
    this.objective('…');
    this.loading = true;
    const me = pl.pos.clone();
    const ring: [Clan | 'g', number, number][] = [['hauteurs', 0, 0], ['racines', 2, 1], ['eaux', 4, 2], ['g', 1, 1], ['g', 3, 0], ['g', 5, 2]];
    for (const [who, slot, clan] of ring) {
      const a = (slot / 6) * Math.PI * 2 + pl.yaw;
      const x = me.x + Math.sin(a) * 5.5, z = me.z + Math.cos(a) * 5.5;
      let n: NPC;
      if (who === 'g') {
        const p = await buildVael(VAEL_FORM, clan, () => undefined);
        this.add(p.group);
        n = new NPC(p, 'Guerrier', this.h.terrain);
        const sp = spear(); sp.rotation.set(-1.25, 0, 0); sp.position.set(0, -0.05, 0.05);
        p.body.bones.handR.add(sp);
        this.extras.push(n);
      } else n = this.npcs[who] ?? await this.makeChief(who);
      n.place(me.x + Math.sin(a) * 14, me.z + Math.cos(a) * 14, a + Math.PI);
      n.goTo(x, z, 2.2, () => { n.face = me.clone(); });
      n.emotion = 'colere';
    }
    this.loading = false;
    const orbit = { a: pl.yaw + Math.PI * 0.75 };
    this.cut = (dt) => {
      orbit.a += dt * 0.12;
      const c = pl.pos.clone().add(new THREE.Vector3(Math.sin(orbit.a) * 7.5, 3.2, Math.cos(orbit.a) * 7.5));
      this.h.setCam(c, pl.pos.clone().add(new THREE.Vector3(0, 1.1, 0)));
    };
    setTimeout(() => this.say([
      { who: 'Korrun', emo: 'colere', text: 'Une chose tombée du ciel. Elle a brûlé la forêt en tombant.' },
      { who: 'Ysalé', emo: 'tristesse', text: 'Elle bouge… mais elle ne respire pas. Qu’es-tu ?' },
      { who: 'Méva', emo: 'calme', text: 'Baisse ta lance, Korrun. Laissons-la répondre, si elle sait répondre.' },
      { who: 'R-12', r12: true, thought: true, text: 'Mon scanner traduit leur lumière. Ils ont peur. Moi aussi, je crois.' },
    ], () => this.encircleChoice()), 3500);
  }
  private encircleChoice() {
    const done = (key: string, d: [number, number, number], lines: Line[], act?: () => void) => {
      this.s.choice = key;
      this.trust('racines', d[0]); this.trust('hauteurs', d[1]); this.trust('eaux', d[2]);
      act?.();
      this.say(lines, () => this.encircleEnd());
    };
    const pl = this.h.player;
    this.choose('Les trois clans t’encerclent. Que fait R-12 ?', [
      ['Se soumettre', 'Baisser la tête, poser les mains au sol', () => done('soumettre', [15, -10, 15], [
        { who: 'Méva', emo: 'respect', text: 'Il s’incline. Une machine qui s’incline…' },
        { who: 'Korrun', emo: 'colere', text: 'Ou une machine qui ne sait pas se battre.' },
        { who: 'Ysalé', emo: 'calme', text: 'Ça suffit. Il ne nous menace pas.' }])],
      ['Parler', 'Expliquer d’où il vient', () => done('parler', [10, 5, 10], [
        { who: 'R-12', r12: true, text: 'Je m’appelle R-12. Mon vaisseau s’est brisé. Je ne veux de mal à personne.' },
        { who: 'Ysalé', emo: 'joie', text: 'Il parle notre lumière !' },
        { who: 'Korrun', emo: 'calme', text: 'Les mots ne coûtent rien. Nous verrons ses actes.' }])],
      ['Impressionner', 'Montrer l’Élan, sans blesser personne', () => done('impressionner', [-10, 20, 0], [
        { who: 'Korrun', emo: 'respect', text: 'Rapide comme la foudre ! Celui-là n’est pas une proie.' },
        { who: 'Ysalé', emo: 'colere', text: 'Une force pareille dans notre vallée… je n’aime pas ça.' }], () => this.dashBurst(true))],
      ['Fuir', 'S’échapper avec l’Élan', () => done('fuir', [-10, -10, -10], [
        { who: 'Méva', emo: 'tristesse', text: 'Il fuit. Ceux qui fuient ont souvent quelque chose à cacher.' },
        { who: 'Korrun', emo: 'colere', text: 'Il reviendra. Et nous l’attendrons.' }], () => this.dashBurst(false))],
      ['Frapper', 'Frapper le sol pour les repousser', () => done('frapper', [-25, -15, -25], [
        { who: 'Korrun', emo: 'colere', text: 'Il frappe ! Deux des nôtres sont à terre !' },
        { who: 'Méva', emo: 'colere', text: 'Nous nous souviendrons de ce jour, machine.' },
        { who: 'R-12', r12: true, thought: true, text: 'J’ai eu peur. J’ai mal choisi. Il faudra réparer ça.' }], () => { pl.robot.wave.trigger(); this.h.audio.land(pl.pos, 1.4); this.h.input.rumble(0.9, 0.6, 400); for (const n of this.extras) n.goTo(n.pos.x + (n.pos.x - pl.pos.x) * 0.6, n.pos.z + (n.pos.z - pl.pos.z) * 0.6, 4); })],
    ]);
  }
  private dashBurst(back: boolean) {
    const pl = this.h.player;
    pl.dashT = 0.34; pl.dashCd = 1;
    pl.dashDir.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw)).multiplyScalar(back ? -1 : 1);
    this.h.audio.jump(pl.pos);
    if (back) setTimeout(() => { pl.dashT = 0.34; pl.dashDir.multiplyScalar(-1); this.h.audio.jump(pl.pos); }, 700);
  }
  private encircleEnd() {
    const c = this.s.choice;
    const warm = c === 'soumettre' || c === 'parler';
    this.say([
      { who: 'Méva', emo: warm ? 'calme' : 'tristesse', text: 'Nous parlerons. Mais chacun chez soi : viens nous voir.' },
      { who: 'Ysalé', emo: 'calme', text: 'Ma forêt est à l’ouest, de l’autre côté de la rivière.' },
      { who: 'Korrun', emo: c === 'impressionner' ? 'respect' : 'calme', text: 'Mes falaises sont à l’est. Viens si tu sais courir.' },
      { who: 'Méva', emo: 'calme', text: 'Et mon lac est au sud-ouest, là où la rivière s’élargit.' },
    ], () => {
      this.cut = null; this.h.setCam(null);
      this.busy = false;
      for (const k of ['racines', 'hauteurs', 'eaux'] as Clan[]) { const n = this.npcs[k]!; const pl = PLACES[CHIEF[k].home]; n.emotion = 'calme'; n.face = null; n.goTo(pl.x, pl.z, 3.2, () => { n.face = new THREE.Vector3(HQ.x, 0, HQ.z); }); }
      for (const n of this.extras) { const a = Math.atan2(n.pos.x - HQ.x, n.pos.z - HQ.z); n.goTo(n.pos.x + Math.sin(a) * 60, n.pos.z + Math.cos(a) * 60, 3.5, () => this.dropExtra(n)); }
      this.s.step = 'clans';
      this.h.toast('Pouvoir : Élan', this.h.input.device === 'gamepad' ? 'LB / LT : bond rapide. RB / RT maintenu : courir. A maintenu en l’air : planer.' : this.h.input.device === 'touch' ? 'Boutons « Élan » et « Courir ». Saut maintenu en l’air : planer.' : 'Ctrl : bond rapide. Maj maintenue : courir. Espace maintenu en l’air : planer.');
      this.resume(); this.h.save('rencontre des clans');
    });
  }
  private dropExtra(n: NPC) { n.dispose(); this.extras = this.extras.filter((x) => x !== n); }

  // 1 · Racines
  private racines() {
    const s = this.s, n = this.npcs.racines!;
    n.face = this.h.player.pos.clone();
    if (s.sub.racines === 2) {
      this.say([
        { who: 'Ysalé', emo: 'joie', text: 'Les trois arbres chantent de nouveau. Tu as soigné ce que tu avais brûlé.' },
        { who: 'Ysalé', emo: 'respect', text: 'Prends ce collier tressé. Ceux qui le voient sauront que la forêt te fait confiance.' },
        { who: 'R-12', r12: true, text: 'Merci, Ysalé. Je le porterai.' },
      ], () => { this.trust('racines', 20); this.s.gifts.push('collier-racines'); this.finishClan('racines'); });
      return;
    }
    this.say([
      { who: 'Ysalé', emo: 'calme', text: 'Tu es venu. Les Racines soignent et cultivent ; nous ne nous battons pas.' },
      { who: 'Ysalé', emo: 'tristesse', text: 'Le feu de ta chute a blessé trois arbres-lumière. Leur sève ne coule plus.' },
      { who: 'Ysalé', emo: 'calme', text: 'Ton scanner voit ce que nous ne voyons pas. Trouve-les et soigne-les.' },
    ], () => { s.sub.racines = 1; s.sub.trees = 0; this.h.toast('Le scanner', this.h.input.device === 'gamepad' ? 'X / □ près d’un arbre blessé.' : this.h.input.device === 'touch' ? 'Bouton « Scan » près d’un arbre blessé.' : 'F près d’un arbre blessé.'); this.resume(); });
  }
  // 2 · Hauteurs : la course jusqu'au rocher du guet
  private hauteurs() {
    const n = this.npcs.hauteurs!;
    n.face = this.h.player.pos.clone();
    this.say([
      { who: 'Korrun', emo: 'calme', text: 'Les Hauteurs chassent sur les falaises. Ici, on respecte ceux qui vont vite.' },
      { who: 'Korrun', emo: 'joie', text: 'Tu vois le rocher du guet, là-haut ? Le premier arrivé parle, l’autre écoute.' },
      { who: 'R-12', r12: true, thought: true, text: 'Courir, bondir avec l’Élan, planer depuis les rochers… C’est le moment.' },
    ], () => {
      this.s.sub.hauteurs = 1;
      this.race = { t: 3.5, started: false, korrunAt: 0 };
      this.objective('Course : atteindre le rocher du guet avant Korrun');
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.06, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.6, 2), transparent: true, opacity: 0.55 }));
      m.position.set(LOOKOUT.x, this.h.terrain.heightAt(LOOKOUT.x, LOOKOUT.z) + 0.05, LOOKOUT.z);
      this.add(m); this.markers.push(m);
    });
  }
  private raceUpdate(dt: number) {
    const r = this.race!; const n = this.npcs.hauteurs!; const me = this.h.player.pos;
    if (!r.started) {
      const before = Math.ceil(r.t);
      r.t -= dt;
      if (Math.ceil(r.t) !== before && r.t > 0) this.h.toast(String(Math.ceil(r.t)), 'Prêt…');
      if (r.t <= 0) { r.started = true; this.h.toast('Partez !', ''); n.goTo(LOOKOUT.x, LOOKOUT.z, 5.6, () => { r.korrunAt = 1; }); }
      return;
    }
    const meIn = Math.hypot(me.x - LOOKOUT.x, me.z - LOOKOUT.z) < 2.5;
    if (meIn || r.korrunAt) {
      const won = meIn && !r.korrunAt;
      this.race = null; n.target = null; n.face = me.clone();
      for (const m of this.markers) m.removeFromParent(); this.markers = [];
      this.say(won ? [
        { who: 'Korrun', emo: 'respect', text: 'Tu cours comme le vent du canyon ! Je tiens parole : je t’écoute.' },
        { who: 'R-12', r12: true, text: 'Je veux seulement aider la vallée. Les Hauteurs auront leur place au conseil.' },
        { who: 'Korrun', emo: 'joie', text: 'Alors les Hauteurs viendront. Et on recourra, un jour.' },
      ] : [
        { who: 'Korrun', emo: 'joie', text: 'Trop lent, machine ! Mais tu n’as pas abandonné.' },
        { who: 'Korrun', emo: 'calme', text: 'Les Hauteurs écouteront quand même. Une fois.' },
      ], () => { this.trust('hauteurs', won ? 20 : 8); this.finishClan('hauteurs'); });
    }
  }
  // 3 · Eaux : le filtre de la capsule
  private eaux() {
    const n = this.npcs.eaux!;
    n.face = this.h.player.pos.clone();
    this.say([
      { who: 'Méva', emo: 'calme', text: 'Les Eaux gardent la rivière. Et ta capsule boit notre eau… et la salit.' },
      { who: 'Méva', emo: 'tristesse', text: 'Une pièce de ton vaisseau est tombée dans le courant, plus au sud.' },
      { who: 'Méva', emo: 'calme', text: 'Repêche-la et remets-la en place. L’eau restera claire pour tous, et ta capsule aussi aura à boire.' },
    ], () => { this.s.sub.eaux = 1; this.resume(); this.dropFilterMark(); });
  }
  private dropFilterMark() {
    for (const m of this.markers) m.removeFromParent(); this.markers = [];
    if (this.s.sub.eaux !== 1) return;
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.7, 12), new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.9, roughness: 0.35, emissive: new THREE.Color(0.1, 0.5, 0.8), emissiveIntensity: 0.6 }));
    box.rotation.z = 1.2; g.add(box);
    const l = new THREE.PointLight(0x4fc8ff, 5, 10, 1.6); l.position.y = 0.8; g.add(l);
    const y = Math.max(this.h.terrain.heightAt(FILTER.x, FILTER.z), this.h.terrain.waterLevelAt(FILTER.x, FILTER.z) - 0.25);
    g.position.set(FILTER.x, y + 0.2, FILTER.z);
    this.add(g); this.markers.push(g);
  }
  private filterDone() {
    this.s.sub.eaux = 3;
    this.h.audio.spark(this.h.player.pos, 0.6);
    this.h.toast('Eau propre', 'Le filtre est en place : la capsule a de l’eau, la rivière reste claire.');
    this.say([
      { who: 'Méva', emo: 'joie', text: '(par la lumière de la rivière) L’eau est claire. Les Eaux s’en souviendront.' },
    ], () => { this.trust('eaux', 20); this.finishClan('eaux'); });
  }
  private finishClan(c: Clan) {
    const s = this.s;
    if (!s.met.includes(c)) s.met.push(c);
    this.unlock(CHIEF[c].home);
    this.h.toast(CLAN_NAME[c], `Confiance : ${this.trustWord(s.trust[c])}.`);
    if (s.met.length >= 3) {
      s.step = 'nomades';
      this.h.save('trois clans rencontrés');
      void this.spawnChiefs(false).then(() => this.resume());
      setTimeout(() => this.h.toast('Une caravane', 'Des Nomades traversent la plaine, au sud de la balise.'), 2500);
    }
    this.resume();
  }
  /** Les villages sont-ils debout ? */
  get established() { const d = this.s.villagesDay; return this.s.step === 'libre' && d !== undefined && this.h.getDay() >= d; }
  /** Deux habitants par village, qui vont et viennent (créés quand R-12 approche). */
  private async villageLife() {
    if (this.villagersBusy) return;
    const me = this.h.player.pos;
    for (const c of ['racines', 'hauteurs', 'eaux', 'nomades'] as Clan[]) {
      const site = PLACES[CHIEF[c].home];
      if (Math.hypot(me.x - site.x, me.z - site.z) > 110) continue;
      if (this.villagers.some((v) => v.name === 'hab-' + c)) continue;
      this.villagersBusy = true;
      for (let i = 0; i < 2; i++) {
        const p = await buildVael(VAEL_FORM, CHIEF[c].clan, () => undefined);
        this.add(p.group);
        const n = new NPC(p, 'hab-' + c, this.h.terrain);
        n.place(site.x + (i ? 4 : -4), site.z + (i ? -3 : 3));
        this.villagers.push(n);
      }
      this.villagersBusy = false;
      return;
    }
  }
  private wander(n: NPC) {
    if (n.target || Math.random() > 0.006) return;
    const c = n.name.slice(4) as Clan, site = PLACES[CHIEF[c].home];
    const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 7;
    n.goTo(site.x + Math.cos(a) * r, site.z + Math.sin(a) * r, 1.1);
  }
  /** Rend la main au joueur quoi qu'il arrive (scène en panne). */
  private release() {
    this.busy = false; this.loading = false; this.cut = null; this.stuck = 0; this.h.setCam(null);
    this.lines = []; this.after = null; this.subEl.classList.remove('show');
    if (!this.choiceEl.hidden) { this.choiceEl.hidden = true; this.h.setMenu(false); }
    if (this.s.step === 'intro' || this.s.step === 'encerclement') { this.s.step = 'clans'; void this.spawnChiefs(true).catch(() => {}); }
    this.resume();
  }
  private trustWord(v: number) { return v >= 30 ? 'grande' : v >= 10 ? 'naissante' : v > -10 ? 'prudente' : 'méfiante'; }

  // 4 · Nomades
  private nomades() {
    const n = this.npcs.nomades!;
    n.face = this.h.player.pos.clone();
    this.say([
      { who: 'Iloë', emo: 'joie', text: 'Alors c’est toi, l’étoile tombée ! Les Nomades passent partout et ne restent nulle part.' },
      { who: 'Iloë', emo: 'calme', text: 'Les trois clans se disputent cette vallée depuis toujours. Toi, tu es au milieu.' },
      { who: 'Iloë', emo: 'tristesse', text: 'Écoute bien : sous les ruines de la balise, quelque chose dort. Des êtres comme ceux qui t’ont fabriqué.' },
      { who: 'R-12', r12: true, thought: true, text: 'Des humains ? Ici ? La balise… Ilse voulait l’atteindre.' },
      { who: 'Iloë', emo: 'calme', text: 'Va voir le cristal de la balise. Il garde des voix. Peut-être la tienne.' },
    ], () => { this.trust('nomades', 15); this.unlock('nomades'); this.unlock('balise'); this.s.step = 'ilse'; this.resume(); this.h.save('rencontre des Nomades'); });
  }
  // 5 · le souvenir d'Ilse
  private async ilseScene() {
    this.busy = true;
    const p = await buildMemory(0, 0, () => this.h.camera.position);
    this.add(p.group);
    const n = new NPC(p, 'Ilse', this.h.terrain);
    const a = Math.atan2(this.h.player.pos.x - BEACON.x, this.h.player.pos.z - BEACON.y);
    n.place(BEACON.x + Math.sin(a) * 5, BEACON.y + Math.cos(a) * 5, a);
    n.face = this.h.player.pos.clone();
    p.replay?.(0);
    this.ilse = n;
    const me = this.h.player.pos.clone();
    this.cut = () => { const mid = n.pos.clone().lerp(me, 0.5); const side = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(5.5); this.h.setCam(mid.clone().add(side).add(new THREE.Vector3(0, 1.8, 0)), mid.add(new THREE.Vector3(0, 1.2, 0))); };
    setTimeout(() => this.say([
      { who: 'R-12', r12: true, thought: true, text: 'Le cristal répond au scanner… une silhouette d’or se forme.' },
      { who: 'Ilse', emo: 'joie', text: 'R-12… Si tu entends ceci, c’est que tu as réussi à descendre.' },
      { who: 'Ilse', emo: 'tristesse', text: 'Nous n’avons pas pu rejoindre la balise. Mais toi, tu es là.' },
      { who: 'Ilse', emo: 'calme', text: 'Prends soin d’eux. De tous. Même de ceux qui ont peur de toi.' },
      { who: 'R-12', r12: true, text: 'Je te le promets, Ilse.' },
    ], () => {
      p.vanish?.();
      setTimeout(() => {
        n.dispose(); this.ilse = null;
        this.cut = null; this.h.setCam(null); this.busy = false;
        this.s.step = 'conseil'; this.resume(); this.h.save('souvenir d’Ilse');
        this.h.toast('Le premier conseil', 'Les chefs t’attendent au QG.');
        void this.gatherAtHQ();
      }, 3200);
    }), 4600);
  }
  private async gatherAtHQ() {
    const spots: [Clan, number, number][] = [['racines', -3, 12], ['hauteurs', 0, 13], ['eaux', 3, 12], ['nomades', 6, 11]];
    for (const [c, dx, dz] of spots) {
      const n = this.npcs[c] ?? await this.makeChief(c);
      n.emotion = 'calme';
      n.goTo(HQ.x + dx, HQ.z + dz, 3.4, () => { n.face = new THREE.Vector3(HQ.x, 0, HQ.z); });
    }
  }
  // 6 · le premier conseil
  private conseil() {
    this.busy = true;
    const T = this.s.trust;
    // les chefs arrivés trop loin sont replacés devant la capsule
    const spots: [Clan, number, number][] = [['racines', -3, 12], ['hauteurs', 0, 13], ['eaux', 3, 12], ['nomades', 6, 11]];
    for (const [c, dx, dz] of spots) { const n = this.npcs[c]; if (n) { n.place(HQ.x + dx, HQ.z + dz, Math.PI); n.face = new THREE.Vector3(HQ.x + 0.5, 0, HQ.z + 8); } }
    const cam = new THREE.Vector3(HQ.x + 1.5, 0, HQ.z + 4.5); cam.y = this.h.terrain.heightAt(cam.x, cam.z) + 2.3;
    const look = new THREE.Vector3(HQ.x + 1.5, this.h.terrain.heightAt(HQ.x, HQ.z + 12) + 1.4, HQ.z + 12);
    this.cut = () => this.h.setCam(cam, look);
    const tone = (v: number): Emotion => (v >= 20 ? 'joie' : v >= 0 ? 'calme' : 'colere');
    this.say([
      { who: 'Méva', emo: tone(T.eaux), text: 'Nous voilà réunis devant ta capsule. Ça n’était pas arrivé depuis longtemps : les trois clans ensemble.' },
      { who: 'Korrun', emo: tone(T.hauteurs), text: T.hauteurs >= 20 ? 'Le coureur a gagné le droit d’être écouté.' : 'J’écoute. Mais je n’ai encore rien promis.' },
      { who: 'Ysalé', emo: tone(T.racines), text: T.racines >= 20 ? 'Il a soigné nos arbres. Je lui fais confiance.' : 'La forêt attend encore de te connaître.' },
      { who: 'Iloë', emo: 'calme', text: 'Et les Nomades regarderont. Nous racontons partout ce que nous voyons.' },
      { who: 'R-12', r12: true, text: 'Je ne suis pas venu pour régner. Mais je peux vous aider à décider ensemble, et réparer ce qui se casse.' },
      { who: 'Méva', emo: 'respect', text: 'Alors chaque jour, tu nous écouteras. L’écran de lumière de ta capsule sera notre table.' },
    ], () => {
      this.cut = null; this.h.setCam(null); this.busy = false;
      this.s.step = 'libre'; this.s.villagesDay = this.h.getDay() + 2; this.resume(); this.h.save('premier conseil');
      this.h.toast('Mode gouverner', 'L’écran de gouverneur du QG est ouvert. Les chefs sont rentrés chez eux : va les voir quand tu veux.');
      for (const c of ['racines', 'hauteurs', 'eaux', 'nomades'] as Clan[]) { const n = this.npcs[c]; const pl = PLACES[CHIEF[c].home]; n?.goTo(pl.x, pl.z, 3.2, () => { n.face = new THREE.Vector3(HQ.x, 0, HQ.z); }); }
    });
  }

  // ---------- boucle ----------
  update(dt: number, t: number) {

    const pl = this.h.player;
    // R-12 reste jouable pendant les dialogues ; il n'est retenu que pendant les courtes scènes et les choix
    pl.controllable = !this.busy && !this.choosing;
    // sécurité : une scène ne retient jamais R-12 plus de 90 s sans texte ni choix
    this.stuck = this.busy && !this.lines.length && !this.choosing ? this.stuck + dt : 0;
    if (this.stuck > 90) this.release();
    if (this.s.step === 'intro' && !this.busy && !this.loading && t > 2 && !this.h.hq.contains(pl.pos)) this.encircle().catch((e) => { console.error(e); this.release(); });
    if (this.lines.length) {
      this.lineT -= dt;
      const inp = this.h.input;
      if (this.lineT <= 0 || inp.wasPressed('interact') || (this.busy && inp.wasPressed('jump'))) this.next();
    }
    if (this.race) this.raceUpdate(dt);
    this.cut?.(dt, t);
    const cam = this.h.camera.position;
    for (const n of Object.values(this.npcs)) {
      if (!n) continue;
      if (this.s.step !== 'intro' && !this.busy && !n.target && n.pos.distanceTo(pl.pos) < 7) n.face = pl.pos.clone();
      n.update(dt, t, cam);
    }
    for (const n of this.extras) n.update(dt, t, cam);
    // villages : apparition, annonce, habitants
    const est = this.established;
    if (est !== this.wasEstablished) {
      this.wasEstablished = est; this.h.villages(est);
      if (est && !this.s.villagesSeen) { this.s.villagesSeen = true; this.h.toast('Les villages sont établis', 'Les Racines, les Hauteurs, les Eaux et les Nomades ont fini de bâtir. Le vrai gouvernement commence.'); this.resume(); this.h.save('villages établis'); }
      else if (est) this.resume();
    }
    if (est) { void this.villageLife(); for (const n of this.villagers) { this.wander(n); n.update(dt, t, cam); } }
    this.ilse?.update(dt, t, cam);
    for (const m of this.markers) { m.rotation.y += dt; }
    // losange d'objectif
    const g = this.busy ? null : this.goal();
    if (g) {
      g.y = this.h.terrain.heightAt(g.x, g.z) + 2.2;
      const p = g.clone().project(this.h.camera);
      const w = innerWidth, hh = innerHeight;
      let x = (p.x * 0.5 + 0.5) * w, y = (-p.y * 0.5 + 0.5) * hh;
      if (p.z > 1) { x = w - x; y = hh - 60; }
      x = THREE.MathUtils.clamp(x, 40, w - 40); y = THREE.MathUtils.clamp(y, 80, hh - 120);
      this.markEl.style.transform = `translate(${x}px, ${y}px)`;
      (this.markEl.querySelector('span') as HTMLElement).textContent = `${Math.round(Math.hypot(g.x - pl.pos.x, g.z - pl.pos.z))} m`;
      this.markEl.classList.add('show');
    } else this.markEl.classList.remove('show');
  }
}
