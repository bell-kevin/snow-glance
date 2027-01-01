/** Finds a town or ZIP code. The matching happens on the phone. From Nine Tenths, without its islands. */
export interface Spot { lat: number; lng: number }
export interface Place extends Spot { label: string }
type Row = [name: string, state: string, lat: number, lng: number] | [zip: string, lat: number, lng: number];

const STATES: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE',
  'district of columbia': 'DC', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA',
  kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR',
  pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT',
  vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
};
const CODES = new Set(Object.values(STATES));

export const plain = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f'’‘ʻ.]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export interface Query { text: string; state: string; file: string }

/** Reads "Springfield, IL", "springfield illinois" or "59901". Null while there's too little to go on. */
export function readQuery(input: string): Query | null {
  let text = plain(input);
  if (/^\d+$/.test(text)) return text.length >= 3 ? { text: text.slice(0, 5), state: '', file: text[0] } : null;
  let state = '';
  for (let words = 3; words >= 1 && !state; words--) {
    const parts = text.split(' ');
    if (parts.length <= words) continue;
    const tail = parts.slice(-words).join(' ');
    const code = STATES[tail] ?? (CODES.has(tail.toUpperCase()) ? tail.toUpperCase() : '');
    if (code) {
      state = code;
      text = parts.slice(0, -words).join(' ');
    }
  }
  return text.length >= 2 && /^[a-z]/.test(text) ? { text, state, file: text[0] } : null;
}

export function miles(a: Spot, b: Spot): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 7917.5 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function findPlaces(query: Query, rows: Row[], near: Spot | null, most = 6): Place[] {
  const found: { place: Place; score: number }[] = [];
  rows.forEach((row, order) => {
    if (row.length === 3) {
      if (row[0].startsWith(query.text)) found.push({ place: { label: row[0], lat: row[1], lng: row[2] }, score: order });
      return;
    }
    const [name, state, lat, lng] = row;
    if (query.state && state !== query.state) return;
    const simple = plain(name);
    if (!CODES.has(state) || !simple.startsWith(query.text)) return;
    // The files list big towns first. An exact name beats a longer one, and nearby beats far.
    const close = near ? Math.max(0, 1 - miles(near, { lat, lng }) / 300) : 0;
    found.push({ place: { label: `${name}, ${state}`, lat, lng }, score: order - (simple === query.text ? 20000 : 0) - close * 15000 });
  });
  return found.sort((a, b) => a.score - b.score).slice(0, most).map((f) => f.place);
}

const files = new Map<string, Promise<Row[]>>();
/** Nothing is asked of any server but this site's own. */
export function rowsFor(file: string): Promise<Row[]> {
  let rows = files.get(file);
  if (!rows) {
    rows = fetch(`./places/${file}.json`).then((a) => (a.ok ? (a.json() as Promise<Row[]>) : []));
    rows.catch(() => files.delete(file));
    files.set(file, rows);
  }
  return rows;
}
