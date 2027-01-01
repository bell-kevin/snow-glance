/** The live site at his letter size: counts, the picture over the map, and every way back from it. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const SITE = 'https://bell-kevin.github.io/snow-glance/';
mkdirSync('shots', { recursive: true });
const DUCK = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile DuckDuckGo/5 Safari/537.36';
const grow = (css, s) => `${css.replace(/font-size:\s*([^;}]+)/g, (all, size) => (/^(inherit|100%|[\d.]+em)$/.test(size.trim()) ? all : `font-size:calc(${s}*(${size}))`))}\nbody{font-size:calc(${s}*1rem)}`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const PLACES = { colorado: [39.64, -106.0, 9], washington: [47.42, -121.41, 9], minnesota: [44.97, -93.25, 11], newmexico: [35.1, -106.6, 10], oregon: [43.9, -121.6, 8], nebraska: [41.2, -96.1, 9], alabama: [33.5, -86.8, 10], indiana: [39.77, -86.15, 10] };
async function go(name, place, { width, height, scheme = 'dark' }) {
  const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true, colorScheme: scheme, reducedMotion: 'reduce', locale: 'en-US', timezoneId: 'America/Denver', userAgent: DUCK, serviceWorkers: 'block' }); c.setDefaultTimeout(20000);
  const p = await c.newPage(); const said = []; p.on('pageerror', (e) => said.push(e.message));
  await p.route('**/*.css', async (r) => { const g = await r.fetch(); await r.fulfill({ response: g, body: grow(await g.text(), 1.5) }); });
  const shot = (k) => p.screenshot({ path: `shots/${name}-${k}.png` });
  const spot = () => p.evaluate(() => [localStorage.getItem('snow-glance-view'), document.querySelector('.camera-top')?.textContent.replace(/\s+/g, ' ').trim()].join(' | '));
  const out = [];
  try {
    await p.goto(SITE); await p.locator('.chip').first().waitFor({ timeout: 30000 }); await p.waitForTimeout(3500);
    out.push((await p.locator('#card').innerText()).replace(/\s+/g, ' ').slice(0, 130)); if (place === 'colorado') await shot('country');
    await p.evaluate(([lat, lng, zoom]) => localStorage.setItem('snow-glance-view', JSON.stringify({ lat, lng, zoom })), PLACES[place]);
    await p.reload(); await p.locator('.chip').first().waitFor(); await p.waitForTimeout(3500);
    await p.getByRole('button', { name: 'List', exact: true }).click(); await p.locator('.row').first().click(); await p.waitForTimeout(3000); await shot('camera');
    for (const how of ['phone', 'button']) {
      const was = await spot(); const inline = await p.locator('.picture').count();
      if (inline) await p.locator('.picture').click(); else await p.getByText('See the picture').click();
      await p.waitForTimeout(4000);
      const inside = p.url().startsWith(SITE); const img = inside ? await p.evaluate(() => { const i = document.querySelector('.photo img'); return i ? `${i.naturalWidth}x${i.naturalHeight}` : document.querySelector('.photo-box p')?.textContent; }) : 'its own page ' + new URL(p.url()).host;
      if (how === 'phone') await shot('picture').catch(() => {});
      if (how === 'phone' && inside) out.push('fit ' + await p.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(), [r, w, k] = [b('.photo-box img'), b('.photo-text'), b('.photo-back')]; return innerWidth > innerHeight ? `beside ${Math.round(r.left - w.right)} ${Math.round(r.width)}x${Math.round(r.height)} ends ${Math.round(r.bottom)} of ${innerHeight}` : `above ${Math.round(r.top - k.bottom)} below ${Math.round(w.top - r.bottom)} ${Math.round(r.width)}x${Math.round(r.height)}`; }));
      if (how === 'button' && inside) await p.getByRole('button', { name: 'Back to the map' }).click(); else await p.goBack();
      await p.locator('.camera-top').waitFor(); await p.waitForTimeout(1500);
      const is = await spot(); out.push(`${how}: ${img}, ${is === was && p.url().startsWith(SITE) && !(await p.locator('.photo[open]').count()) ? 'BACK OK' : `WRONG ${was} => ${is}`}`);
    }
    await shot('after');
  } catch (e) { out.push('STUCK ' + e.message.split('\n').slice(0, 3).join(' ')); await shot('stuck').catch(() => {}); }
  console.log('LIVE', name, out.join(' ## '), said.length ? `ERRORS ${said.join(' | ')}` : ''); await c.close();
}
const up = { width: 412, height: 767 }, side = { width: 915, height: 340 };
await Promise.all([go('colorado', 'colorado', up), go('washington', 'washington', up), go('oregon', 'oregon', up)]);
await Promise.all([go('nebraska', 'nebraska', { ...up, scheme: 'light' }), go('alabama', 'alabama', side), go('washington-side', 'washington', side)]);
await Promise.all([go('minnesota', 'minnesota', up), go('indiana', 'indiana', up), go('oregon-side', 'oregon', { ...side, scheme: 'light' })]);
await browser.close();
