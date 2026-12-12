import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/core/config';
import { dayNumber, formatHour, hourOf, moonIllumination, moonPhase, sunDirection } from '../src/core/time';
import { generateIsland } from '../src/world/island';

describe('temps', () => {
  const v = { x: 0, y: 0, z: 0 };
  it('une journée dure 15 minutes réelles', () => {
    expect(CONFIG.time.dayLengthSeconds).toBe(900);
    expect(dayNumber(0.99)).toBe(1);
    expect(dayNumber(1)).toBe(2);
  });
  it("l'heure reste entre 0 et 24", () => {
    for (let t = 0; t < 6; t += 0.137) {
      const h = hourOf(t);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(24);
      expect(formatHour(t)).toMatch(/\d/);
    }
  });
  it('le soleil est haut à midi et sous l’horizon à minuit', () => {
    expect(sunDirection(0.5, v).y).toBeGreaterThan(0.7);
    expect(sunDirection(0, v).y).toBeLessThan(0);
  });
  it('la lune passe par tout son cycle', () => {
    const ill: number[] = [];
    for (let d = 0; d < 8; d += 0.25) {
      const p = moonPhase(d);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(1);
      ill.push(moonIllumination(d));
    }
    expect(Math.min(...ill)).toBeLessThan(0.1);
    expect(Math.max(...ill)).toBeGreaterThan(0.9);
  });
});

describe('île', () => {
  const a = generateIsland();
  it('est toujours la même', () => {
    const b = generateIsland();
    expect(b.heights.length).toBe(a.heights.length);
    for (let i = 0; i < a.heights.length; i += 997) expect(b.heights[i]).toBe(a.heights[i]);
  });
  it('le réveil se fait sur la plage, hors de l’eau', () => {
    const y = a.heightAt(a.spawn.x, a.spawn.z);
    expect(y).toBeGreaterThan(0.3);
    expect(y).toBeLessThan(6);
  });
  it('le large est sous le niveau de la mer', () => {
    expect(a.heightAt(1000, 1000)).toBeLessThan(0);
    expect(a.heightAt(-1010, 0)).toBeLessThan(0);
  });
});
