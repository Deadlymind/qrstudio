"use client";
import { Check, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { locale, t } from "@/i18n";
import { NumberField } from "@/parts/controls";
import { trialIds, trialOf, usualFor, type Remedy, type RemedyId, type TrialId } from "@/qr/bench";
import type { QRDesign } from "@/qr/design";
import type { Picture } from "@/qr/raster";
import { useLocale } from "@/use-locale";
import { ask } from "@/work/decoder";
import { keyOf, pack } from "./decoder";
import { useDesk } from "./desk";
import { distance, measure, useUnits, width as printed, type Units } from "./units";

/** Six hard photographs of the code, each one computed and handed to the decoder. */

type Entry = { passed: boolean; photo: Picture; limit?: number | null };
type Bench = { key: string; entries: Partial<Record<TrialId, Entry>>; done: boolean };

const titles: Record<TrialId, string> = { far: "Far away", blur: "Out of focus", tilt: "From the side", dark: "In the dark", round: "Round a cup", dirt: "Dirty" };
const about: Record<TrialId, string> = {
  far: "The camera of a phone sees less of a code the further away it is.",
  blur: "The camera has not focused yet, or its lens is greasy. Measured in squares of the code.",
  tilt: "Nobody stands exactly in front of a poster. 0° is straight on.",
  dark: "In little light a camera picture gets grainy. One lux is a candle a metre away, an office has 300.",
  round: "On a cup or a bottle the edges turn away. A code 5 cm wide goes 70° round a mug.",
  dirt: "Scratches, stains and stickers. The three corner marks stay clean here: no phone finds a code without them.",
};

const say = (id: TrialId, value: number, units: Units): string => {
  if (id === "far") return measure(Math.round(distance.out(value, units) * 10) / 10, distance.unit(units));
  if (id === "blur") return t("{count} squares", { count: value.toLocaleString(locale()) });
  if (id === "dark") return measure(value, "lx");
  if (id === "dirt") return `${Math.round(value * 100)}%`;
  return `${value}°`;
};
const limitWords = (id: TrialId, limit: number | null, units: Units): string => {
  if (limit === null) return t("Never reads");
  const value = say(id, limit, units);
  return id === "dark" ? t("Down to {value}", { value }) : t("Up to {value}", { value });
};

const remedyNames: Record<RemedyId, string> = {
  quiet: "Give it the full empty border",
  "free-level": "More repair at the same size",
  level: "Use a higher error correction",
  contrast: "Black on white",
  square: "Plain square shapes",
  "logo-smaller": "Make the logo smaller",
  "logo-off": "Remove the logo",
  coarser: "Use less repair, for bigger squares",
  all: "Plain, black on white, no logo",
};

function useBench(content: string, design: QRDesign, width: number): { bench: Bench | null; key: string } {
  const [bench, setBench] = useState<Bench | null>(null);
  const key = `${keyOf(content, design)}@${width}`;
  useEffect(() => {
    if (!content) return;
    let active = true;
    let drop = () => {};
    const timer = setTimeout(() => {
      void pack(content, design).then((work) => {
        if (!active) return;
        setBench({ key, entries: {}, done: false });
        drop = ask("bench", { kind: "bench", width: width / 1000, ...work }, (news) => {
          setBench((now) => {
            if (!now || now.key !== key) return now;
            if (news.kind === "verdict") return { ...now, entries: { ...now.entries, [news.id]: { passed: news.passed, photo: news.photo } } };
            const entry = news.kind === "limit" ? now.entries[news.id] : undefined;
            if (news.kind === "limit" && entry) return { ...now, entries: { ...now.entries, [news.id]: { ...entry, limit: news.limit } } };
            return news.kind === "done" ? { ...now, done: true } : now;
          });
        });
      });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
      drop();
    };
  }, [content, design, width, key]);
  return { bench, key };
}

function Photo({ photo, label }: { photo: Picture | undefined; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const pen = canvas.current?.getContext("2d");
    if (!canvas.current || !pen || !photo) return;
    canvas.current.width = photo.width;
    canvas.current.height = photo.height;
    pen.putImageData(new ImageData(new Uint8ClampedArray(photo.data), photo.width, photo.height), 0, 0);
  }, [photo]);
  return <canvas ref={canvas} className="photo" width={1} height={1} role="img" aria-label={label} data-empty={photo ? undefined : ""} />;
}

function Verdict({ passed }: { passed: boolean | undefined }) {
  if (passed === undefined) return <span className="verdict verdict-wait">Taking the picture…</span>;
  return passed ? (
    <span className="verdict">
      <Check size={18} strokeWidth={4} aria-hidden /> Reads
    </span>
  ) : (
    <span className="verdict verdict-fail">
      <X size={18} strokeWidth={4} aria-hidden /> Does not read
    </span>
  );
}

export function TestPanel() {
  useLocale();
  const { doc, shown, missing, setMode } = useDesk();
  const units = useUnits();
  const { bench } = useBench(shown.content, doc.design, doc.width);
  const [chosen, setChosen] = useState<TrialId>("far");
  const entries = bench?.entries ?? {};
  const tested = trialIds.filter((id) => entries[id]);
  const failed = tested.filter((id) => !entries[id]?.passed).length;
  const pane = useId();
  const pick = (id: TrialId, focus = false) => {
    setChosen(id);
    if (focus) document.getElementById(`${pane}-${id}`)?.focus();
  };
  if (!shown.scene) {
    return (
      <section className="panel test" aria-labelledby="test-title">
        <div className="panel-head">
          <h2 id="test-title">There is no code to photograph yet</h2>
          <p className="lead" data-user-content="">
            {missing}
          </p>
        </div>
        <button type="button" className="btn-line test-back" onClick={() => setMode("code")}>
          Go to the fields
        </button>
      </section>
    );
  }
  return (
    <section className="panel test" aria-labelledby="test-title">
      <div className="panel-head">
        <h2 id="test-title" data-user-content="">
          {tested.length < trialIds.length ? t("Photographing your code…") : failed ? t("{passed} of {all} photographs read", { passed: tested.length - failed, all: trialIds.length }) : t("All {all} photographs read", { all: trialIds.length })}
        </h2>
        <p className="lead" data-user-content="">
          {t("Printed {width} wide, photographed the hard way by a computed phone camera, and read by a real decoder. Nothing leaves this page.", { width: measure(printed.out(doc.width, units), printed.unit(units)) })}
        </p>
      </div>
      <div className="trials" role="tablist" aria-label="Photographs">
        {trialIds.map((id, at) => {
          const entry = entries[id];
          return (
            <button
              key={id}
              id={`${pane}-${id}`}
              type="button"
              role="tab"
              aria-selected={id === chosen}
              aria-controls={pane}
              tabIndex={id === chosen ? 0 : -1}
              className="trial"
              data-result={entry ? (entry.passed ? "pass" : "fail") : "wait"}
              onClick={() => pick(id)}
              onKeyDown={(event) => {
                const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                if (!step) return;
                event.preventDefault();
                const way = document.documentElement.dir === "rtl" ? -step : step;
                pick(trialIds[(at + way + trialIds.length) % trialIds.length], true);
              }}
            >
              <Photo photo={entry?.photo} label="" />
              <strong>{titles[id]}</strong>
              <Verdict passed={entry?.passed} />
              <span className="trial-limit" data-user-content="">
                {entry?.limit === undefined ? "\u00a0" : limitWords(id, entry.limit, units)}
              </span>
            </button>
          );
        })}
      </div>
      <Trial key={chosen} id={chosen} pane={pane} entry={entries[chosen]} />
    </section>
  );
}

/** One photograph, large, with a way to make it harder. */
function Trial({ id, pane, entry }: { id: TrialId; pane: string; entry: Entry | undefined }) {
  const { doc, shown, restyle } = useDesk();
  const units = useUnits();
  const { content } = shown;
  const { design, width } = doc;
  const trial = trialOf(id);
  const usual = usualFor(id, width / 1000);
  const [wanted, setWanted] = useState<number | null>(null);
  const value = wanted ?? usual;
  const key = `${keyOf(content, design)}@${width}:${value}`;
  const [shot, setShot] = useState<{ key: string; passed: boolean; photo: Picture } | null>(null);
  const [remedies, setRemedies] = useState<{ key: string; list: Remedy[] } | null>(null);
  const slider = useId();

  useEffect(() => {
    if (wanted === null || !content) return;
    let active = true;
    let drop = () => {};
    void pack(content, design).then((work) => {
      if (!active) return;
      drop = ask("shot", { kind: "shot", id, value: wanted, width: width / 1000, ...work }, (news) => {
        if (news.kind === "shot") setShot({ key, passed: news.passed, photo: news.photo });
      });
    });
    return () => {
      active = false;
      drop();
    };
  }, [id, wanted, content, design, width, key]);

  // The last photograph stays until the next one is there.
  const now = wanted === null ? entry : shot?.key === key ? shot : undefined;
  const seen = now ?? shot ?? entry;
  const failed = now?.passed === false;

  useEffect(() => {
    if (!failed || !content) return;
    let active = true;
    let drop = () => {};
    const timer = setTimeout(() => {
      void pack(content, design).then((work) => {
        if (!active) return;
        drop = ask("remedies", { kind: "remedies", id, value, width: width / 1000, ...work }, (news) => {
          if (news.kind === "remedies") setRemedies({ key, list: news.remedies });
        });
      });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
      drop();
    };
  }, [failed, id, value, content, design, width, key]);

  const at = trial.steps.reduce((best, step, index) => (Math.abs(step - value) < Math.abs(trial.steps[best] - value) ? index : best), 0);
  const ways = remedies?.key === key ? remedies.list : null;
  const [min, max] = [Math.min(...trial.steps), Math.max(...trial.steps)];
  const asPercent = id === "dirt";
  const shownValue = asPercent ? Math.round(value * 100) : id === "far" ? Math.round(distance.out(value, units) * 10) / 10 : value;
  const back = (typed: number) => (asPercent ? typed / 100 : id === "far" ? distance.in(typed, units) : typed);
  const toShown = (each: number) => (asPercent ? each * 100 : id === "far" ? distance.out(each, units) : each);
  const unit = asPercent ? "%" : id === "far" ? distance.unit(units) : id === "dark" ? "lx" : id === "blur" ? "" : "°";
  return (
    <div className="trial-large" role="tabpanel" id={pane} aria-labelledby={`${pane}-${id}`}>
      <figure>
        <Photo photo={seen?.photo} label={t("Photograph: {name}, {value}", { name: t(titles[id]), value: say(id, value, units) })} />
      </figure>
      <div className="trial-text">
        <h3>{titles[id]}</h3>
        <p>{about[id]}</p>
        <div className="slide">
          <label htmlFor={slider}>Make it harder</label>
          <span className="slide-value">
            <NumberField label="Make it harder" value={shownValue} min={toShown(min)} max={toShown(max)} step={id === "blur" || id === "far" ? 0.1 : 1} onChange={(typed) => setWanted(back(typed))} />
            <span translate="no">{unit}</span>
          </span>
          <input id={slider} type="range" min={0} max={trial.steps.length - 1} value={at} aria-valuetext={say(id, value, units)} onChange={(event) => setWanted(trial.steps[Number(event.currentTarget.value)])} />
        </div>
        <p className="trial-verdict" role="status" aria-live="polite">
          <Verdict passed={now?.passed} />
          {entry?.limit !== undefined ? <span data-user-content="">{limitWords(id, entry.limit, units)}</span> : null}
        </p>
        {failed ? (
          <div className="remedies">
            <h4>What to change</h4>
            {ways === null ? (
              <p className="note">Trying out changes…</p>
            ) : ways.length ? (
              <ul>
                {ways.map(({ id: way, patch, limit }) => (
                  <li key={`${way}${patch.errorCorrection ?? ""}`}>
                    <button type="button" className="btn-line" onClick={() => restyle(patch)}>
                      {remedyNames[way]}
                    </button>
                    <span data-user-content="">{limitWords(id, limit, units)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No design passes this one. Shorten the content, print it larger, or ask less of it.</p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
