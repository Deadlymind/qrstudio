"use client";
import { Check, Table as TableIcon, X } from "lucide-react";
import { useId } from "react";
import { locale, plural, t } from "@/i18n";
import { mostRows } from "@/many/rows";
import { CONTENT_TYPE_MAP, CONTENT_TYPES, type ContentType } from "@/qr/content";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import { ManyExport, ManyPicture } from "./many-export";
import type { Many } from "./use-many";

const shownRows = 150;
const kinds = CONTENT_TYPES.map(({ id, label }) => ({ id, label }));

export function ManyPanel({ many }: { many: Many }) {
  useLocale();
  const { pickTable } = useDesk();
  const id = useId();
  const { type, head, mapping, rows, total, checked, ready, chosen } = many;
  const { fields } = CONTENT_TYPE_MAP[type];
  const seen = checked ? Object.keys(checked.good).length : 0;
  const bad = checked ? Object.values(checked.good).filter((good) => !good).length : 0;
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
            {fields.map(({ key, label }) => (
              <Column key={key} id={`${id}-${key}`} label={label} head={head} value={mapping[key] ?? -1} none="Leave it out" onChange={(column) => many.setColumn(key, column)} />
            ))}
            <Column id={`${id}-names`} label="File names" head={head} value={many.names} none="Name them after the content" onChange={many.setNames} />
          </div>
          <p className="many-state" role="status" data-user-content="">
            {!ready.length
              ? t("No row can become a code yet.")
              : !checked || seen < ready.length
                ? t("Reading them back: {done} of {all}", { done: seen.toLocaleString(locale()), all: ready.length.toLocaleString(locale()) })
                : bad
                  ? plural(bad, "{count} code can't be read in this design.", "{count} codes can't be read in this design.")
                  : plural(ready.length, "{count} code made and read back.", "{count} codes made and read back.")}
            {rows.length > ready.length ? ` ${plural(rows.length - ready.length, "{count} row needs a look.", "{count} rows need a look.")}` : ""}
            {total > mostRows ? ` ${t("Only the first {most} rows are used.", { most: mostRows.toLocaleString(locale()) })}` : ""}
          </p>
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
                {rows.slice(0, shownRows).map((row, at) => {
                  const [problem] = Object.values(row.result.errors);
                  const good = checked?.good[at];
                  return (
                    <tr key={at} aria-selected={at === chosen} onClick={() => many.choose(at)}>
                      <td>
                        <button type="button" data-user-content="" dir="auto">
                          {row.name || "–"}
                        </button>
                      </td>
                      <td data-user-content="" dir="auto">
                        {row.values[fields[0].key]}
                      </td>
                      <td>
                        {problem ? (
                          <span className="error">{problem}</span>
                        ) : row.result.payload === null ? (
                          <span className="error">Nothing in it</span>
                        ) : !ready.includes(at) ? (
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
          {rows.length > shownRows ? (
            <p className="note" data-user-content="">
              {plural(rows.length - shownRows, "And {count} more row, which is not listed here but included.", "And {count} more rows, which are not listed here but included.")}
            </p>
          ) : null}
        </>
      ) : null}
      <div className="page-here">
        <ManyPicture many={many} />
        <ManyExport many={many} />
      </div>
    </section>
  );
}

function Column({ id, label, head, value, none, onChange }: { id: string; label: string; head: readonly string[]; value: number; none: string; onChange: (column: number) => void }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(Number(event.currentTarget.value))}>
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
