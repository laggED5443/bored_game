// Sizes the game to the window. --fit scales everything on the table together, so large screens get a larger
// game. Short windows also get a tighter layout, in style.css under the same media query as `short`.
const wide = matchMedia('(min-width:1001px)'), short = matchMedia('(max-height:899px)');
// Older browsers measure zoomed elements in other units, which would misplace animations: they stay at 1.
const probe = document.createElement('div'); probe.style.cssText = 'position:absolute;width:10px;zoom:2';
document.body.append(probe); const canZoom = Math.round(probe.getBoundingClientRect().width) === 20; probe.remove();

export let fit = 1; // window pixels for each pixel inside the game
export function fitWindow() {
  // The window each layout is drawn for, and how far it may be scaled.
  const [w, h, least, most] = short.matches ? [1280, 622, .88, 1.15] : [1500, 950, .94, 3];
  fit = canZoom && wide.matches ? Math.max(least, Math.min(most, innerWidth / w, innerHeight / h)) : 1;
  document.documentElement.style.setProperty('--fit', fit);
}
addEventListener('resize', fitWindow);
fitWindow();
