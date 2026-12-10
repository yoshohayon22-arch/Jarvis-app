// Point d'entrée : rendu, menus, boutique, récompenses, trophées et enchaînement des parties.
import * as THREE from 'three';
import { Game } from './game.js';
import { Input } from './input.js';
import { sound } from './audio.js';
import { save, persist, resetSave, xpForLevel } from './save.js';
import { t, setLang, getLang } from './i18n.js';
import { WORLDS, skyTexture } from './worlds.js';
import { CHARACTERS, buildCharacter, buildCreature, buildCollectible } from './builders.js';

setLang(save.lang);
sound.setVolumes(save.music, save.sfx);

// ---------- rendu ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.type = THREE.PCFShadowMap;
const game = new Game(renderer, {
  onHud: updateHud,
  onPopup: popup,
  onGameOver: gameOver,
});
game.setQuality(save.quality);

// Scène du menu : le personnage choisi sur un podium, Tictac qui rôde derrière.
const menu = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(40, 1, 0.1, 100) };
menu.camera.position.set(0, 2.1, 6.2);
menu.camera.lookAt(0, 1.2, 0);
menu.scene.add(new THREE.HemisphereLight('#ffffff', '#6a5a9a', 1.8));
const ml = new THREE.DirectionalLight('#ffffff', 2.4); ml.position.set(3, 6, 5); ml.castShadow = true; menu.scene.add(ml);
const podium = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.45, 0.35, 40), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }));
podium.position.y = -0.17; podium.receiveShadow = true; menu.scene.add(podium);
const podRing = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.06, 8, 48), new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffb300', emissiveIntensity: 0.5 }));
podRing.rotation.x = Math.PI / 2; menu.scene.add(podRing);
const menuCreature = buildCreature(); menuCreature.position.set(-2.6, -0.2, -2.8); menuCreature.scale.setScalar(0.8); menuCreature.rotation.y = Math.PI + 0.5; menu.scene.add(menuCreature);
const floaters = [];
let menuChar = null;
function refreshMenuScene() {
  if (menuChar) menu.scene.remove(menuChar);
  menuChar = buildCharacter(save.char, save.skin[save.char] || 0);
  menuChar.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  menu.scene.add(menuChar);
  const W = WORLDS[save.world];
  menu.scene.background = skyTexture(W.sky[0], W.sky[1]);
  podium.material.color.set(W.preview).lerp(new THREE.Color('#ffffff'), 0.55);
  floaters.forEach((f) => menu.scene.remove(f));
  floaters.length = 0;
  W.collect.forEach((k, i) => {
    for (let j = 0; j < 2; j++) {
      const f = buildCollectible(k);
      f.position.set((i * 2 + j) % 2 ? 2.6 : -1.9, 0.5 + i * 0.7 + j * 0.4, -1.6 - j * 0.8);
      f.scale.setScalar(0.8);
      f.userData.ph = i * 2 + j;
      menu.scene.add(f); floaters.push(f);
    }
  });
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  game.camera.aspect = w / h; game.camera.updateProjectionMatrix();
  menu.camera.aspect = w / h;
  // en portrait, on recule la caméra du menu pour garder le perso entier
  const portrait = w < h;
  menu.camera.position.set(portrait ? 0 : 1.4, portrait ? 2.2 : 2.1, portrait ? 10 : 6.2);
  menu.camera.lookAt(portrait ? 0 : 1.4, portrait ? 0.65 : 1.2, 0);
  menu.camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------- état global ----------
let mode = 'menu'; // menu | play | pause | over
let screen = 'main';
let shopTab = 'chars';
const ui = document.getElementById('ui');
const hud = document.getElementById('hud');

// ---------- entrées ----------
const input = new Input(canvas);
input.on((a, src, raw) => {
  sound.unlock();
  if (mode === 'play') {
    if (a === 'pause') return pauseGame();
    game.action(a);
    return;
  }
  menuNav(a, src, raw);
});
document.addEventListener('pointerdown', () => sound.unlock(), { capture: true });
document.getElementById('btnPause').addEventListener('click', () => pauseGame());
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pauseGame(); });

