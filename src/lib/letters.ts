/**
 * Phones can draw the letters bigger and leave everything around them as it is.
 * A column of buttons has to know, so that their words still fit.
 */
let scale = 1;

/** How much bigger than asked for this phone draws its letters: 1 for most, 1.5 or 2 for some. */
export const lettersScale = () => scale;

function measure() {
  const probe = document.createElement('span');
  probe.textContent = 'x';
  probe.className = 'text-probe';
  document.body.append(probe);
  scale = Math.min(2.5, Math.max(1, probe.offsetHeight / 16 || 1));
  probe.remove();
  document.documentElement.style.setProperty('--letters', String(scale));
}

/** Tells the style sheet too, as --letters. */
export function watchLetters(): void {
  measure();
  addEventListener('resize', measure);
}
