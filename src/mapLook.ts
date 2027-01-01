/**
 * The open map styles are made to sit quietly under data. On a phone in the
 * hand they're so quiet that streets and towns disappear, so this gives the
 * roads, water and names colors that can be told apart, and makes the names
 * bigger for people whose phone enlarges its text.
 */
import type { ExpressionSpecification, LayerSpecification, Map as MapLibre } from 'maplibre-gl';
import { lettersScale } from './lib/letters.ts';

/** The ring around the chosen camera: its radius, and the air around it, in pixels. The room for both is --ring in index.css. */
export const RING = 23;
export const CLEAR = 8;
export const ringSize = () => Math.min(1.35, lettersScale());
/** How wide the ring is, with its own line. */
export const ringRoom = () => 2 * ((RING + 2) * ringSize() + 2);

type Paint = Parameters<MapLibre['setPaintProperty']>[1];

interface Look {
  land: string;
  water: string;
  green: string;
  building: string;
  edge: string;
  highway: string;
  major: string;
  minor: string;
  path: string;
  border: string;
  town: string;
  street: string;
  halo: string;
}
const DARK: Look = { land: '#20252e', water: '#17384c', green: '#223029', building: '#2a303b', edge: '#15191f', highway: '#a08a52', major: '#707989', minor: '#4a5260', path: '#39404c', border: '#6d7584', town: '#f1efe8', street: '#c3c8d2', halo: '#171b21' };
const LIGHT: Look = { land: '#f3f0e9', water: '#aed3e6', green: '#dbe7cd', building: '#e4dfd3', edge: '#cfc8b8', highway: '#f0b64a', major: '#ffffff', minor: '#ffffff', path: '#ddd6c8', border: '#a39c8d', town: '#22262d', street: '#4c525d', halo: '#fbf9f4' };

/** Makes the sizes in a style bigger, whether they're a plain number or change with the zoom. */
export function enlarge(size: unknown, by: number): unknown {
  if (typeof size === 'number') return size * by;
  if (Array.isArray(size)) {
    if (size[0] === 'interpolate') return size.map((v, i) => (i >= 4 && i % 2 === 0 ? enlarge(v, by) : v));
    if (size[0] === 'step') return size.map((v, i) => (i >= 2 && i % 2 === 0 ? enlarge(v, by) : v));
    return size;
  }
  const stops = (size as { stops?: [unknown, unknown][] } | null | undefined)?.stops;
  return stops ? { ...(size as object), stops: stops.map(([zoom, v]) => [zoom, enlarge(v, by)]) } : size;
}

/** What a layer should look like, or nothing to leave it as it is. */
export function paintFor(layer: LayerSpecification, look: Look): [property: string, value: unknown][] {
  if (layer.type === 'background') return [['background-color', look.land]];
  const kind = 'source-layer' in layer ? (layer['source-layer'] ?? '') : '';
  const { id } = layer;
  if (layer.type === 'fill') {
    if (kind === 'water') return [['fill-color', look.water]];
    if (kind === 'building') return [['fill-color', look.building]];
    if (/park|landcover|wood|grass/.test(`${kind} ${id}`)) return [['fill-color', look.green]];
    if (kind === 'landuse' || kind === 'aeroway') return [['fill-color', look.building], ['fill-opacity', 0.5]];
    return [];
  }
  if (layer.type === 'line') {
    if (kind === 'waterway') return [['line-color', look.water]];
    if (kind === 'boundary') return [['line-color', look.border]];
    if (kind !== 'transportation') return [];
    if (/casing/.test(id)) return [['line-color', look.edge]];
    if (/rail|path|track|pier|transit/.test(id)) return [['line-color', look.path]];
    const road = /motorway|trunk/.test(id) ? look.highway : /major|primary|secondary|tertiary/.test(id) ? look.major : look.minor;
    return [['line-color', road], ['line-opacity', 1]];
  }
  if (layer.type === 'symbol') {
    if (kind === 'place') return [['text-color', look.town], ['text-halo-color', look.halo], ['text-halo-width', 1.6], ['text-opacity', 1]];
    if (kind === 'transportation_name') return [['text-color', look.street], ['text-halo-color', look.halo], ['text-halo-width', 1.4], ['text-opacity', 1]];
  }
  return [];
}

/** About how big a style's letters are close up, for a plain number and for one that changes with the zoom. */
export function sizeCloseUp(size: unknown): number {
  const last = Array.isArray(size) ? size.at(-1) : typeof size === 'object' ? (size as { stops?: unknown[][] } | null)?.stops?.at(-1)?.[1] : size;
  return typeof last === 'number' ? last : 12;
}

/** Close up, a town's name may step aside for the ring around a chosen camera, instead of lying under it or going away. */
export function aside(anchor: unknown, letters: number): ExpressionSpecification {
  const first = typeof anchor === 'string' ? anchor : 'center';
  const far = (ringRoom() / 2 + 5) / Math.min(letters, 16 * lettersScale());
  const ways = [['bottom', [0, -far]], ['top', [0, far]], ['left', [far, 0]], ['right', [-far, 0]]].filter(([way]) => way !== first).flat();
  return ['step', ['zoom'], ['literal', [first, [0, 0]]], 9.5, ['literal', [first, [0, 0], ...ways]]] as never;
}

export function dress(map: MapLibre, dark: boolean) {
  const scale = Math.min(1.6, lettersScale());
  for (const layer of map.getStyle().layers) {
    for (const [property, value] of paintFor(layer, dark ? DARK : LIGHT)) map.setPaintProperty(layer.id, property as Paint, value as never);
    if (layer.type !== 'symbol') continue;
    // The dark style has its towns in capitals, the light one doesn't. Capitals are slower to read and take more room.
    if (layer['source-layer'] === 'place') {
      map.setLayoutProperty(layer.id, 'text-transform', 'none');
      map.setLayoutProperty(layer.id, 'text-variable-anchor-offset', aside(layer.layout?.['text-anchor'], sizeCloseUp(layer.layout?.['text-size']) * scale));
    }
    if (scale > 1) {
      const size = layer.layout?.['text-size'];
      if (size !== undefined) map.setLayoutProperty(layer.id, 'text-size', enlarge(size, scale) as number);
    }
  }
}
