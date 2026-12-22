"use client";
import { X } from "lucide-react";
import { useMemo } from "react";
import { locale, plural, t } from "@/i18n";
import { adviseOn, type Advice } from "@/qr/advice";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import { measure, useUnits, width as widths, type Units } from "./units";

const sheet = "advice";

/** What to look at before printing, the worst first. */
export function useAdvice(): Advice[] {
  const { doc, shown, reach, busy } = useDesk();
  const { design, width } = doc;
  const { code, content } = shown;
  const unreadable = reach.pixels === null && !busy;
  return useMemo(() => {
    const order = { stop: 0, care: 1, note: 2 };
    const list = adviseOn(design, content, code, width).sort((a, b) => order[a.weight] - order[b.weight]);
    if (unreadable && code && !list.some(({ weight }) => weight === "stop")) {
      list.unshift({ id: "unreadable", weight: "stop", title: "The decoder can't read this design", detail: "Open the Test tab: it tries out what helps and shows it to you." });
    }
    return list;
  }, [design, width, content, code, unreadable]);
}

const words = (text: string, values: Advice["values"], units: Units) => {
  const say = (value: NonNullable<Advice["values"]>[string]) => {
    if (typeof value === "number") return value.toLocaleString(locale(), { maximumFractionDigits: 1 });
    return measure("mm" in value ? widths.out(value.mm, units) : widths.up(value.atLeast, units), widths.unit(units));
  };
  return t(text, values && Object.fromEntries(Object.entries(values).map(([key, value]) => [key, say(value)])));
};

/** One line under the code: the most important warning with its way out, and the others behind a button. */
export function Warnings() {
  useLocale();
  const { restyle } = useDesk();
  const list = useAdvice();
  const [first] = list;
  if (!first) return null;
  return (
    <div className="warning" data-weight={first.weight} role="status">
      {first.weight === "note" ? null : <span className="hazard" aria-hidden="true" />}
      <button type="button" className="warning-title" popoverTarget={sheet}>
        {first.title}
      </button>
      {first.fix ? (
        <button type="button" className="btn-line" onClick={() => first.fix && restyle(first.fix.patch)}>
          {first.fix.label}
        </button>
      ) : null}
      {list.length > 1 ? (
        <button type="button" className="btn-text" popoverTarget={sheet} data-user-content="">
          {plural(list.length - 1, "{count} more", "{count} more")}
        </button>
      ) : null}
    </div>
  );
}

/** All of them, with reasons. There is one of these on the page. */
export function WarningSheet() {
  useLocale();
  const { restyle } = useDesk();
  const list = useAdvice();
  const units = useUnits();
  return (
    <div id={sheet} popover="auto" className="advice" aria-labelledby={`${sheet}-title`}>
      <header>
        <h2 id={`${sheet}-title`}>Before you print</h2>
        <button type="button" className="icon-button" popoverTarget={sheet} popoverTargetAction="hide" aria-label="Close">
          <X size={22} strokeWidth={2.5} aria-hidden />
        </button>
      </header>
      {list.length ? (
        <ul>
          {list.map(({ id, title, detail, values, fix, weight }) => (
            <li key={id} data-weight={weight}>
              <h3>{title}</h3>
              <p data-user-content="">{words(detail, values, units)}</p>
              {fix ? (
                <button type="button" className="btn-line" onClick={() => restyle(fix.patch)}>
                  {fix.label}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nothing stands in the way of this code.</p>
      )}
    </div>
  );
}
