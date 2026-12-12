import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { AudioSystem } from '../audio/audio';
import { Hands } from '../player/hands';
import { Player } from '../player/player';
import { Bolt, ORDERS, type BoltWorld } from '../robot/bolt';
import { BoltFx, makePart } from '../robot/boltFx';
import { Camp } from '../survival/camp';
import { Craft } from '../survival/craft';
import { Fires } from '../survival/fire';
import { freshnessLeft } from '../survival/stock';
import { Survival } from '../survival/survival';
import { Hud, Menu, Watch } from '../ui/ui';
import { CampFx } from '../world/campFx';
import { FireFx } from '../world/fireFx';
import { generateIsland, VOLCANO, type Island } from '../world/island';
import { Items } from '../world/items';
import { buildRiver, makeRippleTexture, Ocean, oceanTime, seaHeightAt } from '../world/ocean';
import { Rain } from '../world/rain';
import { ENV, Sky } from '../world/sky';
import { buildDataTextures, buildTerrain } from '../world/terrain';
import { Vegetation } from '../world/vegetation';
import type { ItemSpot } from '../world/vegetation';
import { Weather } from '../world/weather';
import { Wreck } from '../world/wreck';
import { CONFIG, itemDef, type ItemId, type RecipeId, type StructureType, type ToolId } from './config';
import { EventBus } from './events';
import { Input } from './input';
import { Physics } from './physics';
import { AutoQuality, type QualityLevel } from './quality';
import { clamp, lerp, smoothstep } from './rng';
import { Saves } from './save';
import { carriedWeight, newGameState, type GameState } from './state';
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
  private rain = new Rain(); private fireFx = new FireFx(); private campFx = new CampFx(); private hands = new Hands();
  private craft!: Craft; private camp!: Camp;
  private bolt!: Bolt; private boltFx = new BoltFx(); private wreck!: Wreck;
  private wheel = { open: false, x: 0, y: 0, sel: -1 };
  private nrm = { x: 0, y: 1, z: 0 };
  /** récolte en cours : la cible et le nombre de coups déjà portés */
  private work = { id: '', n: 0 };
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
    this.scene.add(this.ocean.mesh, buildRiver(this.island, ripple), this.rain.mesh, this.fireFx.group, this.campFx.group);

    this.menu.status('Plantation de la jungle…');
    await new Promise((r) => setTimeout(r, 30));
    this.veg = new Vegetation(this.island);
    this.scene.add(this.veg.group);
    this.state = newGameState(this.island.spawn);
    this.items = new Items(this.veg.items, this.state);
    this.scene.add(this.items.group);
    this.wreck = new Wreck(this.island, makePart);
    this.scene.add(this.wreck.group, this.boltFx.group);

    this.menu.status('Mise en place de la physique…');
    this.physics = await Physics.create(this.island, this.veg.colliders);
    this.player = new Player(this.state, this.island, this.physics, this.bus);
    this.survival = new Survival(this.state, this.bus);
    this.fires = new Fires(this.state, this.bus);
    this.weather = new Weather(this.state, this.bus);
    this.craft = new Craft(this.state, this.bus);
    this.camp = new Camp(this.state, this.bus);
    this.bolt = new Bolt(this.state, this.bus);
    this.scene.add(this.player.camera);
    this.player.camera.add(this.hands.group);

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
      recipes: () => (Object.keys(CONFIG.recipes) as RecipeId[]).filter((id) => this.state.plans.includes(id)).map((id) => {
        const r = CONFIG.recipes[id];
        return { id, nom: r.nom, aide: r.aide, besoin: this.craft.needsText(id), ok: this.craft.hasAll(id) };
      }),
      craft: (id) => this.make(id),
      carry: () => `${carriedWeight(this.state).toFixed(1).replace('.', ',')} / ${CONFIG.carry.maxKg} kg`,
      tools: () => (Object.keys(this.state.tools) as ToolId[]).map((t) => ({ nom: CONFIG.tools[t].nom, usure: this.craft.wear(t) })),
      freshness: (item, reserve) => freshnessLeft(reserve ? this.state.reserveFresh : this.state.fresh, item, this.state.time),
      reserve: () => (this.camp.shelterAt(this.state.player.x, this.state.player.z) ? { label: `${this.camp.reserveWeight().toFixed(1).replace('.', ',')} / ${this.camp.reserveCapacity()} kg` } : null),
      deposit: (item) => { if (!this.camp.deposit(item)) this.watch.message('La réserve est pleine.'); },
      withdraw: (item) => { if (!this.camp.withdraw(item)) this.watch.message('Je suis trop chargé pour reprendre ça.'); },
      bolt: () => {
        const b = this.state.bolt;
        if (b.active) return {
          actif: true, energie: b.energy, ordre: { suis: 'Me suit', reste: 'Monte la garde', recolte: 'Récolte' }[b.order], lampe: this.bolt.lit ? 'Lampe allumée' : 'Lampe éteinte',
          soute: `${this.bolt.holdWeight().toFixed(1).replace('.', ',')} / ${CONFIG.bolt.holdKg} kg`, messages: b.messages.slice(-8).reverse().map((m) => m.text),
        };
        return { actif: false, etat: !b.found.length ? 'Aucun signal.' : b.site ? 'Appareil détecté : assemblage incomplet.' : 'Composants détectés. Assemblage requis.', manque: b.found.length ? this.bolt.missingParts() : [] };
      },
      map: () => this.mapImage(),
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
    b.on('toolBroke', (e) => { this.audio.tap('casse'); this.hud.alert(`${CONFIG.tools[e.tool as ToolId].nom} : cassé`, 'danger'); this.hud.think('Cassé net. Il va falloir en refaire un.'); });
    b.on('rotted', (e) => this.hud.think(e.where === 'sac' ? 'Ça sent mauvais… Quelque chose a pourri dans mon sac.' : 'Des provisions ont pourri dans la réserve.'));
    b.on('cooked', (e) => { if (e.burnt) this.hud.think('Carbonisé. J\'ai laissé ça trop longtemps sur le feu.'); else this.hud.alert(e.item === 'eauDouce' ? 'L\'eau a bouilli' : 'C\'est cuit', 'info'); });
    b.on('built', () => this.audio.tap('coup'));
    b.on('bolt', (e) => {
      const bs = this.state.bolt;
      this.hud.bolt(e.text, { content: '#4fd8ff', curieux: '#7dffb0', inquiet: '#ffb347', triste: '#7f8cff', alerte: '#ff4a3a' }[e.mood]);
      this.audio.bip(e.mood, bs.x, bs.y + 0.6, bs.z);
    });
    b.on('boltScan', () => this.scan());
    b.on('boltAwake', () => {
      const s = this.state;
      s.journal.push({ time: s.time, text: `Jour ${dayNumber(s.time)} — Bolt fonctionne ! Je ne suis plus seul sur cette île.` });
      this.hud.think(`Il marche. Il marche ! (${this.input.label('ordres')} maintenu : lui donner un ordre)`);
    });
    b.on('planLearned', (e) => this.hud.alert(`Nouveau plan : ${e.nom}`, 'info'));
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

  private restBonus(): number {
    const sh = this.camp.shelterAt(this.state.player.x, this.state.player.z);
    return sh ? CONFIG.camp.restBonus[sh.type as 'abri' | 'cabane'] : 1;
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
    for (const sys of [this.player, this.survival, this.fires, this.weather, this.items, this.craft, this.camp, this.bolt]) sys.setState(this.state);
    this.fireFx.clear(); this.campFx.clear(); this.boltFx.clear();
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
    this.wheel.open = false; this.hud.wheel(null);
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
    const texts: Partial<Record<ItemId, string>> = {
      coco: 'L\'eau de coco… Jamais rien bu d\'aussi bon. Je garde la coque.', banane: 'Une banane mûre. Ça cale un peu.', mangue: 'Sucrée et juteuse.', baies: 'Acides, mais ça se mange.',
      taroCuit: 'Farineux, chaud, nourrissant. Un vrai repas.', crabeCuit: 'De la chair grillée… un festin.', eauBouillie: 'De l\'eau propre. Aucun risque.', pourri: 'Je jette ça loin du camp.',
    };
    this.watch.message(texts[item] ?? '');
  }

  /** Fabrique un outil, ou construit une structure devant soi. */
  private make(id: RecipeId): void {
    const r = CONFIG.recipes[id], s = this.state, p = s.player;
    if (r.type === 'outil') {
      const no = this.craft.craftTool(id as ToolId);
      this.watch.message(no ?? `${r.nom} : fabriqué.`);
      if (!no) { this.audio.tap('coup'); s.journal.push({ time: s.time, text: `Jour ${dayNumber(s.time)} — J'ai fabriqué : ${r.nom.toLowerCase()}.` }); }
      return;
    }
    const type = id as StructureType;
    if (!this.craft.hasAll(id)) { this.watch.message('Il me manque des matériaux.'); return; }
    const d = type === 'collecteur' ? 2.0 : 3.2;
    const x = p.x - Math.sin(p.yaw) * d, z = p.z - Math.cos(p.yaw) * d, y = this.island.heightAt(x, z);
    const n = { x: 0, y: 1, z: 0 };
    this.island.normalAt(x, z, n);
    const no = this.camp.refusal(type, x, z, this.island.camp, y, n.y);
    if (no) { this.watch.message(no); return; }
    this.craft.payStructure(id);
    this.camp.build(type, x, y, z, Math.atan2(p.x - x, p.z - z));
    this.closeWatch();
    this.hud.think(type === 'abri' ? 'Un toit. Sous l\'auvent, mon feu tiendra sous la pluie, et je peux y ranger des affaires.' : type === 'cabane' ? 'Ma cabane. Des murs, un plancher… presque une maison.' : 'À la prochaine averse, les coques se rempliront toutes seules.');
  }

  /**
   * Un geste de récolte sur une cible. Renvoie true quand la récolte est terminée.
   * Chaque coup coûte du souffle et use l'outil.
   */
  private strike(id: string, coups: number, tool: ToolId | null): boolean {
    if (this.survival.stamina < 6) { this.hud.think('Plus de souffle… Une seconde.'); return false; }
    if (this.work.id !== id) this.work = { id, n: 0 };
    this.work.n++;
    this.survival.stamina -= 5;
    this.hands.strike();
    this.audio.tap(tool ? 'coup' : 'frotter');
    if (tool) this.craft.use(tool);
    if (this.work.n < coups) return false;
    this.work = { id: '', n: 0 };
    return true;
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
        if (this.mode === 'play') this.orders();
        this.player.speedFactor = this.survival.speedFactor();
        const st = this.player.update(dt, this.input, sea, this.survival.stamina, frozen);
        if (st.fallDamage > 0) { s.gauges.sante = Math.max(0, s.gauges.sante - st.fallDamage); this.hud.alert('Chute', 'danger'); }
        this.jungle = lerp(this.jungle, this.island.biomeAt(p.x, p.z).jungle, 1 - Math.exp(-dt * 1.5));

        if (this.mode !== 'dead' && this.mode !== 'intro') {
          s.time += (dt * speed) / CONFIG.time.dayLengthSeconds;
          this.weather.step(dt * speed, this.jungle, CONFIG.time.dayLengthSeconds);
          this.fires.step(dt * speed, dt, (f) => this.camp.covers(f.x, f.z));
          this.camp.step(dt * speed);
          this.survival.step(dt, { sprinting: st.sprinting, swimming: st.swimming, underwater: st.underwater, sleeping, nearFire: this.fires.warmAt(p.x, p.z), gameSpeed: speed, shelter: this.restBonus() });
          this.items.update(dt * speed);
          const bs = s.bolt;
          this.bolt.step(dt, dt * speed, this.boltWorld, { player: p, playerSpeed: st.speed, daylight: this.sky.light, covered: bs.active && this.camp.covers(bs.x, bs.z) });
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
      this.campFx.update(s.structures);
      this.wreck.update(s.bolt.found);
      this.boltFx.update(s.bolt, dt, { lit: this.bolt.lit, mood: this.bolt.mood, moving: this.bolt.moving, scanning: this.bolt.scanning > 0, look: this.mode === 'play' ? s.player : null, ground: this.island.heightAt });
      this.hands.update(dt, s.equipped, this.mode === 'play' && !this.player.status.swimming, oceanTime.value * 5 * Math.min(1, this.player.status.speed / 2));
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
    else if (slept > 1.5 && g.energie >= 99 && h > 5.5 && h < 19) this.wake(this.restBonus() > 1 ? 'Le jour est là. J\'ai bien dormi, à l\'abri.' : s.weather.raining ? 'Je me réveille trempé. Il pleut.' : 'Le jour est là. Je me sens mieux.');
    else if (slept > 14) this.wake('J\'ai dormi trop longtemps.');
  }

  private respawn(): void {
    const s = this.state;
    // Les pièces de Bolt qu'on portait ne sont pas perdues pour toujours : elles retournent près de l'épave
    const lost = (CONFIG.bolt.parts as readonly ItemId[]).filter((id) => s.inventory[id]);
    this.bolt.lose(lost);
    this.bolt.playerFell();
    this.survival.respawn(this.island.camp);
    s.time += 0.25;
    s.player.yaw = Math.PI; s.player.pitch = 0;
    this.player.setState(s);
    this.hud.eyelids('fermees');
    this.hud.veil(0, 0.2);
    setTimeout(() => this.hud.eyelids('ouvertes'), 600);
    this.hud.think('Je reviens à moi, au camp… Tout ce que je portais a disparu.');
    if (lost.length) this.hud.think('Les pièces de Bolt… Elles ont dû couler de nouveau, là-bas, près de l\'épave.');
    this.setMode('play');
    void this.save();
  }

  /** Ce que le joueur peut faire ici et maintenant : une seule invite à la fois. */
  private interact(): void {
    const s = this.state, p = s.player, st = this.player.status, inp = this.input;
    const key = inp.label('interagir');
    if (this.wheel.open) { this.hud.prompt(null); return; }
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
    const key2 = inp.label('second');
    const take = (item: ItemId, n: number) => {
      const got = this.survival.addUpTo(item, n);
      if (got < n) this.hud.think(got ? 'Je ne peux pas tout porter : j\'en laisse une partie.' : 'Je suis trop chargé pour porter ça en plus.');
      return got;
    };

    // Feu allumé : retirer ce qui est cuit, nourrir le feu, mettre à cuire
    if (fire && fire.lit) {
      const ready = this.fires.ready(fire);
      const raw = this.fires.canCook(fire) ? (Object.keys(s.inventory) as ItemId[]).find((i) => itemDef(i).cuit) : undefined;
      const wood = (s.inventory.bois ?? 0) > 0;
      this.hud.gesture(fire.cook.length ? (ready ? 'Prêt — à retirer avant que ça brûle' : 'Cuisson…') : null, this.fires.cookProgress(fire));
      if (ready || wood || raw) {
        this.hud.prompt(key, ready ? `Retirer : ${itemDef(ready).nom.toLowerCase()}` : wood ? 'Ajouter du bois' : '', key2, raw ? `Mettre sur le feu : ${itemDef(raw).nom.toLowerCase()}` : '');
        if (inp.interactPressed) {
          if (ready) { if (this.survival.canCarry(ready)) { this.fires.takeCooked(fire); this.survival.add(ready); this.once('cuit', 'Cuit à point. Ce qui est cuit se garde aussi plus longtemps que le cru.'); } else this.hud.think('Je suis trop chargé pour prendre ça.'); }
          else if (wood) { if (this.fires.feed(fire)) this.audio.tap('prendre'); else this.hud.think('Le feu a assez de bois.'); }
        } else if (inp.altPressed && raw && this.survival.remove(raw)) {
          this.fires.cook(fire, raw);
          this.audio.tap('prendre');
          this.once('cuisson', 'Je surveille la cuisson. Trop longtemps sur le feu, et tout sera carbonisé.');
        }
        return;
      }
    } else this.hud.gesture(null);

    // Épave : les pièces de Bolt reposent sur le fond
    const bs = s.bolt;
    if (bs.found.length < CONFIG.bolt.parts.length && Math.hypot(p.x - this.wreck.x, p.z - this.wreck.z) < 40) {
      const part = this.wreck.partAt(this.player.eye, this.player.forward, 2.9, bs.found);
      if (part) {
        this.hud.prompt(key, `Prendre : ${itemDef(part.id).nom.toLowerCase()}`);
        if (inp.interactPressed) {
          if (this.survival.canCarry(part.id) && this.survival.add(part.id)) {
            this.bolt.found(part.id);
            if (this.once('piece1', 'Une pièce de Bolt ! Lourde… Je la ramène au camp, puis je reviens chercher les autres.')) s.journal.push({ time: s.time, text: `Jour ${dayNumber(s.time)} — J'ai plongé sur l'épave. Les pièces de Bolt sont encore là.` });
          } else this.hud.think('Trop lourd avec tout ce que je porte. Je dois d\'abord me délester au camp.');
        }
        return;
      }
    }

    // Atelier : on y monte Bolt pièce par pièce, puis on l'assemble
    if (!bs.active && bs.site && Math.hypot(p.x - bs.site.x, p.z - bs.site.z) < 2.6) {
      const next = this.bolt.nextPart();
      if (next) {
        this.hud.prompt(key, `Monter : ${itemDef(next).nom.toLowerCase()}`);
        if (inp.interactPressed && this.survival.remove(next)) { this.bolt.place(next); this.audio.tap('coup'); this.hands.strike(); }
      } else if (this.bolt.complete) {
        this.hud.prompt(key, 'Assembler Bolt (appuis répétés)');
        this.hud.gesture(bs.strokes ? 'Assemblage…' : null, bs.strokes / CONFIG.bolt.assembleStrokes);
        if (inp.interactPressed) { this.audio.tap(bs.strokes % 3 ? 'frotter' : 'coup'); this.hands.strike(); if (this.bolt.assemble()) this.hud.gesture(null); }
      } else this.hud.prompt(key, `Atelier — il manque : ${this.bolt.missingParts().join(', ')}`);
      return;
    }

    // Bolt, tout près : sa manivelle et sa soute
    if (bs.active) {
      const dx = bs.x - p.x, dz = bs.z - p.z, d = Math.hypot(dx, dz), f = this.player.forward, fl = Math.hypot(f.x, f.z) || 1;
      if (d < CONFIG.bolt.reach && (d < 0.7 || (dx * f.x + dz * f.z) / (d * fl) > 0.45)) {
        const cargo = this.bolt.holdWeight() > 0, low = bs.energy < 99;
        if (cargo || low) {
          this.hud.prompt(key, low ? `Tourner la manivelle (batterie ${Math.round(bs.energy)} %)` : '', key2, cargo ? 'Vider la soute' : '');
          if (inp.interactPressed && low) { this.bolt.crank(); this.audio.tap('frotter'); this.survival.stamina = Math.max(0, this.survival.stamina - 2); }
          else if (inp.altPressed && cargo) {
            let left = false;
            for (const [id, n] of Object.entries(bs.hold) as [ItemId, number][]) {
              const got = this.survival.addUpTo(id, n);
              if (got >= n) delete bs.hold[id]; else { bs.hold[id] = n - got; left = true; }
            }
            this.audio.tap('prendre');
            if (left) this.hud.think('Je ne peux pas tout porter : Bolt garde le reste.');
          }
          return;
        }
      }
    }

    // Objets posés ou plantes à récolter
    const item = this.items.nearest(this.player.eye, this.player.forward, CONFIG.player.reach);
    if (item) {
      const hv = (CONFIG.harvest as Record<string, { coups: number; outil: string; rend: number; verbe: string } | undefined>)[item.type];
      const nom = CONFIG.items[item.type].nom.toLowerCase();
      if (hv) {
        const tool = hv.outil ? this.craft.toolFor(hv.outil) : null;
        if (hv.outil && !tool) {
          this.hud.prompt(key, `${hv.verbe} — il faut une lame`);
          if (inp.interactPressed) this.once('lame', 'À mains nues, impossible. Un silex, un bâton, une liane : de quoi tailler un couteau. (montre → Atelier)');
          return;
        }
        this.hud.prompt(key, `${hv.verbe} (appuis répétés)`);
        this.hud.gesture(this.work.id === item.id && this.work.n ? hv.verbe : null, this.work.id === item.id ? this.work.n / hv.coups : 0);
        if (inp.interactPressed && this.strike(item.id, hv.coups, tool)) {
          if (take(item.type, hv.rend)) this.items.collect(item);
          if (item.type === 'taro') this.once('taro', 'Du taro. Cru, c\'est toxique : il faut le cuire sur le feu.');
          else if (item.type === 'bambou') this.once('bambou', 'Du bambou : léger, droit, solide. Le meilleur matériau de l\'île.');
          else if (item.type === 'liane') this.once('liane', 'Une liane souple et solide. De la corde, en somme.');
        }
        return;
      }
      this.hud.prompt(key, `Ramasser : ${nom}`);
      if (inp.interactPressed && this.survival.add(item.type)) {
        this.items.collect(item);
        if (item.type === 'coco') this.once('coco', 'Une noix de coco. Je peux l\'ouvrir depuis mon sac, sur la montre.');
        else if (item.type === 'bois') this.once('bois', `Du bois sec. Avec ${CONFIG.fire.woodToBuild} morceaux, je pourrai faire un feu.`);
        else if (item.type === 'silex') this.once('silex', 'Un silex ! Avec ça, allumer un feu sera bien plus rapide.');
        else if (item.type === 'pierre') this.once('pierre', 'Une bonne pierre dure. Emmanchée sur un bâton, ça ferait une hache.');
        else if (item.type === 'crabe') this.once('crabe', 'Un crabe. Grillé sur le feu, ce sera un vrai repas. Cru… je préfère éviter.');
        else if (item.type === 'palme') this.once('palme', 'Des palmes tombées. De quoi couvrir un toit.');
      }
      return;
    }

    // Collecteur de pluie
    const col = this.camp.nearestCollector(p.x, p.z, 2.4);
    if (col) {
      const doses = Math.floor(col.eau), shell = (s.inventory.coque ?? 0) > 0;
      this.hud.prompt(key, doses ? `Boire l'eau de pluie (${doses})` : 'Collecteur vide — il attend la pluie', key2, doses && shell ? 'Remplir une coque' : '');
      if (inp.interactPressed && doses) { if (s.gauges.soif > 92) this.hud.think('Je n\'ai plus soif.'); else this.camp.drink(col); }
      else if (inp.altPressed && doses && shell && this.survival.remove('coque')) { col.eau -= 1; this.survival.add('eauBouillie', 1, true); }
      return;
    }

    // Arbres et palmiers : on y prélève branches et palmes
    const tree = this.veg.treeAt(this.player.eye, this.player.forward, 1.5);
    if (tree && !st.swimming) {
      const palm = tree.kind === 'palm', hv = palm ? CONFIG.harvest.palmes : CONFIG.harvest.branches, id = `arbre${tree.index}`;
      const tool = this.craft.toolFor(hv.outil), regrow = s.collected[id];
      if (tool && (regrow === undefined || s.time >= regrow)) {
        this.hud.prompt(key, `${hv.verbe} (appuis répétés)`);
        this.hud.gesture(this.work.id === id && this.work.n ? hv.verbe : null, this.work.id === id ? this.work.n / hv.coups : 0);
        if (inp.interactPressed && this.strike(id, hv.coups, tool)) {
          take(palm ? 'palme' : 'bois', hv.rend);
          s.collected[id] = s.time + hv.repousseJours;
        }
        return;
      }
      if (tool && inp.interactPressed) this.hud.think(palm ? 'J\'ai déjà pris ses palmes basses. Il faut le laisser repousser.' : 'J\'ai déjà pris ce qui était à ma portée sur celui-ci.');
    }

    // Le châssis de Bolt se pose près du camp : c'est là que sera son atelier
    if (!bs.active && !bs.site && s.inventory.boltChassis && st.grounded && st.waterDepth < 0.02 && Math.hypot(p.x - this.island.camp.x, p.z - this.island.camp.z) < CONFIG.camp.radius) {
      this.hud.prompt(key, 'Poser le châssis ici : ce sera l\'atelier de Bolt');
      if (inp.interactPressed && this.survival.remove('boltChassis')) {
        const x = p.x - Math.sin(p.yaw) * 1.4, z = p.z - Math.cos(p.yaw) * 1.4;
        this.bolt.startSite(x, this.island.heightAt(x, z), z, Math.atan2(p.x - x, p.z - z));
        this.audio.tap('coup');
        this.hud.think('Le châssis est en place. Il me faut encore les roues, la batterie, la tête et le panneau solaire.');
      }
      return;
    }

    const river = this.island.riverAt(p.x, p.z);
    if (river.d < river.halfWidth + 1.3 && river.surface > 0.05 && !st.swimming && this.player.forward.y < -0.15) {
      const shell = (s.inventory.coque ?? 0) > 0;
      this.hud.prompt(key, 'Boire à la rivière', key2, shell ? 'Remplir une coque' : '');
      if (inp.interactPressed) {
        if (s.gauges.soif > 92) this.hud.think('Je n\'ai plus soif.');
        else this.survival.drinkRiver(Math.random());
      } else if (inp.altPressed && shell && this.survival.fillShell()) this.once('coqueEau', 'Une coque pleine. Posée sur le feu, l\'eau bouillira : plus de risque de tomber malade.');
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
    if (s.flags.premierFeu && !s.tools.couteau) this.once('ideeCouteau', `Un silex, un bâton, une liane… de quoi me tailler un couteau. (${this.input.label('montre')} → Atelier)`);
    if (s.weather.rain > 0.5 && !this.camp.shelter()) this.once('ideeAbri', 'Trempé jusqu\'aux os. Des perches, des palmes, des lianes : je sais monter un abri. (montre → Atelier)');
    if (this.camp.shelter() && s.weather.rain > 0.5 && !this.camp.nearestCollector(p.x, p.z, 1e9)) this.once('ideeCollecteur', 'Toute cette eau qui tombe… Avec du bambou et des coques, je pourrais la recueillir.');
    const bs = s.bolt, dw = Math.hypot(p.x - this.wreck.x, p.z - this.wreck.z);
    if (!bs.found.length && s.stats.distance > 140) this.once('epave', 'Le mât du voilier dépasse encore de l\'eau, là-bas dans le lagon. Bolt était dans la cale, en pièces détachées… Si je pouvais les remonter.');
    if (!bs.active && st.swimming && dw < 22) this.once('surEpave', 'L\'épave est juste en dessous. Pour plonger : regarder vers le fond en avançant. Et surveiller mon souffle.');
    if (s.inventory.boltChassis && !bs.site && !st.swimming) this.once('ideeAtelier', 'Le châssis d\'abord. Je le pose près du camp : ce sera l\'atelier.');
    if (bs.found.length && !s.inventory.boltChassis && !bs.site && !bs.found.includes('boltChassis') && !st.swimming) this.once('ilFautChassis', 'Sans le châssis, je ne peux rien monter. Il est resté contre la coque.');
    if (bs.active && bs.energy <= 0 && Math.hypot(p.x - bs.x, p.z - bs.z) < 6) this.once(`manivelle${dayNumber(s.time)}`, 'Bolt est à plat. La manivelle dans son dos : quelques tours et il repart.');
    if (this.survival.overload() > 0.6) this.once(`charge${dayNumber(s.time)}`, 'Je suis trop chargé, je me traîne. Il faudrait déposer une partie de tout ça au camp.');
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

  /** Le monde tel que Bolt le perçoit. */
  private boltWorld: BoltWorld = {
    heightAt: (x, z) => this.island.heightAt(x, z),
    flatness: (x, z) => { this.island.normalAt(x, z, this.nrm); return this.nrm.y; },
    obstacle: (x, z) => this.veg.obstacleAt(x, z, 0.3),
    wet: (x, z) => { if (this.island.heightAt(x, z) < 0.3) return true; const r = this.island.riverAt(x, z); return r.d < r.halfWidth && r.surface > 0.05; },
    nearestItem: (x, z, radius, types, skip) => {
      const b = this.state.bolt;
      let best: ItemSpot | null = null, bd = Infinity;
      for (const sp of this.items.around(x, z, radius)) {
        if (!types.includes(sp.type) || skip.has(sp.id) || sp.y < 0.4) continue;
        const d = Math.hypot(sp.x - b.x, sp.z - b.z);
        if (d < bd) { bd = d; best = sp; }
      }
      return best;
    },
    collect: (spot) => this.items.collect(spot as ItemSpot),
  };

  /** La roue d'ordres : tenue ouverte, on vise un ordre à la souris ou au stick, on relâche pour le donner. */
  private orders(): void {
    const inp = this.input, w = this.wheel;
    if (!this.state.bolt.active) return;
    if (inp.wheelHeld) {
      if (!w.open) { w.open = true; w.x = 0; w.y = 0; w.sel = -1; }
      w.x += inp.lookX * 240; w.y += inp.lookY * 240;
      inp.lookX = 0; inp.lookY = 0;
      const l = Math.hypot(w.x, w.y);
      if (l > 70) { w.x *= 70 / l; w.y *= 70 / l; }
      if (l > 24) w.sel = ((Math.round(Math.atan2(w.x, -w.y) / ((Math.PI * 2) / ORDERS.length)) % ORDERS.length) + ORDERS.length) % ORDERS.length;
      if (inp.digitPressed) w.sel = inp.digitPressed - 1;
      this.hud.wheel(ORDERS.map((o) => o.nom), w.sel);
    } else if (w.open) {
      w.open = false;
      this.hud.wheel(null);
      if (w.sel >= 0) this.bolt.command(ORDERS[w.sel].id);
    }
  }

  /** Résultat d'un scan : Bolt balise ce qu'il a repéré et le classe (comestible, à cuire, matériau). */
  private scan(): void {
    const b = this.state.bolt, B = CONFIG.bolt;
    const spots = this.items.around(b.x, b.z, B.scanRadius).map((sp) => ({ sp, d: Math.hypot(sp.x - b.x, sp.z - b.z) })).sort((u, v) => u.d - v.d);
    if (!spots.length) { this.bolt.say('Bip. Scan terminé : rien d\'utile à moins de trente mètres.', 'triste'); return; }
    const kind = (t: string) => { const d = itemDef(t as ItemId); return d.cru ? 2 : d.faim || d.soif ? 1 : 0; };
    this.boltFx.ping(spots.slice(0, 48).map(({ sp }) => ({ x: sp.x, y: sp.y, z: sp.z, color: [0x4fd8ff, 0x58ff8a, 0xffa030][kind(sp.type)] })), B.pingSeconds);
    const groups: string[][] = [[], [], []], seen = new Map<string, number>();
    for (const { sp } of spots) seen.set(sp.type, (seen.get(sp.type) ?? 0) + 1);
    for (const [t, n] of seen) groups[kind(t)].push(`${itemDef(t as ItemId).nom.toLowerCase()} ×${n}`);
    const near = spots[0], names = ['au nord', 'au nord-est', 'à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest'];
    const dir = names[((Math.round(Math.atan2(near.sp.x - b.x, -(near.sp.z - b.z)) / (Math.PI / 4)) % 8) + 8) % 8];
    const text = ['Bip-bip ! Scan terminé.', groups[1].length ? `Comestible : ${groups[1].join(', ')}.` : '', groups[2].length ? `À cuire d'abord : ${groups[2].join(', ')}.` : '', groups[0].length ? `Matériaux : ${groups[0].join(', ')}.` : '',
      `Au plus près : ${itemDef(near.sp.type as ItemId).nom.toLowerCase()}, ${Math.max(1, Math.round(near.d))} m ${dir}.`].filter(Boolean).join(' ');
    this.bolt.say(text, 'curieux');
    this.once('scanCouleurs', 'Les balises de Bolt : vert, ça se mange ; orange, à cuire d\'abord ; bleu, des matériaux.');
  }

  /** La carte, telle que Bolt l'a relevée jusqu'ici. */
  private mapImage(): string | null {
    const s = this.state, b = s.bolt;
    if (!b.active) return null;
    // on ne montre que l'île et son lagon : le grand large n'apprend rien
    const c = CONFIG.bolt.mapCell, n = 2048 / c, px = 4, half = CONFIG.bolt.mapHalfExtent, off = (1024 - half) / c, cv = document.createElement('canvas');
    cv.width = cv.height = ((half * 2) / c) * px;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#0a1713'; g.fillRect(0, 0, cv.width, cv.height);
    for (let k = 0; k < n * n; k++) {
      if (!Bolt.mapped(b.map, k)) continue;
      const cx = k % n, cz = Math.floor(k / n), x = (cx + 0.5) * c - 1024, z = (cz + 0.5) * c - 1024, h = this.island.heightAt(x, z);
      let col: string;
      if (h < 0.2) col = h < -6 ? '#0f3f57' : h < -1.5 ? '#17607a' : '#2a8a96';
      else {
        const r = this.island.riverAt(x, z), bio = this.island.biomeAt(x, z);
        col = r.d < r.halfWidth + 4 && r.surface > 0.05 ? '#3a8fb0' : bio.sable > 0.5 ? '#c9bb8a' : bio.volcan > 0.4 ? '#4a403a' : h > 190 ? '#7a756c' : bio.jungle > 0.5 ? '#2f5f2c' : '#5c8a3c';
      }
      g.fillStyle = col; g.fillRect((cx - off) * px, (cz - off) * px, px, px);
    }
    const at = (x: number, z: number): [number, number] => [((x + half) / c) * px, ((z + half) / c) * px];
    g.font = 'bold 13px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const mark = (x: number, z: number, ch: string, color: string) => { const [u, v] = at(x, z); g.fillStyle = '#000'; g.fillText(ch, u + 1, v + 1); g.fillStyle = color; g.fillText(ch, u, v); };
    mark(this.wreck.x, this.wreck.z, '✕', '#ffb347');
    mark(this.island.camp.x, this.island.camp.z, '■', '#ffffff');
    mark(b.x, b.z, '●', '#4fd8ff');
    mark(s.player.x, s.player.z, '▲', '#ffffff');
    return cv.toDataURL('image/png');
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
