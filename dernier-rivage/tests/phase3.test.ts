import { describe, expect, it } from 'vitest';
import { CONFIG, type ItemId, type RecipeId } from '../src/core/config';
import { EventBus } from '../src/core/events';
import { newGameState, upgradeState, type GameState } from '../src/core/state';
import { Bolt, type BoltSenses, type BoltWorld, type Spot } from '../src/robot/bolt';

const B = CONFIG.bolt;
function setup(items: Spot[] = []) {
  const s = newGameState({ x: 0, y: 2, z: 0 }), bus = new EventBus(), said: string[] = [];
  bus.on('bolt', (e) => said.push(e.text));
  const taken: string[] = [];
  const world: BoltWorld = {
    heightAt: () => 2, flatness: () => 1, obstacle: () => null,
    wet: (x) => x > 50, // la mer commence à x = 50
    nearestItem: (x, z, r, types, skip) => items.filter((i) => !taken.includes(i.id) && !skip.has(i.id) && types.includes(i.type) && Math.hypot(i.x - x, i.z - z) <= r)[0] ?? null,
    collect: (sp) => { taken.push(sp.id); },
  };
  const bolt = new Bolt(s, bus, () => 0.5);
  const senses = (o: Partial<BoltSenses> = {}): BoltSenses => ({ player: s.player, playerSpeed: 2, daylight: 1, covered: false, ...o });
  const run = (seconds: number, o: Partial<BoltSenses> = {}) => { for (let t = 0; t < seconds; t += 0.05) bolt.step(0.05, 0.05, world, senses(o)); };
  return { s, bus, bolt, world, said, taken, run };
}
function wake(s: GameState, bolt: Bolt) {
  for (const p of B.parts as readonly ItemId[]) s.inventory[p] = 1;
  bolt.startSite(0, 2, 0, 0); delete s.inventory.boltChassis;
  let p: ItemId | null;
  while ((p = bolt.nextPart())) { bolt.place(p); delete s.inventory[p]; }
  for (let i = 0; i < B.assembleStrokes; i++) bolt.assemble();
}

describe('assemblage de Bolt', () => {
  it('le châssis se pose en premier', () => {
    const { s, bolt } = setup();
    s.inventory.boltRoues = 1;
    expect(bolt.nextPart()).toBeNull();
    s.inventory.boltChassis = 1;
    expect(bolt.nextPart()).toBe('boltChassis');
  });
  it('il faut toutes les pièces, puis plusieurs gestes, pour qu\'il s\'éveille', () => {
    const { s, bolt, bus } = setup();
    let awake = 0; bus.on('boltAwake', () => awake++);
    bolt.startSite(3, 2, 4, 0);
    expect(bolt.assemble()).toBe(false);
    expect(bolt.missingParts().length).toBe(B.parts.length - 1);
    wake(s, bolt);
    expect(s.bolt.active).toBe(true);
    expect(awake).toBe(1);
    expect(s.bolt.messages.length).toBe(1);
  });
  it('les pièces perdues en mourant retournent à l\'épave', () => {
    const { s, bolt } = setup();
    bolt.found('boltTete'); bolt.found('boltRoues');
    bolt.lose(['boltTete']);
    expect(s.bolt.found).toEqual(['boltRoues']);
  });
});

