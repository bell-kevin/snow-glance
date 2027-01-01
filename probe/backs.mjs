/** The live site at his letter size: counts, the picture over the map, and every way back from it. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const SITE = 'https://bell-kevin.github.io/snow-glance/';
mkdirSync('shots', { recursive: true });
const DUCK = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile DuckDuckGo/5 Safari/537.36';
const grow = (css, s) => `${css.replace(/font-size:\s*([^;}]+)/g, (all, size) => (/^(inherit|100%|[\d.]+em)$/.test(size.trim()) ? all : `font-size:calc(${s}*(${size}))`))}\nbody{font-size:calc(${s}*1rem)}`;
const ringGone = async ({ shot, lat, lng, dpr }) => {
  const view = JSON.parse(localStorage.getItem('snow-glance-view'));
  const y = (d) => Math.log(Math.tan(Math.PI / 4 + (d * Math.PI) / 360)) / (2 * Math.PI);
  const size = 512 * 2 ** view.zoom;
  const [card, bar] = ['.card', '.bar'].map((s) => document.querySelector(s).getBoundingClientRect());
  const beside = innerWidth > innerHeight;
  const middle = beside ? [(card.right + innerWidth) / 2, innerHeight / 2] : [innerWidth / 2, (bar.height + card.top) / 2];
  const [cx, cy] = [middle[0] + ((lng - view.lng) / 360) * size, middle[1] - (y(lat) - y(view.lat)) * size];
  const image = new Image();
  image.src = `data:image/png;base64,${shot}`;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
  const c = canvas.getContext('2d');
  c.drawImage(image, 0, 0);
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  let best = 0;
  // The view is kept with four decimals, so the spot may be a few pixels off.
  for (let dx = -4; dx <= 4; dx += 1) for (let dy = -4; dy <= 4; dy += 1) for (let radius = 21; radius < 33; radius += 1) {
    let on = 0;
    for (let i = 0; i < 24; i++) {
      const [px, py] = [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)].map((v, k) => Math.round(([cx + dx, cy + dy][k] + v * radius) * dpr));
      const [red, green, blue] = c.getImageData(px, py, 1, 1).data;
      on += dark ? Math.min(red, green, blue) > 225 : Math.max(red, green, blue) < 70;
    }
    best = Math.max(best, on);
  }
  return best < 23 ? `only ${best} of 24 parts of the ring show, near ${Math.round(cx)},${Math.round(cy)}; the card starts at ${Math.round(beside ? card.right : card.top)}` : '';
};
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const PLACES = { colorado: [39.64, -106.0, 9], washington: [47.42, -121.41, 9], minnesota: [44.97, -93.25, 11], newmexico: [35.1, -106.6, 10], oregon: [43.9, -121.6, 8], nebraska: [41.2, -96.1, 9], alabama: [33.5, -86.8, 10], indiana: [39.77, -86.15, 10], california: [39.32, -120.35, 9], dakota: [43.55, -96.75, 10], kirkland: [47.68, -122.19, 13], montana: [46.6, -112.0, 8] };
async function go(name, place, { width, height, scheme = 'dark' }) {
  const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true, colorScheme: scheme, reducedMotion: 'reduce', locale: 'en-US', timezoneId: 'America/Denver', userAgent: DUCK, serviceWorkers: 'block' }); c.setDefaultTimeout(20000);
  const p = await c.newPage(); const said = []; let list = []; p.on('response', async (r) => { if (r.url().includes('cameras.json') && r.ok()) try { list = (await r.json()).cameras; } catch {} }); p.on('pageerror', (e) => said.push(e.message));
  await p.route('**/*.css', async (r) => { const g = await r.fetch(); await r.fulfill({ response: g, body: grow(await g.text(), 1.5) }); });
  const shot = (k) => p.screenshot({ path: `shots/${name}-${k}.png` });
  const spot = () => p.evaluate(() => [localStorage.getItem('snow-glance-view'), document.querySelector('.place')?.textContent.replace(/\s+/g, ' ').trim()].join(' | '));
  const out = [];
  const ring = async (what) => { const c = list.find((r) => r[0] === chosen); if (!c) return out.push('ring: no camera ' + chosen); const gone = await p.evaluate(ringGone, { shot: (await p.screenshot()).toString('base64'), lat: c[1], lng: c[2], dpr: 1.5 }); out.push(`ring ${what}: ${gone || 'WHOLE'}`); };
  let chosen = '';
  try {
    await p.goto(SITE); await p.locator('.chip').first().waitFor({ timeout: 30000 }); await p.waitForTimeout(3500);
    out.push((await p.locator('#card').innerText()).replace(/\s+/g, ' ').slice(0, 130)); if (place === 'colorado') await shot('country');
    await p.evaluate(([lat, lng, zoom]) => localStorage.setItem('snow-glance-view', JSON.stringify({ lat, lng, zoom })), PLACES[place]);
    await p.reload(); await p.locator('.chip').first().waitFor(); await p.waitForTimeout(3500);
    await p.getByRole('button', { name: 'List', exact: true }).click(); if (!(await p.getByRole('button', { name: 'Hide list' }).isVisible())) out.push('NO WAY TO CLOSE THE LIST'); await p.locator('.row').first().click(); await p.waitForTimeout(3500); await shot('camera'); chosen = await p.evaluate(() => history.state?.camera ?? ''); out.push('panel ' + await p.evaluate(() => `${Math.round(document.querySelector('.card').getBoundingClientRect().height)} high of ${innerHeight}, corners ${[...document.querySelectorAll('.card .picture, .card .picture img')].map((e) => getComputedStyle(e).borderRadius).join(' ') || 'no picture'}: `) + (await p.locator('#card').innerText()).replace(/\s+/g, ' ')); await ring('first');
    for (const how of ['phone', 'button']) {
      const was = await spot(); const inline = await p.locator('.picture').count();
      if (inline) await p.locator('.picture').click(); else await p.getByText(/^(See the picture|Camera map)$/).click();
      await p.waitForTimeout(4000);
      const inside = p.url().startsWith(SITE); const img = inside ? await p.evaluate(() => { const i = document.querySelector('.photo img'); return i ? `${i.naturalWidth}x${i.naturalHeight}` : document.querySelector('.photo-box p')?.textContent; }) : 'its own page ' + new URL(p.url()).host;
      if (how === 'phone') await shot('picture').catch(() => {});
      if (how === 'phone' && inside) out.push('corners ' + await p.evaluate(() => getComputedStyle(document.querySelector('.photo-box img')).borderRadius) + ' words ' + (await p.locator('.photo-text').innerText()).replace(/\s+/g, ' ')), out.push('fit ' + await p.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(), [r, w, k] = [b('.photo-box img'), b('.photo-text'), b('.photo-back')]; return innerWidth > innerHeight ? `beside ${Math.round(r.left - w.right)} ${Math.round(r.width)}x${Math.round(r.height)} ends ${Math.round(r.bottom)} of ${innerHeight}` : `above ${Math.round(r.top - k.bottom)} below ${Math.round(w.top - r.bottom)} ${Math.round(r.width)}x${Math.round(r.height)}`; }));
      if (how === 'button' && inside) await p.getByRole('button', { name: 'Back to the map' }).click(); else await p.goBack();
      await p.locator('.place').waitFor(); await p.waitForTimeout(1500);
      const is = await spot(); out.push(`${how}: ${img}, ${is === was && p.url().startsWith(SITE) && !(await p.locator('.photo[open]').count()) ? 'BACK OK' : `WRONG ${was} => ${is}`}`);
    }
    await ring('after coming back'); await shot('after');
  } catch (e) { out.push('STUCK ' + e.message.split('\n').slice(0, 3).join(' ')); await shot('stuck').catch(() => {}); }
  console.log('LIVE', name, out.join(' ## '), said.length ? `ERRORS ${said.join(' | ')}` : ''); await c.close();
}
const up = { width: 412, height: 767 }, side = { width: 800, height: 330 };
console.log(new Date().toISOString());
await Promise.all([go('colorado', 'colorado', up), go('washington', 'washington', { ...up, scheme: 'light' }), go('oregon', 'oregon', up)]);
await Promise.all([go('nebraska', 'nebraska', { ...up, scheme: 'light' }), go('california', 'california', up), go('washington-side', 'washington', side)]);
await Promise.all([go('dakota', 'dakota', up), go('indiana', 'indiana', { ...up, scheme: 'light' }), go('oregon-side', 'oregon', { ...side, scheme: 'light' })]);
await Promise.all([go('kirkland', 'kirkland', up), go('montana', 'montana', { ...up, scheme: 'light' }), go('california-side', 'california', side)]);
await browser.close();
