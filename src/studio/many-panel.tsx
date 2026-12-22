"use client";
import { Check, Table as TableIcon, X } from "lucide-react";
import { useId, useState } from "react";
import { locale, plural, t } from "@/i18n";
import { columnsOf, mostRows, unsure } from "@/many/rows";
import { Tick } from "@/parts/controls";
import { CONTENT_TYPE_MAP, CONTENT_TYPES, problemOf, type ContentType, type ContentValues } from "@/qr/content";
import { momentHere, readClock } from "@/qr/moment";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import { ManyExport, ManyPicture, manyState } from "./many-export";
import type { Many } from "./use-many";
import type { ManyFiles } from "./use-many-files";
import { ZoneNote } from "./zone-note";

const shownRows = 150;
const kinds = CONTENT_TYPES.map(({ id, label }) => ({ id, label }));

const formats = new Map<string, Intl.DateTimeFormat>();
/** Days, or days with their times, in the language of the page. */
function dateFormat(days: boolean): Intl.DateTimeFormat {
  const key = `${locale()} ${days}`;
  const format = formats.get(key) ?? new Intl.DateTimeFormat(locale(), days ? { dateStyle: "medium" } : { dateStyle: "medium", timeStyle: "short" });
  formats.set(key, format);
  return format;
}

/** What a row says beyond its first field, where a wrong reading would hide: when an event is, and how a network is secured. */
function detail(type: ContentType, values: ContentValues): string {
  if (type === "wifi") {
    const kind = CONTENT_TYPE_MAP.wifi.fields.find(({ key }) => key === "security")?.options?.find(({ value }) => value === values.security);
    return kind ? t(kind.label) : "";
  }
  if (type !== "event") return "";
  const [from, to] = [readClock(values.start), readClock(values.end)];
  if (!from || !to) return values.start;
  const format = dateFormat(values.allDay === "true");
  return momentHere(to) < momentHere(from) ? format.format(momentHere(from)) : format.formatRange(momentHere(from), momentHere(to));
}

