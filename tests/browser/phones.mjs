/**
 * Opens the built site on several phone sizes, upright and sideways, with letters as big as some people have them,
 * and looks for what goes wrong there: things on top of each other, cut off or wider than the screen.
 *
 *   npx playwright install chromium   (once)
 *   node tests/browser/phones.mjs
 */
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { madeUp } from './made-up.mjs';

const root = join(import.meta.dirname, '../..');
const dist = join(root, 'dist-test');
const out = join(root, 'test-results');
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const built = spawnSync('npx', ['vite', 'build', '--outDir', 'dist-test', '--emptyOutDir', '--logLevel', 'warn'], { cwd: root, stdio: 'inherit', env: { ...process.env, VITE_ROADS: './' } });
if (built.status !== 0) process.exit(1);
const [list, now] = madeUp();
writeFileSync(join(dist, 'cameras.json'), JSON.stringify(list));
writeFileSync(join(dist, 'now.json'), JSON.stringify(now));
let broken = false;
const server = createServer((req, res) => {
  const wanted = join(dist, new URL(req.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
  if (!wanted.startsWith(dist) || !existsSync(wanted) || (broken && wanted.endsWith('now.json'))) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(wanted)] ?? 'application/octet-stream' });
  createReadStream(wanted).pipe(res);
});
await new Promise((r) => server.listen(7900, '127.0.0.1', r));
const SITE = 'http://127.0.0.1:7900/';

const problems = [];
const axe = readFileSync(join(root, 'node_modules/axe-core/axe.min.js'), 'utf8');

/** Every font size bigger, and nothing else, which is what Android does. */
const grow = (css, scale) =>
  `${css.replace(/font-size:\s*([^;}]+)/g, (all, size) => (/^(inherit|100%|[\d.]+em)$/.test(size.trim()) ? all : `font-size:calc(${scale}*(${size}))`))}\nbody{font-size:calc(${scale}*1rem)}`;

