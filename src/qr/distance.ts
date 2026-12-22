/**
 * From camera pixels to metres and back. It stands apart from the measuring itself, so
 * that the page can reckon with distances without loading the decoder.
 */

/** A main camera of 26 mm (full frame) filming 1920 pixels across: 67.3 degrees. */
const filmed = { width: 1920, degrees: 67.3 } as const;
/** How far one pixel sees sideways at a distance of 1. */
const pixelWidth = (2 * Math.tan((filmed.degrees / 2) * (Math.PI / 180))) / filmed.width;

/** Metres from which a code of this printed width (metres, quiet zone included) covers so many pixels per module. */
export const distanceFor = (width: number, modules: number, pixels: number): number => width / modules / (pixels * pixelWidth);
export const widthFor = (distance: number, modules: number, pixels: number): number => distance * modules * pixels * pixelWidth;
export const pixelsFor = (width: number, modules: number, distance: number): number => width / modules / (distance * pixelWidth);

/** Millimetres: finer than this office printers don't get the squares. */
export const finest = 0.4;

/** Two figures are all this estimate is good for; it is rounded down so that it never promises too much. */
export function honest(value: number): number {
  if (!(value > 0)) return 0;
  const unit = 10 ** Math.floor(Math.log10(value) - 1 + 1e-9);
  return Number((Math.floor(value / unit + 1e-9) * unit).toPrecision(2));
}
