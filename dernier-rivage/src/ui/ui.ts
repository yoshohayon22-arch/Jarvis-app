import { CONFIG, itemDef, type ItemId, type RecipeId } from '../core/config';
import type { Input } from '../core/input';
import type { SaveMeta } from '../core/save';
import type { GameState, QualitySetting } from '../core/state';
import { dayNumber, formatHour, moonName } from '../core/time';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/** Tout ce qui apparaît brièvement à l'écran : pensées, alertes, invites. Aucun affichage permanent. */
export class Hud {
  private thoughts: string[] = [];
  private thoughtTimer = 0; private showing = false;
  private alertTimer = 0; private boltTimer = 0;
  private drops: { x: number; y: number; r: number; v: number; life: number }[] = [];
  private ctx: CanvasRenderingContext2D;
  private gouttes = $<HTMLCanvasElement>('gouttes');
  private dropAcc = 0;

  constructor() {
    this.ctx = this.gouttes.getContext('2d')!;
    const resize = () => { this.gouttes.width = innerWidth / 2; this.gouttes.height = innerHeight / 2; };
    addEventListener('resize', resize); resize();
  }

  think(text: string): void { if (!this.thoughts.includes(text)) this.thoughts.push(text); }
  alert(text: string, level: 'info' | 'danger'): void {
    const el = $('alerte');
    el.textContent = text; el.className = `visible ${level === 'danger' ? 'danger' : ''}`;
    this.alertTimer = 4.5;
  }
  /** Bolt a bipé : la montre affiche brièvement la traduction. */
  bolt(text: string, color: string): void {
    const el = $('bolt');
    el.querySelector('span')!.textContent = text; el.style.setProperty('--mood', color); el.classList.add('visible');
    this.boltTimer = 3.5 + text.length * 0.05;
  }
  /** Roue d'ordres : affichée tant que la touche est tenue. */
  wheel(labels: string[] | null, selected = -1): void {
    const el = $('roue');
    if (!labels) { el.classList.remove('visible'); return; }
    const html = labels.map((l, i) => {
      const a = (i / labels.length) * Math.PI * 2;
      return `<span class="${i === selected ? 'cible' : ''}" style="left:${Math.round(Math.sin(a) * 118)}px;top:${Math.round(-Math.cos(a) * 118)}px"><small>${i + 1}</small>${esc(l)}</span>`;
    }).join('') + '<em style="left:0;top:0">BOLT</em>';
    if (el.innerHTML !== html) el.innerHTML = html;
    el.classList.add('visible');
  }
  /** Une invite, éventuellement suivie d'une seconde action possible au même endroit. */
  prompt(key: string | null, text = '', key2 = '', text2 = ''): void {
    const el = $('invite');
    if (!key) { el.classList.remove('visible'); return; }
    const html = (text ? `<kbd>${esc(key)}</kbd>${esc(text)}` : '') + (text2 ? `<span class="sep"></span><kbd>${esc(key2)}</kbd>${esc(text2)}` : '');
    if (el.innerHTML !== html) el.innerHTML = html;
    el.classList.add('visible');
  }
  gesture(label: string | null, progress = 0): void {
    const el = $('geste');
    if (!label) { el.classList.remove('visible'); return; }
    el.querySelector('span')!.textContent = label;
    el.style.setProperty('--p', `${Math.round(progress * 100)}%`);
    el.classList.add('visible');
  }
  breath(ratio: number | null): void {
    const el = $('souffle');
    if (ratio === null) { el.classList.remove('visible'); return; }
    el.style.setProperty('--p', `${Math.round(ratio * 100)}%`); el.classList.add('visible');
  }
  veil(opacity: number, seconds = 2.5): void { const v = $('voile'); v.style.transitionDuration = `${seconds}s`; v.style.opacity = String(opacity); }
  eyelids(state: 'fermees' | 'mi-closes' | 'ouvertes'): void { $('paupieres').className = state === 'fermees' ? '' : state; }

  /** Effets plein écran liés à l'état du corps. */
  body(health: number, underwater: boolean, dizzy: number, rain: number, dt: number): void {
    $('vignette').style.opacity = String(Math.max(0, Math.min(0.85, (40 - health) / 40)));
    $('sous-eau').style.opacity = underwater ? '1' : '0';
    $('jeu').style.filter = dizzy > 0.05 ? `blur(${(dizzy * 3).toFixed(1)}px) saturate(${(1 - dizzy * 0.4).toFixed(2)})` : '';
    this.rainDrops(underwater ? 0 : rain, dt);
  }

