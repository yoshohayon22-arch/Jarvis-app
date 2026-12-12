import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { AudioSystem } from '../audio/audio';
import { Player } from '../player/player';
import { Fires } from '../survival/fire';
import { Survival } from '../survival/survival';
import { Hud, Menu, Watch } from '../ui/ui';
import { FireFx } from '../world/fireFx';
import { generateIsland, VOLCANO, type Island } from '../world/island';
import { Items } from '../world/items';
import { buildRiver, makeRippleTexture, Ocean, oceanTime, seaHeightAt } from '../world/ocean';
import { Rain } from '../world/rain';
import { ENV, Sky } from '../world/sky';
import { buildDataTextures, buildTerrain } from '../world/terrain';
import { Vegetation } from '../world/vegetation';
import { Weather } from '../world/weather';
import { CONFIG, type ItemId } from './config';
import { EventBus } from './events';
import { Input } from './input';
import { Physics } from './physics';
import { AutoQuality, type QualityLevel } from './quality';
import { clamp, lerp, smoothstep } from './rng';
import { Saves } from './save';
import { newGameState, type GameState } from './state';
import { dayNumber, hourOf, moonIllumination } from './time';

type Mode = 'menu' | 'intro' | 'play' | 'watch' | 'sleep' | 'dead';

/** Chef d'orchestre : relie le monde, le joueur, la survie, l'interface et le son. */
export class Game {
  readonly bus = new EventBus();
  state!: GameState;
  mode: Mode = 'menu';
  quality!: AutoQuality;

  private renderer!: THREE.WebGPURenderer;
  private pipeline!: THREE.RenderPipeline;
  private scene = new THREE.Scene();
  private island!: Island;
  private sky!: Sky; private ocean!: Ocean; private veg!: Vegetation; private items!: Items;
  private rain = new Rain(); private fireFx = new FireFx();
  private physics!: Physics; private player!: Player;
  private survival!: Survival; private fires!: Fires; private weather!: Weather;
  private input!: Input; private hud = new Hud(); private watch!: Watch; private menu!: Menu;
  private audio = new AudioSystem();
  private slot = 1; private autosave = 0; private modeTime = 0; private last = 0;
  private jungle = 0; private lastDay = 1; private sleepStart = 0; private hintTimer = 0;
  private bloomOn = true; private focus = new THREE.Vector3();
  private params = new URLSearchParams(location.search);

