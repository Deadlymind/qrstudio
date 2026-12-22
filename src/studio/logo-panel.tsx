"use client";
import { ImagePlus, Trash2 } from "lucide-react";
import { useState } from "react";
import { t } from "@/i18n";
import { Slide, Tick } from "@/parts/controls";
import { roomForLogo } from "@/qr/scene";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";

/** A picture in the middle of the code, and how much of the code it costs. */
export function LogoPanel() {
  useLocale();
  const { doc, restyle, shown, pickLogo, takeLogo } = useDesk();
  const [over, setOver] = useState(false);
  const { design } = doc;
  const { logo, logoSize, logoMargin, hideBackgroundDots } = design;
  const room = logo && shown.code ? roomForLogo(shown.code, design) : null;
  return (
    <section className="panel logo" aria-labelledby="logo-title">
      <h2 id="logo-title">Logo</h2>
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
    </section>
  );
}