  private rainDrops(rain: number, dt: number): void {
    this.gouttes.style.opacity = rain > 0.05 ? '1' : '0';
    if (rain < 0.02 && !this.drops.length) return;
    const c = this.ctx, w = this.gouttes.width, h = this.gouttes.height;
    this.dropAcc += rain * dt * 9;
    while (this.dropAcc > 1) { this.dropAcc--; this.drops.push({ x: Math.random() * w, y: Math.random() * h, r: 2 + Math.random() * 5, v: 4 + Math.random() * 26, life: 1.6 + Math.random() * 2 }); }
    c.clearRect(0, 0, w, h);
    for (const d of this.drops) {
      d.life -= dt; d.y += d.v * dt * (d.r / 4);
      const a = Math.min(1, d.life) * 0.5;
      const g = c.createRadialGradient(d.x - d.r * 0.3, d.y - d.r * 0.3, 0, d.x, d.y, d.r);
      g.addColorStop(0, `rgba(255,255,255,${a * 0.9})`); g.addColorStop(0.5, `rgba(200,220,235,${a * 0.25})`); g.addColorStop(1, `rgba(20,30,40,${a * 0.35})`);
      c.fillStyle = g; c.beginPath(); c.ellipse(d.x, d.y, d.r * 0.85, d.r * 1.15, 0, 0, 6.283); c.fill();
    }
    this.drops = this.drops.filter((d) => d.life > 0 && d.y < h + 10);
  }

  update(dt: number): void {
    const el = $('pensee');
    this.thoughtTimer -= dt;
    if (this.showing && this.thoughtTimer <= 0) { el.classList.remove('visible'); this.showing = false; this.thoughtTimer = 1.1; }
    else if (!this.showing && this.thoughtTimer <= 0 && this.thoughts.length) {
      const t = this.thoughts.shift()!;
      el.textContent = t; el.classList.add('visible'); this.showing = true;
      this.thoughtTimer = 3.2 + t.length * 0.055;
    }
    if (this.alertTimer > 0 && (this.alertTimer -= dt) <= 0) $('alerte').classList.remove('visible');
    if (this.boltTimer > 0 && (this.boltTimer -= dt) <= 0) $('bolt').classList.remove('visible');
  }
}

export interface WatchActions {
  consume(item: ItemId): void;
  save(): void;
  sleep(): void;
  setQuality(q: QualitySetting): void;
  quit(): void;
  weatherLabel(): string;
  qualityLabel(): string;
  canSleep(): boolean;
  /** recettes connues, avec l'état des matériaux */
  recipes(): { id: RecipeId; nom: string; aide: string; besoin: string; ok: boolean }[];
  craft(id: RecipeId): void;
  carry(): string;
  tools(): { nom: string; usure: number }[];
  freshness(item: ItemId, reserve: boolean): number | null;
  /** la réserve de l'abri, si on se tient dessous */
  reserve(): { label: string } | null;
  deposit(item: ItemId): void;
  withdraw(item: ItemId): void;
  /** état de Bolt, ou ce qu'il reste à faire pour le remettre en marche */
  bolt(): { actif: true; energie: number; ordre: string; lampe: string; soute: string; messages: string[] } | { actif: false; etat: string; manque: string[] };
  /** image de la carte dressée par Bolt, ou null s'il n'y en a pas encore */
  map(): string | null;
}

const TABS = ['État', 'Sac', 'Atelier', 'Bolt', 'Carte', 'Journal', 'Système'] as const;

/** La montre : seule interface complète du jeu. L'ouvrir met le jeu en pause. */
export class Watch {
  open = false;
  private tab = 0; private focus = 0; private note = '';