export function ManyPanel({ many, files }: { many: Many; files: ManyFiles }) {
  useLocale();
  const { pickTable } = useDesk();
  const id = useId();
  const { type, head, mapping, rows, total, ready, chosen } = many;
  const { fields } = CONTENT_TYPE_MAP[type];
  const usable = new Set(ready);
  const [picky, setPicky] = useState(false);
  const every = rows.map((row, at) => ({ row, at }));
  const troubled = every.filter(({ row, at }) => !usable.has(at) || many.reads(row) === false);
  const listed = picky && troubled.length ? troubled : every;
  return (
    <section className="panel many" aria-labelledby="many-title">
      <div className="panel-head">
        <h2 id="many-title">One code for every row</h2>
        <p className="lead">Paste a list or a table. Every code gets the design you have made, and is read back before you get it.</p>
      </div>
      <div className="many-in">
        <div className="field">
          <label htmlFor={`${id}-text`}>Your table</label>
          <textarea
            id={`${id}-text`}
            rows={9}
            spellCheck={false}
            dir="ltr"
            translate="no"
            wrap="off"
            aria-describedby={`${id}-help`}
            value={many.text}
            onChange={(event) => many.setText(event.currentTarget.value)}
            onPaste={(event) => {
              // One's own rows take the place of the example, wherever the cursor is.
              const pasted = event.clipboardData.getData("text/plain");
              if (!many.example || !pasted) return;
              event.preventDefault();
              many.setText(pasted);
            }}
          />
          <p className="note" id={`${id}-help`}>
            {many.example ? "Nine trees of a park, as an example. Paste your own rows over them." : "Copy the rows in your spreadsheet, with their headings, and paste them here."}
          </p>
        </div>
        <div className="many-do">
          <button type="button" className="btn-line" onClick={pickTable}>
            <TableIcon size={20} strokeWidth={2.25} aria-hidden />
            Open a CSV file
          </button>
          {many.text ? (
            <button type="button" className="btn-text" onClick={many.empty}>
              Empty it
            </button>
          ) : (
            <button type="button" className="btn-text" onClick={many.showExample}>
              Try it with the trees of a park
            </button>
          )}
        </div>
      </div>
      {rows.length ? (
        <>
          <div className="many-map">
            {total > 1 || many.named ? <Tick label="The first row is a heading" checked={many.named} onChange={many.setNamed} /> : null}
            <div className="field">
              <label htmlFor={`${id}-kind`}>What each code opens</label>
              <select id={`${id}-kind`} value={type} onChange={(event) => many.setType(event.currentTarget.value as ContentType)}>
                {kinds.map((kind) => (
                  <option key={kind.id} value={kind.id}>
                    {kind.label}
                  </option>
                ))}
              </select>
            </div>
            {columnsOf(type).map(({ key, label }) => (
              <Column key={key} id={`${id}-${key}`} label={label} head={head} value={mapping[key] ?? -1} none={key === "password" ? "None, the network is open" : "Leave it out"} onChange={(column) => many.setColumn(key, column)} />
            ))}
            <Column id={`${id}-names`} label="File names" head={head} value={many.names} none="Name them after the content" onChange={many.setNames} />
          </div>
          {type === "event" ? <ZoneNote /> : null}
          <div className="many-state" role="status" data-user-content="">
            <p>{manyState(many)}</p>
            {rows.length > ready.length ? <p>{plural(rows.length - ready.length, "{count} row needs a look.", "{count} rows need a look.")}</p> : null}
            {total > mostRows ? <p>{t("Only the first {most} rows are used.", { most: mostRows.toLocaleString(locale()) })}</p> : null}
          </div>
          {troubled.length ? <Tick label="Show only the rows that need a look" checked={picky} onChange={setPicky} /> : null}
          <div className="many-table" tabIndex={0} role="region" aria-label="The rows of your table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Content</th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {listed.slice(0, shownRows).map(({ row, at }) => {
                  const problem = problemOf(type, row.result, t);
                  const more = detail(type, row.values);
                  const good = many.reads(row);
                  return (
                    <tr key={at} aria-selected={at === chosen} onClick={() => many.choose(at)}>
                      <td>
                        <button type="button" data-user-content="" dir="auto">
                          {row.name || "–"}
                        </button>
                      </td>
                      <td data-user-content="" dir="auto">
                        {row.values[fields[0].key]}
                        {more ? <small>{more}</small> : null}
                      </td>
                      <td>
                        {problem ? (
                          <span className="error" data-user-content="">
                            {problem}
                          </span>
                        ) : row.result.payload === null ? (
                          <span className="error">Nothing in it</span>
                        ) : !usable.has(at) ? (
                          <span className="error">Too much content for one QR code</span>
                        ) : good === undefined ? (
                          <span className="verdict verdict-wait">…</span>
                        ) : good ? (
                          <span className="verdict">
                            <Check size={16} strokeWidth={4} aria-hidden /> Reads
                          </span>
                        ) : (
                          <span className="verdict verdict-fail">
                            <X size={16} strokeWidth={4} aria-hidden /> Fails
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {listed.length > shownRows ? (
            <p className="note" data-user-content="">
              {plural(listed.length - shownRows, "And {count} more row, which is not listed here.", "And {count} more rows, which are not listed here.")}
            </p>
          ) : null}
        </>
      ) : null}
      <div className="page-here">
        <ManyPicture many={many} />
        <ManyExport files={files} />
      </div>
    </section>
  );
}

function Column({ id, label, head, value, none, onChange }: { id: string; label: string; head: readonly string[]; value: number; none: string; onChange: (column: number) => void }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(Number(event.currentTarget.value))}>
        {value === unsure ? <option value={unsure}>Choose a column</option> : null}
        <option value={-1}>{none}</option>
        {head.map((name, at) => (
          <option key={at} value={at} translate="no">
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}
