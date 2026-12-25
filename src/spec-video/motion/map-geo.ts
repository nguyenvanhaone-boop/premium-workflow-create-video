/**
 * World map data for the map scene: countries from world-atlas (Natural Earth
 * 1:50m, bundled, never fetched at render time), looked up by English name, and
 * the camera that frames the countries a scene names.
 */
import {geoNaturalEarth1, geoPath, type GeoPermissibleObjects} from 'd3-geo';
import {feature} from 'topojson-client';
import type {Feature, FeatureCollection, Geometry} from 'geojson';
import type {GeometryCollection, Topology} from 'topojson-specification';
import world from 'world-atlas/countries-50m.json';

type Country = Feature<Geometry, {name: string}>;

const topology = world as unknown as Topology<{countries: GeometryCollection<{name: string}>}>;
/** Every country except Antarctica, which only takes room on a world map. */
export const COUNTRIES: Country[] = (feature(topology, topology.objects.countries) as FeatureCollection<Geometry, {name: string}>).features
  .filter((c) => c.properties?.name && c.properties.name !== 'Antarctica');

/** Lower case, no accents, spaces or punctuation: "Viet Nam" and "Việt Nam" both become "vietnam". */
const fold = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z]/g, '');

/** Common names the Director may use for countries Natural Earth names differently. */
const ALIASES: Record<string, string> = {
  usa: 'United States of America', us: 'United States of America', unitedstates: 'United States of America', america: 'United States of America', my: 'United States of America',
  uk: 'United Kingdom', england: 'United Kingdom', britain: 'United Kingdom', greatbritain: 'United Kingdom', anh: 'United Kingdom',
  drc: 'Dem. Rep. Congo', drcongo: 'Dem. Rep. Congo', democraticrepublicofthecongo: 'Dem. Rep. Congo', republicofthecongo: 'Congo',
  korea: 'South Korea', republicofkorea: 'South Korea', hanquoc: 'South Korea', bactrieutien: 'North Korea', trieutien: 'North Korea',
  czechrepublic: 'Czechia', ivorycoast: "Côte d'Ivoire", uae: 'United Arab Emirates', burma: 'Myanmar',
  dominicanrepublic: 'Dominican Rep.', centralafricanrepublic: 'Central African Rep.', southsudan: 'S. Sudan', equatorialguinea: 'Eq. Guinea',
  bosniaandherzegovina: 'Bosnia and Herz.', northmacedonia: 'Macedonia', eswatini: 'eSwatini', swaziland: 'eSwatini',
  vietnam: 'Vietnam', trungquoc: 'China', nhatban: 'Japan', nga: 'Russia', phap: 'France', duc: 'Germany', thailan: 'Thailand', lao: 'Laos', campuchia: 'Cambodia', anhdo: 'India', uc: 'Australia',
};
const BY_NAME = new Map(COUNTRIES.map((c) => [fold(c.properties.name), c]));

/** The country a name refers to, or undefined (the scene then simply skips it). */
export function findCountry(name: string): Country | undefined {
  const key = fold(name);
  return BY_NAME.get(key) ?? (ALIASES[key] ? BY_NAME.get(fold(ALIASES[key])) : undefined);
}

export type Camera = {k: number; x: number; y: number};

export type MapLayout = {
  /** SVG path of every country, drawn once in the world view. */
  shapes: {name: string; d: string}[];
  /** The named countries that were found, in order, with their path and label anchor. */
  marks: {name: string; label?: string; d: string; at: [number, number]}[];
  /** Height of the map box: never taller than the zoomed world, so no empty sea shows above or below it. */
  height: number;
  /** Opening view: the whole world. */
  start: Camera;
  /** Camera at the end of the zoom: scale and translation applied to the world view. */
  camera: Camera;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Lays the world out `width` wide and works out the camera that frames the
 * named countries, never closer than `maxZoom` and never so close that one
 * small country fills the frame. The box is at most `maxHeight` tall and
 * shrinks to the world's height when the countries are far apart.
 */
export function layoutMap(names: {name: string; label?: string}[], width: number, maxHeight: number, maxZoom = 6): MapLayout {
  const world = {type: 'FeatureCollection', features: COUNTRIES} as GeoPermissibleObjects;
  const projection = geoNaturalEarth1().fitWidth(width, world);
  const top = geoPath(projection).bounds(world)[0][1];
  const [tx, ty] = projection.translate();
  projection.translate([tx, ty - top]);
  const path = geoPath(projection);
  // The world now spans 0..width across and 0..H down.
  const H = path.bounds(world)[1][1];
  const shapes = COUNTRIES.map((c) => ({name: c.properties.name, d: path(c) ?? ''}));
  const marks = names.flatMap(({name, label}) => {
    const country = findCountry(name);
    if (!country) return [];
    // The label sits on the largest landmass (France's centroid would fall in the Atlantic because of its overseas parts).
    const parts = country.geometry.type === 'MultiPolygon'
      ? country.geometry.coordinates.map((coordinates) => ({type: 'Polygon' as const, coordinates})).sort((a, b) => path.area(b) - path.area(a))
      : [country.geometry];
    const main = parts[0] as GeoPermissibleObjects;
    return [{name: country.properties.name, label, d: path(country) ?? '', at: path.centroid(main) as [number, number], box: path.bounds(main)}];
  });
  // A box shorter than the world starts by showing all of it, with a little room at the sides.
  const kMin = Math.min(1, maxHeight / H);
  const view = (k: number, h: number, cx: number, cy: number): Camera => ({
    k,
    x: k >= 1 ? clamp(width / 2 - cx * k, width - width * k, 0) : (width - width * k) / 2,
    y: k * H >= h ? clamp(h / 2 - cy * k, h - H * k, 0) : (h - H * k) / 2,
  });
  if (!marks.length) {
    const h = Math.min(maxHeight, H);
    const start = view(kMin, h, width / 2, H / 2);
    return {shapes, marks: [], height: h, start, camera: start};
  }
  let [[x0, y0], [x1, y1]] = marks[0].box;
  for (const {box} of marks) { x0 = Math.min(x0, box[0][0]); y0 = Math.min(y0, box[0][1]); x1 = Math.max(x1, box[1][0]); y1 = Math.max(y1, box[1][1]); }
  // Keep some world around small countries: at least a fifth of the frame on each side.
  const zoomFor = (h: number) => {
    const w = Math.max(x1 - x0, width / maxZoom, width * 0.18), hm = Math.max(y1 - y0, h / maxZoom, h * 0.18);
    return clamp(0.8 * Math.min(width / w, h / hm), kMin, maxZoom);
  };
  // Shrink the box until the zoomed world fills it from top to bottom.
  let h = maxHeight, k = zoomFor(h);
  for (let i = 0; i < 6 && k * H < h - 0.5; i++) { h = k * H; k = zoomFor(h); }
  h = Math.min(h, Math.max(k * H, maxHeight * kMin));
  const k0 = Math.min(1, h / H);
  return {
    shapes, marks: marks.map(({box: _box, ...m}) => m), height: h,
    start: view(k0, h, width / 2, H / 2),
    camera: view(k, h, (x0 + x1) / 2, (y0 + y1) / 2),
  };
}