// Navigation dans les menus au clavier et à la manette.
let focusIdx = -1;
function focusables() { return [...ui.querySelectorAll('.screen:last-child button:not([disabled]), .screen:last-child input')]; }
function menuNav(a, src, raw) {
  const list = focusables();
  if (!list.length) return;
  let move = 0, confirm = false, back = false;
  if (src === 'key') {
    if (raw === 'ArrowUp' || raw === 'ArrowLeft') move = -1;
    else if (raw === 'ArrowDown' || raw === 'ArrowRight') move = 1;
    else if (raw === 'Escape') back = true;
    else return; // Entrée / Espace : comportement natif du bouton
  } else if (src === 'pad') {
    if (raw === 'up' || raw === 'left') move = -1;
    else if (raw === 'down' || raw === 'right') move = 1;
    else if (raw === 'A') confirm = true;
    else if (raw === 'B') back = true;
    else if (raw === 'start' && mode === 'pause') return resumeGame();
  } else return;
  if (back) { const b = ui.querySelector('.screen:last-child [data-back]'); if (b) b.click(); else if (mode === 'pause') resumeGame(); return; }
  const cur = list.indexOf(document.activeElement);
  if (confirm) { (cur >= 0 ? list[cur] : list[0]).click(); return; }
  focusIdx = cur < 0 ? 0 : (cur + move + list.length) % list.length;
  list[focusIdx].focus();
  list[focusIdx].scrollIntoView({ block: 'nearest' });
  sound.sfx('tick');
}

// ---------- petites aides d'interface ----------
const h = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
const coinHtml = (n) => `<span class="price"><span class="coin-ico"></span>${n.toLocaleString(getLang())}</span>`;
function toast(msg) { const el = h(`<div class="toast">${msg}</div>`); document.getElementById('app').appendChild(el); setTimeout(() => el.remove(), 2700); }
function bind(root, sel, fn) { root.querySelectorAll(sel).forEach((el) => el.addEventListener('click', (e) => { sound.sfx('click'); fn(el, e); })); }

function topbar() {
  const need = xpForLevel(save.level);
  return `<div class="topbar">
    <span class="pill"><span class="lvl">${save.level}</span>${Math.floor(save.xp)}/${need} XP</span>
    <span class="pill">🏆 ${save.best.toLocaleString(getLang())}</span>
    <span class="pill"><span class="coin-ico"></span>${save.coins.toLocaleString(getLang())}</span>
  </div>`;
}

function show(name) {
  screen = name;
  ui.innerHTML = '';
  const el = SCREENS[name]();
  ui.appendChild(el);
  focusIdx = -1;
}

