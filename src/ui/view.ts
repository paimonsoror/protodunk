/**
 * The size of the picture in CSS pixels, which is the size of the page body. On a phone that cannot be held sideways by
 * the page, the body is turned a quarter while the phone is upright, so its width runs down the screen.
 */
export const view = { width: 1, height: 1, turned: false };

const upright = matchMedia('(orientation: portrait)');

/** Reads the size again. True if anything changed. */
export function measure(): boolean {
  const width = document.body.offsetWidth, height = document.body.offsetHeight;
  const turned = document.documentElement.classList.contains('turns') && upright.matches;
  if (width === view.width && height === view.height && turned === view.turned) return false;
  Object.assign(view, { width, height, turned });
  return true;
}

/** Where a touch lands on the picture. */
export const onPicture = (e: { clientX: number; clientY: number }): { x: number; y: number } =>
  view.turned ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
