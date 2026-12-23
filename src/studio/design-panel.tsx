"use client";
import { ArrowLeftRight } from "lucide-react";
import { useDeferredValue, useMemo } from "react";
import { Choices, ColourField, Slide, Tick, type Option } from "@/parts/controls";
import {
  applyTemplate,
  CORNER_DOT_TYPES,
  CORNER_SQUARE_TYPES,
  DEFAULT_DESIGN,
  DOT_TYPES,
  isTemplate,
  PALETTES,
  solid,
  TEMPLATES,
  type Fill,
  type FillMode,
} from "@/qr/design";
import { encode, type Code } from "@/qr/encode";
import { showpiece } from "@/qr/showpiece";
import { SITE_CODE } from "@/site/site";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import { CentreTile, FrameTile, LookTile, PatternTile } from "./tiles";

const fillModes: readonly Option<FillMode>[] = [
  { value: "solid", label: "Solid" },
  { value: "linear", label: "Linear" },
  { value: "radial", label: "Radial" },
];
const frames = CORNER_SQUARE_TYPES.map(({ value, label }) => ({ value, label, art: <FrameTile shape={value} /> }));
const centres = CORNER_DOT_TYPES.map(({ value, label }) => ({ value, label, art: <CentreTile shape={value} /> }));
const palettes = PALETTES.map(({ name, color, ground }) => ({
  value: name,
  label: name,
  art: (
    <svg viewBox="0 0 4 4" aria-hidden="true">
      <path fill={ground} d="M0 0h4v4H0z" />
      <path fill={color} d="M1 1h2v2H1z" />
    </svg>
  ),
}));

/** Everything about how the code looks, on one page beside the code itself. */
export function DesignPanel() {
  useLocale();
  const { shown } = useDesk();
  // The tiles show the visitor's own code, and that of this page while there is none, say because a text is too long.
  const base = useMemo(() => shown.code ?? encode(SITE_CODE, "M"), [shown.code]);
  // They follow a moment later, so that typing never waits for them.
  const code = useDeferredValue(base);
  return (
    <section className="panel design" aria-labelledby="design-title">
      <h2 id="design-title">Make it yours</h2>
      {code ? <Looks code={code} /> : null}
      {code ? <Shapes code={code} /> : null}
      <Colours />
    </section>
  );
}

function Looks({ code }: { code: Code }) {
  const { doc, edit } = useDesk();
  const { design } = doc;
  const options = useMemo(
    () => TEMPLATES.map((template) => ({ value: template.id, label: template.name, art: <LookTile code={code} design={{ ...DEFAULT_DESIGN, ...template.design }} id={`look-${template.id}`} /> })),
    [code],
  );
  const chosen = TEMPLATES.find((template) => isTemplate(design, template))?.id ?? null;
  return (
    <div className="group">
      <h3>Templates</h3>
      <Choices
        legend="Templates"
        quiet
        look="tiles"
        value={chosen}
        options={options}
        onChange={(id) => {
          const template = TEMPLATES.find((each) => each.id === id);
          if (template) edit((now) => ({ ...now, design: applyTemplate(now.design, template) }), "template");
        }}
      />
      <p className="note">Templates change colours and shapes only. Your content, logo and size stay as they are.</p>
    </div>
  );
}

function Shapes({ code }: { code: Code }) {
  const { doc, restyle } = useDesk();
  const { design } = doc;
  const patterns = useMemo(() => {
    const from = showpiece(code);
    return DOT_TYPES.map(({ value, label }) => ({ value, label, art: <PatternTile code={code} from={from} shape={value} /> }));
  }, [code]);
  return (
    <div className="group">
      <h3>Shapes</h3>
      <Choices legend="Pattern" look="tiles" value={design.dotsType} options={patterns} onChange={(dotsType) => restyle({ dotsType }, "shape")} />
      <Choices legend="Corner frames" look="tiles" value={design.cornersSquareType} options={frames} onChange={(cornersSquareType) => restyle({ cornersSquareType }, "frame")} />
      <Choices legend="Corner centres" look="tiles" value={design.cornersDotType} options={centres} onChange={(cornersDotType) => restyle({ cornersDotType }, "centre")} />
    </div>
  );
}

