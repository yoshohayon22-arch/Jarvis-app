// Chef d'orchestre : écran titre, menus, chargement des missions, boucle de jeu,
// pause, plan de mission, affichage de débogage.

import { Graphics } from './Graphics';
import { Input } from './Input';
import { Audio } from './Audio';
import { Session } from './Session';
import { settings, type TimeOfDay } from './Settings';
import { Hud, type MapRoom } from '../ui/Hud';
import { MenuStack, type MenuDef } from '../ui/Menu';
import { Loading } from '../ui/Loading';
import { PS, hint } from '../ui/Icons';
import { listMissions } from '../missions/registry';
import dialogues from '../data/dialogues.json';

type DialogueLine = { speaker: string; text: string };
const LINES = dialogues.lines as Record<string, DialogueLine>;
const SPEAKERS = dialogues.speakers as Record<string, string>;

export class Game {
  readonly gfx: Graphics;
  readonly input: Input;
  readonly audio = new Audio();
  readonly hud: Hud;
  readonly menus: MenuStack;
  readonly loading: Loading;
  session: Session | null = null;
  private title: HTMLElement;
  private paused = false;
  private mapOpen = false;
  private last = performance.now();
  private fps = 60;
  private frameMs = 16;
  /** Mode capture d'écran (outil de vérification visuelle) : pas d'UI. */
  readonly shots = new URLSearchParams(location.search).has('shots');

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.gfx = new Graphics(canvas);
    this.gfx.renderer.info.autoReset = false;
    this.input = new Input(canvas);
    this.hud = new Hud(ui);
    const menuRoot = document.createElement('div');
    menuRoot.className = 'menus';
    ui.appendChild(menuRoot);
    this.menus = new MenuStack(menuRoot);
    this.menus.onSound = (k) => this.audio.click(k === 'select' ? 1.4 : k === 'back' ? 0.8 : 1.8, k === 'move' ? 0.08 : 0.16);
    this.loading = new Loading(ui);
    this.title = document.createElement('div');
    this.title.className = 'title-screen';
    this.title.innerHTML = `
      <div class="title-art"></div>
      <div class="title-block">
        <div class="kicker">Sunset City — 1962</div>
        <h1>Sunset City<br><em>Heist</em></h1>
        <p class="tagline">Johnny Ace. Un costume sombre, des gants de cuir, et la ville entière à dévaliser.</p>
      </div>`;
    ui.prepend(this.title);

