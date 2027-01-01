/** The page behind the "i": how it works, how often it's right, and light or dark. */
import type { Roads } from './data.ts';
import { shape } from './map.ts';

const THEMES = [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']] as const;

export function aboutText(theme: string, roads: Roads | null): string {
  const states = new Set(roads?.cameras.map((c) => c.owner.state));
  const count = roads?.cameras.length.toLocaleString('en-US');
  return `
  <div class="sheet-top"><h2 id="about-title">How Snow Glance works</h2>
    <button type="button" class="round" data-do="shut" aria-label="Close"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button></div>
  <p>States put cameras along their roads and share the pictures with everyone. Every one to three hours, a computer looks at a new picture from each and guesses what’s on the road.</p>
  <ul class="key">
    <li>${shape('snowy', 24)}<span><b>Snowy:</b> snow, slush or ice on the part people drive on.</span></li>
    <li>${shape('wet', 24)}<span><b>Wet:</b> no snow on the road, but it shines.</span></li>
    <li>${shape('dry', 24)}<span><b>Dry:</b> bare road, even with snow beside it.</span></li>
    <li>${shape('unsure', 24)}<span><b>Can’t tell:</b> too dark, foggy, blurry or blocked.</span></li>
  </ul>
  <p class="warn"><b>It can be wrong, so never count on it for your safety.</b> It sees one spot, not the whole road, and a picture can’t show black ice. Check your state’s road report and look at the picture yourself. Please don’t use this while driving.</p>
  <p><b>How often it’s right:</b> we tested it on 1,796 clear pictures from cameras it had never seen, by day and at night. It answered 78% of them, and 96% of those answers were right. It found 223 of 296 snowy roads, and for most of the others it said it can’t tell. Plowed roads with snow left in streaks fool it the most. At night about a third of the pictures are too dark for anyone to tell, and it says so.</p>
  ${count ? `<p>Right now it shows ${count} cameras in ${states.size} states. The others keep their cameras behind a key or don’t allow this. Faded marks are more than two hours old, and after eight hours they’re gone.</p>` : ''}
  <p>It looks for snow and water, nothing else: no people, faces, plates or single cars. Pictures are read and thrown away. There’s no sign-in, no ads and no tracking, and your location stays on your phone.</p>
  <fieldset class="themes"><legend>Colors</legend>${THEMES.map(([v, name]) => `<label><input type="radio" name="theme" value="${v}"${v === theme ? ' checked' : ''} /><span>${name}</span></label>`).join('')}</fieldset>
  <p class="note">Free and open source: <a href="https://github.com/bell-kevin/snow-glance" target="_blank" rel="noopener">see the code, the test results and every camera’s owner</a>. Its camera lists come from <a href="https://bell-kevin.github.io/nine-tenths/" target="_blank" rel="noopener">Nine Tenths</a>, a free gas price map. Made by <a href="https://bell-kevin.github.io/" target="_blank" rel="noopener">Kevin Bell</a>. Weather from the National Weather Service. Map © OpenStreetMap contributors.</p>`;
}