/** A fill in one row: how it is made, and its colour. A blend has two of them, below. */
function FillFields({ legend, colour, fill, onChange }: { legend: string; /** The name of the one colour, for those who don't see what it stands beside. */ colour: string; fill: Fill; onChange: (fill: Fill) => void }) {
  const first = (color: string) => onChange({ ...fill, color });
  const [start, end] = fill.mode === "radial" ? ["Middle", "Edge"] : ["Start", "End"];
  return (
    <div className="fill">
      <Choices legend={legend} value={fill.mode} options={fillModes} onChange={(mode) => onChange({ ...fill, mode })} />
      {fill.mode === "solid" ? (
        <ColourField label={colour} quiet value={fill.color} onChange={first} />
      ) : (
        <div className="colours">
          <ColourField label={start} value={fill.color} onChange={first} />
          <ColourField label={end} value={fill.color2} onChange={(color2) => onChange({ ...fill, color2 })} />
        </div>
      )}
      {fill.mode === "linear" ? <Slide label="Angle" unit="°" min={0} max={360} step={5} value={(fill.rotation + 360) % 360} onChange={(rotation) => onChange({ ...fill, rotation })} /> : null}
    </div>
  );
}

function Colours() {
  const { doc, restyle } = useDesk();
  const { design } = doc;
  const { dotsFill, background, cornersMatchDots, transparentBackground } = design;
  const palette = !transparentBackground && cornersMatchDots && dotsFill.mode === "solid" && background.mode === "solid" ? PALETTES.find(({ color, ground }) => color === dotsFill.color && ground === background.color)?.name : undefined;
  return (
    <div className="group">
      <h3>Colours</h3>
      <Choices
        legend="Quick palettes"
        quiet
        look="swatches"
        value={palette ?? null}
        options={palettes}
        onChange={(name) => {
          const chosen = PALETTES.find((each) => each.name === name);
          if (chosen) restyle({ dotsFill: solid(chosen.color), background: solid(chosen.ground), cornersMatchDots: true, transparentBackground: false }, "palette");
        }}
      />
      <FillFields legend="Pattern" colour="Pattern colour" fill={dotsFill} onChange={(next) => restyle({ dotsFill: next }, "pattern colour")} />
      {transparentBackground ? null : <FillFields legend="Background" colour="Background colour" fill={background} onChange={(next) => restyle({ background: next }, "ground colour")} />}
      <div>
        <Tick label="Transparent background" checked={transparentBackground} onChange={(next) => restyle({ transparentBackground: next })} />
        <Tick
          label="Corners in the colour of the pattern"
          checked={cornersMatchDots}
          // Nothing jumps: corners of their own begin in the colour they had.
          onChange={(next) => restyle(next ? { cornersMatchDots: true } : { cornersMatchDots: false, cornersSquareColor: dotsFill.color, cornersDotColor: dotsFill.color })}
        />
      </div>
      {cornersMatchDots ? null : (
        <div className="colours">
          <ColourField label="Corner frames" value={design.cornersSquareColor} onChange={(cornersSquareColor) => restyle({ cornersSquareColor }, "frame colour")} />
          <ColourField label="Corner centres" value={design.cornersDotColor} onChange={(cornersDotColor) => restyle({ cornersDotColor }, "centre colour")} />
        </div>
      )}
      <button type="button" className="btn-text" disabled={transparentBackground} onClick={() => restyle({ dotsFill: { ...background, rotation: dotsFill.rotation }, background: { ...dotsFill, rotation: background.rotation } })}>
        <ArrowLeftRight size={18} aria-hidden />
        Swap pattern and background
      </button>
    </div>
  );
}
