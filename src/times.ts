/** What time a picture was taken, as the clock beside that road shows it. */
import type { Camera } from './data.ts';

const [PACIFIC, MOUNTAIN, CENTRAL, EASTERN] = ['America/Los_Angeles', 'America/Denver', 'America/Chicago', 'America/New_York'];
const ONE: Record<string, string> = {
  California: PACIFIC, Washington: PACIFIC, Utah: MOUNTAIN, Colorado: MOUNTAIN, 'New Mexico': MOUNTAIN, Montana: MOUNTAIN,
  Minnesota: CENTRAL, Missouri: CENTRAL, Alabama: CENTRAL, Illinois: CENTRAL, Virginia: EASTERN, Maryland: EASTERN, Delaware: EASTERN,
};

/** The camera's time zone, or null in the strip where a state with two of them changes over. */
export function zoneOf({ owner: { state }, lat, lng }: Pick<Camera, 'lat' | 'lng'> & { owner: { state: string } }): string | null {
  const split = (west: string, till: number, from: number, east: string) => (lng < till ? west : lng > from ? east : null);
  if (state === 'Texas') return split(MOUNTAIN, -105, -104.85, CENTRAL);
  if (state === 'Nebraska') return split(MOUNTAIN, -101.7, -100.6, CENTRAL);
  if (state === 'South Dakota') return split(MOUNTAIN, -101.4, -100.2, CENTRAL);
  if (state === 'North Dakota') return lng > -100.5 || lat > 48.2 ? CENTRAL : null;
  if (state === 'Indiana') return lng > -86.3 ? EASTERN : null;
  if (state === 'Oregon') return lng < -118.3 ? PACIFIC : null;
  return ONE[state] ?? null;
}

/** "8:32 AM", and where the camera's clock isn't this phone's, "7:32 AM PST", the way it's printed on the picture. */
export function clock(at: number, camera: Parameters<typeof zoneOf>[0]): string {
  const say = (more: Intl.DateTimeFormatOptions) => new Date(at * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', ...more });
  const timeZone = zoneOf(camera);
  // Where it isn't known, it's this phone's time, and says so.
  if (!timeZone) return say({ timeZoneName: 'short' });
  return say({ timeZone }) === say({}) ? say({}) : say({ timeZone, timeZoneName: 'short' });
}

/** These print the time on their pictures. Looked at on January 1, 2027: nine cameras of each. */
const PRINTED = new Set(['utah', 'wsdot', 'oregon', 'nebraska', 'austin', 'kirkland', 'redmond', 'south-dakota', 'lake-county']);
/** These let a page from elsewhere read when a picture was made. */
const TOLD = new Set(['caltrans', 'colorado', 'indiana', 'minnesota']);
export const printed = (camera: Camera) => PRINTED.has(camera.owner.id);

export interface Newest { src: string; at: number | null }
const KEPT_MS = 60_000;
const got = new Map<string, { since: number; newest: Promise<Newest> }>();

/** The camera's newest picture, and when it was taken where its owner tells. Its card and the big view show the same one. */
export function newest(camera: Camera): Promise<Newest> {
  const kept = got.get(camera.id);
  if (kept && Date.now() - kept.since < KEPT_MS) return kept.newest;
  void kept?.newest.then(({ src }) => URL.revokeObjectURL(src));
  const plain = { src: camera.link, at: null };
  const ask = async () => {
    const answer = await fetch(camera.link, { referrerPolicy: 'no-referrer', cache: 'no-cache', signal: AbortSignal.timeout(12_000) });
    const made = Date.parse(answer.headers.get('last-modified') ?? '') / 1000;
    if (!answer.ok) return plain;
    return { src: URL.createObjectURL(await answer.blob()), at: made ? Math.min(made, Date.now() / 1000) : null };
  };
  const answer = TOLD.has(camera.owner.id) ? ask().catch(() => plain) : Promise.resolve(plain);
  got.set(camera.id, { since: Date.now(), newest: answer });
  return answer;
}
