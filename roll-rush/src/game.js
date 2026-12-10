// Le moteur d'une partie : déplacements, sauts, figures, collisions, créature, score.
import * as THREE from 'three';
import { Track, LANE_X } from './track.js';
import { WORLDS, skyTexture } from './worlds.js';
import { buildCharacter, buildCreature } from './builders.js';
import { sound } from './audio.js';

const GRAV = 27;
const JUMP1 = 9.6, JUMP2 = 9.2;
const STAND_H = 1.7, SLIDE_H = 0.8;
const FLY_Y = 5.5;
const TRICKS = [
  { name: '360', axis: 'y', pts: 150 }, { name: 'Backflip', axis: 'x', pts: 250 },
  { name: 'Grab', axis: 'z', pts: 180 }, { name: 'Corkscrew', axis: 'xy', pts: 300 },
  { name: 'Heelflip', axis: 'zy', pts: 220 },
];

export class Game {
  constructor(renderer, hooks) {
    this.renderer = renderer;
    this.hooks = hooks; // { onHud, onPopup, onGameOver, onTrophy }
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);
    this.scene.add(this.camera);

    this.hemi = new THREE.HemisphereLight('#ffffff', '#88aa88', 1.6);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffffff', 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera; sc.left = -12; sc.right = 12; sc.top = 14; sc.bottom = -14; sc.near = 1; sc.far = 60;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target);

