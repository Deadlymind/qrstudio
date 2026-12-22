"use client";
import type { ContentType } from "@/qr/content";
import { sampleOf } from "@/qr/samples";
import { useDesk } from "@/studio/desk";

/** Puts a poster's content into the fields and goes there. */
export function UseSample({ type }: { type: ContentType }) {
  const { fill, setMode } = useDesk();
  return (
    <button
      type="button"
      className="btn-line"
      aria-describedby={`bill-${type}`}
      onClick={() => {
        fill(type, sampleOf(type).values);
        setMode("code");
        document.getElementById("studio")?.scrollIntoView({ block: "start" });
      }}
    >
      Start with this
    </button>
  );
}
