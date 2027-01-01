/** The live site as a phone shows it: loads, counts, gaps, and pictures. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const SITE = 'https://bell-kevin.github.io/snow-glance/';
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const PLACES = { country: null, oregon: [43.9, -121.6, 7], colorado: [39.45, -106.2, 7.4], montana: [46.6, -112.3, 6.6] };
async function look(name, { width, height, scheme = 'light', place = null, list = false, pick = false, about = false }) {
  const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true, colorScheme: scheme, reducedMotion: 'reduce', locale: 'en-US', timezoneId: pick === 'pacific' ? 'America/Los_Angeles' : 'America/Denver' });
  const p = await c.newPage(); const said = [];
  p.on('pageerror', (e) => said.push(e.message)); p.on('console', (m) => m.type() === 'error' && said.push(m.text())); p.on('requestfailed', (r) => said.push(`${r.url().slice(0, 90)} ${r.failure()?.errorText}`));
  if (PLACES[place]) await p.addInitScript(([lat, lng, zoom]) => localStorage.setItem('snow-glance-view', JSON.stringify({ lat, lng, zoom })), PLACES[place]);
  const t = Date.now(); await p.goto(SITE); await p.locator('.chip').first().waitFor({ timeout: 30000 }); const ready = Date.now() - t;
  await p.waitForTimeout(5000);
  if (list || pick) await p.getByRole('button', { name: 'List', exact: true }).click();
  if (pick) { await p.locator('.row').nth(typeof pick === 'number' ? pick : 0).click(); await p.waitForTimeout(4500); }
  if (about) await p.getByRole('button', { name: 'How this works' }).click();
  await p.waitForTimeout(1200); await p.screenshot({ path: `shots/${name}.png` });
  console.log(name, `${ready} ms`, (await p.locator(about ? '#about' : '#card').innerText()).replace(/\s+/g, ' ').slice(0, 420), said.length ? `ERRORS ${said.slice(0, 4).join(' | ')}` : '');
  await c.close();
}
const up = { width: 412, height: 860 }, side = { width: 900, height: 400 };
await Promise.all([look('1-country', up), look('2-oregon', { ...up, place: 'oregon' }), look('3-camera', { ...up, place: 'oregon', pick: 'pacific' })]);
await Promise.all([look('4-colorado-dark', { ...up, place: 'colorado', scheme: 'dark' }), look('5-list', { ...up, place: 'montana', list: true }), look('6-sideways', { ...side, place: 'colorado' })]);
await Promise.all([look('7-sideways-camera', { ...side, place: 'oregon', pick: 'pacific' }), look('8-about', { ...up, about: true }), look('9-montana', { ...up, place: 'montana', pick: 1 })]);
await browser.close();
