/** Everything the page says about a camera, in plain words. */
import type { Camera, Look } from './data.ts';
import { OLD } from './data.ts';

export const LOOKS: Look[] = ['snowy', 'wet', 'dry', 'unsure'];
export const NAMES: Record<Look, string> = { snowy: 'Snowy', wet: 'Wet', dry: 'Dry', unsure: 'Can’t tell' };

export function headline({ look, sure }: Pick<Camera, 'look' | 'sure'>): string {
  if (look === 'unsure') return 'Can’t tell';
  return `${sure >= 0.85 ? 'Looks' : 'May be'} ${look}`;
}

export function ago(at: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - at) / 60));
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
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

/** "12 of 40 cameras here look snowy" */
export function summary(counts: Record<Look, number>): string {
  const total = LOOKS.reduce((sum, l) => sum + counts[l], 0);
  if (total === 0) return 'No cameras here';
  const s = counts.snowy;
  const cameras = total === 1 ? 'camera' : 'cameras';
  return s === 0 ? `No snow on the road at ${total === 1 ? 'the one camera' : `${total.toLocaleString('en-US')} cameras`} here` : `${s.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} ${cameras} here ${s === 1 ? 'looks' : 'look'} snowy`;
}
