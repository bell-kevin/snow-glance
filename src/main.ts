import '@fontsource-variable/figtree/wght.css';
import './index.css';
import type { Camera, Look, Roads } from './data.ts';
import { loadRoads } from './data.ts';
import { aboutText } from './about.ts';
import { watchLetters } from './lib/letters.ts';
import { keepRoom } from './lib/room.ts';
import type { RoadMap } from './map.ts';
import { makeMap, shape } from './map.ts';
import { clock, newest, printed } from './times.ts';
import type { Place, Spot } from './search.ts';
import { findPlaces, miles, readQuery, rowsFor } from './search.ts';
import { ago, caution, headline, isOld, LOOKS, NAMES, summary } from './words.ts';

watchLetters();
keepRoom();

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const safe = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const keep = {
  get: (name: string) => { try { return localStorage.getItem(`snow-glance-${name}`); } catch { return null; } },
  set: (name: string, value: string) => { try { localStorage.setItem(`snow-glance-${name}`, value); } catch { /* private mode */ } },
};

const card = $('card');
let roads: Roads | null = null;
let trouble = '';
let hidden = new Set<Look>();
let selected: string | null = null;
let listed = false;
let me: Spot | null = null;
let map: RoadMap | null = null;
/** A browser that can't show the map gets the list alone, around a town if they typed one. */
let mapless = false;
let town: Spot | null = null;
const NEARBY = 60; // miles

/* Light, dark, or as the phone has it */
type Theme = 'auto' | 'light' | 'dark';
const night = matchMedia('(prefers-color-scheme: dark)');
let theme = (['light', 'dark'].includes(keep.get('theme') ?? '') ? keep.get('theme') : 'auto') as Theme;
const isDark = () => (theme === 'auto' ? night.matches : theme === 'dark');
function dressPage() {
  if (theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  document.documentElement.toggleAttribute('data-dark', isDark());
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark() ? '#10151d' : '#eef3f8');
  map?.theme(isDark());
}
night.addEventListener('change', dressPage);

const now = () => Date.now() / 1000;
const visible = () => (roads?.cameras ?? []).filter((c) => !hidden.has(c.look));

function inView(): Camera[] {
  if (!roads) return [];
  const spot = town ?? me;
  if (mapless) return spot ? roads.cameras.filter((c) => miles(spot, c) <= NEARBY) : roads.cameras;
  const v = map?.view();
  if (!v) return roads.cameras;
  return roads.cameras.filter((c) => c.lat >= v.south && c.lat <= v.north && c.lng >= v.west && c.lng <= v.east);
}

const row = (c: Camera, middle: Spot | null) => `
  <li><button type="button" class="row" data-pick="${safe(c.id)}">
    <span class="badge badge-${c.look}">${shape(c.look, 20)}</span>
    <span class="row-text"><b>${safe(c.place)}</b><span>${headline(c)} · ${ago(c.at, now())}${middle ? ` · ${milesText(miles(middle, c)).replace(' ', '\u00a0')}` : ''}</span></span>
  </button></li>`;
const milesText = (m: number) => `${m < 9.95 ? m.toFixed(1) : Math.round(m).toLocaleString('en-US')} mi`;

function drawSummary() {
  if (!roads) {
    card.innerHTML = trouble
      ? `<h1>${trouble}</h1><button type="button" class="big" data-do="again">Try again</button>`
      : '<h1>Getting the latest pictures’ results…</h1>';
    return;
  }
  const here = inView();
  const counts = Object.fromEntries(LOOKS.map((l) => [l, here.filter((c) => c.look === l).length])) as Record<Look, number>;
  const spot = mapless ? town ?? me : me ?? (map ? map.view() : null);
  const order = (c: Camera) => (c.look === 'snowy' ? 0 : c.look === 'unsure' ? 2 : 1);
  const list = listed
    ? here.filter((c) => !hidden.has(c.look)).map((c) => ({ c, away: spot ? miles(spot, c) : 0 })).sort((a, b) => order(a.c) - order(b.c) || a.away - b.away).slice(0, 60)
    : [];
  card.classList.toggle('card-open', listed);
  card.classList.remove('card-camera');
  card.innerHTML = `
    <h1>${summary(counts)}</h1>
    <div class="chips" role="group" aria-label="Show on the map">
      ${LOOKS.map((l) => `<button type="button" class="chip chip-${l}" data-look="${l}" aria-pressed="${!hidden.has(l)}">${shape(l, 20)}<span>${NAMES[l]}</span><b>${counts[l].toLocaleString('en-US')}</b></button>`).join('')}
    </div>
    ${listed ? `<ul class="list">${list.map(({ c }) => row(c, mapless ? spot : me)).join('') || `<li class="note">Nothing here. ${mapless ? 'Try another town' : 'Move the map'} or turn on more of the buttons above.</li>`}</ul>` : ''}
    <div class="foot">
      <p class="note">${listed ? `Updated ${ago(roads.made, now())}.` : `Updated ${ago(roads.made, now())}. A computer’s guess, so look before you drive.`}</p>
      ${(here.length || listed) && !mapless ? `<button type="button" class="quiet" data-do="list" aria-expanded="${listed}">${listed ? 'Hide list' : 'List'}</button>` : ''}
    </div>`;
}