/** Runs in the page. */
const untidy = () => {
  const found = [];
  const box = (el) => el.getBoundingClientRect();
  const shown = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && box(el).width > 0;
  const over = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
  const name = (el) => (el.getAttribute('aria-label') || el.textContent.trim().replace(/\s+/g, ' ')).slice(0, 40) || el.className;
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide > 0) found.push(`the page is ${wide}px wider than the screen`);
  const top = document.querySelector('dialog[open]') ?? document.body;
  const [bar, card] = ['.bar', '.card'].map((s) => document.querySelector(s));
  if (top === document.body) {
    for (const el of bar.querySelectorAll('.search-box, .round')) if (over(box(el), box(card))) found.push(`${name(el)} lies on the card`);
    const r = box(card);
    if (r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || r.top < 0) found.push(`the card runs off the screen: ${JSON.stringify(r)}`);
    // One camera's card may be scrolled on a small screen, but what it says and the way out are there from the start.
    const over_ = card.scrollHeight - card.clientHeight;
    if (over_ > 2 && !card.querySelector('.list, .camera-top')) found.push(`the card has to be scrolled: ${card.scrollHeight} in ${card.clientHeight}`);
    const first = card.querySelector('.camera-top');
    if (first && (box(first).top < r.top || box(first).bottom > r.bottom)) found.push('the first lines of the card are out of sight');
  }
  const buttons = [...top.querySelectorAll('button, a.big, .themes label, .search-box')].filter(shown).filter((el) => top !== document.body || !el.closest('.list'));
  buttons.forEach((a, i) => {
    const r = box(a);
    if (r.left < -1 || r.right > innerWidth + 1) found.push(`${name(a)} is cut off at the side`);
    if (Math.min(r.width, r.height) < 40) found.push(`${name(a)} is only ${Math.round(r.width)} by ${Math.round(r.height)}`);
    for (const b of buttons.slice(i + 1)) if (!a.contains(b) && !b.contains(a) && over(r, box(b))) found.push(`${name(a)} and ${name(b)} lie on each other`);
  });
  const shot = top.querySelector('.photo-box');
  if (shot) {
    const [img, text, back] = ['.photo-box img', '.photo-text', '.photo-back'].map((s) => top.querySelector(s));
    const [r, w, side] = [box(img), box(text), innerWidth > innerHeight];
    if (r.top < 0 || r.bottom > innerHeight || r.right > innerWidth || Math.max(r.width, r.height) < 120) found.push(`the picture doesn't fit the screen: ${JSON.stringify(r)}`);
    if (Math.abs(r.width / r.height / (img.naturalWidth / img.naturalHeight) - 1) > 0.03) found.push(`the picture is pulled out of shape: ${Math.round(r.width)} by ${Math.round(r.height)}`);
    const gaps = side ? [r.left - w.right] : [r.top - box(back).bottom, w.top - r.bottom];
    if (gaps.some((g) => g < 4 || g > 24)) found.push(`empty room around the picture: ${gaps.map(Math.round)}`);
  }
  for (const el of top.querySelectorAll('h1, h2, p, b, .chip, .big, .quiet, .themes span')) {
    if (!shown(el)) continue;
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) found.push(`the words in "${name(el)}" are cut off`);
  }
  // Words that reach into a button's round ends look spilled before they really are.
  for (const el of top.querySelectorAll('.chip, .big, .quiet, .themes span')) {
    if (!shown(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    const [r, words, pad] = [box(el), range.getBoundingClientRect(), parseFloat(getComputedStyle(el).paddingLeft)];
    if (words.left < r.left + pad - 1 || words.right > r.right - pad + 1) found.push(`the words in "${name(el)}" are too wide for their button`);
    if (words.top < r.top || words.bottom > r.bottom) found.push(`the words in "${name(el)}" are too tall for their button`);
  }
  return [...new Set(found)];
};

/** Runs in the page: is the ring around the chosen camera all there, where the map says the camera is? */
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
const DUCK = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile DuckDuckGo/5 Safari/537.36';

async function phone({ width, height, scale = 1, scheme = 'light', duck = false }) {
  const who = `${width}x${height}-${scale}-${scheme}${duck ? '-duck' : ''}`;
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true, colorScheme: scheme, reducedMotion: 'reduce', serviceWorkers: 'block',
    geolocation: { latitude: 41.5, longitude: -99.65 }, permissions: ['geolocation'], locale: 'en-US', ...(duck ? { userAgent: DUCK } : {}),
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${who}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && problems.push(`${who} says: ${m.text()}`));
  page.on('request', (r) => {
    const { protocol, host } = new URL(r.url());
    if (protocol.startsWith('http') && !['127.0.0.1:7900', 'tiles.openfreemap.org'].includes(host)) problems.push(`${who} called ${host}`);
  });
  await page.route('**/*.css', async (route) => {
    const got = await route.fetch();
    await route.fulfill({ response: got, body: grow(await got.text(), scale) });
  });
  const see = async (what) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, `${who}-${what}.png`) });
    for (const p of await page.evaluate(untidy)) problems.push(`${who} ${what}: ${p}`);
    await page.evaluate(axe);
    const { violations } = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }));
    for (const v of violations) problems.push(`${who} ${what}: ${v.id} on ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`);
  };
  try {
    await page.goto(SITE);
    await page.getByText(/cameras here look/).waitFor({ timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('.maplibregl-canvas'), null, { timeout: 20000 });
    await page.waitForTimeout(3500);
    await see('1-country');
    await page.getByRole('button', { name: 'Show where I am' }).click();
    await page.waitForTimeout(3000);
    await see('2-near-me');
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await see('3-list');
    await page.locator('.row').first().click();
    await page.waitForTimeout(2500);
    await see('4-camera');
    const ring = async (what, lat, lng) => {
      const gone = await page.evaluate(ringGone, { shot: (await page.screenshot()).toString('base64'), lat, lng, dpr: 1.5 });
      if (gone) problems.push(`${who} ${what}: ${gone}`);
    };
    await ring('picked from the list', 41.5, -99.7);
    // A picture fills the screen, and both its button and the phone's own Back lead to the same camera on the same map.
    const spot = () => page.evaluate(() => [localStorage.getItem('snow-glance-view'), document.querySelector('.card .place')?.textContent.trim()].join(' | '));
    const back = page.getByRole('button', { name: 'Back to the map' });
    const same = async (what, was) => {
      await page.waitForTimeout(700);
      if (await back.isVisible()) problems.push(`${who}: ${what} leaves the picture open`);
      if ((await spot()) !== was) problems.push(`${who}: ${what} leads to ${await spot()} instead of ${was}`);
    };
    let was = await spot();
    await page.locator('.picture').click();
    await back.waitFor({ timeout: 5000 });
    await see('4-picture');
    await page.goBack();
    await same('the phone’s Back', was);
    await ring('back from the picture', 41.5, -99.7);
    await page.locator('.picture').click();
    await page.keyboard.press('Escape');
    await same('Escape', was);
    for (const [place, leave] of [['Route 12 at Mile 88', () => back.click()], ['Hill Rd at Mile 2', () => page.goBack()]]) {
      await page.getByRole('button', { name: 'Close' }).click();
      await page.getByRole('button', { name: 'Show where I am' }).click();
      await page.waitForTimeout(2000);
      await page.locator('.row', { hasText: place }).click();
      await page.waitForTimeout(1500);
      was = await spot();
      await page.getByText('See the picture').click();
      await page.waitForTimeout(700);
      await leave();
      await page.getByRole('button', { name: 'Close' }).waitFor({ timeout: 15000 });
      await same(`Back from ${place}`, was);
    }
    await see('4-page-of-its-own');
    await ring('back from a page of its own', 41.47, -99.68);
    // A mark that's tapped on the map, right above the card, where the card will grow over it.
    await page.getByRole('button', { name: 'Close' }).click();
    await page.evaluate(() => localStorage.setItem('snow-glance-view', JSON.stringify({ lat: 41.53, lng: -99.62, zoom: 10.5 })));
    await page.reload();
    await page.getByText(/cameras? here/).waitFor({ timeout: 20000 });
    await page.waitForTimeout(2500);
    const at = await page.evaluate(() => {
      const view = JSON.parse(localStorage.getItem('snow-glance-view'));
      const y = (d) => Math.log(Math.tan(Math.PI / 4 + (d * Math.PI) / 360)) / (2 * Math.PI);
      const size = 512 * 2 ** view.zoom;
      const [card, bar] = ['.card', '.bar'].map((s) => document.querySelector(s).getBoundingClientRect());
      const [mx, my] = innerWidth > innerHeight ? [(card.right + innerWidth) / 2, innerHeight / 2] : [innerWidth / 2, (bar.height + card.top) / 2];
      return [mx, my - (y(41.52) - y(view.lat)) * size];
    });
    await page.mouse.click(...at);
    await page.waitForTimeout(1500);
    if (!(await page.locator('.place', { hasText: 'Route 12 at Mile 88' }).isVisible())) problems.push(`${who}: tapping a mark at ${at.map(Math.round)} doesn't open its camera`);
    else await ring('tapped on the map', 41.52, -99.62);
    await see('4-tapped');
    // A camera in the middle of a town, whose name is still there to read (for the eye, in the pictures).
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('combobox').fill('broken bow, ne');
    await page.getByRole('option', { name: 'Broken Bow, NE' }).click();
    await page.waitForTimeout(2000);
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await page.locator('.row', { hasText: 'Main St at 3rd Ave' }).click();
    await page.waitForTimeout(2500);
    await see('4-town');
    await page.getByRole('button', { name: 'Close' }).click();
    // The open list covers more of the map than the counts do, but it has the same cameras, and a way to close it.
    await page.evaluate(() => localStorage.setItem('snow-glance-view', JSON.stringify({ lat: 41.4128, lng: -99.6393, zoom: 12.5 })));
    await page.reload();
    await page.getByRole('button', { name: 'List', exact: true }).waitFor({ timeout: 20000 });
    await page.waitForTimeout(1500);
    const counts = () => page.locator('.card h1').innerText();
    const before = await counts();
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await page.waitForTimeout(1500);
    if (!(await page.locator('.row').count()) || (await counts()) !== before) problems.push(`${who}: "${before}" turns into "${await counts()}" with ${await page.locator('.row').count()} in the list`);
    if (!(await page.getByRole('button', { name: 'Hide list' }).isVisible())) problems.push(`${who}: the open list can't be closed`);
    await see('4-short-list');
    if (!(await page.getByRole('button', { name: 'Hide list' }).isVisible())) await page.getByRole('button', { name: 'List', exact: true }).click();
    await page.getByRole('button', { name: 'Hide list' }).click();
    await page.getByRole('button', { name: /^Dry/ }).click();
    await see('5-without-dry');
    await page.getByRole('combobox').fill('lincoln, ne');
    await page.getByRole('option', { name: 'Lincoln, NE' }).waitFor();
    await see('6-search');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'How this works' }).click();
    await see('7-about');
    await page.getByRole('radio', { name: 'Dark' }).check();
    await page.waitForTimeout(300);
    if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') problems.push(`${who}: dark mode didn't come on`);
    await see('8-about-dark');
  } catch (e) {
    problems.push(`${who}: ${e.message.split("\n").slice(0, 3).join(" ")}`);
    await page.screenshot({ path: join(out, `${who}-stuck.png`), timeout: 8000 }).catch(() => {});
  }
  await context.close();
}

const all = [
  { width: 412, height: 915 }, { width: 412, height: 780, scale: 1.5, scheme: 'dark' }, { width: 360, height: 620, scale: 1.3 }, { width: 412, height: 767, scale: 1.5, scheme: 'dark', duck: true }, { width: 360, height: 640, scale: 1.5 }, { width: 412, height: 800, scale: 2 },
  { width: 915, height: 380 }, { width: 800, height: 330, scale: 1.5, scheme: 'dark' }, { width: 1280, height: 800 },
];
for (let i = 0; i < all.length; i += 2) await Promise.all(all.slice(i, i + 2).map(phone));

// Pictures come in every shape and take their time. Each fits, with no empty bands, and nothing moves once it's there.
for (const [w, h] of [[1920, 1080], [320, 260], [300, 552], [328, 334], [900, 260]]) {
  await Promise.all([{ width: 412, height: 767, scale: 1.5 }, { width: 915, height: 340, scale: 1.5 }, { width: 360, height: 620, scale: 2 }, { width: 412, height: 860 }].map(async ({ width, height, scale = 1 }) => {
    const who = `${w}x${h} on ${width}x${height}-${scale}`;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true, reducedMotion: 'reduce', serviceWorkers: 'block', userAgent: DUCK, locale: 'en-US' });
    const page = await context.newPage();
    await page.route('**/*.css', async (route) => {
      const got = await route.fetch();
      await route.fulfill({ response: got, body: grow(await got.text(), scale) });
    });
    let send;
    const asked = new Promise((done) => (send = done));
    await page.route('**/icon-512.png', async (route) => {
      await asked;
      await route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#47a"/><circle cx="50%" cy="50%" r="40" fill="#fff"/></svg>` });
    });
    try {
      await page.addInitScript(() => localStorage.setItem('snow-glance-view', JSON.stringify({ lat: 41.52, lng: -99.62, zoom: 11 })));
      await page.goto(SITE);
      await page.getByRole('button', { name: 'List', exact: true }).click({ timeout: 20000 });
      await page.locator('.row', { hasText: 'Route 12 at Mile 88' }).click();
      await page.evaluate(() => {
        window.seen = new Set();
        window.button = new Set();
        const look = () => {
          const back = document.querySelector('.photo-back')?.getBoundingClientRect();
          if (back) window.button.add(`${Math.round(back.left)},${Math.round(back.width)}`);
          const text = document.querySelector('.photo-text');
          if (text && getComputedStyle(text).visibility === 'visible') window.seen.add([text, document.querySelector('.photo-box img')].map((el) => Object.values(el?.getBoundingClientRect().toJSON() ?? {}).map(Math.round).join(',')).join(' and '));
          requestAnimationFrame(look);
        };
        look();
      });
      await page.getByText('See the picture').click();
      // The picture stays away until the page has said that it's coming.
      await page.getByText('Getting their newest picture').waitFor({ timeout: 10000 }).catch(() => problems.push(`${who}: nothing says that the picture is on its way`));
      await page.waitForTimeout(400);
      send();
      await page.waitForTimeout(1600);
      await page.screenshot({ path: join(out, `shape-${who.replaceAll(' ', '-')}.png`) });
      for (const p of await page.evaluate(untidy)) problems.push(`${who}: ${p}`);
      const seen = await page.evaluate(() => [...window.seen]);
      if ((await page.evaluate(() => window.button.size)) !== 1) problems.push(`${who}: the Back button moves`);
      if (seen.length !== 1) problems.push(`${who}: the picture or its words move: ${seen.join(' then ')}`);
    } catch (e) {
      problems.push(`${who}: ${e.message.split('\n')[0]}`);
    }
    await context.close();
  }));
}