  async init(canvas: HTMLCanvasElement): Promise<void> {
    this.input = new Input(canvas);
    this.menu = new Menu(this.input);
    this.menu.setSaves(await Saves.list());
    this.menu.status('Préparation du moteur graphique…');

    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: this.params.has('webgl') || import.meta.env.VITE_WEBGL === '1' });
    await this.renderer.init();
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.56;
    this.renderer.shadowMap.enabled = true;
    
    this.menu.status('Façonnage de l\'île…');
    await new Promise((r) => setTimeout(r, 30));
    this.island = generateIsland();
    const data = buildDataTextures(this.island), ripple = makeRippleTexture();
    this.scene.add(buildTerrain(this.island, data));
    this.sky = new Sky(this.scene);
    this.ocean = new Ocean(data, ripple);
    this.scene.add(this.ocean.mesh, buildRiver(this.island, ripple), this.rain.mesh, this.fireFx.group);

    this.menu.status('Plantation de la jungle…');
    await new Promise((r) => setTimeout(r, 30));
    this.veg = new Vegetation(this.island);
    this.scene.add(this.veg.group);
    this.state = newGameState(this.island.spawn);
    this.items = new Items(this.veg.items, this.state);
    this.scene.add(this.items.group);

    this.menu.status('Mise en place de la physique…');
    this.physics = await Physics.create(this.island, this.veg.colliders);
    this.player = new Player(this.state, this.island, this.physics, this.bus);
    this.survival = new Survival(this.state, this.bus);
    this.fires = new Fires(this.state, this.bus);
    this.weather = new Weather(this.state, this.bus);

    this.pipeline = new THREE.RenderPipeline(this.renderer);
    this.quality = new AutoQuality((l) => this.applyQuality(l), 'auto');
    addEventListener('resize', () => this.resize());
    this.resize();

    this.watch = new Watch(() => this.state, {
      consume: (item) => this.consume(item),
      save: () => { void this.save(); this.watch.message('Partie sauvegardée.'); },
      sleep: () => { this.closeWatch(); this.trySleep(); },
      setQuality: (q) => { this.state.quality = q; this.quality.set(q); },
      quit: () => { void this.save().then(() => location.reload()); },
      weatherLabel: () => this.weather.label(),
      qualityLabel: () => this.quality.label(),
      canSleep: () => Survival.canSleepNow(this.state),
    }, this.input);
    this.wireEvents(canvas);

    this.menu.onStart = (slot, fresh) => void this.start(slot, fresh);
    this.menu.onDelete = async (slot) => { await Saves.remove(slot); this.menu.setSaves(await Saves.list()); };
    this.menu.setReady();
    this.hud.veil(0, 2);
    this.hud.eyelids('ouvertes');
    this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
    if (this.params.has('auto')) await this.start(3, true, true);
  }

  private wireEvents(canvas: HTMLCanvasElement): void {
    const b = this.bus;
    b.on('thought', (e) => this.hud.think(e.text));
    b.on('alert', (e) => this.hud.alert(e.text, e.level));
    b.on('footstep', (e) => this.audio.footstep(e.ground, e.run));
    b.on('splash', () => this.audio.splash());
    b.on('itemPicked', () => this.audio.tap('prendre'));
    b.on('consumed', () => this.audio.tap('manger'));
    b.on('died', (e) => this.die(e.cause));
    b.on('fireLit', () => this.once('feuAllume', 'Le feu a pris ! De la lumière, de la chaleur… Il faudra le nourrir en bois.'));
    b.on('fireOut', (e) => this.hud.think(e.cause === 'pluie' ? 'La pluie a noyé mon feu. Il lui faudrait un abri.' : 'Le feu s\'est éteint. Plus de bois.'));
    b.on('weatherChanged', (e) => {
      if (e.kind === 'pluie') this.hud.think(this.state.fires.some((f) => f.lit) ? 'La pluie… Mon feu ne tiendra pas longtemps sans abri.' : 'Voilà la pluie. Une vraie douche tropicale.');
      else if (e.kind === 'canicule') { this.hud.alert('Canicule', 'danger'); this.hud.think('Quelle chaleur écrasante. Je vais me déshydrater plus vite.'); }
      else if (e.kind === 'brouillard') this.once('brouillard', 'Ce brouillard… On n\'y voit pas à dix pas.');
    });
    canvas.addEventListener('click', () => { if (this.mode === 'play' || this.mode === 'intro') this.input.lock(); void this.audio.start(); });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.mode === 'play' && !this.input.usingGamepad && !this.params.has('auto')) this.openWatch();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode !== 'menu') { void this.save(); if (this.mode === 'play') this.openWatch(); } });
  }

  /** Dit une pensée une seule fois par partie. */
  private once(key: string, text: string): boolean {
    if (this.state.flags[key]) return false;
    this.state.flags[key] = true;
    this.hud.think(text);
    return true;
  }

  private applyQuality(l: QualityLevel): void {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * l.pixels);
    this.sky.setShadows(l.ombres > 0, l.ombres || 1024);
    this.veg.setQuality(l.arbres, l.sousBois, l.densite);
    this.bloomOn = l.bloom;
    this.buildPipeline();
  }

  private buildPipeline(): void {
    if (!this.player) return;
    const scenePass = pass(this.scene, this.player.camera);
    const color = scenePass.getTextureNode('output');
    this.pipeline.outputNode = this.bloomOn ? color.add(bloom(color, 0.16, 0.6, 1.0)) : color;
    this.pipeline.needsUpdate = true;
  }

  private resize(): void {
    this.renderer.setSize(innerWidth, innerHeight);
    this.player.camera.aspect = innerWidth / innerHeight;
    this.player.camera.updateProjectionMatrix();
  }

  private setMode(m: Mode): void { this.mode = m; this.modeTime = 0; }

  private async start(slot: number, fresh: boolean, skipIntro = false): Promise<void> {
    if (this.mode !== 'menu') return;
    void this.audio.start();
    this.slot = slot;
    const loaded = fresh ? null : await Saves.load(slot);
    this.state = loaded ?? newGameState(this.island.spawn);
    if (this.params.has('h')) this.state.time = Math.floor(this.state.time) + Number(this.params.get('h')) / 24;
    if (this.params.has('x')) { const x = Number(this.params.get('x')), z = Number(this.params.get('z')); Object.assign(this.state.player, { x, z, y: this.island.heightAt(x, z) }); }
    if (this.params.has('yaw')) this.state.player.yaw = (Number(this.params.get('yaw')) * Math.PI) / 180;
    if (this.params.has('rain')) Object.assign(this.state.weather, { raining: true, rainUntil: this.state.time + 1, rain: 1, cloud: 0.9 });
    for (const sys of [this.player, this.survival, this.fires, this.weather, this.items]) sys.setState(this.state);
    this.fireFx.clear();
    this.quality.set(this.params.has('q') ? (Number(this.params.get('q')) as 0) : this.state.quality);
    this.lastDay = dayNumber(this.state.time);
    this.buildPipeline();
    this.hud.veil(1, 1.2);
    this.menu.hide();
    await new Promise((r) => setTimeout(r, skipIntro ? 50 : 1400));
    if (!this.state.introDone && !skipIntro) {
      this.player.lie = 1;
      this.state.player.pitch = 1.05;
      this.hud.eyelids('fermees');
      this.hud.veil(0, 0.1);
      this.setMode('intro');
    } else {
      this.state.introDone = true;
      this.hud.veil(0, 2);
      this.setMode('play');
      this.input.lock();
    }
  }

  private async save(): Promise<void> {
    if (this.mode === 'menu' || this.mode === 'dead' || this.mode === 'intro') return;
    await Saves.save(this.slot, this.state);
  }

  private openWatch(): void {
    if (this.mode !== 'play') return;
    this.setMode('watch');
    this.input.unlock();
    this.watch.show();
    this.audio.setPaused(true);
    this.hud.prompt(null); this.hud.gesture(null);
    void this.save();
  }
  private closeWatch(): void {
    if (this.mode !== 'watch') return;
    this.watch.hide();
    this.audio.setPaused(false);
    this.setMode('play');
    this.input.lock();
  }

  private consume(item: ItemId): void {
    if (!this.survival.consume(item)) return;
    const texts: Partial<Record<ItemId, string>> = { coco: 'L\'eau de coco… Jamais rien bu d\'aussi bon.', banane: 'Une banane mûre. Ça cale un peu.', mangue: 'Sucrée et juteuse.', baies: 'Acides, mais ça se mange.' };
    this.watch.message(texts[item] ?? '');
  }

  private trySleep(): void {
    if (this.mode !== 'play') return;
    const st = this.player.status;
    if (st.swimming || st.waterDepth > 0.2) { this.hud.think('Pas ici, j\'ai les pieds dans l\'eau.'); return; }
    if (!Survival.canSleepNow(this.state)) { this.hud.think('Je n\'ai pas sommeil.'); return; }
    this.setMode('sleep');
    this.sleepStart = this.state.time;
    this.hud.veil(1, 1.6);
    this.hud.prompt(null);
  }

  private wake(reason: string): void {
    const hours = (this.state.time - this.sleepStart) * 24;
    this.state.journal.push({ time: this.state.time, text: `Jour ${dayNumber(this.state.time)} — J'ai dormi ${Math.round(hours)} h${this.fires.warmAt(this.state.player.x, this.state.player.z) ? ' près du feu' : ''}.` });
    this.hud.veil(0, 2.2);
    this.hud.think(reason);
    this.setMode('play');
    void this.save();
  }

  private die(cause: string): void {
    if (this.mode === 'dead' || this.mode === 'menu') return;
    this.setMode('dead');
    this.watch.hide();
    this.hud.prompt(null); this.hud.gesture(null);
    this.hud.veil(1, 2);
    this.hud.alert(cause === 'noyade' ? 'Noyade' : `Vous avez succombé : ${cause}`, 'danger');
  }

  private frame(): void {
    const now = performance.now();
    const real = (now - this.last) / 1000;
    this.last = now;
    this.advance(Math.min(0.05, real), real, true);
  }

  /** Outil de test : fait avancer la simulation sans rendu (pas fixe de 1/30 s). */
  simule(seconds: number): void {
    for (let t = 0; t < seconds; t += 1 / 30) this.advance(1 / 30, 1 / 60, false);
  }

  private advance(dt: number, real: number, draw: boolean): void {
    this.modeTime += dt;
    this.input.update(dt);
    const s = this.state, p = s.player;

    if (this.mode === 'menu') this.menuFrame(dt, draw);
    else {
      if (this.input.watchPressed) { if (this.mode === 'play') this.openWatch(); else if (this.mode === 'watch') this.closeWatch(); }
      else if (this.mode === 'watch' && this.input.backPressed) this.closeWatch();
      const paused = this.mode === 'watch';
      const sleeping = this.mode === 'sleep';
      const frozen = this.mode !== 'play';
      const speed = sleeping && this.modeTime > 1.6 ? CONFIG.time.sleepSpeed : 1;

      if (!paused) {
        oceanTime.value += dt;
        const sea = seaHeightAt(this.island, p.x, p.z, oceanTime.value, ENV.storm.value);
        const st = this.player.update(dt, this.input, sea, this.survival.stamina, frozen);
        if (st.fallDamage > 0) { s.gauges.sante = Math.max(0, s.gauges.sante - st.fallDamage); this.hud.alert('Chute', 'danger'); }
        this.jungle = lerp(this.jungle, this.island.biomeAt(p.x, p.z).jungle, 1 - Math.exp(-dt * 1.5));

        if (this.mode !== 'dead' && this.mode !== 'intro') {
          s.time += (dt * speed) / CONFIG.time.dayLengthSeconds;
          this.weather.step(dt * speed, this.jungle, CONFIG.time.dayLengthSeconds);
          this.fires.step(dt * speed, dt);
          this.survival.step(dt, { sprinting: st.sprinting, swimming: st.swimming, underwater: st.underwater, sleeping, nearFire: this.fires.warmAt(p.x, p.z), gameSpeed: speed });
          this.items.update(dt * speed);
        }
        if (this.mode === 'play') { this.interact(); this.story(dt); this.quality.sample(real); }
        else if (this.mode === 'intro') this.intro();
        else if (this.mode === 'sleep') this.sleepFrame();
        else if (this.mode === 'dead' && this.modeTime > 4) this.respawn();

        if (this.mode === 'play' && (this.autosave += dt) > CONFIG.save.autosaveSeconds) { this.autosave = 0; void this.save(); }
        const g = s.gauges;
        this.hud.body(g.sante, st.underwater, clamp(1 - Math.min(g.soif, g.faim) / 12, 0, 1), s.weather.rain, dt);
        this.hud.breath(st.underwater ? this.survival.breath / CONFIG.gauges.breathSeconds : null);
        if (draw) this.audioFrame(dt);
      } else this.watch.update();
      this.present(dt, paused, draw);
    }
    this.hud.update(dt);
    this.input.endFrame();
  }

  /** Écran titre : la caméra dérive au large, face à l'île, en fin d'après-midi. */
  private menuFrame(dt: number, draw: boolean): void {
    this.menu.update();
    const t = this.modeTime * 0.012, cam = this.player.camera;
    cam.position.set(Math.sin(t) * 260 - 60, 9 + Math.sin(this.modeTime * 0.4) * 0.6, 980 + Math.cos(t) * 40);
    cam.lookAt(120, 90, 0);
    oceanTime.value += dt;
    this.state.weather.cloud = 0.3; this.state.weather.wind = 0.45;
    this.present(dt, false, draw);
  }

  private present(dt: number, paused: boolean, draw: boolean): void {
    const s = this.state, cam = this.player.camera;
    this.focus.set(cam.position.x, this.mode === 'menu' ? 0 : s.player.y, cam.position.z);
    this.sky.update(this.mode === 'menu' ? 17.35 / 24 : s.time, s.weather, cam, this.focus, this.player.status.underwater && this.mode !== 'menu', this.jungle);
    // Exposition : l'œil se ferme un peu quand le soleil est haut, s'ouvre au crépuscule
    this.renderer.toneMappingExposure = lerp(0.58, 0.36, smoothstep(0.15, 0.9, ENV.sunDir.value.y)) * (1 - 0.3 * smoothstep(0.5, 1, s.weather.cloud));
    this.ocean.update(cam);
    this.veg.update(cam.position);
    if (!paused) {
      this.rain.update(oceanTime.value, this.player.status.underwater ? 0 : s.weather.rain, s.weather.wind, cam.position, this.sky.light);
      this.fireFx.update(s.fires, dt, oceanTime.value, s.weather.wind, this.sky.light);
    }
    if (draw) this.pipeline.render();
  }

  private intro(): void {
    const t = this.modeTime, f = this.state.flags, p = this.state.player;
    if (t > 2.5 && !f.i1) { f.i1 = true; this.hud.eyelids('mi-closes'); }
    if (t > 4.6 && !f.i2) { f.i2 = true; this.hud.eyelids('fermees'); }
    if (t > 6.2 && !f.i3) { f.i3 = true; this.hud.eyelids('ouvertes'); this.hud.think('Où… où suis-je ?'); }
    if (t > 9) {
      const k = clamp((t - 9) / 4, 0, 1), e = k * k * (3 - 2 * k);
      this.player.lie = 1 - e;
      p.pitch = lerp(1.05, 0.02, e);
    }
    if (t > 10 && !f.i4) { f.i4 = true; this.hud.think('Le voilier… la tempête. Tout a sombré.'); }
    if (t > 13.5) {
      this.player.lie = 0;
      this.state.introDone = true;
      for (const k of ['i1', 'i2', 'i3', 'i4']) delete f[k];
      this.hud.think('Je suis vivant. Mais j\'ai la gorge en feu : il me faut de l\'eau.');
      this.state.journal.push({ time: this.state.time, text: 'Jour 1 — Naufragé. Le voilier a coulé dans la nuit. Je me suis réveillé sur une plage, seul.' });
      this.setMode('play');
      this.input.lock();
    }
  }

  private sleepFrame(): void {
    const s = this.state, g = s.gauges, slept = (s.time - this.sleepStart) * 24, h = hourOf(s.time);
    if (this.modeTime < 1.6) return;
    if (g.soif < 6) this.wake('La soif me réveille. Je dois boire.');
    else if (g.faim < 5) this.wake('La faim me réveille.');
    else if (slept > 1.5 && g.energie >= 99 && h > 5.5 && h < 19) this.wake(s.weather.raining ? 'Je me réveille trempé. Il pleut.' : 'Le jour est là. Je me sens mieux.');
    else if (slept > 14) this.wake('J\'ai dormi trop longtemps.');
  }

  private respawn(): void {
    this.survival.respawn(this.island.camp);
    const s = this.state;
    s.time += 0.25;
    s.player.yaw = Math.PI; s.player.pitch = 0;
    this.player.setState(s);
    this.hud.eyelids('fermees');
    this.hud.veil(0, 0.2);
    setTimeout(() => this.hud.eyelids('ouvertes'), 600);
    this.hud.think('Je reviens à moi, au camp… Tout ce que je portais a disparu.');
    this.setMode('play');
    void this.save();
  }

  /** Ce que le joueur peut faire ici et maintenant : une seule invite à la fois. */
  private interact(): void {
    const s = this.state, p = s.player, st = this.player.status, inp = this.input;
    const key = inp.label('interagir');
    if (inp.sleepPressed) this.trySleep();

    if (inp.firePressed) {
      if (!this.fires.canBuild()) this.hud.think(`Il me faut ${CONFIG.fire.woodToBuild} morceaux de bois sec pour un feu.`);
      else if (st.waterDepth > 0.05 || !st.grounded) this.hud.think('Pas ici.');
      else {
        const fx = p.x - Math.sin(p.yaw) * 1.4, fz = p.z - Math.cos(p.yaw) * 1.4;
        this.fires.build(fx, this.island.heightAt(fx, fz), fz);
        this.audio.tap('prendre');
        this.once('feuPret', 'Le foyer est prêt. Maintenant, il faut l\'allumer… en frottant, longtemps.');
      }
    }

    const fire = this.fires.nearest(p.x, p.z, 2.4);
    if (fire && !fire.lit) {
      const flint = !!s.inventory.silex;
      this.hud.prompt(key, flint ? 'Frapper le silex (appuis répétés)' : 'Frotter le bois (appuis répétés)');
      this.hud.gesture(this.fires.progress(fire) > 0.02 ? 'Allumage…' : null, this.fires.progress(fire));
      if (inp.interactPressed) {
        const r = this.fires.stroke(fire);
        this.audio.tap('frotter');
        if (r === 'mouillé') this.hud.think('Sous cette pluie, le bois est trempé. Impossible.');
        else if (r === 'allumé') this.hud.gesture(null);
      }
      return;
    }
    this.hud.gesture(null);
    if (fire && fire.lit && (s.inventory.bois ?? 0) > 0) {
      this.hud.prompt(key, 'Ajouter du bois');
      if (inp.interactPressed) { if (this.fires.feed(fire)) this.audio.tap('prendre'); else this.hud.think('Le feu a assez de bois.'); }
      return;
    }

    const item = this.items.nearest(this.player.eye, this.player.forward, CONFIG.player.reach);
    if (item) {
      this.hud.prompt(key, `Ramasser : ${CONFIG.items[item.type].nom.toLowerCase()}`);
      if (inp.interactPressed && this.survival.add(item.type)) {
        this.items.collect(item);
        if (item.type === 'coco') this.once('coco', 'Une noix de coco. Je peux l\'ouvrir depuis mon sac, sur la montre.');
        else if (item.type === 'bois') this.once('bois', `Du bois sec. Avec ${CONFIG.fire.woodToBuild} morceaux, je pourrai faire un feu.`);
        else if (item.type === 'silex') this.once('silex', 'Un silex ! Avec ça, allumer un feu sera bien plus rapide.');
      }
      return;
    }

    const river = this.island.riverAt(p.x, p.z);
    if (river.d < river.halfWidth + 1.3 && river.surface > 0.05 && !st.swimming && this.player.forward.y < -0.15) {
      this.hud.prompt(key, 'Boire à la rivière');
      if (inp.interactPressed) {
        if (s.gauges.soif > 92) this.hud.think('Je n\'ai plus soif.');
        else this.survival.drinkRiver(Math.random());
      }
      return;
    }
    if (st.waterDepth > 0.15 && !st.swimming && this.player.forward.y < -0.5 && s.gauges.soif < 60) {
      this.hud.prompt(key, 'Boire');
      if (inp.interactPressed) this.hud.think('De l\'eau de mer… Elle me rendrait malade et me donnerait encore plus soif.');
      return;
    }
    this.hud.prompt(null);
  }

  /** Pensées qui servent de fil conducteur et de tutoriel. */
  private story(dt: number): void {
    const s = this.state, p = s.player, st = this.player.status, h = hourOf(s.time);
    if ((this.hintTimer += dt) < 1) return;
    this.hintTimer = 0;
    if (this.modeTime > 6) this.once('montre', `Ma montre a survécu au naufrage. (${this.input.label('montre')} pour la consulter)`);
    if (this.modeTime > 22) this.once('bouger', `Je ne peux pas rester là. Longer la plage, chercher des palmiers… (${this.input.label('courir')} pour courir)`);
    if (this.modeTime > 45 && !s.flags.coco) this.once('indiceCoco', 'Les cocotiers bordent la plage. Il doit y avoir des noix tombées au sol.');
    if (s.stats.distance > 250 && !s.flags.riviere) this.once('indiceEau', 'L\'eau douce descend toujours des montagnes vers la mer. En longeant la côte vers l\'est, je finirai par croiser un cours d\'eau.');
    if (this.jungle > 0.6) this.once('jungle', 'La jungle. Dense, bruyante, vivante. Rester attentif.');
    const river = this.island.riverAt(p.x, p.z);
    if (river.d < 14 && river.surface > 0.05) this.once('voitRiviere', 'J\'entends de l\'eau… Une rivière !');
    if (st.swimming) this.once('nage', `Je nage. (${this.input.label('sauter')} pour remonter, regarder vers le fond en avançant pour plonger)`);
    if (Math.hypot(p.x - VOLCANO.x, p.z - VOLCANO.z) < 230 && p.y > 130) this.once('volcan', 'La roche est noire, tiède sous mes pieds. Un volcan…');
    if (h > 17.2 && h < 18.5) this.once(`soir${dayNumber(s.time)}`, s.fires.some((f) => f.lit) ? 'Le soleil descend. Au moins, j\'ai du feu.' : `Le soleil descend. Il me faudrait un feu avant la nuit. (${this.input.label('feu')})`);
    if (h > 19.5 || h < 4) {
      const moon = moonIllumination(s.time);
      this.once(`nuit${dayNumber(s.time - 0.25)}`, moon > 0.7 ? 'La lune est presque pleine. On y voit comme en plein jour, ou presque.' : moon < 0.25 ? 'Pas de lune. Une nuit d\'encre… Je ne vois même plus mes mains.' : 'La nuit tombe vite, sous les tropiques.');
      if (s.gauges.energie < 55) this.once(`dodo${dayNumber(s.time - 0.25)}`, `Je devrais dormir. (${this.input.label('dormir')}, ou depuis la montre)`);
    }
    const day = dayNumber(s.time);
    if (day !== this.lastDay) {
      this.lastDay = day;
      s.journal.push({ time: s.time, text: `Jour ${day} — Toujours en vie.` });
      this.hud.alert(`Jour ${day}`, 'info');
    }
  }

  private audioFrame(dt: number): void {
    const s = this.state, p = s.player, st = this.player.status, eye = this.player.eye, f = this.player.forward;
    const inland = this.island.inlandAt(p.x, p.z), r = Math.hypot(p.x, p.z) || 1;
    const out = Math.max(0, inland);
    const rv = this.island.riverAt(p.x, p.z);
    let river = null;
    if (rv.d < 90 && rv.surface > 0.05) {
      const i = Math.min(this.island.river.count - 1, Math.round(rv.index));
      river = { x: this.island.river.points[i * 2], y: rv.surface, z: this.island.river.points[i * 2 + 1], distance: rv.d, rapid: clamp(rv.slope * 2.5, 0, 1) };
    }
    const fire = this.fires.nearest(p.x, p.z, 45);
    this.audio.update(dt, {
      listener: { x: eye.x, y: eye.y, z: eye.z, fx: f.x, fy: f.y, fz: f.z },
      shore: { x: p.x + (p.x / r) * out, z: p.z + (p.z / r) * out, distance: out },
      river,
      fire: fire && fire.lit ? { x: fire.x, y: fire.y + 0.3, z: fire.z, heat: Math.min(1, 0.4 + fire.fuel / 300) } : null,
      wind: s.weather.wind, rain: st.underwater ? 0 : s.weather.rain, jungle: this.jungle, daylight: this.sky.light,
      underwater: st.underwater, tired: clamp(1 - this.survival.stamina / 40, 0, 1), storm: ENV.storm.value,
    });
  }
}
