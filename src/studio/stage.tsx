"use client";
import { Download } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { t } from "@/i18n";
import { once } from "@/parts/once";
import { distanceFor, honest } from "@/qr/distance";
import type { QRDesign } from "@/qr/design";
import { frameOutline, marks } from "@/qr/scene";
import { place } from "@/qr/outline";
import { pathData } from "@/qr/svg";
import { useLocale } from "@/use-locale";
import { CodePicture } from "./code-picture";
import { formatNames, useDesk } from "./desk";
import { ExportPanel } from "./export-panel";
import { ReachLine } from "./reach-line";
import { distance, measure, useUnits } from "./units";
import { useAdvice, Warnings } from "./warnings";
import type { Shown } from "./state";

/** What a transparent code is shown on: the poster itself. */
export const groundOf = (design: QRDesign): string => (design.transparentBackground ? "var(--paper)" : design.background.color);

/** The last code that worked, for the moments when what is typed makes none. */
function useLast(shown: Shown): Shown {
  const [last, setLast] = useState(shown);
  if (shown.scene && shown !== last) setLast(shown);
  return shown.scene ? shown : last;
}

/** Three corner marks and nothing between them. */
function EmptyCode({ children }: { children: ReactNode }) {
  const size = 29;
  return (
    <div className="empty-code">
      <svg viewBox={`-3 -3 ${size + 6} ${size + 6}`} aria-hidden="true">
        <path d={marks(size).map(([x, y]) => pathData(place(frameOutline("square"), x, y)) + pathData([0, x + 2, y + 2, 1, x + 5, y + 2, 1, x + 5, y + 5, 1, x + 2, y + 5, 3])).join("")} fill="currentColor" />
      </svg>
      <p>{children}</p>
    </div>
  );
}

/** What stands in the place of a code that cannot be made, with the reason. */
export function NoCode() {
  const { shown } = useDesk();
  return <EmptyCode>{shown.state === "too-long" ? "This is more than one QR code can hold. Shorten it, or lower the error correction." : "One of the fields needs a look before this becomes a code."}</EmptyCode>;
}

function Artefact() {
  useLocale();
  const { shown, name } = useDesk();
  const last = useLast(shown);
  if (shown.state === "too-long" || shown.state === "invalid" || !last.code || !last.scene) return <NoCode />;
  return (
    <>
      <CodePicture code={last.code} scene={last.scene} label={t("QR code for {name}", { name })} />
      {shown.state === "example" ? <p className="example">An example</p> : null}
    </>
  );
}

/** On phones the picture shrinks into a bar. This stands beside it there: one fact, and the way out of this tab. */
export function Bar({ children, label, off, run }: { children: ReactNode; label: string; off: boolean; run: () => void }) {
  return (
    <div className="bar-note">
      {children}
      <button type="button" className="btn" onClick={once(run)} aria-disabled={off} data-user-content="">
        <Download size={20} strokeWidth={2.5} aria-hidden />
        {label}
      </button>
    </div>
  );
}

function CodeBar() {
  useLocale();
  const { doc, reach, download, format, making, missing } = useDesk();
  const units = useUnits();
  const [worst] = useAdvice();
  const metres = reach.pixels === null ? null : honest(distanceFor(doc.width / 1000, reach.modules, reach.pixels));
  return (
    <Bar label={making ? t("Making the file…") : t("Download {format}", { format: formatNames[format] })} off={!!missing} run={download}>
      {missing ? (
        <p data-user-content="">{missing}</p>
      ) : worst && worst.weight !== "note" ? (
        <button type="button" className="warning-title" popoverTarget="advice">
          <span className="hazard" aria-hidden="true" />
          {worst.title}
        </button>
      ) : metres === null ? (
        <p>The decoder can&apos;t read this design.</p>
      ) : (
        <p data-user-content="">{t("Reads from about {distance}", { distance: measure(honest(distance.out(metres, units)), distance.unit(units)) })}</p>
      )}
    </Bar>
  );
}

export function Stage({ children, low, bar }: { /** What stands here instead of the code: a sheet to print. */ children?: ReactNode; low?: ReactNode; bar?: ReactNode }) {
  useLocale();
  const { doc } = useDesk();
  return (
    <aside className="stage" aria-label="Your code">
      {bar ?? <CodeBar />}
      <div className="sheet" style={children ? undefined : { background: groundOf(doc.design) }} data-page={children ? "" : undefined}>
        {children ?? <Artefact />}
      </div>
      <div className="stage-low">
        {low ?? (
          <>
            <ReachLine />
            <Warnings />
            <ExportPanel />
          </>
        )}
      </div>
    </aside>
  );
}

/** The code and nothing else, as large as the screen: to scan it from here, or to show it to a room. */
export function FullScreen() {
  useLocale();
  const { dialog, setDialog, shown, name, doc } = useDesk();
  const box = useRef<HTMLDialogElement>(null);
  const open = dialog === "full" && !!shown.scene;
  useEffect(() => {
    const element = box.current;
    if (open && !element?.open) element?.showModal();
    if (!open && element?.open) element.close();
  }, [open]);
  // By the time it has closed, another one may have taken its place.
  const close = () => {
    if (dialog === "full") setDialog(null);
  };
  return (
    <dialog ref={box} className="full" style={{ background: groundOf(doc.design) }} onClose={close} onClick={close} aria-label="The code in full screen">
      {open && shown.code && shown.scene ? <CodePicture code={shown.code} scene={shown.scene} label={t("QR code for {name}", { name })} still /> : null}
      <button type="button" className="btn" autoFocus onClick={close}>
        Close
      </button>
    </dialog>
  );
}