// Nothing to show: it says so, and there's a way on.
broken = true;
const page = await browser.newPage({ viewport: { width: 412, height: 800 }, serviceWorkers: 'block' });
await page.goto(SITE);
await page.getByRole('button', { name: 'Try again' }).waitFor({ timeout: 10000 }).catch(() => problems.push('without results there is no way to try again'));
broken = false;
await page.getByRole('button', { name: 'Try again' }).click().catch(() => {});
await page.getByText(/cameras here look/).waitFor({ timeout: 10000 }).catch(() => problems.push('trying again does nothing'));

// A browser that can't draw the map still gets the list, and a typed town puts it around that town.
const plain = await browser.newPage({ viewport: { width: 412, height: 800 }, serviceWorkers: 'block' });
await plain.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
broken = true;
await plain.goto(SITE);
await plain.getByRole('button', { name: 'Try again' }).click({ timeout: 10000 }).catch(() => problems.push('without a map and results there is no way to try again'));
broken = false;
await plain.getByRole('button', { name: 'Try again' }).click({ timeout: 10000 }).catch(() => {});
await plain.locator('.row').first().waitFor({ timeout: 10000 }).catch(() => problems.push('without a map there is no list'));
await plain.getByRole('combobox').fill('lincoln, ne');
await plain.getByRole('option', { name: 'Lincoln, NE' }).click({ timeout: 10000 }).catch(() => problems.push('without a map no town can be picked'));
await plain.getByText(/\smi$/).first().waitFor({ timeout: 10000 }).catch(() => problems.push('without a map the list is not around the town'));
await plain.screenshot({ path: join(out, 'no-map.png') });
for (const p of await plain.evaluate(untidy)) problems.push(`no map: ${p}`);

await browser.close();
server.close();
console.log(problems.length ? `${problems.length} problems:\n${[...new Set(problems)].join('\n')}` : 'No problems found.');
process.exit(problems.length ? 1 : 0);
