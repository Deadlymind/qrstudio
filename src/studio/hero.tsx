"use client";
import { Download } from "lucide-react";
import { useId } from "react";
import { t } from "@/i18n";
import { Fitted } from "@/parts/fitted";
import { once } from "@/parts/once";
import { useLocale } from "@/use-locale";
import { formatNames, useDesk } from "./desk";
import { ReachLine } from "./reach-line";
import { typeAnything, typedIn } from "./state";
import { Warnings } from "./warnings";

/** The poster's words: a headline that is the label of the field below it. */
export function Hero() {
  useLocale();
  const { address, doc, edit, shown, format, download, missing, making, setMode } = useDesk();
  const field = useId();
  const typed = doc.type === "url" || doc.type === "text" ? typedIn(doc) : "";
  const note =
    shown.state === "own"
      ? "Until then the code opens this page. Scan it and see."
      : doc.type === "url"
        ? "The code holds the address itself, so it never expires."
        : doc.type === "text"
          ? "This is no web address, so a phone will show it as text."
          : "Type here to go back to a link.";
  return (
    <section className="hero">
      <div className="hero-top">
        <h1>
          <label htmlFor={field}>
            <Fitted words="Type a link">
              Type a link
            </Fitted>
          </label>
        </h1>
        <input
          id={field}
          className="big-field"
          type="text"
          inputMode="url"
          enterKeyHint="done"
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          maxLength={2000}
          dir="auto"
          data-search-field=""
          aria-describedby={`${field}-note`}
          placeholder={address}
          translate="no"
          value={typed}
          onChange={(event) => {
            const { value } = event.currentTarget;
            edit((now) => typeAnything(now, value), "typed");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
        <p className="hero-note" id={`${field}-note`}>
          {note}
        </p>
      </div>
      <div className="hero-low">
        <ReachLine />
        <Warnings />
        <div className="hero-do">
          <button type="button" className="btn" onClick={once(download)} aria-disabled={!!missing} data-user-content="">
            <Download size={22} strokeWidth={2.5} aria-hidden />
            {making ? t("Making the file…") : t("Download {format}", { format: formatNames[format] })}
          </button>
          <a className="btn-text" href="#studio" onClick={() => setMode("code")}>
            Make it yours
          </a>
        </div>
      </div>
    </section>
  );
}
