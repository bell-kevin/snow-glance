/** The map: one mark for each camera, snow on top. */
import * as maplibre from 'maplibre-gl';
import type { GeoJSONSource, StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Camera, Look } from './data.ts';
import { CLEAR, dress, RING, ringRoom, ringSize } from './mapLook.ts';
import type { Spot } from './search.ts';
import { isOld } from './words.ts';

maplibre.setWorkerUrl(workerUrl);

const STYLES = { light: 'https://tiles.openfreemap.org/styles/positron', dark: 'https://tiles.openfreemap.org/styles/dark' };
/** The lower 48 states. */
const COUNTRY: [number, number, number, number] = [-124.8, 24.5, -66.9, 49.4];
const TAP = 16;
const CREDITS_MS = 6000;

export const COLORS: Record<Look, string> = { snowy: '#4b3ff0', wet: '#0e9fb5', dry: '#d98a1f', unsure: '#8b94a3' };
/** Each look has a shape of its own too, for people who can't tell these colors apart. */
const SHAPES: Record<Look, string> = {
  snowy: 'M12 3.5v17M4.6 7.75l14.8 8.5M19.4 7.75l-14.8 8.5M12 6.9 9.9 4.9M12 6.9l2.1-2M12 17.1l-2.1 2M12 17.1l2.1 2M7.6 9.4l-2.8-.8M7.6 9.4l-.7-2.8M16.4 14.6l2.8.8M16.4 14.6l.7 2.8M7.6 14.6l-2.8.8M7.6 14.6l-.7 2.8M16.4 9.4l2.8-.8M16.4 9.4l.7-2.8',
  wet: 'M12 4.5c3.4 4 5.2 6.800 5.200 9.200a5.200 5.200 0 0 1-10.400 0C6.800 11.300 8.600 8.500 12 4.500z',
  dry: 'M12 7.600a4.400 4.400 0 1 0 0 8.800 4.400 4.400 0 0 0 0-8.800z',
  unsure: 'M9 9.200c.3-1.700 1.500-2.600 3.100-2.600 1.700 0 3 1 3 2.600 0 2.200-3.100 2.300-3.100 4.400M12 17v.1',
};
export const shape = (look: Look, size = 22) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" class="shape shape-${look}"><path d="${SHAPES[look]}"/></svg>`;

const RANK: Record<Look, number> = { unsure: 0, dry: 1, wet: 2, snowy: 3 };

/** The round mark with its shape inside, drawn once for each look. */
function mark(look: Look, edge: string): ImageData {
  const size = 72;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.beginPath();
  c.arc(size / 2, size / 2, size / 2 - 3, 0, 7);
  c.fillStyle = COLORS[look];
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = edge;
  c.stroke();
  c.translate(size * 0.16, size * 0.16);
  c.scale((size * 0.68) / 24, (size * 0.68) / 24);
  c.strokeStyle = c.fillStyle = '#fff';
  c.lineWidth = look === 'snowy' ? 2 : 2.600;
  c.lineCap = c.lineJoin = 'round';
  const path = new Path2D(SHAPES[look]);
  if (look === 'wet' || look === 'dry') c.fill(path);
  else c.stroke(path);
  return c.getImageData(0, 0, size, size);
}

export interface View extends Spot { zoom: number; west: number; east: number; south: number; north: number }

export interface RoadMap {
  show(cameras: Camera[]): void;
  select(id: string | null): void;
  go(spot: Spot, zoom: number): void;
  me(spot: Spot): void;
  theme(dark: boolean): void;
  room(): void;
  view(): View;
}

interface Hooks { onPick(id: string | null): void; onMove(): void; onFail(): void }