    // Un geste est nécessaire pour l'audio et le verrouillage de la souris.
    const unlock = () => this.audio.unlock();
    addEventListener('pointerdown', unlock);
    addEventListener('keydown', unlock);
    canvas.addEventListener('click', () => {
      if (this.session && !this.paused && !this.mapOpen) this.input.requestPointerLock();
    });
    settings.onChange((s) => {
      this.gfx.setMode(s.quality);
      this.session?.view.setFov(s.fov);
      if (this.session) {
        this.session.player.camera.fov = s.fov;
        this.session.player.camera.updateProjectionMatrix();
      }
    });
    addEventListener('resize', () => this.session?.view.resize());
  }

  start(): void {
    const q = new URLSearchParams(location.search);
    const mission = q.get('mission');
    if (mission || this.shots) {
      this.startMission(mission ?? listMissions()[0].id, (q.get('time') as TimeOfDay) ?? 'day', q.get('entry') ?? undefined);
    } else this.showTitle();
    requestAnimationFrame((t) => this.frame(t));
  }

  // --- Écrans ---------------------------------------------------------------

  private showTitle(): void {
    this.title.classList.add('visible');
    this.hud.show(false);
    this.menus.clear();
    const missions = listMissions();
    this.menus.push({
      title: 'Menu principal',
      className: 'title-menu',
      items: [
        ...missions.map((m) => ({
          kind: 'action' as const,
          label: m.title,
          sub: `Mission ${m.order} · ${m.location}`,
          run: () => this.chooseTime(m.id),
        })),
        { kind: 'action', label: 'Options', run: () => this.menus.push(this.optionsMenu()) },
        { kind: 'action', label: 'Commandes', run: () => this.menus.push(this.controlsMenu()) },
      ],
    });
  }

  private chooseTime(id: string): void {
    const m = listMissions().find((x) => x.id === id)!;
    this.menus.push({
      kicker: `Mission ${m.order}`,
      title: m.title,
      footer: `<p class="brief">${m.objective}</p>`,
      back: () => this.menus.pop(),
      items: (['day', 'night'] as TimeOfDay[]).map((t) => ({
        kind: 'action' as const,
        label: t === 'day' ? 'De jour' : 'De nuit',
        sub: m.times[t].label,
        run: () => this.startMission(id, t),
      })),
    });
  }

  private optionsMenu(): MenuDef {
    const s = settings;
    return {
      kicker: 'Réglages',
      title: 'Options',
      back: () => this.menus.pop(),
      items: [
        {
          kind: 'choice', label: 'Rendu',
          options: [{ value: 'quality', label: 'Qualité' }, { value: 'performance', label: 'Performance' }],
          get: () => s.value.quality, set: (v) => s.set('quality', v as 'quality' | 'performance'),
        },
        { kind: 'slider', label: 'Sensibilité horizontale', min: 1, max: 10, step: 1, get: () => s.value.sensitivityX, set: (v) => s.set('sensitivityX', v) },
        { kind: 'slider', label: 'Sensibilité verticale', min: 1, max: 10, step: 1, get: () => s.value.sensitivityY, set: (v) => s.set('sensitivityY', v) },
        {
          kind: 'slider', label: 'Zone morte des sticks', min: 0.02, max: 0.3, step: 0.02,
          get: () => s.value.deadzone, set: (v) => s.set('deadzone', v), fmt: (v) => `${Math.round(v * 100)} %`,
        },
        { kind: 'toggle', label: 'Inverser l’axe vertical', get: () => s.value.invertY, set: (v) => s.set('invertY', v) },
        { kind: 'toggle', label: 'Aide à la visée légère', get: () => s.value.aimAssist, set: (v) => s.set('aimAssist', v) },
        {
          kind: 'toggle', label: 'Vibrations', get: () => s.value.vibration,
          set: (v) => { s.set('vibration', v); if (v) this.input.rumble(0.4, 0.6, 180); },
        },
        { kind: 'toggle', label: 'Sous-titres', get: () => s.value.subtitles, set: (v) => s.set('subtitles', v) },
        { kind: 'slider', label: 'Champ de vision', min: 60, max: 90, step: 2, get: () => s.value.fov, set: (v) => s.set('fov', v), fmt: (v) => `${v}°` },
        {
          kind: 'slider', label: 'Volume', min: 0, max: 1, step: 0.1,
          get: () => s.value.masterVolume, set: (v) => s.set('masterVolume', v), fmt: (v) => `${Math.round(v * 100)} %`,
        },
        { kind: 'toggle', label: 'Infos de débogage', get: () => s.value.showDebug, set: (v) => s.set('showDebug', v) },
      ],
    };
  }

  private controlsMenu(): MenuDef {
    const row = (icon: string, label: string, soon = false) => ({
      kind: 'action' as const,
      label: `<span class="ctl">${icon}</span>${label}${soon ? ' <i class="soon">bientôt</i>' : ''}`,
      run: () => {},
    });
    return {
      kicker: 'Manette PS5',
      title: 'Commandes',
      className: 'controls',
      back: () => this.menus.pop(),
      footer: '<p class="brief">Clavier : ZQSD / WASD, souris, Maj courir, C s’accroupir, F lampe, Tab plan, Échap pause, F3 débogage.</p>',
      items: [
        row(PS.stick('L'), 'Se déplacer'),
        row(PS.stick('R'), 'Regarder'),
        row(PS.stick('L3'), 'Courir (maintenir)'),
        row(PS.cross, 'Sauter / escalader'),
        row(PS.circle, 'S’accroupir'),
        row(PS.dpad('up'), 'Lampe torche'),
        row(PS.touchpad, 'Plan de la mission'),
        row(PS.options, 'Pause'),
        row(PS.pill('Créer'), 'Infos de débogage'),
        row(PS.square, 'Interagir', true),
        row(PS.pill('L2') + PS.pill('R2'), 'Viser / tirer', true),
        row(PS.pill('L1') + PS.pill('R1'), 'Gadget / lancer', true),
        row(PS.triangle, 'Changer d’arme', true),
        row(PS.stick('R3'), 'Mêlée', true),
        row(PS.dpad('left') + PS.dpad('right'), 'Se pencher', true),
        row(PS.dpad('down'), 'Poser le sac', true),
      ],
    };
  }

  private pauseMenu(): void {
    if (!this.session) return;
    this.paused = true;
    this.input.releasePointerLock();
    this.menus.push({
      kicker: this.session.data.title,
      title: 'Pause',
      back: () => this.resume(),
      footer: `<p class="brief">${this.session.data.objective}</p>`,
      items: [
        { kind: 'action', label: 'Reprendre', run: () => this.resume() },
        { kind: 'action', label: 'Options', run: () => this.menus.push(this.optionsMenu()) },
        { kind: 'action', label: 'Commandes', run: () => this.menus.push(this.controlsMenu()) },
        { kind: 'action', label: 'Recommencer la mission', run: () => this.restart() },
        { kind: 'action', label: 'Quitter la mission', run: () => this.quitMission() },
      ],
    });
  }

  private resume(): void {
    this.menus.clear();
    this.paused = false;
    this.input.requestPointerLock();
  }

  // --- Missions -------------------------------------------------------------

  async startMission(id: string, time: TimeOfDay, entry?: string): Promise<void> {
    this.menus.clear();
    this.title.classList.remove('visible');
    this.session?.dispose();
    this.session = null;
    const s = new Session(this.gfx, this.input, this.audio, {
      missionId: id, time, entry,
      onProgress: (r, l) => {
        this.loading.progress(r, l);
        if (this.shots) console.info(`[chargement] ${(r * 100).toFixed(0)} % ${l} (${(performance.now() / 1000).toFixed(0)} s)`);
      },
    });
    this.loading.show(s.data, time);
    try {
      await s.load();
    } catch (e) {
      console.error(e);
      this.loading.error(String((e as Error).message ?? e));
      return;
    }
    this.session = s;
    this.paused = false;
    s.view.setFov(settings.value.fov);
    const q = new URLSearchParams(location.search);
    const cam = q.get('cam');
    if (cam) s.viewpoint(cam);
    if (q.has('lamp')) s.view.toggleLamp();
    // Outils de capture d'écran.
    const w = window as unknown as Record<string, unknown>;
    w.__setCam = (name: string) => s.viewpoint(name);
    w.__lamp = () => s.view.toggleLamp();
    w.__session = s;

    this.loading.hide();
    if (this.shots) {
      this.hud.show(false);
      return;
    }
    this.hud.show(true);
    this.audio.startAmbience(time === 'night');
    setTimeout(() => this.hud.flashObjective(s.data.objective), 900);
    this.hud.toast(`${hint(PS.touchpad, 'Plan')} ${hint(PS.dpad('up'), 'Lampe')} ${hint(PS.options, 'Pause')}`, 7000);
    this.playLines(time === 'night' ? ['johnny.villa.night.intro.01', ...(s.data.intro ?? []).slice(1)] : s.data.intro ?? [], 1600);
  }

  private restart(): void {
    const s = this.session;
    if (s) this.startMission(s.opts.missionId, s.opts.time, s.opts.entry);
  }

  private quitMission(): void {
    this.session?.dispose();
    this.session = null;
    this.paused = false;
    this.mapOpen = false;
    this.hud.showMap(false, [], '');
    this.input.releasePointerLock();
    this.showTitle();
  }

  /** Joue une suite de répliques (voix si le fichier existe, sous-titres sinon). */
  private async playLines(ids: string[], delay = 0): Promise<void> {
    await new Promise((r) => setTimeout(r, delay));
    for (const id of ids) {
      const line = LINES[id];
      if (!line || !this.session) continue;
      const dur = (await this.audio.playVoice(id)) ?? Math.max(2.2, line.text.split(' ').length / 2.6);
      this.hud.subtitleLine(SPEAKERS[line.speaker] ?? line.speaker, line.text, dur + 0.4);
      await new Promise((r) => setTimeout(r, (dur + 0.6) * 1000));
    }
  }

  private mapRooms(): MapRoom[] {
    const s = this.session!;
    return s.data.rooms
      .filter((r) => r.rect)
      .map((r) => ({ id: r.id, label: r.label, min: [r.rect![0], r.rect![1]], max: [r.rect![2], r.rect![3]] }));
  }

  // --- Boucle ---------------------------------------------------------------

  private frame(now: number): void {
    requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.05;
    this.input.update(now);
    const ui = this.input.takeUi();

    const s = this.session;
    if (!s) {
      this.menus.handle(ui);
      return;
    }

    let keys = ui;
    if (this.input.pressed('pause')) {
      // Échap produit aussi « retour » : on ne le traite qu'une fois.
      keys = ui.filter((k) => k !== 'back');
      if (this.mapOpen) this.toggleMap();
      else if (!this.paused) this.pauseMenu();
      else if (this.menus.depth > 1) this.menus.pop();
      else this.resume();
    } else if (this.input.pressed('map') && !this.paused) this.toggleMap();
    if (this.input.pressed('debug')) settings.set('showDebug', !settings.value.showDebug);
    if (this.paused) this.menus.handle(keys);
    else if (this.mapOpen && keys.includes('back')) this.toggleMap();

    const t0 = performance.now();
    s.update(dt, this.paused || this.mapOpen);
    this.gfx.renderer.info.reset();
    this.gfx.render(dt);
    this.frameMs += (performance.now() - t0 - this.frameMs) * 0.1;

    if (this.mapOpen) {
      const p = s.player.position;
      this.hud.showMap(true, this.mapRooms(), s.data.objective, { x: p.x, z: p.z, yaw: s.player.yaw }, s.data.title);
    }
    if (settings.value.showDebug && !this.shots) {
      const i = this.gfx.info;
      const p = s.player.position;
      this.hud.setDebug(
        `${this.fps.toFixed(0)} i/s   ${this.frameMs.toFixed(1)} ms CPU\n` +
          `appels de dessin  ${i.render.calls}\n` +
          `triangles         ${(i.render.triangles / 1000).toFixed(0)} k\n` +
          `géométries ${i.memory.geometries}   textures ${i.memory.textures}\n` +
          `pièce  ${s.zone}   mode ${this.gfx.mode === 'quality' ? 'qualité' : 'performance'}\n` +
          `x ${p.x.toFixed(1)}  y ${p.y.toFixed(2)}  z ${p.z.toFixed(1)}\n` +
          `${this.input.padName ? 'manette : ' + this.input.padName.slice(0, 32) : 'pas de manette'}`,
      );
    } else this.hud.setDebug(null);
  }

  private toggleMap(): void {
    this.mapOpen = !this.mapOpen;
    if (!this.mapOpen) this.hud.showMap(false, [], '');
    this.audio.click(this.mapOpen ? 0.7 : 0.6, 0.12);
  }
}
