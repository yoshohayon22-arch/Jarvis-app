import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/core/config';
import { EventBus } from '../src/core/events';
import { carriedWeight, newGameState, upgradeState, type GameState } from '../src/core/state';
import { Camp } from '../src/survival/camp';
import { Craft } from '../src/survival/craft';
import { Fires } from '../src/survival/fire';
import { freshnessLeft, putItem, rotStep, takeItem } from '../src/survival/stock';
import { Survival } from '../src/survival/survival';

const fresh = () => { const s = newGameState({ x: 0, y: 2, z: 0 }); const bus = new EventBus(); return { s, bus, sv: new Survival(s, bus), craft: new Craft(s, bus), camp: new Camp(s, bus), fires: new Fires(s, bus) }; };
const CAMP = { x: 0, z: 0 };

describe('poids', () => {
  it('on ne porte pas plus que la charge maximale', () => {
    const { s, sv } = fresh();
    let n = 0;
    while (sv.add('coco', 1, true)) n++;
    expect(n).toBe(Math.floor(CONFIG.carry.maxKg / CONFIG.items.coco.poids));
    expect(carriedWeight(s)).toBeLessThanOrEqual(CONFIG.carry.maxKg);
  });
  it('la surcharge ralentit', () => {
    const { sv } = fresh();
    expect(sv.speedFactor()).toBe(1);
    sv.addUpTo('pierre', 16);
    expect(sv.speedFactor()).toBeLessThan(0.75);
  });
});

describe('pourriture', () => {
  it('une denrée pourrit après sa durée, la plus ancienne d’abord', () => {
    const stock = {}, f = {};
    putItem(stock, f, 'banane', 2, 0);
    putItem(stock, f, 'banane', 1, 2);
    expect(freshnessLeft(f, 'banane', 1.25)).toBeCloseTo(0.5);
    expect(rotStep(stock, f, 2.6)).toEqual(['banane', 'banane']);
    expect(stock).toEqual({ banane: 1, pourri: 2 });
    expect(takeItem(stock, f, 'banane', 1)).toEqual([2]);
  });
  it('le bois ne pourrit pas', () => {
    const stock = {}, f = {};
    putItem(stock, f, 'bois', 3, 0);
    expect(rotStep(stock, f, 99)).toEqual([]);
    expect(freshnessLeft(f, 'bois', 99)).toBeNull();
  });
});

describe('manger', () => {
  it('le taro cru rend malade, cuit il nourrit', () => {
    const { s, sv } = fresh();
    sv.add('taro'); sv.add('taroCuit');
    const h = s.gauges.sante;
    sv.consume('taro', 0);
    expect(s.gauges.sante).toBeLessThan(h);
    const f = s.gauges.faim;
    sv.consume('taroCuit', 0);
    expect(s.gauges.faim - f).toBeCloseTo(CONFIG.items.taroCuit.faim);
  });
  it('la noix de coco laisse une coque, qu’on remplit à la rivière', () => {
    const { s, sv } = fresh();
    sv.add('coco'); sv.consume('coco');
    expect(s.inventory).toEqual({ coque: 1 });
    expect(sv.fillShell()).toBe(true);
    expect(s.inventory).toEqual({ eauDouce: 1 });
  });
});

describe('outils', () => {
  it('se fabriquent, s’usent et cassent', () => {
    const { s, bus, craft } = fresh();
    let broke = '';
    bus.on('toolBroke', (e) => { broke = e.tool; });
    expect(craft.craftTool('couteau')).not.toBeNull();
    Object.assign(s.inventory, { silex: 1, bois: 1, liane: 1 });
    expect(craft.craftTool('couteau')).toBeNull();
    expect(s.inventory).toEqual({});
    expect(craft.toolFor('lame')).toBe('couteau');
    expect(craft.toolFor('hache')).toBeNull();
    for (let i = 0; i < CONFIG.tools.couteau.usages; i++) craft.use('couteau');
    expect(broke).toBe('couteau');
    expect(s.tools.couteau).toBeUndefined();
  });
});

