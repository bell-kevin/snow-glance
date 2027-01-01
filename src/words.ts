/** Everything the page says about a camera, in plain words. */
import type { Camera, Look } from './data.ts';
import { OLD } from './data.ts';

export const LOOKS: Look[] = ['snowy', 'wet', 'dry', 'unsure'];
export const NAMES: Record<Look, string> = { snowy: 'Snowy', wet: 'Wet', dry: 'Dry', unsure: 'Can’t tell' };

export function headline({ look, sure }: Pick<Camera, 'look' | 'sure'>): string {
  if (look === 'unsure') return 'Can’t tell';
  return `${sure >= 0.8 ? 'Looks' : 'May be'} ${look}`;
}

export function ago(at: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - at) / 60));
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  // Roads change within the hour, so an hour and a half isn't rounded to two.
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return `${hours} hr${rest ? ` ${rest} min` : ''} ago`;
}

export const isOld = (at: number, now: number) => now - at > OLD;

export const fahrenheit = (celsius: number) => Math.round((celsius * 9) / 5 + 32);

/** What the picture can't show but matters for the road. */
export function caution({ look, celsius }: Pick<Camera, 'look' | 'celsius'>): string {
  if (look === 'unsure') return 'It’s too dark, blurry or blocked in the picture, or the road isn’t in view.';
  if (celsius === null) return '';
  const air = `It’s ${fahrenheit(celsius)}°F at the closest weather station.`;
  if (celsius <= 1 && look === 'wet') return `${air} Wet can be ice, and a camera can’t see the difference.`;
  if (celsius <= 1 && look === 'dry') return `${air} Thin ice doesn’t show in a picture.`;
  return air;
}

/** "12 of 40 cameras here look snowy". It never says that there is no snow, only that none was seen. */
export function summary(counts: Record<Look, number>): string {
  const total = LOOKS.reduce((sum, l) => sum + counts[l], 0);
  const many = total.toLocaleString('en-US');
  if (total === 0) return 'No cameras here';
  if (counts.unsure === total) return total === 1 ? 'The one camera here can’t tell' : `None of the ${many} cameras here can tell`;
  const s = counts.snowy;
  if (s === 0) return total === 1 ? 'The one camera here sees no snow' : `No snow seen by the ${many} cameras here`;
  return `${s.toLocaleString('en-US')} of ${many} ${total === 1 ? 'camera' : 'cameras'} here ${s === 1 ? 'looks' : 'look'} snowy`;
}
