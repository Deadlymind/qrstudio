import { encode, type Code } from "./encode";
import type { QRDesign } from "./design";
import { rasterize, type Picture } from "./raster";
import { buildScene, type Scene } from "./scene";
import { shade } from "./colour";
import type { Subject } from "./reach";

/** Everything the camera needs to know about a code: made the same way in a worker, on the server and in tests. */
export function subjectOf(content: string, design: QRDesign, logo: Picture | null = null): (Subject & { code: Code; scene: Scene }) | null {
  const code = encode(content, design.errorCorrection);
  if (!code) return null;
  const scene = buildScene(code, design);
  const scale = scene.size < 60 ? 8 : scene.size < 120 ? 6 : 5;
  const light = !design.transparentBackground && shade(design.dotsFill.color) > shade(design.background.color);
  return {
    code,
    scene,
    picture: rasterize(scene, scale, logo),
    modules: scene.size,
    bytes: new TextEncoder().encode(content),
    light,
    corner: (scene.quiet + 8) / scene.size,
  };
}