    this.track = new Track(this.scene);
    this.particles = new Particles(this.scene);
    this.speedLines = new SpeedLines(this.camera);
    this.state = 'idle';
    this.shake = 0;
  }

  setQuality(q) {
    this.quality = q;
    this.renderer.shadowMap.enabled = q === 'high';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q === 'high' ? 2 : 1.25));
  }

  // ---------- démarrage d'une partie ----------
  start(cfg) {
    this.cfg = cfg; // { world, char, skin, upgrades }
    const W = WORLDS[cfg.world];
    if (this.scene.background) this.scene.background.dispose();
    this.scene.background = skyTexture(W.sky[0], W.sky[1]);
    this.scene.fog = new THREE.Fog(W.fog, W.fogNear, W.fogFar);
    this.hemi.color.set(W.hemi[0]); this.hemi.groundColor.set(W.hemi[1]);
    this.sun.color.set(W.sun);
    this.track.reset(cfg.world);

    if (this.player) this.scene.remove(this.player);
    this.player = buildCharacter(cfg.char, cfg.skin);
    this.player.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(this.player);
    if (!this.creature) { this.creature = buildCreature(); this.scene.add(this.creature); }

    Object.assign(this, {
      t: 0, s: 0, x: 0, y: 0, vy: 0, lane: 1, prevLane: 1,
      grounded: true, jumps: 0, sliding: 0, slideQueued: false, fastFall: false,
      airTime: 0, support: null, onRail: false, railTime: 0,
      trick: null, combo: 0, comboTimer: 0, bestCombo: 0,
      score: 0, coins: 0, tricks: 0, invul: 0, slow: 0, chase: 0.6, caughtAnim: 0,
      power: { superjump: 0, fly: 0, x2: 0 }, landingGrace: 0,
      dead: false, deathCause: '', deathT: 0, inBonus: false, flewOnce: false, maxRail: 0,
      speed: 13, lean: 0,
    });
    this.state = 'playing';
    sound.playMusic(W.music);
    this.hooks.onPopup('', 'hint');
  }

  powerDuration(kind) { return 8 + (this.cfg.upgrades[kind] || 0) * 2; }

  // ---------- actions du joueur ----------
  action(a) {
    if (this.state !== 'playing' || this.dead) return;
    switch (a) {
      case 'left': this.changeLane(-1); break;
      case 'right': this.changeLane(1); break;
      case 'jump': this.jump(); break;
      case 'down': this.down(); break;
      case 'trick': this.startTrick(); break;
      case 'tap': if (!this.grounded && this.power.fly <= 0) this.startTrick(); break;
      default: break;
    }
  }

  changeLane(d) {
    const n = Math.max(0, Math.min(2, this.lane + d));
    if (n === this.lane) return;
    this.prevLane = this.lane; this.lane = n;
    sound.sfx('lane');
  }

  jump() {
    if (this.power.fly > 0) return;
    const boost = this.power.superjump > 0 ? 1.42 : 1;
    if (this.grounded || (this.jumps === 0 && this.airTime < 0.15)) {
      this.vy = JUMP1 * boost; this.grounded = false; this.jumps = 1; this.sliding = 0; this.onRail = false;
      sound.sfx('jump');
    } else if (this.jumps < 2) {
      this.vy = JUMP2 * boost; this.jumps = 2;
      sound.sfx('jump2');
      this.particles.burst(this.x, this.y + 0.2, -this.s, '#ffffff', 10, 3);
    }
  }

  down() {
    if (this.power.fly > 0) return;
    if (this.grounded) {
      this.sliding = 0.75; this.onRail = false; sound.sfx('slide');
    } else { this.vy = Math.min(this.vy, -20); this.slideQueued = true; this.fastFall = true; }
  }

  startTrick() {
    if (this.grounded || this.trick || this.power.fly > 0) return;
    const tr = TRICKS[Math.floor(Math.random() * TRICKS.length)];
    this.trick = { ...tr, p: 0, dur: 0.5 };
    sound.sfx('trick');
  }

  // ---------- boucle ----------
  update(dt) {
    if (this.state !== 'playing') return;
    dt = Math.min(dt, 1 / 30);
    this.t += dt;

    if (this.dead) { this.updateDeath(dt); this.render(dt); return; }

    // vitesse : accélération moyenne (5/10), plafonnée
    const base = 13 + 19 * (1 - Math.exp(-this.t / 170));
    this.slow = Math.max(0, this.slow - dt * 0.6);
    this.speed = base * (1 - this.slow * 0.45);
    const prevS = this.s, prevY = this.y;
    this.s += this.speed * dt;

    // couloirs (glisse rapide d'un couloir à l'autre)
    const tx = LANE_X[this.lane];
    const prevX = this.x;
    this.x += (tx - this.x) * Math.min(1, dt * 13);
    this.lean = THREE.MathUtils.lerp(this.lean, (tx - this.x) * 0.35, Math.min(1, dt * 10));

    // power-ups
    for (const k in this.power) if (this.power[k] > 0) {
      this.power[k] -= dt;
      if (this.power[k] <= 0) {
        this.power[k] = 0;
        if (k === 'fly') { this.vy = 0; this.invul = Math.max(this.invul, 1.5); }
      }
    }

    // vertical
    if (this.power.fly > 0) {
      this.y += (FLY_Y - this.y) * Math.min(1, dt * 4);
      this.vy = 0; this.grounded = false; this.jumps = 2; this.sliding = 0; this.onRail = false;
    } else {
      this.vy -= GRAV * dt * (this.fastFall ? 1.6 : 1);
      this.y += this.vy * dt;
    }

    const sup = this.groundAt(this.x, this.s, prevY);
    if (this.power.fly <= 0) {
      if (this.y <= sup.h && this.vy <= 0 && sup.h > -50) {
        const wasAir = !this.grounded;
        this.y = sup.h; this.vy = 0; this.grounded = true; this.jumps = 0; this.fastFall = false; this.airTime = 0;
        this.support = sup.o;
        if (wasAir) this.onLand(sup);
        this.onRail = !!sup.rail;
      } else if (this.grounded && this.y > sup.h + 0.05) {
        this.grounded = false; this.onRail = false;
      } else if (this.grounded && sup.h <= -50) {
        this.grounded = false; this.onRail = false;
      }
      if (!this.grounded) this.airTime += dt;
    }
    if (this.y < -1.5) return this.die('fell');

    // glissade
    if (this.sliding > 0) { this.sliding -= dt; if (!this.grounded) this.sliding = 0; }

    // figure en cours
    if (this.trick) {
      this.trick.p += dt / this.trick.dur;
      if (this.trick.p >= 1) {
        const tr = this.trick;
        this.trick = null; this.tricks++;
        this.addCombo();
        const pts = Math.round(tr.pts * this.comboMult());
        this.addScore(pts);
        this.hooks.onPopup(`${tr.name} +${pts}`, 'trick');
        this.particles.burst(this.x, this.y + 1, -this.s, '#ffd23f', 14, 4);
      }
    }

    // grind
    if (this.onRail && this.grounded) {
      this.railTime += dt; this.maxRail = Math.max(this.maxRail, this.railTime);
      this.addScore(60 * dt * this.comboMult());
      this.comboTimer = 3.5;
      if (Math.random() < 0.7) this.particles.spark(this.x + (Math.random() - 0.5) * 0.3, this.y, -this.s, '#ffe680');
    } else this.railTime = 0;

    // combo
    if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) { this.combo = 0; } }

    // distance → score
    this.addScore(this.speed * dt);

    // collisions
    this.invul = Math.max(0, this.invul - dt);
    if (this.invul <= 0 && this.power.fly <= 0) this.collide(prevS, prevY, prevX);
    if (this.dead) return;

    // ramassage
    this.collect();

    // créature : se rapproche après un choc, s'éloigne ensuite
    this.chase = Math.max(0, this.chase - dt / 7.5);

    // zone bonus
    const inB = this.track.inZone(this.s);
    if (inB !== this.inBonus) {
      this.inBonus = inB;
      sound.playMusic(inB ? 'chiptune' : WORLDS[this.cfg.world].music);
      if (inB) this.hooks.onPopup('bonusZone', 'big');
    }

    this.track.update(this.s, this.speed, dt, (o) => { if (Math.abs(o.lane - this.lane) <= 1) sound.sfx('tick'); });
    this.render(dt);

    sound.setRoll(this.grounded && this.power.fly <= 0 ? 1 : 0, (this.speed - 13) / 19, this.onRail);
    this.hooks.onHud(this.hud());
  }

  comboMult() { return 1 + Math.min(4, Math.floor(this.combo / 2)); }
  addCombo() {
    this.combo++; this.comboTimer = 3.5; this.bestCombo = Math.max(this.bestCombo, this.combo);
    if (this.combo > 1 && this.combo % 2 === 0) sound.sfx('combo');
  }
  addScore(v) { this.score += v * (this.power.x2 > 0 ? 2 : 1); }

  onLand(sup) {
    if (this.trick) {
      // atterrir au milieu d'une figure : figure ratée, combo perdu (pas de chute)
      if (this.trick.p < 0.8) { this.hooks.onPopup('trickFail', 'fail'); sound.sfx('fail'); this.combo = 0; this.comboTimer = 0; }
      else { this.tricks++; this.addCombo(); const pts = Math.round(this.trick.pts * this.comboMult()); this.addScore(pts); this.hooks.onPopup(`${this.trick.name} +${pts}`, 'trick'); }
      this.trick = null;
    }
    if (sup.rail) { this.hooks.onPopup('grind', 'trick'); sound.sfx('trick'); this.addCombo(); }
    else sound.sfx('land');
    if (this.slideQueued) { this.slideQueued = false; this.sliding = 0.75; sound.sfx('slide'); }
    this.particles.burst(this.x, this.y + 0.05, -this.s, '#ffffff', 6, 2);
  }

  // Hauteur du sol sous le joueur : route, toits, rampes, rails ou trou.
  groundAt(x, s, prevY) {
    let h = 0, o = null, rail = false, inHole = false;
    for (const ob of this.track.obstacles) {
      if (ob.knocked || s < ob.s0 - 0.4 || s > ob.s1 + 0.4) continue;
      const dx = Math.abs(x - ob.x);
      if (ob.hole) {
        if (dx < 0.95 && s > ob.s0 + 0.35 && s < ob.s1 - 0.35) inHole = true;
        continue;
      }
      if (ob.ramp) {
        if (dx < ob.w / 2 && s >= ob.s0 && s <= ob.s1) {
          const rh = ob.top * (s - ob.s0) / (ob.s1 - ob.s0);
          if (prevY >= rh - 0.6 && rh > h) { h = rh; o = ob; rail = false; }
        }
        continue;
      }
      if (ob.topable && dx < ob.w / 2 + 0.25 && s > ob.s0 - 0.3 && s < ob.s1 + 0.3) {
        if (prevY >= ob.top - 0.3 && ob.top > h) { h = ob.top; o = ob; rail = false; }
      }
      if (ob.rail && dx < 0.55 && s > ob.s0 && s < ob.s1) {
        if (prevY >= ob.top - 0.15 && ob.top > h) { h = ob.top; o = ob; rail = true; }
      }
    }
    if (inHole && !o) h = -100;
    return { h, o, rail };
  }

  collide(prevS, prevY, prevX) {
    const ph = this.sliding > 0 ? SLIDE_H : STAND_H;
    for (const ob of this.track.obstacles) {
      if (ob.knocked || ob.hole || ob.ramp || ob === this.support && this.grounded) continue;
      if (this.s + 0.3 < ob.s0 || this.s - 0.3 > ob.s1) continue;
      if (Math.abs(this.x - ob.x) >= ob.w / 2 + 0.32) continue;
      if (!(this.y < ob.top - 0.04 && this.y + ph > ob.bottom)) continue;
      if (ob.topable && this.y >= ob.top - 0.3) continue; // en train d'atterrir dessus
      // De face ou par le côté ?
      const frontal = prevS + 0.3 <= ob.prevS0 + 0.25 && Math.abs(prevX - ob.x) < ob.w / 2 + 0.2;
      if (frontal && ob.heavy) return this.die('crashed', ob);
      this.stumble(ob, frontal);
      return;
    }
  }

  stumble(ob, frontal) {
    sound.sfx('hit');
    this.shake = 0.5;
    this.particles.burst(this.x, this.y + 0.8, -this.s, '#ffffff', 16, 5);
    if (this.chase > 0.3) return this.die('caught');
    this.chase = 1; this.slow = 1; this.invul = 1.0;
    this.combo = 0; this.comboTimer = 0; this.trick = null;
    sound.sfx('roar');
    if (frontal && !ob.heavy) {
      ob.knocked = true; ob.kv = { x: (Math.random() - 0.5) * 6, y: 8, z: -6 };
    } else if (!frontal) {
      this.lane = this.prevLane; // rebond vers le couloir d'avant
    }
  }

  collect() {
    const cy = this.y + 0.9;
    const mag = this.power.fly > 0 ? 1.4 : 1.0;
    for (const p of this.track.pickups) {
      if (p.taken) continue;
      if (Math.abs(p.s - this.s) < 1.0 && Math.abs(p.x - this.x) < mag && Math.abs(p.y - cy) < 1.35) {
        p.taken = true; p.t = 0;
        if (p.kind === 'coin') {
          this.coins += p.value; this.addScore(10 * p.value); sound.sfx('coin');
          this.particles.burst(p.x, p.y, -p.s, '#ffe680', 5, 2);
        } else {
          this.power[p.power] = this.powerDuration(p.power);
          sound.sfx('power');
          this.hooks.onPopup('pu_' + p.power, 'power');
          if (p.power === 'fly') {
            this.flewOnce = true;
            this.track.skyCoins(this.s + 8, this.s + this.speed * this.power.fly * 0.9, FLY_Y + 0.6);
          }
        }
      }
    }
  }

  die(cause) {
    if (this.dead) return;
    this.dead = true; this.deathCause = cause; this.deathT = 0;
    sound.sfx(cause === 'crashed' ? 'crash' : 'hit');
    sound.sfx('roar');
    sound.setRoll(0, 0);
    this.shake = 0.9;
  }

  updateDeath(dt) {
    this.deathT += dt;
    // la créature rattrape le héros
    this.chase = Math.min(1.3, this.chase + dt * 2);
    if (this.deathCause === 'fell') this.y -= dt * 4;
    else this.y = Math.max(0, this.y - dt * 3);
    if (this.deathT > 1.6 && this.state === 'playing') {
      this.state = 'over';
      sound.stopMusic();
      this.hooks.onGameOver({
        score: Math.floor(this.score), coins: this.coins, dist: Math.floor(this.s), cause: this.deathCause,
        bestCombo: this.bestCombo, tricks: this.tricks, maxRail: this.maxRail, flew: this.flewOnce,
      });
    }
  }

  hud() {
    return {
      score: Math.floor(this.score), coins: this.coins, dist: Math.floor(this.s),
      combo: this.combo, comboMult: this.comboMult(), comboT: this.comboTimer / 3.5,
      power: this.power, powerMax: { superjump: this.powerDuration('superjump'), fly: this.powerDuration('fly'), x2: this.powerDuration('x2') },
      chase: this.chase,
    };
  }

  // ---------- rendu et animations ----------
  render(dt) {
    const P = this.player, u = P.userData, t = this.t;
    P.position.set(this.x, this.y, -this.s);

    // pose du personnage
    const sliding = this.sliding > 0;
    const stride = this.grounded && !sliding && !this.onRail ? Math.sin(t * (6 + this.speed * 0.25)) : 0;
    u.body.position.y = sliding ? 0.45 : 0.82 + Math.abs(stride) * 0.03;
    u.body.rotation.x = sliding ? -1.0 : -0.25 - (this.grounded ? 0 : 0.1);
    u.legL.rotation.x = sliding ? 1.4 : stride * 0.5;
    u.legR.rotation.x = sliding ? 1.4 : -stride * 0.5;
    u.legL.rotation.z = -0.08 - Math.max(0, stride) * 0.25;
    u.legR.rotation.z = 0.08 - Math.min(0, stride) * 0.25;
    u.armL.rotation.x = -stride * 0.7 + (this.grounded ? 0 : -1.2);
    u.armR.rotation.x = stride * 0.7 + (this.grounded ? 0 : -1.2);
    u.armL.rotation.z = this.grounded ? -0.25 : -1.0;
    u.armR.rotation.z = this.grounded ? 0.25 : 1.0;
    if (this.onRail) { u.armL.rotation.z = -1.3; u.armR.rotation.z = 1.3; u.legL.rotation.x = 0.4; u.legR.rotation.x = -0.4; }
    if (this.power.fly > 0) { u.armL.rotation.z = -1.4; u.armR.rotation.z = 1.4; u.body.rotation.x = -0.9; }

    P.rotation.set(0, 0, -this.lean);
    if (this.trick) {
      const a = easeInOut(this.trick.p) * Math.PI * 2;
      if (this.trick.axis.includes('y')) P.rotation.y = a;
      if (this.trick.axis.includes('x')) P.rotation.x = a;
      if (this.trick.axis.includes('z')) { P.rotation.z = -this.lean + (this.trick.axis === 'z' ? Math.sin(this.trick.p * Math.PI) * 0.8 : a); u.legL.rotation.x = u.legR.rotation.x = 1.2; }
    }
    if (this.dead) { P.rotation.x = this.deathCause === 'crashed' ? -1.4 : 0.3; }
    const blink = this.invul > 0 && !this.dead && Math.floor(t * 14) % 2 === 0;
    P.visible = !blink;

    // créature
    const C = this.creature, cu = C.userData;
    const gap = THREE.MathUtils.lerp(16, 2.6, Math.min(1, this.chase)) - (this.chase > 1 ? (this.chase - 1) * 6 : 0);
    C.visible = this.chase > 0.02 || this.dead;
    C.position.set(THREE.MathUtils.lerp(C.position.x, this.x, Math.min(1, dt * 5)), 0, -this.s + gap);
    const run = Math.sin(t * 12);
    cu.body.position.y = 1.5 + Math.abs(run) * 0.2;
    cu.legL.rotation.x = run * 0.8; cu.legR.rotation.x = -run * 0.8;
    cu.armL.rotation.x = -run * 0.9 - 0.4; cu.armR.rotation.x = run * 0.9 - 0.4;
    cu.key.rotation.z += dt * 6; cu.tail.rotation.z = Math.sin(t * 5) * 0.5;
    C.rotation.y = this.dead && this.deathT > 0.4 ? THREE.MathUtils.lerp(C.rotation.y, Math.PI, dt * 4) : 0;

    // objets qui tournent / s'envolent
    for (const p of this.track.pickups) {
      if (p.taken) {
        p.t += dt; p.y += dt * 6; p.scale = Math.max(0.01, 1 - p.t * 4);
        if (p.mesh) { p.mesh.position.y = p.y; p.mesh.scale.setScalar(p.scale); }
        if (p.t > 0.25) p.gone = true;
      } else if (p.mesh) {
        p.mesh.rotation.y += dt * 3;
        p.mesh.position.y = p.y + Math.sin(t * 3 + p.s) * 0.15;
      } else p.rot += dt * 3;
    }
    this.track.coinR.update();
    for (const a of this.track.anim) {
      if (a.type === 'ped') { a.obj.position.z -= a.dir * dt * 1.2; a.obj.position.y = 0.25 + Math.abs(Math.sin(t * 6 + a.ph)) * 0.05; }
      else if (a.type === 'neon' && a.obj) a.obj.material.emissiveIntensity = Math.sin(t * 7 + a.ph) > -0.85 ? 0.8 : 0.3;
      else if (a.type === 'boat') { a.obj.rotation.z = Math.sin(t * 1.3 + a.ph) * 0.06; a.obj.position.z -= dt * 0.8; }
      else if (a.type === 'clock') a.obj.children[0].rotation.y = -t * 0.3;
    }
    for (const o of this.track.obstacles) if (o.monkey && !o.knocked) o.mesh.position.y = Math.abs(Math.sin(t * 5 + o.s0)) * 0.25;

    // caméra derrière, un peu en hauteur
    const cam = this.camera;
    const fly = this.power.fly > 0;
    const camY = 3.4 + this.y * 0.6 + (fly ? 1.2 : 0);
    const want = new THREE.Vector3(this.x * 0.55, camY, -this.s + 6.8);
    cam.position.lerp(want, Math.min(1, dt * 8));
    cam.position.z = -this.s + 6.8;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.6);
      cam.position.x += (Math.random() - 0.5) * this.shake * 0.6;
      cam.position.y += (Math.random() - 0.5) * this.shake * 0.6;
    }
    cam.lookAt(this.x * 0.7, this.y * 0.65 + 1.3, -this.s - 8);
    const sf = (this.speed - 13) / 19;
    cam.fov = THREE.MathUtils.lerp(cam.fov, 60 + sf * 10 + (fly ? 6 : 0) + (cam.aspect < 0.8 ? 12 : 0), dt * 2);
    cam.updateProjectionMatrix();

    this.sun.position.set(this.x + 8, 20, -this.s + 6);
    this.sun.target.position.set(this.x, 0, -this.s - 4);
    this.track.far.position.z = -this.s;

    this.speedLines.update(dt, Math.max(0, sf * 0.8 - 0.1) + (fly ? 0.6 : 0));
    this.particles.update(dt);
  }
}

