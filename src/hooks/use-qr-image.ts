"use client";

import { useEffect, useRef, useState } from "react";
import type { QRDesign } from "@/lib/qr/design";
import { renderBlob } from "@/lib/qr/render";

/**
 * Renders a QR code to an SVG object URL. Results swap in atomically, and
 * out-of-date renders are discarded, so the preview never flickers.
 */
export function useQRImage(payload: string | null, design: QRDesign, size: number, delay = 0) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!payload) return;
    const id = ++seq.current;
    const timer = setTimeout(async () => {
      try {
        const blob = await renderBlob(payload, design, "svg", size);
        if (id !== seq.current) return;
        const next = URL.createObjectURL(blob);
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = next;
        setUrl(next);
        setError(null);
      } catch (e) {
        if (id !== seq.current) return;
        setError(e instanceof Error ? e.message : String(e));
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [payload, design, size, delay]);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  return { url, error };
}
