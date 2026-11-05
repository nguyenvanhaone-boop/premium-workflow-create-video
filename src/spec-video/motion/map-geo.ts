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

export type MapLayout = {
  /** SVG path of every country, drawn once in the world view. */
  shapes: {name: string; d: string}[];
  /** The named countries that were found, in order, with their path and label anchor. */
  marks: {name: string; label?: string; d: string; at: [number, number]}[];
  /** Camera at the end of the zoom: scale and translation applied to the world view. */
  camera: {k: number; x: number; y: number};
};

/**
 * Lays the world out in a `width` × `height` box and works out the camera that
 * frames the named countries, never closer than `maxZoom` and never so close
 * that one small country fills the frame.
 */
export function layoutMap(names: {name: string; label?: string}[], width: number, height: number, maxZoom = 6): MapLayout {
  const projection = geoNaturalEarth1().fitExtent([[0, 0], [width, height]], {type: 'FeatureCollection', features: COUNTRIES} as GeoPermissibleObjects);
  const path = geoPath(projection);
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
  if (!marks.length) return {shapes, marks: [], camera: {k: 1, x: 0, y: 0}};
  let [[x0, y0], [x1, y1]] = marks[0].box;
  for (const {box} of marks) { x0 = Math.min(x0, box[0][0]); y0 = Math.min(y0, box[0][1]); x1 = Math.max(x1, box[1][0]); y1 = Math.max(y1, box[1][1]); }
  // Keep some world around small countries: at least a fifth of the frame on each side.
  const w = Math.max(x1 - x0, width / maxZoom, width * 0.18), h = Math.max(y1 - y0, height / maxZoom, height * 0.18);
  const k = Math.min(maxZoom, Math.max(1, 0.8 * Math.min(width / w, height / h)));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  // Translate so the countries' centre lands in the middle, without showing empty space past the map edges.
  const x = Math.min(0, Math.max(width - width * k, width / 2 - cx * k));
  const y = Math.min(0, Math.max(height - height * k, height / 2 - cy * k));
  return {shapes, marks: marks.map(({box: _box, ...m}) => m), camera: {k, x, y}};
}
