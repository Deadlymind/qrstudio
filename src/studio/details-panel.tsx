"use client";
import { useId } from "react";
import { plural, t } from "@/i18n";
import { Choices, Slide, type Option } from "@/parts/controls";
import { ECC_LEVELS } from "@/qr/design";
import { roomForLogo } from "@/qr/scene";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import { setUnits, useUnits, type Units } from "./units";

const unitNames: readonly Option<Units>[] = [
  { value: "metric", label: "Centimetres" },
  { value: "imperial", label: "Inches" },
];

/** What few people have to touch: how much damage the code survives, its border and its figures. */
export function DetailsPanel() {
  useLocale();
  const { doc, restyle, shown } = useDesk();
  const units = useUnits();
  const note = useId();
  const { design } = doc;
  const { code } = shown;
  const levels = ECC_LEVELS.map(({ value, label }) => ({ value, label }));
  const { recovery } = ECC_LEVELS.find(({ value }) => value === design.errorCorrection) ?? ECC_LEVELS[1];
  const room = code && roomForLogo(code, design);
  // What a logo hides has to be repaired as well.
  const spare = room ? Math.floor((1 - room.worst / room.repairs) * recovery * 100) : Math.round(recovery * 100);
  const bytes = new TextEncoder().encode(shown.content).length;
  return (
    <section className="panel details" aria-labelledby="details-title">
      <h2 id="details-title">Details</h2>
      <div>
        <Choices legend="Error correction" describedBy={note} value={design.errorCorrection} options={levels} onChange={(errorCorrection) => restyle({ errorCorrection }, "level")} />
        <p className="note" id={note} data-user-content="">
          {room
            ? t("Besides what the logo hides, up to {percent}% of it can be damaged and it still reads. More repair makes a finer pattern.", { percent: spare })
            : t("Still reads with up to {percent}% of it damaged. More repair makes a finer pattern.", { percent: spare })}
        </p>
      </div>
      <Slide label="Quiet zone" min={0} max={10} value={design.quietZone} onChange={(quietZone) => restyle({ quietZone }, "quiet zone")} note="The empty border by which scanners find the code. The standard asks for 4 squares." />
      <Choices legend="Measure in" value={units} options={unitNames} onChange={setUnits} />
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
    </section>
  );
}
