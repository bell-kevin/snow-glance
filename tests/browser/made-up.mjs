/** Cameras that don't exist, along made-up roads in the middle of the country, for pictures and tests of the page. */
export function madeUp(at = Math.floor(Date.now() / 1000)) {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const owners = {
    north: { name: 'A road department', state: 'North State', link: 'https://example.com/', roads: 'https://example.com/roads', show: 'link' },
    south: { name: 'Another road department', state: 'South State', link: 'https://example.org/', roads: 'https://example.org/roads', show: 'picture', credit: 'Camera courtesy of a road department' },
    east: { name: 'A city', state: 'East State', link: 'https://example.net/', show: 'no' },
    west: { name: 'A road department with pages of its own', state: 'West State', link: 'https://example.com/', roads: 'https://example.com/west', show: 'page' },
  };
  const cameras = [];
  const look = [];
  const sure = [];
  const ago = [];
  const celsius = [];
  const add = (lat, lng, place, owner, kind, s, minutes, c) => {
    cameras.push([`${owner}-${cameras.length}`, lat, lng, place, owner, owner === 'east' ? '' : './icon-512.png']);
    look.push(kind), sure.push(s), ago.push(minutes), celsius.push(c);
  };
  add(41.5, -99.7, 'Route 12 at Long Valley Road, looking west toward the pass and the chain-up area', 'south', 's', 9, 12, -6);
  add(41.52, -99.62, 'Route 12 at Mile 88', 'north', 'w', 8, 31, 0);
  add(41.4028, -99.6393, 'Main St at 3rd Ave', 'east', 'd', 6, 190, -3);
  add(41.47, -99.68, 'Hill Rd at Mile 2', 'west', 'd', 7, 93, -3);
  // As many as there really are, and as few of them snowy, because long numbers need room.
  for (let i = 0; i < 21640; i++) {
    const lat = 30 + random() * 18;
    const lng = -121 + random() * 42;
    const snow = Math.min(0.97, Math.max(0.02, (lat - 38) / 10 + (random() - 0.5) * 0.4));
    const r = random();
    const kind = r < 0.33 ? '?' : r < 0.33 + 0.015 * snow ? 's' : random() < 0.14 ? 'w' : 'd';
    add(+lat.toFixed(4), +lng.toFixed(4), `Route ${1 + Math.floor(random() * 99)} at Mile ${Math.floor(random() * 300)}`, ['north', 'south', 'east'][Math.floor(random() * 3)], kind, 5 + Math.floor(random() * 5), Math.floor(random() ** 3 * 260), Math.round(12 - snow * 24));
  }
  return [{ v: 1, list: 'made-up', owners, cameras }, { v: 1, made: at - 240, list: 'made-up', look: look.join(''), sure: sure.join(''), ago, celsius }];
}