// ---------- écrans ----------
const SCREENS = {
  main() {
    refreshMenuScene();
    const dailyReady = save.daily.last !== today();
    const el = h(`<div class="screen">
      ${topbar()}
      <div class="logo">ROLL<span>RUSH</span></div>
      <p class="tagline">${t('tagline')} · ${t('world_' + save.world)}</p>
      <div class="menu-spacer"></div>
      <div class="play-row"><button class="btn primary" data-go="play">▶ ${t('play')}</button></div>
      <div class="menu-grid">
        <button class="btn" data-go="worlds"><span class="ico">🌍</span>${t('worlds')}</button>
        <button class="btn" data-go="chars"><span class="ico">🛼</span>${t('characters')}</button>
        <button class="btn" data-go="shop"><span class="ico">🛍️</span>${t('shop')}</button>
        <button class="btn ${dailyReady ? 'pink' : ''}" data-go="rewards"><span class="ico">🎁</span>${t('rewards')}</button>
        <button class="btn" data-go="trophies"><span class="ico">🏆</span>${t('trophies')}</button>
        <button class="btn" data-go="settings"><span class="ico">⚙️</span>${t('settings')}</button>
      </div>
    </div>`);
    bind(el, '[data-go]', (b) => (b.dataset.go === 'play' ? startGame() : show(b.dataset.go)));
    return el;
  },

  worlds() {
    const el = h(`<div class="screen">${topbar()}<div class="panel">
      <h2>🌍 ${t('worlds')}</h2>
      <div class="cards">${Object.entries(WORLDS).map(([id, w]) => {
        const owned = save.worlds.includes(id), sel = save.world === id;
        return `<div class="card ${sel ? 'sel' : ''}">
          <div class="sw" style="background:linear-gradient(160deg, ${w.sky[0]}, ${w.preview})">${t('world_' + id)}</div>
          <p>${t('worldDesc_' + id)}</p>
          ${sel ? `<button class="btn small" disabled>✓ ${t('selected')}</button>`
            : owned ? `<button class="btn small mint" data-sel="${id}">${t('select')}</button>`
            : `<button class="btn small" data-buy="${id}" ${save.coins < w.price ? 'disabled' : ''}>${t('buy')} ${coinHtml(w.price)}</button>`}
        </div>`;
      }).join('')}</div>
    </div><div class="menu-spacer"></div><button class="btn back" data-back>← ${t('back')}</button></div>`);
    bind(el, '[data-sel]', (b) => { save.world = b.dataset.sel; persist(); show('worlds'); refreshMenuScene(); });
    bind(el, '[data-buy]', (b) => buy(WORLDS[b.dataset.buy].price, () => { save.worlds.push(b.dataset.buy); save.world = b.dataset.buy; }, 'worlds'));
    bind(el, '[data-back]', () => show('main'));
    return el;
  },

  chars() {
    const el = h(`<div class="screen">${topbar()}<div class="panel">
      <h2>🛼 ${t('characters')}</h2>
      <div class="cards">${Object.entries(CHARACTERS).map(([id, c]) => {
        const owned = save.chars.includes(id), sel = save.char === id;
        const sk = c.skins[save.skin[id] || 0];
        return `<div class="card ${sel ? 'sel' : ''}">
          <div class="sw" style="background:linear-gradient(160deg, ${sk.top}, ${sk.bottom})">${t('char_' + id)}</div>
          <p>${t('charDesc_' + id)}</p>
          <div class="dots">${c.skins.map((s, i) => {
            const own = (save.skins[id] || []).includes(i);
            return `<button class="btn small" style="padding:4px;min-height:30px;box-shadow:none;background:${(save.skin[id] || 0) === i ? '#7c4dff' : 'transparent'}" data-skin="${id}:${i}" ${owned && own ? '' : 'disabled'} aria-label="${t('skin', { n: i + 1 })}"><i style="background:linear-gradient(135deg, ${s.top} 50%, ${s.bottom} 50%)"></i></button>`;
          }).join('')}</div>
          ${sel ? `<button class="btn small" disabled>✓ ${t('selected')}</button>`
            : owned ? `<button class="btn small mint" data-sel="${id}">${t('select')}</button>`
            : `<button class="btn small" data-buy="${id}" ${save.coins < c.price ? 'disabled' : ''}>${t('buy')} ${coinHtml(c.price)}</button>`}
        </div>`;
      }).join('')}</div>
      <p class="small-note">${t('tabSkins')} : ${t('shop')} → ${t('tabSkins')}</p>
    </div><div class="menu-spacer"></div><button class="btn back" data-back>← ${t('back')}</button></div>`);
    bind(el, '[data-sel]', (b) => { save.char = b.dataset.sel; persist(); refreshMenuScene(); show('chars'); });
    bind(el, '[data-skin]', (b) => { const [id, i] = b.dataset.skin.split(':'); save.skin[id] = +i; save.char = id; persist(); refreshMenuScene(); show('chars'); });
    bind(el, '[data-buy]', (b) => buy(CHARACTERS[b.dataset.buy].price, () => { save.chars.push(b.dataset.buy); save.char = b.dataset.buy; unlockTrophy('shop'); }, 'chars'));
    bind(el, '[data-back]', () => show('main'));
    return el;
  },

  shop() {
    const tabs = ['chars', 'skins', 'upgrades', 'worlds'];
    const tabName = { chars: 'tabChars', skins: 'tabSkins', upgrades: 'tabUpgrades', worlds: 'tabWorlds' };
    let body = '';
    if (shopTab === 'chars') {
      body = Object.entries(CHARACTERS).map(([id, c]) => {
        const owned = save.chars.includes(id), sk = c.skins[0];
        return `<div class="card"><div class="sw" style="background:linear-gradient(160deg, ${sk.top}, ${sk.bottom})">${t('char_' + id)}</div>
          <p>${t('charDesc_' + id)}</p>
          ${owned ? `<button class="btn small" disabled>✓ ${t('owned')}</button>` : `<button class="btn small" data-buychar="${id}" ${save.coins < c.price ? 'disabled' : ''}>${t('buy')} ${coinHtml(c.price)}</button>`}
        </div>`;
      }).join('');
    } else if (shopTab === 'skins') {
      body = Object.entries(CHARACTERS).flatMap(([id, c]) => c.skins.map((s, i) => {
        if (i === 0) return '';
        const ownChar = save.chars.includes(id), own = (save.skins[id] || []).includes(i);
        return `<div class="card"><div class="sw" style="background:linear-gradient(135deg, ${s.top} 50%, ${s.bottom} 50%)">${t('char_' + id)}</div>
          <p>${t('skin', { n: i + 1 })}${ownChar ? '' : ' · ' + t('locked')}</p>
          ${own ? `<button class="btn small mint" data-wear="${id}:${i}">${t('select')}</button>` : `<button class="btn small" data-buyskin="${id}:${i}" ${!ownChar || save.coins < s.price ? 'disabled' : ''}>${t('buy')} ${coinHtml(s.price)}</button>`}
        </div>`;
      })).join('');
    } else if (shopTab === 'upgrades') {
      body = ['superjump', 'fly', 'x2'].map((k) => {
        const lvl = save.upgrades[k], cost = 300 * (lvl + 1);
        const col = { superjump: '#2ee6a6', fly: '#00b4d8', x2: '#ff4fd8' }[k];
        return `<div class="card"><div class="sw" style="background:${col}">${t('pu_' + k)}</div>
          <p>${t('upgradeLvl', { n: lvl })} · ${t('duration', { s: 8 + lvl * 2 })}</p>
          ${lvl >= 5 ? `<button class="btn small" disabled>${t('maxed')}</button>` : `<button class="btn small" data-up="${k}" ${save.coins < cost ? 'disabled' : ''}>+2 s · ${coinHtml(cost)}</button>`}
        </div>`;
      }).join('');
    } else {
      body = Object.entries(WORLDS).map(([id, w]) => {
        const owned = save.worlds.includes(id);
        return `<div class="card"><div class="sw" style="background:linear-gradient(160deg, ${w.sky[0]}, ${w.preview})">${t('world_' + id)}</div>
          <p>${t('worldDesc_' + id)}</p>
          ${owned ? `<button class="btn small" disabled>✓ ${t('owned')}</button>` : `<button class="btn small" data-buyworld="${id}" ${save.coins < w.price ? 'disabled' : ''}>${t('buy')} ${coinHtml(w.price)}</button>`}
        </div>`;
      }).join('');
    }
    const el = h(`<div class="screen">${topbar()}<div class="panel">
      <h2>🛍️ ${t('shop')}</h2>
      <div class="tabs">${tabs.map((k) => `<button class="btn ${shopTab === k ? 'on' : ''}" data-tab="${k}">${t(tabName[k])}</button>`).join('')}</div>
      <div class="cards">${body}</div>
    </div><div class="menu-spacer"></div><button class="btn back" data-back>← ${t('back')}</button></div>`);
    bind(el, '[data-tab]', (b) => { shopTab = b.dataset.tab; show('shop'); });
    bind(el, '[data-buychar]', (b) => buy(CHARACTERS[b.dataset.buychar].price, () => { save.chars.push(b.dataset.buychar); unlockTrophy('shop'); }, 'shop'));
    bind(el, '[data-buyskin]', (b) => {
      const [id, i] = b.dataset.buyskin.split(':');
      buy(CHARACTERS[id].skins[+i].price, () => { save.skins[id].push(+i); save.skin[id] = +i; save.char = id; unlockTrophy('shop'); }, 'shop');
    });
    bind(el, '[data-wear]', (b) => { const [id, i] = b.dataset.wear.split(':'); save.skin[id] = +i; save.char = id; persist(); toast('✓ ' + t('char_' + id)); show('shop'); });
    bind(el, '[data-up]', (b) => { const k = b.dataset.up; buy(300 * (save.upgrades[k] + 1), () => { save.upgrades[k]++; }, 'shop'); });
    bind(el, '[data-buyworld]', (b) => buy(WORLDS[b.dataset.buyworld].price, () => { save.worlds.push(b.dataset.buyworld); }, 'shop'));
    bind(el, '[data-back]', () => show('main'));
    return el;
  },

  rewards() {
    const ready = save.daily.last !== today();
    const streak = ready ? (save.daily.last === yesterday() ? save.daily.streak + 1 : 1) : save.daily.streak;
    const amount = dailyAmount(streak);
    const need = xpForLevel(save.level);
    const el = h(`<div class="screen">${topbar()}<div class="panel">
      <h2>🎁 ${t('daily')}</h2>
      <p>${t('streak', { n: streak })} · ${coinHtml(amount)}</p>
      <div class="dots" style="margin:8px 0 12px">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<i style="width:34px;height:34px;display:grid;place-items:center;font-size:12px;font-weight:900;font-style:normal;background:${d <= (ready ? streak - 1 : streak) ? '#ffd23f' : d === streak && ready ? '#ff4f7b' : '#eee'}">${d}</i>`).join('')}</div>
      ${ready ? `<button class="btn pink" data-claim>${t('claim')} ${coinHtml(amount)}</button>` : `<p class="small-note">${t('claimed')}</p>`}
    </div>
    <div class="panel">
      <h2>⭐ ${t('level')} ${save.level}</h2>
      <div class="xpbar"><i style="width:${Math.min(100, save.xp / need * 100)}%"></i></div>
      <p class="small-note">${t('xpBar', { a: Math.floor(save.xp), b: need })} — ${t('nextReward')}</p>
    </div><div class="menu-spacer"></div><button class="btn back" data-back>← ${t('back')}</button></div>`);
    bind(el, '[data-claim]', () => {
      save.daily = { last: today(), streak };
      save.coins += amount; persist(); sound.sfx('buy'); toast('+' + amount); show('rewards');
    });
    bind(el, '[data-back]', () => show('main'));
    return el;
  },

  trophies() {
    const el = h(`<div class="screen">${topbar()}<div class="panel">
      <h2>🏆 ${t('trophies')} (${Object.keys(save.trophies).length}/${TROPHIES.length})</h2>
      ${TROPHIES.map(([id, ico]) => `<div class="trophy ${save.trophies[id] ? 'done' : ''}"><div class="t-ico">${ico}</div><div><b>${t('tr_' + id)}</b><small>${t('tr_' + id + '_d')}</small></div></div>`).join('')}
    </div><div class="menu-spacer"></div><button class="btn back" data-back>← ${t('back')}</button></div>`);
    bind(el, '[data-back]', () => show('main'));
    return el;
  },

  settings() {
    const el = h(`<div class="screen">${topbar()}<div class="panel">
      <h2>⚙️ ${t('settings')}</h2>
      <div class="row"><label>${t('language')}</label><div class="seg"><button data-lang="fr" class="${getLang() === 'fr' ? 'on' : ''}">Français</button><button data-lang="en" class="${getLang() === 'en' ? 'on' : ''}">English</button></div></div>
      <div class="row"><label for="vMusic">${t('music')}</label><input id="vMusic" type="range" min="0" max="1" step="0.05" value="${save.music}"></div>
      <div class="row"><label for="vSfx">${t('sfx')}</label><input id="vSfx" type="range" min="0" max="1" step="0.05" value="${save.sfx}"></div>
      <div class="row"><label>${t('quality')}</label><div class="seg"><button data-q="high" class="${save.quality === 'high' ? 'on' : ''}">${t('high')}</button><button data-q="low" class="${save.quality === 'low' ? 'on' : ''}">${t('low')}</button></div></div>
      <div class="row" style="display:block"><label>${t('controls')}</label><p class="small-note">${t('controlsText')}</p></div>
      <div class="row"><span></span><button class="btn small" data-reset>${t('resetSave')}</button></div>
    </div><div class="menu-spacer"></div><button class="btn back" data-back>← ${t('back')}</button></div>`);
    bind(el, '[data-lang]', (b) => { save.lang = b.dataset.lang; setLang(save.lang); persist(); show('settings'); });
    bind(el, '[data-q]', (b) => { save.quality = b.dataset.q; game.setQuality(save.quality); resize(); persist(); show('settings'); });
    el.querySelector('#vMusic').addEventListener('input', (e) => { save.music = +e.target.value; sound.setVolumes(save.music, save.sfx); persist(); });
    el.querySelector('#vSfx').addEventListener('input', (e) => { save.sfx = +e.target.value; sound.setVolumes(save.music, save.sfx); sound.sfx('coin'); persist(); });
    bind(el, '[data-reset]', (b) => {
      // deux clics : le premier demande confirmation (les fenêtres confirm() sont bloquées dans certains cadres)
      if (b.dataset.armed) { resetSave(); setLang(save.lang); game.setQuality(save.quality); show('settings'); toast('✓'); }
      else { b.dataset.armed = '1'; b.textContent = t('resetConfirm'); b.classList.add('pink'); }
    });
    bind(el, '[data-back]', () => show('main'));
    return el;
  },
};

function buy(price, apply, back) {
  if (save.coins < price) { toast(t('notEnough')); return; }
  save.coins -= price; apply();
  if (save.worlds.length >= 3) unlockTrophy('worlds');
  persist(); sound.sfx('buy'); refreshMenuScene(); show(back);
}

// ---------- bonus quotidien ----------
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const today = () => dayKey(new Date());
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };
const dailyAmount = (streak) => 50 * Math.min(7, streak);

// ---------- trophées ----------
const TROPHIES = [
  ['first', '🛼'], ['d1000', '🏁'], ['d3000', '🗺️'], ['c100', '💰'], ['combo5', '🌀'], ['combo10', '🔥'],
  ['grind', '⚡'], ['fly', '🪽'], ['s10k', '💯'], ['worlds', '🌍'], ['lvl5', '⭐'], ['shop', '👕'],
];
function unlockTrophy(id) {
  if (save.trophies[id]) return;
  save.trophies[id] = Date.now(); persist();
  toast('🏆 ' + t('trophyDone', { t: t('tr_' + id) }));
}

// ---------- partie ----------
function startGame() {
  sound.unlock();
  mode = 'play';
  ui.innerHTML = '';
  hud.classList.remove('hidden');
  document.getElementById('popups').innerHTML = '';
  game.start({ world: save.world, char: save.char, skin: save.skin[save.char] || 0, upgrades: save.upgrades });
  canvas.focus();
}

function pauseGame() {
  if (mode !== 'play') return;
  mode = 'pause';
  sound.setRoll(0, 0);
  sound.stopMusic();
  const el = h(`<div class="screen dim"><div class="over-card">
    <h1 style="color:var(--violet)">${t('paused')}</h1>
    <div class="btn-row" style="margin-top:16px"><button class="btn primary" data-resume>▶ ${t('resume')}</button></div>
    <div class="btn-row" style="margin-top:12px"><button class="btn" data-quit data-back>${t('quit')}</button></div>
  </div></div>`);
  ui.innerHTML = ''; ui.appendChild(el);
  bind(el, '[data-resume]', resumeGame);
  bind(el, '[data-quit]', () => { mode = 'menu'; hud.classList.add('hidden'); show('main'); });
  el.querySelector('[data-resume]').focus();
}
function resumeGame() {
  if (mode !== 'pause') return;
  mode = 'play'; ui.innerHTML = '';
  sound.playMusic(game.inBonus ? 'chiptune' : WORLDS[save.world].music);
  last = performance.now();
}

function gameOver(r) {
  mode = 'over';
  sound.setRoll(0, 0);
  const isBest = r.score > save.best;
  if (isBest) save.best = r.score;
  save.coins += r.coins;
  save.stats.runs++; save.stats.coins += r.coins; save.stats.dist += r.dist; save.stats.tricks += r.tricks;
  const xp = Math.floor(r.score / 50) + r.coins;
  save.xp += xp;
  const levelMsgs = [];
  while (save.xp >= xpForLevel(save.level)) {
    save.xp -= xpForLevel(save.level); save.level++;
    const reward = 100 * save.level; save.coins += reward;
    levelMsgs.push(t('levelUp', { n: save.level, c: reward }));
  }
  persist();
  unlockTrophy('first');
  if (r.dist >= 1000) unlockTrophy('d1000');
  if (r.dist >= 3000) unlockTrophy('d3000');
  if (r.coins >= 100) unlockTrophy('c100');
  if (r.bestCombo >= 5) unlockTrophy('combo5');
  if (r.bestCombo >= 10) unlockTrophy('combo10');
  if (r.maxRail >= 3) unlockTrophy('grind');
  if (r.flew) unlockTrophy('fly');
  if (r.score >= 10000) unlockTrophy('s10k');
  if (save.level >= 5) unlockTrophy('lvl5');
  if (levelMsgs.length) sound.sfx('level');

  hud.classList.add('hidden');
  const cause = { caught: t('caught'), crashed: t('crashed'), fell: t('fell') }[r.cause];
  const el = h(`<div class="screen dim"><div class="over-card">
    <h1>${t('gameOver')}</h1>
    <div class="cause">${cause}</div>
    <div class="big-score">${r.score.toLocaleString(getLang())}</div>
    ${isBest ? `<div class="newbest">🏆 ${t('newBest')}</div>` : `<div class="small-note">${t('best')} : ${save.best.toLocaleString(getLang())}</div>`}
    <div class="stats">
      <div>${r.dist} m<small>${t('distance')}</small></div>
      <div>${coinHtml(r.coins)}<small>${t('coins')}</small></div>
      <div>+${xp}<small>${t('xpGain')}</small></div>
    </div>
    ${levelMsgs.map((m) => `<p style="font-weight:900;color:var(--violet);margin:4px 0">⭐ ${m}</p>`).join('')}
    <div class="btn-row" style="margin-top:12px">
      <button class="btn primary" data-retry>↻ ${t('retry')}</button>
    </div>
    <div class="btn-row" style="margin-top:12px"><button class="btn" data-menu data-back>${t('menu')}</button></div>
  </div></div>`);
  ui.innerHTML = ''; ui.appendChild(el);
  bind(el, '[data-retry]', startGame);
  bind(el, '[data-menu]', () => { mode = 'menu'; show('main'); });
  setTimeout(() => el.querySelector('[data-retry]')?.focus(), 50);
}

// ---------- HUD ----------
const hScore = document.getElementById('hScore'), hDist = document.getElementById('hDist'), hCoins = document.getElementById('hCoins');
const hCombo = document.getElementById('hCombo'), hComboLabel = document.getElementById('hComboLabel'), hComboFill = document.getElementById('hComboFill');
const hPowers = document.getElementById('hPowers'), hDanger = document.getElementById('hDanger');
let lastPowerKey = '';
function updateHud(s) {
  hScore.textContent = s.score.toLocaleString(getLang());
  hDist.textContent = s.dist + ' m';
  hCoins.textContent = s.coins;
  const on = s.combo > 0;
  hCombo.classList.toggle('on', on);
  if (on) { hComboLabel.textContent = `${t('combo')} ${s.combo} · x${s.comboMult}`; hComboFill.style.width = Math.max(0, s.comboT * 100) + '%'; }
  const active = Object.keys(s.power).filter((k) => s.power[k] > 0);
  const key = active.join(',');
  if (key !== lastPowerKey) {
    hPowers.innerHTML = active.map((k) => `<div class="power-chip" data-k="${k}">${t('pu_' + k)}<span class="bar"><i></i></span></div>`).join('');
    lastPowerKey = key;
  }
  hPowers.querySelectorAll('.power-chip').forEach((c) => { c.querySelector('i').style.width = (s.power[c.dataset.k] / s.powerMax[c.dataset.k] * 100) + '%'; });
  hDanger.style.boxShadow = s.chase > 0.3 ? `inset 0 0 ${40 + s.chase * 60}px ${s.chase * 20}px rgba(255,40,80,${(s.chase - 0.3) * 0.7})` : 'none';
}

function popup(text, kind) {
  const box = document.getElementById('popups');
  if (kind === 'hint') text = t(matchMedia('(pointer: coarse)').matches ? 'hintTouch' : 'hint');
  else text = t(text);
  const el = h(`<div class="popup ${kind}"></div>`);
  el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => el.remove(), kind === 'hint' ? 4000 : 1100);
}

// ---------- boucle principale ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  input.poll();
  if (mode === 'play') {
    game.update(dt);
    renderer.render(game.scene, game.camera);
  } else if (mode === 'pause' || mode === 'over') {
    if (mode === 'over') game.update(dt);
    renderer.render(game.scene, game.camera);
  } else {
    const tt = now / 1000;
    if (menuChar) {
      menuChar.rotation.y = Math.PI + Math.sin(tt * 0.6) * 0.9;
      const u = menuChar.userData, st = Math.sin(tt * 4);
      u.legL.rotation.x = st * 0.3; u.legR.rotation.x = -st * 0.3; u.armL.rotation.x = -st * 0.4; u.armR.rotation.x = st * 0.4;
      u.body.position.y = 0.82 + Math.abs(st) * 0.03;
    }
    menuCreature.position.y = -0.2 + Math.abs(Math.sin(tt * 2)) * 0.15;
    menuCreature.userData.key.rotation.z = tt * 3;
    menuCreature.userData.tail.rotation.z = Math.sin(tt * 3) * 0.5;
    floaters.forEach((f) => { f.rotation.y = tt * 2 + f.userData.ph; f.position.y += Math.sin(tt * 2 + f.userData.ph) * 0.003; });
    renderer.render(menu.scene, menu.camera);
  }
}
show('main');
requestAnimationFrame(frame);
window.__rr = { game, save }; // accès console pour le débogage
