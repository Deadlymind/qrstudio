import type { Code } from "@/qr/encode";
import type { FrameShape, QRDesign } from "@/qr/design";
import { SceneArt } from "@/draw/scene-art";
import { circle, place, trace, type ModuleShape } from "@/qr/outline";
import { centreOutline, frameOutline, type Scene } from "@/qr/scene";
import { solid } from "@/qr/design";
import { pathData } from "@/qr/svg";

/** The little pictures on the choices. They are cut out of the visitor's own code, so the choice shows what it does. */

const cut = (code: Code, left: number, top: number, wide: number, shape: ModuleShape) =>
  trace({ size: wide, dark: (x, y) => x >= 0 && y >= 0 && x < wide && y < wide && code.dark[(top + y) * code.size + left + x] === 1 }, shape);

/** Seven squares each way from the lower right, where the content is. */
export function PatternTile({ code, shape }: { code: Code; shape: ModuleShape }) {
  const from = Math.max(9, code.size - 17);
  return (
    <svg viewBox="0 0 7 7" aria-hidden="true">
      <path fill="currentColor" d={pathData(cut(code, from, from, 7, shape))} />
    </svg>
  );
}

export function FrameTile({ shape }: { shape: FrameShape }) {
  return (
    <svg viewBox="0 0 7 7" aria-hidden="true">
      <path fill="currentColor" d={pathData(frameOutline(shape))} />
      <path fill="currentColor" opacity="0.35" d={pathData(circle(3.5, 3.5, 0.6))} />
    </svg>
  );
}

export function CentreTile({ shape }: { shape: FrameShape }) {
  return (
    <svg viewBox="-1 -1 5 5" aria-hidden="true">
      <path fill="currentColor" d={pathData(centreOutline(shape))} />
    </svg>
  );
}

/** The top left corner of the code in a template's clothes. */
export function LookTile({ code, design, id }: { code: Code; design: QRDesign; id: string }) {
  const wide = 11;
  const edge = 1;
  const mark = (x: number, y: number) => x < 8 && y < 8;
  const pattern = trace({ size: wide, dark: (x, y) => x >= 0 && y >= 0 && x < wide && y < wide && !mark(x, y) && code.dark[y * code.size + x] === 1 }, design.dotsType);
  const corner = (colour: string) => (design.cornersMatchDots ? design.dotsFill : solid(colour));
  const scene: Scene = {
    size: wide + edge,
    quiet: edge,
    ground: design.background,
    layers: [
      { part: "pattern", outline: place(pattern, edge, edge), fill: design.dotsFill },
      { part: "frames", outline: place(frameOutline(design.cornersSquareType), edge, edge), fill: corner(design.cornersSquareColor) },
      { part: "centres", outline: place(centreOutline(design.cornersDotType), edge + 2, edge + 2), fill: corner(design.cornersDotColor) },
    ],
    logo: null,
  };
  return (
    <svg viewBox={`0 0 ${scene.size} ${scene.size}`} aria-hidden="true">
      <SceneArt scene={scene} id={id} />
    </svg>
  );
}