export function makeMap(holder: HTMLElement, start: (Spot & { zoom: number }) | null, dark: boolean, hooks: Hooks): RoadMap | null {
  let isDark = dark;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let shown: Camera[] = [];
  let selected: string | null = null;
  let map: maplibre.Map;
  try {
    map = new maplibre.Map({
      container: holder,
      style: STYLES[dark ? 'dark' : 'light'],
      ...(start ? { center: [start.lng, start.lat] as [number, number], zoom: start.zoom } : { bounds: COUNTRY, fitBoundsOptions: { padding: 12 } }),
      minZoom: 2,
      maxZoom: 16,
      attributionControl: { compact: true },
      locale: { 'AttributionControl.ToggleAttribution': 'Map credits' },
      dragRotate: false,
      pitchWithRotate: false,
      trackResize: false,
    });
  } catch {
    hooks.onFail();
    return null;
  }
  map.touchZoomRotate.disableRotation();

  const points = () => {
    const now = Date.now() / 1000;
    return {
      type: 'FeatureCollection' as const,
      features: shown.map((c) => ({
        type: 'Feature' as const,
        properties: { id: c.id, look: c.look, rank: RANK[c.look], old: isOld(c.at, now) },
        geometry: { type: 'Point' as const, coordinates: [c.lng, c.lat] },
      })),
    };
  };
  const ring = () => {
    const c = shown.find((s) => s.id === selected);
    return { type: 'FeatureCollection' as const, features: c ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: [c.lng, c.lat] } }] : [] };
  };

  let drawn = false;
  const addLayers = () => {
    const big = ringSize();
    const edge = isDark ? '#10151d' : '#ffffff';
    for (const look of Object.keys(COLORS) as Look[]) map.addImage(`mark-${look}`, mark(look, edge), { pixelRatio: 3 });
    map.addSource('cameras', { type: 'geojson', data: points() });
    map.addSource('selected', { type: 'geojson', data: ring() });
    const color = ['match', ['get', 'look'], 'snowy', COLORS.snowy, 'wet', COLORS.wet, 'dry', COLORS.dry, COLORS.unsure] as never;
    const faded = ['case', ['get', 'old'], 0.45, 1] as never;
    // From far away, plain dots. Closer, marks with a shape.
    map.addLayer({
      id: 'dots', type: 'circle', source: 'cameras', maxzoom: 7.5,
      layout: { 'circle-sort-key': ['get', 'rank'] },
      paint: {
        'circle-color': color,
        'circle-opacity': ['case', ['==', ['get', 'look'], 'unsure'], 0.35, ['get', 'old'], 0.45, 0.95] as never,
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, ['match', ['get', 'look'], 'snowy', 2.2, 'unsure', 1, 1.6], 5, ['match', ['get', 'look'], 'snowy', 4, 'unsure', 2, 3], 7.5, ['match', ['get', 'look'], 'snowy', 7, 'unsure', 4, 5.5]] as never,
        'circle-stroke-color': edge,
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 3, 0, 5, 0.6, 7.5, 1.2],
      },
    });
    map.addLayer({
      id: 'marks', type: 'symbol', source: 'cameras', minzoom: 7.5,
      layout: {
        'icon-image': ['concat', 'mark-', ['get', 'look']],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 7.5, 0.72 * big, 9.5, 1.05 * big, 12, 1.3 * big],
        'icon-allow-overlap': true, 'icon-ignore-placement': true,
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: { 'icon-opacity': faded },
    });
    // Nothing to see, but it takes the ring's room, so a town's name there moves aside (src/mapLook.ts).
    map.addImage('room', { width: 64, height: 64, data: new Uint8Array(64 * 64 * 4) });
    map.addLayer({ id: 'room', type: 'symbol', source: 'selected', layout: { 'icon-image': 'room', 'icon-size': ringRoom() / 64, 'icon-allow-overlap': true } });
    map.addLayer({
      id: 'selected', type: 'circle', source: 'selected',
      paint: { 'circle-radius': (RING - 2) * big, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-width': 4, 'circle-stroke-color': isDark ? '#ffffff' : '#141a24' },
    });
  };
  map.on('style.load', () => {
    drawn = true;
    dress(map, isDark);
    addLayers();
  });
  map.on('error', () => {
    if (!drawn) hooks.onFail();
  });

  map.on('click', (e) => {
    const layers = ['dots', 'marks'].filter((l) => map.getLayer(l));
    if (!layers.length) return;
    const { x, y } = e.point;
    const hits = map.queryRenderedFeatures([[x - TAP, y - TAP], [x + TAP, y + TAP]], { layers });
    let best: string | null = null;
    let away = Infinity;
    for (const hit of hits) {
      const [lng, lat] = (hit.geometry as { coordinates: [number, number] }).coordinates;
      const p = map.project([lng, lat]);
      // Of several under one finger, the closest, and of two in the same spot the one on top.
      const d = Math.hypot(p.x - x, p.y - y) - Number(hit.properties.rank);
      if (d < away) [best, away] = [String(hit.properties.id), d];
    }
    hooks.onPick(best);
  });
  map.on('mousemove', (e) => {
    const layers = ['dots', 'marks'].filter((l) => map.getLayer(l));
    map.getCanvas().style.cursor = layers.length && map.queryRenderedFeatures(e.point, { layers }).length ? 'pointer' : '';
  });
  // A move that only makes room for the card draws the card again too, with what's in view now. If that one asked for
  // room as well, a card that grows and shrinks with what's in view would go on forever.
  map.on('moveend', (e) => {
    if (!map.isMoving()) goal = null;
    making = Boolean((e as { making?: boolean }).making);
    hooks.onMove();
    making = false;
  });

  // What people look at is the middle of what they can see, not of what lies under the card. And a chosen camera stands
  // clear of the card with its whole ring, until a finger moves the map.
  let pad = { top: 0, bottom: 0, left: 0, right: 0 };
  // How much of the map shows above the counts. An open list covers more of it, but goes on listing all of that.
  let high = 0;
  let goal: { center: maplibre.LngLat; zoom: number } | null = null;
  let follow = false;
  let making = false;
  map.on('movestart', (e) => {
    if ((e as { originalEvent?: unknown }).originalEvent) follow = false;
  });
  const ease = (center: maplibre.LngLat, zoom: number, duration: number, data = {}) => {
    map.easeTo({ center, zoom, padding: pad, duration: still() ? 0 : duration }, data);
    goal = map.isMoving() ? { center, zoom } : null;
  };
  const room = () => {
    if (making) return;
    const box = holder.getBoundingClientRect();
    const card = document.getElementById('card')?.getBoundingClientRect();
    const bar = document.querySelector('.bar')?.getBoundingClientRect();
    const beside = card && card.width < box.width * 0.6 && card.height > 0 && box.width > box.height;
    const top = beside ? 0 : Math.round(bar?.height ?? 0);
    const next = {
      top,
      bottom: card && !beside ? Math.min(Math.round(box.height - top - 20), Math.round(box.bottom - card.top)) : 0,
      left: beside ? Math.round(card.right - box.left) : 0,
      right: 0,
    };
    if (!document.querySelector('.card-open, .card-camera')) high = box.height - next.top - next.bottom;
    const changed = (Object.keys(next) as (keyof typeof next)[]).some((k) => Math.abs(pad[k] - next[k]) > 3);
    if (changed) pad = next;
    const { center, zoom } = goal ?? { center: map.getCenter(), zoom: map.getZoom() };
    let to = center;
    const c = follow ? shown.find((s) => s.id === selected) : undefined;
    if (c) {
      // Where the camera will stand once the map has come to rest, and how far that is from where its ring fits.
      const closer = 2 ** (zoom - map.getZoom());
      const [mark, middle] = [map.project([c.lng, c.lat]), map.project(center)];
      const off = (from: number, till: number, away: number) => {
        const half = Math.max(0, (till - from) / 2 - RING * ringSize() - CLEAR);
        return Math.min(half, Math.max(-half, away)) - away;
      };
      const [dx, dy] = [off(pad.left, box.width - pad.right, (mark.x - middle.x) * closer), off(pad.top, box.height - pad.bottom, (mark.y - middle.y) * closer)];
      if (Math.hypot(dx, dy) > 1) to = map.unproject([middle.x - dx / closer, middle.y - dy / closer]);
    }
    if (!changed && to === center) return;
    if (c || goal) ease(to, zoom, 400, { making: true });
    else map.setPadding(pad, { making: true });
  };
  room();

  // DuckDuckGo makes the page taller or shorter just as a finger lands on it, and a map that changes its size lets go
  // of the finger. So it waits until the finger is gone and the map has come to rest.
  let fingers = 0;
  let stale = false;
  const fit = () => {
    stale = fingers > 0 || map.isMoving();
    if (stale) return;
    map.resize();
    room();
  };
  for (const kind of ['touchstart', 'touchend', 'touchcancel'] as const)
    addEventListener(kind, (e: TouchEvent) => {
      fingers = e.touches.length;
      if (fingers === 0) setTimeout(() => stale && fit());
    }, { passive: true, capture: true });
  map.on('moveend', () => setTimeout(() => stale && fit()));
  new ResizeObserver(fit).observe(holder);

  // Who made the map, for a while, and then behind a button of its own. They'd lie over a chosen camera on a small screen.
  const foldCredits = () => {
    const credits = holder.querySelector('.maplibregl-ctrl-attrib');
    // They open by themselves when the map first has any, which can be after a camera is open again.
    if (!credits?.classList.contains('maplibregl-compact')) return void map.once('sourcedata', foldCredits);
    credits.classList.remove('maplibregl-compact-show');
    credits.removeAttribute('open');
  };
  setTimeout(foldCredits, CREDITS_MS);

  let person: maplibre.Marker | null = null;
  return {
    show(cameras) {
      shown = cameras;
      (map.getSource('cameras') as GeoJSONSource | undefined)?.setData(points());
      (map.getSource('selected') as GeoJSONSource | undefined)?.setData(ring());
    },
    select(id) {
      selected = id;
      follow = id !== null;
      if (id) foldCredits();
      (map.getSource('selected') as GeoJSONSource | undefined)?.setData(ring());
    },
    go: ({ lat, lng }, zoom) => ease(new maplibre.LngLat(lng, lat), zoom, 700),
    me({ lat, lng }) {
      if (!person) {
        const dot = document.createElement('div');
        dot.className = 'me';
        person = new maplibre.Marker({ element: dot }).setLngLat([lng, lat]).addTo(map);
      }
      person.setLngLat([lng, lat]);
    },
    theme(next) {
      if (next === isDark) return;
      isDark = next;
      map.setStyle(STYLES[next ? 'dark' : 'light'] as string | StyleSpecification, { diff: false });
    },
    room,
    view() {
      // The part of the map that nothing covers.
      const box = holder.getBoundingClientRect();
      const p = map.getPadding();
      const [from, till] = [p.top ?? 0, box.height - (p.bottom ?? 0)];
      const more = document.querySelector('.card-open') ? Math.max(0, high - (till - from)) / 2 : 0;
      const a = map.unproject([p.left ?? 0, from - more]);
      const b = map.unproject([box.width - (p.right ?? 0), till + more]);
      const { lat, lng } = map.getCenter();
      return { lat, lng, zoom: map.getZoom(), west: a.lng, north: a.lat, east: b.lng, south: b.lat };
    },
  };
}