describe('Bolt compagnon', () => {
  it('suit son compagnon et s\'arrête à distance', () => {
    const { s, bolt, run } = setup();
    wake(s, bolt);
    s.player.x = 30;
    run(20);
    const d = Math.hypot(s.player.x - s.bolt.x, s.player.z - s.bolt.z);
    expect(d).toBeLessThan(B.followDist + 0.2);
    expect(d).toBeGreaterThan(1.5);
  });
  it('n\'entre pas dans l\'eau', () => {
    const { s, bolt, run, said } = setup();
    wake(s, bolt);
    s.player.x = 80;
    run(40);
    expect(s.bolt.x).toBeLessThanOrEqual(50);
    expect(said.some((t) => t.includes('étanche'))).toBe(true);
  });
  it('reste sur place quand on le lui ordonne', () => {
    const { s, bolt, run } = setup();
    wake(s, bolt);
    bolt.command('reste');
    s.player.x = 30;
    run(10);
    expect(s.bolt.x).toBe(0);
  });
  it('la lampe vide la batterie la nuit, le soleil et la manivelle la rechargent', () => {
    const { s, bolt, run } = setup();
    wake(s, bolt);
    bolt.command('reste'); bolt.command('eclaire');
    expect(bolt.lit).toBe(true);
    const e0 = s.bolt.energy;
    run(60, { daylight: 0 });
    expect(s.bolt.energy).toBeLessThan(e0);
    const e1 = s.bolt.energy;
    bolt.crank();
    expect(s.bolt.energy).toBeCloseTo(e1 + B.crankPerStroke, 5);
    bolt.command('eclaire');
    expect(bolt.lit).toBe(false);
    const e2 = s.bolt.energy;
    run(60, { daylight: 1 });
    expect(s.bolt.energy).toBeGreaterThan(e2);
    const e3 = s.bolt.energy;
    run(30, { daylight: 1, covered: true });
    expect(s.bolt.energy).toBeLessThan(e3);
  });
  it('à plat, il ne bouge plus jusqu\'au coup de manivelle', () => {
    const { s, bolt, run } = setup();
    wake(s, bolt);
    s.bolt.energy = 0.001;
    run(5, { daylight: 0 });
    expect(s.bolt.energy).toBe(0);
    s.player.x = 30;
    run(5, { daylight: 0 });
    expect(s.bolt.x).toBe(0);
    for (let i = 0; i < 5; i++) bolt.crank();
    run(5, { daylight: 0 });
    expect(s.bolt.x).toBeGreaterThan(0);
  });
  it('récolte ce qui traîne jusqu\'à remplir sa soute, puis revient', () => {
    const items: Spot[] = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, type: 'pierre', x: 4 + i, y: 2, z: 3 }));
    const { s, bolt, run, taken } = setup(items);
    wake(s, bolt);
    bolt.command('recolte');
    run(120, { playerSpeed: 0 });
    const max = Math.floor(B.holdKg / CONFIG.items.pierre.poids);
    expect(s.bolt.hold.pierre).toBe(max);
    expect(taken.length).toBe(max);
    expect(s.bolt.order).toBe('suis');
  });
  it('le scan coûte de l\'énergie et prévient quand il est terminé', () => {
    const { s, bolt, bus, run } = setup();
    wake(s, bolt);
    let done = 0; bus.on('boltScan', () => done++);
    const e = s.bolt.energy;
    bolt.command('scanne');
    expect(s.bolt.energy).toBe(e - B.scanCost);
    run(B.scanSeconds + 0.5, { daylight: 0.25 });
    expect(done).toBe(1);
  });
  it('dresse la carte autour de lui', () => {
    const { s, bolt, run } = setup();
    wake(s, bolt);
    run(2);
    const n = 2048 / B.mapCell, k = Math.floor(1024 / B.mapCell) * n + Math.floor(1024 / B.mapCell);
    expect(Bolt.mapped(s.bolt.map, k)).toBe(true);
    expect(Bolt.mapped(s.bolt.map, 0)).toBe(false);
  });
});

describe('plans de fabrication', () => {
  it('au départ, on ne connaît que les recettes de base', () => {
    const { s } = setup();
    expect(s.plans).toEqual(CONFIG.plans.base);
  });
  it('Bolt transmet le plan du collecteur une fois l\'abri monté, puis celui de la cabane', () => {
    const { s, bolt, bus } = setup();
    const learned: string[] = []; bus.on('planLearned', (e) => learned.push(e.id));
    wake(s, bolt);
    bolt.proposePlans();
    expect(learned).toEqual([]);
    s.structures.push({ id: 1, type: 'abri', x: 0, y: 0, z: 0, rot: 0, eau: 0 });
    bolt.proposePlans(); bolt.proposePlans();
    expect(learned.sort()).toEqual(['cabane', 'collecteur']);
    expect(s.plans).toContain('collecteur' satisfies RecipeId);
  });
  it('une ancienne sauvegarde garde toutes ses recettes et reçoit un Bolt à remonter', () => {
    const s = newGameState({ x: 0, y: 0, z: 0 }) as unknown as Record<string, unknown>;
    delete s.bolt; delete s.plans;
    const up = upgradeState(s as unknown as GameState);
    expect(up.plans.length).toBe(Object.keys(CONFIG.recipes).length);
    expect(up.bolt.active).toBe(false);
  });
});