  constructor(private getState: () => GameState, private actions: WatchActions, private input: Input) {
    $('montre').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.dataset.tab) { this.tab = Number(b.dataset.tab); this.focus = 0; this.note = ''; this.render(); }
      else if (b.dataset.act) this.act(b.dataset.act);
    });
  }

  show(): void { this.open = true; this.focus = 0; this.note = ''; $('montre').hidden = false; this.render(); }
  hide(): void { this.open = false; $('montre').hidden = true; }
  message(text: string): void { this.note = text; if (this.open) this.render(); }

  private act(a: string): void {
    const [kind, arg] = a.split(':');
    if (kind === 'use') this.actions.consume(arg as ItemId);
    else if (kind === 'craft') this.actions.craft(arg as RecipeId);
    else if (kind === 'put') this.actions.deposit(arg as ItemId);
    else if (kind === 'take') this.actions.withdraw(arg as ItemId);
    else if (kind === 'save') this.actions.save();
    else if (kind === 'sleep') this.actions.sleep();
    else if (kind === 'quit') this.actions.quit();
    else if (kind === 'q') this.actions.setQuality(arg === 'auto' ? 'auto' : (Number(arg) as QualitySetting));
    if (this.open) this.render();
  }

  /** Navigation à la manette et au clavier. */
  update(): void {
    if (!this.open) return;
    const nav = this.input.nav();
    const buttons = [...$('page').querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    if (nav.x) { this.tab = (this.tab + nav.x + TABS.length) % TABS.length; this.focus = 0; this.note = ''; this.render(); return; }
    if (nav.y && buttons.length) { this.focus = (this.focus + nav.y + buttons.length) % buttons.length; this.render(); return; }
    if (this.input.confirmPressed && buttons[this.focus]) this.act(buttons[this.focus].dataset.act ?? '');
  }

  render(): void {
    const s = this.getState(), g = s.gauges;
    $('onglets').innerHTML = TABS.map((t, i) => `<button data-tab="${i}" class="${i === this.tab ? 'actif' : ''}">${t}</button>`).join('');
    const bar = (name: string, v: number) => `<div class="jauge ${v < 25 ? 'bas' : ''}"><span>${name}</span><i><b style="width:${Math.round(v)}%"></b></i><span>${Math.round(v)}</span></div>`;
    let html = '';
    if (this.tab === 0) {
      html = `<div class="heure">${formatHour(s.time)}</div>
        <div class="ligne"><span>Jour ${dayNumber(s.time)}</span><span>${esc(this.actions.weatherLabel())}</span><span>${moonName(s.time)}</span></div>
        ${bar('Santé', g.sante)}${bar('Faim', g.faim)}${bar('Soif', g.soif)}${bar('Énergie', g.energie)}
        <div class="ligne"><span>Charge portée</span><span>${esc(this.actions.carry())}</span></div>`;
    } else if (this.tab === 1) {
      const state = (item: ItemId, reserve: boolean) => {
        const f = this.actions.freshness(item, reserve);
        return f === null ? '' : f < 0.25 ? ' — à manger vite' : f < 0.6 ? ' — mûr' : ' — frais';
      };
      const entries = Object.entries(s.inventory) as [ItemId, number][];
      const tools = this.actions.tools();
      const reserve = this.actions.reserve();
      html = `<div class="ligne"><span>Sac</span><span>${esc(this.actions.carry())}</span></div>`;
      html += tools.map((t) => `<div class="jauge ${t.usure < 0.2 ? 'bas' : ''}"><span>${esc(t.nom)}</span><i><b style="width:${Math.round(t.usure * 100)}%"></b></i><span>${Math.round(t.usure * 100)}</span></div>`).join('');
      html += entries.length ? entries.map(([id, n]) => {
        const d = itemDef(id);
        return `<button class="bouton" data-act="use:${id}" ${d.verbe ? '' : 'disabled'}>${esc(d.nom)} × ${n}${state(id, false)}<small>${esc(d.verbe || d.aide || '')}</small></button>`;
      }).join('') : '<p class="note">Rien dans le sac.</p>';
      if (reserve) {
        html += `<div class="ligne titre"><span>Réserve de l'abri</span><span>${esc(reserve.label)}</span></div>`;
        html += entries.filter(([id]) => id !== 'pourri').map(([id, n]) => `<button class="bouton" data-act="put:${id}">Ranger : ${esc(itemDef(id).nom.toLowerCase())} × ${n}<small>↓</small></button>`).join('');
        const stored = Object.entries(s.reserve) as [ItemId, number][];
        html += stored.length ? stored.map(([id, n]) => `<button class="bouton" data-act="take:${id}">Reprendre : ${esc(itemDef(id).nom.toLowerCase())} × ${n}${state(id, true)}<small>↑</small></button>`).join('') : '<p class="note">La réserve est vide. Ce qui y est rangé ne se perd pas.</p>';
      } else html += '<p class="note">Sous mon abri, je pourrai ranger des affaires à la réserve.</p>';
    } else if (this.tab === 2) {
      const b = this.actions.bolt();
      html = `<p class="note">${b.actif ? 'Ce que je sais fabriquer, et les plans transmis par Bolt.' : 'Ce que je sais fabriquer de mes mains.'}</p>` + this.actions.recipes().map((r) =>
        `<button class="bouton recette" data-act="craft:${r.id}" ${r.ok ? '' : 'disabled'}>${esc(r.nom)}<small>${esc(r.aide)}</small><em>${esc(r.besoin)}</em></button>`).join('');
    } else if (this.tab === 3) {
      const b = this.actions.bolt();
      if (b.actif) {
        html = `<div class="ligne"><span>Unité BOLT</span><span>${esc(b.ordre)}</span><span>${esc(b.lampe)}</span></div>
          <div class="jauge ${b.energie < 15 ? 'bas' : ''}"><span>Batterie</span><i><b style="width:${Math.round(b.energie)}%"></b></i><span>${Math.round(b.energie)}</span></div>
          <div class="ligne"><span>Soute</span><span>${esc(b.soute)}</span></div>
          <div class="journal">${b.messages.length ? b.messages.map((m) => `<p>&gt; ${esc(m)}</p>`).join('') : '<p class="note">Aucun message.</p>'}</div>
          <p class="note">${esc(this.input.label('ordres'))} maintenu : roue d'ordres. Près de lui : manivelle et soute.</p>`;
      } else {
        html = `<p>&gt; ${esc(b.etat)}</p>` + (b.manque.length ? `<p class="note">Pièces manquantes : ${esc(b.manque.join(', '))}.</p>` : '') + '<p class="note">La montre attend un appareil à appairer.</p>';
      }
    } else if (this.tab === 4) {
      const img = this.actions.map();
      html = img ? `<img class="carte" src="${img}" alt="Carte de l'île" /><p class="note">Relevés de Bolt. ▲ moi · ● Bolt · ■ camp · ✕ épave</p>`
        : '<p>&gt; Cartographie indisponible.</p><p class="note">Aucun relevé de terrain en mémoire. Il faudrait un capteur pour dresser la carte.</p>';
    } else if (this.tab === 5) {
      html = `<div class="journal">${s.journal.length ? s.journal.slice(-12).reverse().map((j) => `<p>${esc(j.text)}</p>`).join('') : '<p class="note">Le journal est vide.</p>'}</div>`;
    } else {
      const q = s.quality;
      html = `<button class="bouton" data-act="save">Sauvegarder<small>automatique toutes les ${Math.round(CONFIG.save.autosaveSeconds / 60 * 10) / 10} min</small></button>
        <button class="bouton" data-act="sleep" ${this.actions.canSleep() ? '' : 'disabled'}>Dormir ici<small>jusqu'au matin</small></button>
        <button class="bouton" data-act="q:${q === 'auto' ? 0 : q === 3 ? 'auto' : (q as number) + 1}">Qualité graphique<small>${esc(this.actions.qualityLabel())}</small></button>
        <button class="bouton" data-act="quit">Sauvegarder et revenir au menu</button>`;
    }
    if (this.note) html += `<p class="note">&gt; ${esc(this.note)}</p>`;
    $('page').innerHTML = html;
    const buttons = [...$('page').querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    this.focus = Math.min(this.focus, Math.max(0, buttons.length - 1));
    if (this.input.usingGamepad) buttons[this.focus]?.classList.add('cible');
    $('aide-montre').textContent = this.input.usingGamepad ? '◀ ▶ pages · ▲ ▼ choisir · A / ✕ valider · Y / △ fermer' : 'Flèches ou souris · Entrée : valider · Tab : fermer';
  }
}

export class Menu {
  private focus = 0;
  private metas: (SaveMeta | null)[] = [];
  onStart: (slot: number, fresh: boolean) => void = () => {};
  onDelete: (slot: number) => void = () => {};
  visible = true; ready = false;

  constructor(private input: Input) {
    $('emplacements').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b || !this.ready) return;
      const slot = Number(b.dataset.slot);
      if (b.dataset.del) this.onDelete(slot); else this.onStart(slot, !this.metas[slot - 1]);
    });
  }

  setReady(): void { this.ready = true; $('chargement').textContent = ''; }
  status(text: string): void { $('chargement').textContent = text; }
  show(): void { this.visible = true; $('menu').classList.remove('cache'); }
  hide(): void { this.visible = false; $('menu').classList.add('cache'); }

  setSaves(metas: (SaveMeta | null)[]): void { this.metas = metas; this.render(); }

  private render(): void {
    $('emplacements').innerHTML = this.metas.map((m, i) => {
      const cls = this.input.usingGamepad && i === this.focus ? 'cible' : '';
      return m
        ? `<div class="emplacement"><button data-slot="${i + 1}" class="${cls}">Continuer — Jour ${m.day}<small>${new Date(m.savedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></button><button data-slot="${i + 1}" data-del="1" title="Effacer">Effacer</button></div>`
        : `<div class="emplacement"><button data-slot="${i + 1}" class="${cls}">Nouvelle partie<small>Emplacement ${i + 1}</small></button></div>`;
    }).join('');
  }

  update(): void {
    if (!this.visible || !this.ready) return;
    const nav = this.input.nav();
    if (nav.y) { this.focus = (this.focus + nav.y + this.metas.length) % this.metas.length; this.render(); }
    if (this.input.usingGamepad && this.input.confirmPressed) this.onStart(this.focus + 1, !this.metas[this.focus]);
  }
}
