/** May the page itself read when an owner's picture was made? */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const now = JSON.parse(readFileSync('data/now.json')), list = JSON.parse(readFileSync('data/cameras.json')); const by = {};
list.cameras.forEach((c, i) => { if (c[5] && now.look[i] !== '-') (by[c[4]] ??= []).push(c[5]); });
const pick = Object.entries(by).flatMap(([o, cs]) => Array.from({ length: Math.min(4, cs.length) }, (_, k) => [o, cs[Math.floor((k + 0.5) * cs.length / 4)]]));
const b = await chromium.launch(); const p = await b.newPage(); await p.goto('https://bell-kevin.github.io/snow-glance/');
const got = await p.evaluate((all) => Promise.all(all.map(async ([o, url]) => {
  const out = [o];
  for (const method of ['GET', 'HEAD']) try { const a = await fetch(url, { method, cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) }); out.push(`${method} ${a.status} lm=${a.headers.get('last-modified')} date=${a.headers.get('date')} ${method === 'GET' ? (await a.blob()).size : ''}`); } catch (e) { out.push(`${method} ${e.message}`); }
  return out.join(' | ');
}))), pick);
for (const g of got) console.log('CORS', g); await b.close();
