"use client";
import { ArrowLeftRight, ImagePlus, Trash2 } from "lucide-react";
import { useDeferredValue, useId, useMemo, useState } from "react";
import { plural, t } from "@/i18n";
import { Choices, ColourField, Slide, Tick, type Option } from "@/parts/controls";
import {
  applyTemplate,
  CORNER_DOT_TYPES,
  CORNER_SQUARE_TYPES,
  DEFAULT_DESIGN,
  DOT_TYPES,
  ECC_LEVELS,
  isTemplate,
  PALETTES,
  solid,
  TEMPLATES,
  type Fill,
  type FillMode,
} from "@/qr/design";
import type { Code } from "@/qr/encode";
import { roomForLogo } from "@/qr/scene";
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
  // The tiles follow a moment later, so that typing never waits for them.
  const code = useDeferredValue(shown.code);
  return (
    <section className="panel design" aria-labelledby="design-title">
      <h2 id="design-title">Make it yours</h2>
      {code ? <Looks code={code} /> : null}
      {code ? <Shapes code={code} /> : null}
      <Colours />
      <Logo />
    </section>
  );
}

/** What few people have to touch: how much damage the code survives, its border and its figures. */
export function DetailsPanel() {
  return (
    <section className="panel details" aria-labelledby="details-title">
      <h2 id="details-title">Details</h2>
      <Details />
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
  const patterns = useMemo(() => DOT_TYPES.map(({ value, label }) => ({ value, label, art: <PatternTile code={code} shape={value} /> })), [code]);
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
        <Tick label="Corners in the colour of the pattern" checked={cornersMatchDots} onChange={(next) => restyle({ cornersMatchDots: next })} />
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

function Logo() {
  const { doc, restyle, shown, pickLogo, takeLogo } = useDesk();
  const [over, setOver] = useState(false);
  const { design } = doc;
  const { logo, logoSize, logoMargin, hideBackgroundDots } = design;
  const room = logo && shown.code ? roomForLogo(shown.code, design) : null;
  return (
    <div className="group">
      <h3>Logo</h3>
      <div
        className="logo-place"
        data-over={over || undefined}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          // A picture dropped here is a logo for certain, even if there is a code in it.
          event.preventDefault();
          setOver(false);
          const [file] = event.dataTransfer.files;
          if (file) takeLogo(file);
        }}
      >
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="Uploaded logo" />
        ) : null}
        <div>
          <button type="button" className="btn-line" onClick={pickLogo}>
            <ImagePlus size={20} strokeWidth={2.25} aria-hidden />
            {logo ? "Replace" : "Upload logo"}
          </button>
          {logo ? (
            <button type="button" className="btn-text" onClick={() => restyle({ logo: null })}>
              <Trash2 size={18} aria-hidden />
              Remove
            </button>
          ) : (
            <p className="note">Drop a picture here, or paste it. PNG and SVG may have see-through parts.</p>
          )}
        </div>
      </div>
      {logo ? (
        <>
          <Slide
            label="Logo size"
            unit="%"
            min={10}
            max={50}
            value={Math.round(logoSize * 100)}
            onChange={(value) => restyle({ logoSize: value / 100 }, "logo size")}
            note={room ? <span data-user-content="">{t("Hides {hidden} of the {spare} bytes the code can repair.", { hidden: room.worst, spare: room.repairs })}</span> : undefined}
          />
          <Slide label="Clear space around logo" min={0} max={4} value={logoMargin} onChange={(value) => restyle({ logoMargin: value }, "logo space")} />
          <Tick label="Hide dots behind logo" checked={hideBackgroundDots} onChange={(next) => restyle({ hideBackgroundDots: next })} />
        </>
      ) : null}
    </div>
  );
}

function Details() {
  useLocale();
  const { doc, restyle, shown } = useDesk();
  const note = useId();
  const { design } = doc;
  const { code } = shown;
  const levels = ECC_LEVELS.map(({ value, label }) => ({ value, label }));
  const { recovery } = ECC_LEVELS.find(({ value }) => value === design.errorCorrection) ?? ECC_LEVELS[1];
  const bytes = new TextEncoder().encode(shown.content).length;
  return (
    <>
      <div aria-describedby={note}>
        <Choices legend="Error correction" value={design.errorCorrection} options={levels} onChange={(errorCorrection) => restyle({ errorCorrection }, "level")} />
        <p className="note" id={note} data-user-content="">
          {t("Still reads with up to {percent}% of it damaged. More repair makes a finer pattern.", { percent: Math.round(recovery * 100) })}
        </p>
      </div>
      <Slide label="Quiet zone" min={0} max={10} value={design.quietZone} onChange={(quietZone) => restyle({ quietZone }, "quiet zone")} note="The empty border by which scanners find the code. The standard asks for 4 squares." />
      {code ? (
        <dl className="facts">
          <div>
            <dt>Version</dt>
            <dd data-user-content="">{code.version}</dd>
          </div>
          <div>
            <dt>Squares</dt>
            <dd data-user-content="">
              {code.size} × {code.size}
            </dd>
          </div>
          <div>
            <dt>Content</dt>
            <dd data-user-content="">{plural(bytes, "{count} byte", "{count} bytes")}</dd>
          </div>
        </dl>
      ) : null}
    </>
  );
}