const credit = (c: Camera) => safe(c.owner.credit ?? `Camera: ${c.owner.name}`);
const timed = (at: number, c: Camera) => `${clock(at, c)}, ${ago(at, now())}`;
/** What's known about the time of the newest picture, which isn't always the one that the guess came from. */
const taken = (c: Camera, at: number | null) => (at ? timed(at, c) : printed(c) ? 'their newest. Its time is printed on it' : 'their newest. They don’t say when it was taken');
const same = (c: Camera, at: number | null) => at !== null && Math.abs(at - c.at) < 90;

function drawCamera(c: Camera) {
  const old = isOld(c.at, now());
  const roadsLink = c.owner.roads ? `<a class="big" href="${safe(c.owner.roads)}" target="_blank" rel="noopener" aria-label="${safe(c.owner.state)} road report">Road report</a>` : '';
  const shown = c.owner.show === 'picture' && c.link;
  // A page of theirs has no way back of its own, so it opens in this tab, where the phone's Back button returns here.
  // A browser won't show a picture without https inside a page that has it.
  const away = c.link && (c.owner.show === 'page' || c.link.startsWith('http:'));
  const see = shown ? ''
    : away ? `<a class="big big-plain" href="${safe(c.link)}" rel="noopener">See the picture</a>`
    : c.owner.show === 'link' && c.link ? '<button type="button" class="big big-plain" data-do="photo">See the picture</button>'
    : `<a class="big big-plain" href="${safe(c.owner.link)}" target="_blank" rel="noopener">Camera map</a>`;
  card.classList.remove('card-open');
  card.classList.add('card-camera');
  card.innerHTML = `
    <div class="camera-top">
      <span class="badge badge-${c.look}">${shape(c.look, 24)}</span>
      <h1>${headline(c)}</h1>
      <button type="button" class="round" data-do="close" aria-label="Close"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
    </div>
    <p class="place">${safe(c.place)}</p>
    ${shown ? '<button type="button" class="picture" data-do="photo"><img alt="The newest picture from this camera" referrerpolicy="no-referrer" /></button><p class="note newest"></p>' : ''}
    <p class="${old ? 'warn' : ''}">${shown ? 'The guess is from' : 'From'} a picture at ${timed(c.at, c)}.${old ? ' The road may have changed since.' : ''} ${caution(c)}</p>
    <div class="two">${see}${roadsLink}</div>
    <p class="note">${away ? 'The picture opens on its own page. Your phone’s Back button brings you back. ' : ''}A computer’s guess. It can be wrong.${shown || !c.link ? ` ${credit(c)}.` : ''}</p>`;
  card.scrollTop = 0;
  const [img, say] = [card.querySelector('img'), card.querySelector('.newest')];
  if (!img || !say) return;
  // A picture that won't load leaves no hole, and one that did changes how much of the map is free.
  img.addEventListener('error', () => {
    img.parentElement?.remove();
    say.remove();
    map?.room();
  });
  img.addEventListener('load', () => map?.room());
  const caption = (at: number | null) => {
    say.textContent = at ? `Newest picture: ${timed(at, c)}.` : `Newest picture. ${printed(c) ? 'Its time is printed on it' : 'They don’t say when it was taken'}.`;
  };
  caption(null);
  void newest(c).then(({ src, at }) => {
    caption(at);
    img.src = src;
  });
}

function draw() {
  const c = roads?.cameras.find((r) => r.id === selected);
  if (c) drawCamera(c);
  else drawSummary();
  map?.room();
}