function easeInOut(p) { return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }

// Petites particules (étincelles, poussière, éclats dorés).
class Particles {
  constructor(scene) {
    this.n = 260;
    this.pos = new Float32Array(this.n * 3);
    this.col = new Float32Array(this.n * 3);
    this.vel = new Float32Array(this.n * 3);
    this.life = new Float32Array(this.n);
    this.i = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const dot = document.createElement('canvas'); dot.width = dot.height = 32;
    const dg = dot.getContext('2d'), grd = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.4, 'rgba(255,255,255,0.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    dg.fillStyle = grd; dg.fillRect(0, 0, 32, 32);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.22, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.points.frustumCulled = false;
    for (let k = 0; k < this.n; k++) this.pos[k * 3 + 1] = -999;
    scene.add(this.points);
    this.c = new THREE.Color();
  }
  emit(x, y, z, color, vx, vy, vz, life) {
    const k = this.i = (this.i + 1) % this.n;
    this.pos.set([x, y, z], k * 3); this.vel.set([vx, vy, vz], k * 3);
    this.c.set(color); this.col.set([this.c.r, this.c.g, this.c.b], k * 3);
    this.life[k] = life;
  }
  burst(x, y, z, color, n, sp) { for (let k = 0; k < n; k++) this.emit(x, y, z, color, (Math.random() - 0.5) * sp, Math.random() * sp, (Math.random() - 0.5) * sp, 0.4 + Math.random() * 0.3); }
  spark(x, y, z, color) { this.emit(x, y, z, color, (Math.random() - 0.5) * 3, Math.random() * 3, 2 + Math.random() * 3, 0.25); }
  update(dt) {
    for (let k = 0; k < this.n; k++) {
      if (this.life[k] <= 0) continue;
      this.life[k] -= dt;
      const j = k * 3;
      this.vel[j + 1] -= 12 * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.life[k] <= 0) this.pos[j + 1] = -999;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

// Traînée de vitesse : traits blancs qui filent autour de la caméra.
class SpeedLines {
  constructor(camera) {
    this.n = 50;
    const pos = new Float32Array(this.n * 6);
    this.data = [];
    for (let i = 0; i < this.n; i++) this.data.push(this.spawn({}));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false });
    this.lines = new THREE.LineSegments(g, this.mat);
    this.lines.frustumCulled = false;
    camera.add(this.lines);
  }
  spawn(d) {
    const a = Math.random() * Math.PI * 2, r = 2.2 + Math.random() * 3;
    d.x = Math.cos(a) * r * 1.4; d.y = Math.sin(a) * r; d.z = -30 - Math.random() * 20; d.len = 2 + Math.random() * 3;
    return d;
  }
  update(dt, k) {
    this.mat.opacity = Math.min(0.6, k * 0.7);
    if (k <= 0.01) return;
    const pos = this.lines.geometry.attributes.position.array;
    this.data.forEach((d, i) => {
      d.z += dt * 70;
      if (d.z > 0) this.spawn(d);
      pos.set([d.x, d.y, d.z, d.x, d.y, d.z - d.len], i * 6);
    });
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
