"use client";
import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { drawScene, logoImage } from "@/draw/canvas";
import { SceneArt } from "@/draw/scene-art";
import type { Code } from "@/qr/encode";
import type { Scene } from "@/qr/scene";

const cells = 220; // milliseconds from the first cell to the last
const onServer = typeof window === "undefined";
// Layout effects do nothing on the server and React says so; the picture itself is there either way.
const useBeforePaint = onServer ? useEffect : useLayoutEffect;

type Drawn = { code: Code; scene: Scene };

/**
 * The code as a drawing. When it changes, the new one is there at once and the old
 * one leaves it square by square, like the flaps of a departure board.
 */
export function CodePicture({ code, scene, label, still = false }: { code: Code; scene: Scene; label: string; /** Changes without the flaps. */ still?: boolean }) {
  const id = useId().replace(/[^\w-]/g, "");
  const canvas = useRef<HTMLCanvasElement>(null);
  const before = useRef<Drawn | null>(null);

  useBeforePaint(() => {
    const old = before.current;
    before.current = { code, scene };
    const sheet = canvas.current;
    const pen = sheet?.getContext("2d");
    if (!sheet || !pen || !old || old.scene === scene) return;
    const same = old.code === code;
    if (still || same || old.scene.size > 90 || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      sheet.width = 0;
      return;
    }
    const side = Math.min(1400, Math.round(sheet.clientWidth * Math.min(2, devicePixelRatio)));
    if (!side) return;
    sheet.width = sheet.height = side;
    let alive = true;
    const start = (logo: HTMLImageElement | null) => {
      if (!alive) return;
      drawScene(pen, old.scene, side, logo, old.scene.ground ? null : "#ffd22e");
      const count = old.scene.size;
      const step = side / count;
      const newDark = (x: number, y: number) => {
        // The new code may have another size; compare what stands at the same place.
        const at = (value: number) => Math.floor(((value + 0.5) / count) * scene.size) - scene.quiet;
        const [column, row] = [at(x), at(y)];
        return column >= 0 && row >= 0 && column < code.size && row < code.size && code.dark[row * code.size + column] === 1;
      };
      const oldDark = (x: number, y: number) => {
        const [column, row] = [x - old.scene.quiet, y - old.scene.quiet];
        return column >= 0 && row >= 0 && column < old.code.size && row < old.code.size && old.code.dark[row * old.code.size + column] === 1;
      };
      const turning: { x: number; y: number; from: number }[] = [];
      for (let y = 0; y < count; y += 1) {
        for (let x = 0; x < count; x += 1) {
          if (scene.size === count && newDark(x, y) === oldDark(x, y)) pen.clearRect(x * step - 0.5, y * step - 0.5, step + 1, step + 1);
          else turning.push({ x, y, from: ((x + y) / (2 * count)) * cells * 0.6 });
        }
      }
      const began = performance.now();
      const turn = (now: number) => {
        if (!alive) return;
        const time = now - began;
        for (const { x, y, from } of turning) {
          const share = Math.min(1, Math.max(0, (time - from) / (cells * 0.4)));
          if (!share) continue;
          const width = step * share + 1;
          pen.clearRect((x + 0.5) * step - width / 2, y * step - 0.5, width, step + 1);
        }
        if (time < cells) frame = requestAnimationFrame(turn);
        else sheet.width = 0;
      };
      frame = requestAnimationFrame(turn);
    };
    let frame = 0;
    if (old.scene.logo) void logoImage(old.scene.logo.src).then(start, () => start(null));
    else start(null);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      sheet.width = 0;
    };
  }, [code, scene, still]);

  return (
    <div className="picture" role="img" aria-label={label}>
      <svg viewBox={`0 0 ${scene.size} ${scene.size}`} shapeRendering={scene.size > 60 ? undefined : "geometricPrecision"} aria-hidden="true">
        <SceneArt scene={scene} id={id} />
      </svg>
      <canvas ref={canvas} width={0} height={0} aria-hidden="true" />
    </div>
  );
}
