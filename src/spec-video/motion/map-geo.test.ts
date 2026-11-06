import {describe, expect, it} from 'vitest';
import {COUNTRIES, findCountry, layoutMap} from './map-geo';

describe('map scene geography', () => {
  it('finds countries by English name, common aliases and Vietnamese names', () => {
    expect(COUNTRIES.length).toBeGreaterThan(200);
    expect(COUNTRIES.some((c) => c.properties.name === 'Antarctica')).toBe(false);
    expect(findCountry('Vietnam')?.properties.name).toBe('Vietnam');
    expect(findCountry('viet nam')?.properties.name).toBe('Vietnam');
    expect(findCountry('Việt Nam')?.properties.name).toBe('Vietnam');
    expect(findCountry('USA')?.properties.name).toBe('United States of America');
    expect(findCountry('Mỹ')?.properties.name).toBe('United States of America');
    expect(findCountry('Czech Republic')?.properties.name).toBe('Czechia');
    expect(findCountry('Hàn Quốc')?.properties.name).toBe('South Korea');
    expect(findCountry('Singapore')?.properties.name).toBe('Singapore');
    expect(findCountry('Atlantis')).toBeUndefined();
  });

  it('frames the named countries, skips unknown names and never zooms too close', () => {
    const four = layoutMap([{name: 'Brazil', label: '#1'}, {name: 'Vietnam'}, {name: 'Narnia'}, {name: 'Kenya'}, {name: 'Canada'}], 1000, 500);
    expect(four.marks.map((m) => m.name)).toEqual(['Brazil', 'Vietnam', 'Kenya', 'Canada']);
    expect(four.marks[0].label).toBe('#1');
    // Four continents apart: the camera stays close to the whole world.
    expect(four.camera.k).toBeLessThan(1.6);
    const one = layoutMap([{name: 'Singapore'}], 1000, 500);
    // One tiny country: zoomed in, but capped so the region around it stays visible.
    expect(one.camera.k).toBeGreaterThan(2);
    expect(one.camera.k).toBeLessThanOrEqual(6);
    // The country's label anchor lands inside the frame after the camera move.
    const [x, y] = one.marks[0].at;
    expect(x * one.camera.k + one.camera.x).toBeGreaterThan(0);
    expect(x * one.camera.k + one.camera.x).toBeLessThan(1000);
    expect(y * one.camera.k + one.camera.y).toBeGreaterThan(0);
    expect(y * one.camera.k + one.camera.y).toBeLessThan(500);
    // France is labelled in Europe, not between its overseas territories.
    const france = layoutMap([{name: 'France'}], 1000, 500).marks[0].at;
    expect(france[0]).toBeGreaterThan(400);
    expect(france[0]).toBeLessThan(600);
    const none = layoutMap([{name: 'Narnia'}], 1000, 500);
    expect(none.marks).toEqual([]);
    expect(none.camera).toEqual(none.start);
  });

  it('fits the box to the world so no empty sea shows on tall frames', () => {
    // Countries on three continents in a tall box: the box shrinks to the world's height.
    const spread = layoutMap([{name: 'Brazil'}, {name: 'Vietnam'}, {name: 'Kenya'}], 1000, 1000);
    expect(spread.height).toBeLessThan(800);
    // ...and the zoomed world still covers it: the camera never shows past the world's top or left edge.
    expect(spread.camera.y).toBeLessThanOrEqual(0);
    expect(spread.camera.x).toBeLessThanOrEqual(0);
    // One region: the camera zooms in and the tall box is used fully.
    const region = layoutMap([{name: 'Vietnam'}, {name: 'Laos'}, {name: 'Cambodia'}], 1000, 1000);
    expect(region.height).toBe(1000);
    expect(region.camera.k).toBeGreaterThan(3);
    // The opening view shows the whole world inside the box.
    expect(region.start.k).toBe(1);
    expect(region.start.y).toBeGreaterThan(0);
    // A short wide box starts with the whole world, then zooms.
    const wide = layoutMap([{name: 'Brazil'}, {name: 'Vietnam'}], 1600, 500);
    expect(wide.height).toBe(500);
    expect(wide.start.k).toBeLessThan(1);
    expect(wide.start.y).toBeCloseTo(0, 0);
  });
});
