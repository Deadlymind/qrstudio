import { damage, type Code } from "./encode";
import { recoveryOf, solid, type Fill, type FrameShape, type QRDesign } from "./design";
import { box, circle, place, trace, type ModuleShape, type Outline } from "./outline";

/**
 * A finished drawing of a code, measured in modules from the outer edge of its
 * quiet zone. The screen, the SVG, the pixels and the PDF are all made from it, so
 * they cannot differ.
 */
type Layer = { part: "pattern" | "frames" | "centres"; outline: Outline; fill: Fill };
type Area = { x: number; y: number; width: number; height: number };
export type Scene = {
  /** Modules along one side, quiet zone included. */
  size: number;
  quiet: number;
  ground: Fill | null;
  layers: Layer[];
  logo: (Area & { src: string }) | null;
};

type LogoRoom = {
  /** The modules it takes, counted from the first module of the code. */
  area: Area;
  /** Where the logo itself is drawn, inside the clear space. */
  image: Area;
  /** Bytes hidden in the block that loses most, and how many a block can repair. */
  worst: number;
  repairs: number;
};

const inside = (area: Area, x: number, y: number) => x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height;

/**
 * How big the logo gets. It may cover a share of all modules that depends on the
 * repair level, always an odd number of them so that it sits in the middle, and
 * never more bytes than the code can really repair.
 */
export function roomForLogo(code: Code, design: QRDesign): LogoRoom | null {
  if (!design.logo) return null;
  const { size } = code;
  const most = size - 14;
  const budget = design.logoSize * recoveryOf(design.errorCorrection) * size * size;
  const odd = (value: number) => Math.max(1, 1 + 2 * Math.floor((value - 1) / 2));
  const wide = design.logoShape >= 1;
  const shape = wide ? design.logoShape : 1 / design.logoShape;
  let long = Math.min(most, odd(Math.sqrt(budget * shape)));
  for (;;) {
    // The short side is rounded up, so that a flat logo still gets its full height.
    const short = Math.min(long, 1 + 2 * Math.ceil((long / shape - 1) / 2));
    const width = wide ? long : short;
    const height = wide ? short : long;
    const area = { x: (size - width) / 2, y: (size - height) / 2, width, height };
    const { worst, repairs } = damage(code, (x, y) => inside(area, x, y));
    if (long <= 1 || (width * height <= Math.max(1, budget) && worst <= repairs)) {
      const margin = Math.min(design.logoMargin, (short - 1) / 2, (long - 1) / 2);
      const boxWidth = width - margin * 2;
      const boxHeight = height - margin * 2;
      const scale = Math.min(boxWidth / design.logoShape, boxHeight);
      const image = { width: scale * design.logoShape, height: scale };
      return { area, image: { ...image, x: (size - image.width) / 2, y: (size - image.height) / 2 }, worst, repairs };
    }
    long -= 2;
  }
}

/** A logo that takes more of the repair than this leaves too little for scratches and glare. */
const fair = 0.6;
export const leavesReserve = (code: Code, design: QRDesign): boolean => {
  const room = roomForLogo(code, design);
  return !room || room.worst <= room.repairs * fair;
};
/** The largest logo, up to the size it has, that leaves this reserve. */
export function fairLogoSize(code: Code, design: QRDesign): number {
  let { logoSize } = design;
  while (logoSize > 0.1 && !leavesReserve(code, { ...design, logoSize })) logoSize = Math.max(0.1, Math.round(logoSize * 100 - 5) / 100);
  return logoSize;
}

const ring = (x: number, y: number) => x >= 0 && y >= 0 && x < 7 && y < 7 && (x === 0 || y === 0 || x === 6 || y === 6);
const middle = (x: number, y: number) => x >= 0 && y >= 0 && x < 3 && y < 3;
const moduleShape: Record<Exclude<FrameShape, "square" | "dot">, ModuleShape> = { "extra-rounded": "extra-rounded", rounded: "rounded", classy: "classy", dots: "dots" };

/** The ring of one corner mark, 7 modules wide. */
export function frameOutline(shape: FrameShape): Outline {
  if (shape === "square") return [...box(0, 0, 7, 7), ...box(1, 1, 5, 5, 0, true)];
  if (shape === "extra-rounded") return [...box(0, 0, 7, 7, 2.5), ...box(1, 1, 5, 5, 1.5, true)];
  if (shape === "dot") return [...circle(3.5, 3.5, 3.5), ...circle(3.5, 3.5, 2.5, true)];
  return trace({ size: 7, dark: ring }, moduleShape[shape]);
}

/** The middle of one corner mark, 3 modules wide. */
export function centreOutline(shape: FrameShape): Outline {
  if (shape === "square") return box(0, 0, 3, 3);
  if (shape === "dot") return circle(1.5, 1.5, 1.5);
  return trace({ size: 3, dark: middle }, moduleShape[shape]);
}

export const marks = (size: number): readonly (readonly [number, number])[] => [[0, 0], [size - 7, 0], [0, size - 7]];

export function buildScene(code: Code, design: QRDesign): Scene {
  const { size, dark } = code;
  const quiet = design.quietZone;
  const room = roomForLogo(code, design);
  const cut = room && design.hideBackgroundDots ? room.area : null;
  const isMark = (x: number, y: number) => (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);
  const pattern = trace(
    { size, dark: (x, y) => x >= 0 && y >= 0 && x < size && y < size && dark[y * size + x] === 1 && !isMark(x, y) && !(cut && inside(cut, x, y)) },
    design.dotsType,
  );
  const everywhere = (part: Outline) => marks(size).flatMap(([x, y]) => place(part, x + quiet, y + quiet));
  const cornerFill = (color: string) => (design.cornersMatchDots ? design.dotsFill : solid(color));
  return {
    size: size + quiet * 2,
    quiet,
    ground: design.transparentBackground ? null : design.background,
    layers: [
      { part: "pattern", outline: place(pattern, quiet, quiet), fill: design.dotsFill },
      { part: "frames", outline: everywhere(frameOutline(design.cornersSquareType)), fill: cornerFill(design.cornersSquareColor) },
      { part: "centres", outline: marks(size).flatMap(([x, y]) => place(centreOutline(design.cornersDotType), x + quiet + 2, y + quiet + 2)), fill: cornerFill(design.cornersDotColor) },
    ],
    logo: room && design.logo ? { src: design.logo, x: room.image.x + quiet, y: room.image.y + quiet, width: room.image.width, height: room.image.height } : null,
  };
}

/** The two ends of a linear gradient over a square: the line through its middle, up to the edges. */
export function gradientLine(rotation: number, size: number): { x1: number; y1: number; x2: number; y2: number } {
  const angle = (rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const reach = size / 2 / Math.max(Math.abs(cos), Math.abs(sin));
  const middleOf = size / 2;
  const tidy = (value: number) => Math.round(value * 1e4) / 1e4;
  return { x1: tidy(middleOf - cos * reach), y1: tidy(middleOf - sin * reach), x2: tidy(middleOf + cos * reach), y2: tidy(middleOf + sin * reach) };
}
