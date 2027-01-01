/** Does each owner's picture load inside the live site, with no referrer, the way the page would ask for it? */
import { chromium } from 'playwright';
const SITE = 'https://bell-kevin.github.io/snow-glance/';
const D = 'https://raw.githubusercontent.com/bell-kevin/snow-glance/road-data/';
const now = await (await fetch(D + 'now.json')).json(), list = await (await fetch(D + 'cameras.json')).json();
const by = {};
list.cameras.forEach((c, i) => { if (c[5] && now.look[i] !== '-') (by[c[4]] ??= []).push(c); });
const pick = Object.entries(by).flatMap(([o, cs]) => Array.from({ length: Math.min(8, cs.length) }, (_, k) => [o, cs[Math.floor((k + 0.5) * cs.length / Math.min(8, cs.length))][5]]));
const browser = await chromium.launch();
const page = await browser.newPage({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
const said = {}; page.on('console', (m) => m.type() === 'error' && (said[m.text().slice(0, 160)] = 1));
await page.goto(SITE);
const got = await page.evaluate((all) => Promise.all(all.map(([o, url]) => new Promise((done) => {
  const t = performance.now(), i = new Image(); i.referrerPolicy = 'no-referrer';
  i.onload = () => done([o, 'ok', i.naturalWidth, i.naturalHeight, Math.round(performance.now() - t)]); i.onerror = () => done([o, 'failed', url]); setTimeout(() => done([o, 'slow', url]), 25000); i.src = url;
}))), pick);
const out = {}; for (const g of got) { const o = (out[g[0]] ??= { ok: 0, bad: [], size: '', ms: 0 }); if (g[1] === 'ok') { o.ok++; o.size = `${g[2]}x${g[3]}`; o.ms = Math.max(o.ms, g[4]); } else o.bad.push(`${g[1]} ${g[2]}`); }
for (const [o, v] of Object.entries(out)) console.log('OWNER', o, v.ok, 'ok', v.size, `${v.ms} ms`, v.bad.length ? `BAD ${v.bad.length}: ${v.bad.slice(0, 2).join(' | ')}` : '');
for (const s of Object.keys(said).slice(0, 12)) console.log('SAID', s);
await browser.close();
