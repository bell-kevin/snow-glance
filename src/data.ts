/** What the cameras say, as the workflow publishes it about once an hour. */

export type Look = 'snowy' | 'wet' | 'dry' | 'unsure';

export interface Owner {
  id: string;
  name: string;
  state: string;
  link: string;
  /** The state's own page with road conditions. */
  roads?: string;
  /** A camera's picture is on its card, or a tap away, or only on a page of its own, or not to be had at all. */
  show: 'picture' | 'link' | 'page' | 'no';
  credit?: string;
}

export interface Camera {
  id: string;
  lat: number;
  lng: number;
  place: string;
  owner: Owner;
  /** The address of the picture itself, where the owner lets people go there. */
  link: string;
  look: Look;
  /** 0 to 1 */
  sure: number;
  /** When the picture was taken, in seconds since 1970. */
  at: number;
  /** At the closest airport that reports the weather. */
  celsius: number | null;
}

export interface Roads {
  made: number;
  cameras: Camera[];
}

export interface CameraFile {
  v: 1;
  list: string;
  owners: Record<string, Omit<Owner, 'id'>>;
  cameras: [id: string, lat: number, lng: number, place: string, owner: string, link: string][];
}

export interface NowFile {
  v: 1;
  made: number;
  list: string;
  /** One letter for each camera in the list: s, w, d, ?, or - for none. */
  look: string;
  /** One digit for each: how sure, in tenths. */
  sure: string;
  /** How many minutes before "made" each picture was taken. */
  ago: number[];
  celsius: (number | null)[];
}

const BASE: string = import.meta.env?.VITE_ROADS ?? 'https://raw.githubusercontent.com/bell-kevin/snow-glance/road-data/';
/** After this long a road has had time to change, so the camera fades. */
export const OLD = 2 * 3600;
/** And after this long it says nothing about now. */
export const GONE = 8 * 3600;

const LOOKS: Record<string, Look> = { s: 'snowy', w: 'wet', d: 'dry', '?': 'unsure' };

/** Puts the two files together. Cameras with nothing to say about now are left out. */
export function join(list: CameraFile, now: NowFile, at: number): Roads {
  const cameras: Camera[] = [];
  const owners: Record<string, Owner> = Object.fromEntries(Object.entries(list.owners).map(([id, owner]) => [id, { ...owner, id }]));
  list.cameras.forEach(([id, lat, lng, place, owner, link], i) => {
    const look = LOOKS[now.look[i]];
    const taken = now.made - (now.ago[i] ?? 0) * 60;
    if (!look || at - taken > GONE || !owners[owner]) return;
    cameras.push({ id, lat, lng, place, link, owner: owners[owner], look, sure: Number(now.sure[i] ?? 0) / 10, at: taken, celsius: now.celsius[i] ?? null });
  });
  return { made: now.made, cameras };
}

async function file<T>(name: string, extra = ''): Promise<T> {
  const answer = await fetch(`${BASE}${name}${extra}`);
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  return (await answer.json()) as T;
}

let saved: CameraFile | null = null;

export async function loadRoads(): Promise<Roads> {
  const now = await file<NowFile>('now.json');
  // The list of cameras changes about once a day, and then its name does too.
  if (saved?.list !== now.list) saved = await file<CameraFile>('cameras.json', `?${now.list}`);
  if (saved.list !== now.list) throw new Error('The two files are from different rounds');
  return join(saved, now, Date.now() / 1000);
}
