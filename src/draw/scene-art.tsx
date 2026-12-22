import type { Fill } from "@/qr/design";
import { gradientLine, type Scene } from "@/qr/scene";
import { pathData } from "@/qr/svg";

/** A code as elements of an svg that is `scene.size` units wide. `id` keeps its gradients apart from others on the page. */
export function SceneArt({ scene, id }: { scene: Scene; id: string }) {
  const { size, ground, layers, logo } = scene;
  const fills = [...(ground ? [ground] : []), ...layers.map((layer) => layer.fill)];
  const blends = [...new Map(fills.filter((fill) => fill.mode !== "solid").map((fill) => [JSON.stringify(fill), fill])).values()];
  const paint = (fill: Fill) => (fill.mode === "solid" ? fill.color : `url(#${id}-${blends.findIndex((blend) => JSON.stringify(blend) === JSON.stringify(fill))})`);
  return (
    <>
      {blends.length ? (
        <defs>
          {blends.map((fill, at) => (
            <Blend key={at} fill={fill} size={size} id={`${id}-${at}`} />
          ))}
        </defs>
      ) : null}
      {ground ? <rect width={size} height={size} fill={paint(ground)} /> : null}
      {layers.map(({ part, outline, fill }) => (
        <path key={part} d={pathData(outline)} fill={paint(fill)} />
      ))}
      {logo ? <image href={logo.src} x={logo.x} y={logo.y} width={logo.width} height={logo.height} preserveAspectRatio="none" /> : null}
    </>
  );
}

function Blend({ fill, size, id }: { fill: Fill; size: number; id: string }) {
  const stops = (
    <>
      <stop stopColor={fill.color} />
      <stop offset="1" stopColor={fill.color2} />
    </>
  );
  if (fill.mode === "radial") {
    return (
      <radialGradient id={id} gradientUnits="userSpaceOnUse" cx={size / 2} cy={size / 2} r={size / 2}>
        {stops}
      </radialGradient>
    );
  }
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" {...gradientLine(fill.rotation, size)}>
      {stops}
    </linearGradient>
  );
}