describe('cuisson', () => {
  it('cuit, puis brûle si on l’oublie', () => {
    const { s, bus, fires } = fresh();
    const seen: string[] = [];
    bus.on('cooked', (e) => seen.push(e.burnt ? 'brûlé' : 'cuit'));
    s.inventory.bois = 3;
    const f = fires.build(1, 2, 1);
    f.lit = true; f.fuel = 9999;
    fires.cook(f, 'crabe');
    fires.step(CONFIG.items.crabe.cuisson - 1, 1);
    expect(fires.ready(f)).toBeNull();
    fires.step(2, 1);
    expect(fires.ready(f)).toBe('crabeCuit');
    fires.step(CONFIG.items.crabe.cuisson * CONFIG.cooking.burnFactor, 1);
    expect(seen).toEqual(['cuit', 'brûlé']);
    expect(f.cook.length).toBe(0);
  });
  it('un feu sous l’abri résiste à la pluie', () => {
    const { s, fires, camp } = fresh();
    camp.build('abri', 0, 2, 0, 0);
    s.inventory.bois = 6;
    const a = fires.build(1, 2, 1), b = fires.build(30, 2, 30);
    a.lit = b.lit = true; a.fuel = b.fuel = 9999;
    s.weather.rain = 1;
    fires.step(CONFIG.fire.rainExtinguishSeconds + 5, 1, (f) => camp.covers(f.x, f.z));
    expect(a.lit).toBe(true);
    expect(b.lit).toBe(false);
  });
});

describe('camp', () => {
  it('refuse de construire loin du naufrage, dans l’eau ou en pente', () => {
    const { camp } = fresh();
    expect(camp.refusal('abri', 500, 0, CAMP, 3, 1)).toMatch(/loin/);
    expect(camp.refusal('abri', 5, 0, CAMP, 0.2, 1)).toMatch(/eau/);
    expect(camp.refusal('abri', 5, 0, CAMP, 3, 0.7)).toMatch(/pente/);
    expect(camp.refusal('abri', 5, 0, CAMP, 3, 1)).toBeNull();
    expect(camp.refusal('cabane', 5, 0, CAMP, 3, 1)).toMatch(/abri/);
  });
  it('la cabane remplace l’abri et agrandit la réserve', () => {
    const { s, camp } = fresh();
    camp.build('abri', 0, 2, 0, 0);
    expect(camp.reserveCapacity()).toBe(CONFIG.camp.reserveKg.abri);
    camp.build('cabane', 0, 2, 0, 0);
    expect(s.structures.length).toBe(1);
    expect(camp.reserveCapacity()).toBe(CONFIG.camp.reserveKg.cabane);
  });
  it('la réserve garde les affaires quand on meurt', () => {
    const { s, sv, camp } = fresh();
    camp.build('abri', 0, 2, 0, 0);
    sv.addUpTo('bois', 4); sv.add('banane');
    expect(camp.deposit('bois')).toBe(4);
    sv.respawn({ x: 0, y: 2, z: 0 });
    expect(s.inventory).toEqual({});
    expect(camp.withdraw('bois')).toBe(4);
  });
  it('le collecteur se remplit sous la pluie et donne de l’eau propre', () => {
    const { s, camp } = fresh();
    const c = camp.build('collecteur', 4, 2, 0, 0);
    expect(camp.drink(c)).toBe(false);
    s.weather.rain = 1;
    camp.step(1000);
    expect(c.eau).toBe(CONFIG.camp.collectorDoses);
    s.gauges.soif = 10;
    expect(camp.drink(c)).toBe(true);
    expect(s.gauges.soif).toBe(10 + CONFIG.camp.collectorThirst);
  });
});

describe('sauvegarde', () => {
  it('une partie de la phase 1 se charge encore', () => {
    const old = newGameState({ x: 0, y: 2, z: 0 }) as unknown as Record<string, unknown>;
    for (const k of ['fresh', 'tools', 'equipped', 'structures', 'nextStructureId', 'reserve', 'reserveFresh']) delete old[k];
    old.version = 1;
    old.fires = [{ id: 1, x: 0, y: 0, z: 0, fuel: 10, lit: true, strokes: 0, rainTimer: 0 }];
    const s = upgradeState(old as unknown as GameState);
    expect(s.version).toBe(CONFIG.save.version);
    expect(s.structures).toEqual([]);
    expect(s.fires[0].cook).toEqual([]);
  });
});