function pick(id: string | null, go = false) {
  selected = id;
  // So the same camera is open again for someone who comes back from another page.
  history.replaceState(id ? { camera: id } : null, '');
  map?.select(id);
  draw();
  const c = roads?.cameras.find((r) => r.id === id);
  if (c && go) map?.go(c, Math.max(map.view().zoom, 11));
}

card.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest<HTMLElement>('[data-look], [data-pick], [data-do]');
  if (!target) return;
  const { look, pick: id, do: what } = target.dataset;
  if (look) {
    hidden = new Set(hidden);
    if (!hidden.delete(look as Look)) hidden.add(look as Look);
    // With everything off there's nothing to see, so the last one turns them all on again.
    if (hidden.size === LOOKS.length) hidden.clear();
    map?.show(visible());
    draw();
    card.querySelector<HTMLElement>(`[data-look="${look}"]`)?.focus();
  } else if (id) pick(id, true);
  else if (what === 'close') pick(null);
  else if (what === 'photo') {
    history.pushState({ camera: selected, photo: true }, '');
    drawPhoto();
  }
  else if (what === 'list') {
    listed = !listed;
    draw();
    card.scrollTop = 0;
    card.querySelector<HTMLElement>('[data-do="list"]')?.focus({ preventScroll: true });
  } else if (what === 'again') void load();
});

/* The picture, over the whole screen. It's a step of its own in the browser's history, so the phone's Back button
   closes it the same way the button on it does. */
const photo = $<HTMLDialogElement>('photo');
function drawPhoto() {
  const { camera, photo: open } = (history.state ?? {}) as { camera?: string; photo?: boolean };
  const c = open ? roads?.cameras.find((r) => r.id === camera) : undefined;
  if (!c) {
    photo.close();
    return;
  }
  photo.innerHTML = `
    <button type="button" class="big photo-back" data-do="back"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6" /></svg>Back to the map</button>
    <div class="photo-box"><p>Getting their newest picture…</p><img alt="The newest picture from this camera" referrerpolicy="no-referrer" /></div>
    <div class="photo-text"><h2 id="photo-title">${safe(c.place)}</h2>
      <p class="this"></p>
      <p class="guess"></p>
      <p class="note">${credit(c)}</p></div>`;
  const tell = (at: number | null) => {
    const [mine, guess] = ['.this', '.guess'].map((s) => photo.querySelector(s)) as [HTMLElement, HTMLElement];
    mine.innerHTML = `<b>This picture:</b> ${taken(c, at)}.`;
    guess.innerHTML = `<b>Our guess:</b> ${headline(c).toLowerCase()}, from ${same(c, at) ? 'this same picture' : `a picture at ${timed(c.at, c)}`}.`;
  };
  tell(null);
  const [box, say, img] = ['.photo-box', '.photo-box p', 'img'].map((s) => photo.querySelector(s)) as [HTMLElement, HTMLElement, HTMLImageElement];
  // The box takes the picture's own shape, which is known as soon as its first bytes are in.
  photo.classList.add('photo-wait');
  const since = Date.now();
  const look = () => {
    if (img.naturalWidth) {
      box.style.setProperty('--shape', String(img.naturalWidth / img.naturalHeight));
      say.remove();
    } else if (img.isConnected) setTimeout(look, 50);
    if (img.naturalWidth || Date.now() - since > 4000) photo.classList.remove('photo-wait');
  };
  look();
  void newest(c).then(({ src, at }) => {
    tell(at);
    img.src = src;
  });
  img.addEventListener('load', look);
  img.addEventListener('error', () => {
    photo.classList.remove('photo-wait');
    box.classList.add('photo-none');
    img.remove();
    say.innerHTML = `Their picture won’t load here. <a href="${safe(c.link)}" rel="noopener">Try it on its own page</a>`;
  });
  if (!photo.open) photo.showModal();
}
photo.addEventListener('click', (e) => (e.target as HTMLElement).closest('[data-do="back"]') && photo.close());
// However it was closed, its step in the history goes too.
photo.addEventListener('close', () => history.state?.photo && history.back());
addEventListener('popstate', drawPhoto);

async function load() {
  trouble = '';
  const first = !roads;
  if (first) draw();
  try {
    roads = await loadRoads();
    map?.show(visible());
  } catch {
    if (!roads) trouble = navigator.onLine === false ? 'No internet right now' : 'The results won’t load right now';
  }
  const before = history.state as { camera?: string; photo?: boolean } | null;
  if (first && roads && before?.camera && !selected) {
    selected = before.camera;
    map?.select(selected);
    if (before.photo) drawPhoto();
  }
  // Nothing moves away from under someone reading the list.
  if (first || !listed || selected) draw();
}

/* Towns and ZIP codes */
const search = $<HTMLInputElement>('search');
const results = $('results');
let places: Place[] = [];
let at = 0;
function drawPlaces(note = '') {
  results.hidden = !places.length && !note;
  search.setAttribute('aria-expanded', String(places.length > 0));
  if (places.length) search.setAttribute('aria-activedescendant', `place-${at}`);
  else search.removeAttribute('aria-activedescendant');
  results.innerHTML = places.map((p, i) => `<li id="place-${i}" role="option" aria-selected="${i === at}" data-place="${i}">${safe(p.label)}</li>`).join('') || (note ? `<li class="note">${note}</li>` : '');
}
search.addEventListener('input', async () => {
  const text = search.value;
  const query = readQuery(text);
  if (!query) {
    places = [];
    drawPlaces();
    return;
  }
  const rows = await rowsFor(query.file).catch(() => []);
  if (search.value !== text) return;
  places = findPlaces(query, rows, me ?? map?.view() ?? null);
  at = 0;
  drawPlaces(places.length ? '' : 'No town by that name');
});
function choose(i: number) {
  const place = places[i];
  if (!place) return;
  search.value = place.label;
  search.blur();
  places = [];
  drawPlaces();
  town = place;
  pick(null);
  map?.go(place, 9.5);
}
search.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    at = (at + (e.key === 'ArrowDown' ? 1 : -1) + places.length) % Math.max(1, places.length);
    drawPlaces();
  } else if (e.key === 'Enter') choose(at);
  else if (e.key === 'Escape') {
    places = [];
    drawPlaces();
  }
});
search.addEventListener('focus', () => search.select());
// Before the field loses its focus, which would close the list.
results.addEventListener('pointerdown', (e) => e.preventDefault());
results.addEventListener('click', (e) => choose(Number((e.target as HTMLElement).closest<HTMLElement>('[data-place]')?.dataset.place ?? -1)));
search.addEventListener('blur', () => {
  places = [];
  drawPlaces();
});

/* Where the person is: asked only when they tap, and it never leaves the phone */
const near = $<HTMLButtonElement>('near');
near.addEventListener('click', () => {
  near.classList.add('busy');
  navigator.geolocation?.getCurrentPosition(
    ({ coords }) => {
      near.classList.remove('busy');
      me = { lat: coords.latitude, lng: coords.longitude };
      town = null;
      pick(null);
      map?.me(me);
      map?.go(me, 9.5);
    },
    () => {
      near.classList.remove('busy');
      places = [];
      drawPlaces('Your phone didn’t share where you are. Type a town here instead.');
      setTimeout(() => drawPlaces(), 6000);
    },
    { maximumAge: 300_000, timeout: 15_000 },
  );
});

/* How it works */
const about = $<HTMLDialogElement>('about');
$('about-open').addEventListener('click', () => {
  about.innerHTML = aboutText(theme, roads);
  about.showModal();
});
about.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  if (target === about || target.closest('[data-do="shut"]')) about.close();
  const next = target.closest<HTMLInputElement>('input[name="theme"]')?.value as Theme | undefined;
  if (!next) return;
  theme = next;
  keep.set('theme', theme);
  dressPage();
});

/* The view from last time, or the whole country. Nobody's home is ever a default here. */
function start(): (Spot & { zoom: number }) | null {
  try {
    const last = JSON.parse(keep.get('view') ?? 'null') as (Spot & { zoom: number }) | null;
    return last && [last.lat, last.lng, last.zoom].every(Number.isFinite) ? last : null;
  } catch {
    return null;
  }
}
dressPage();
draw();
map = makeMap($('map'), start(), isDark(), {
  onPick: (id) => {
    if (id !== selected) pick(id);
  },
  onMove: () => {
    const v = map?.view();
    if (v) keep.set('view', JSON.stringify({ lat: +v.lat.toFixed(4), lng: +v.lng.toFixed(4), zoom: +v.zoom.toFixed(2) }));
    if (!selected) draw();
  },
  // No map in this browser: the list does the whole job.
  onFail: () => {
    document.documentElement.classList.add('no-map');
    mapless = listed = true;
    draw();
  },
});
void load();
setInterval(() => document.visibilityState === 'visible' && void load(), 5 * 60_000);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && roads && now() - roads.made > 1200 && void load());

if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {}));
