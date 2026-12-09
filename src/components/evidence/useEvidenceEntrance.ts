"use client";

import { useEffect, useRef, useState } from "react";

const FALLBACK_MS = 500;

/**
 * Intersection/font-gated entrance. The stage only becomes `armed` (hidden,
 * ready to animate) once the client mounts and fonts settle — SSR and
 * reduced-motion renders stay plainly visible. A hard fallback timer
 * guarantees the content is never stuck invisible if the observer never fires.
 */
export function useEvidenceEntrance() {
  const ref = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return; // never arm — content stays in plain flow
    }
    // In or just above the first viewport: no gating at all — full-page
    // captures and fast scrollers must never see a blank void.
    if (el.getBoundingClientRect().top < window.innerHeight * 1.15) {
      setVisible(true);
      return;
    }

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );

    const start = () => {
      setArmed(true);
      io.observe(el);
    };
    const fonts = (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts;
    if (fonts?.ready) fonts.ready.then(start, start);
    else start();

    const fallback = window.setTimeout(() => setVisible(true), FALLBACK_MS);
    return () => {
      io.disconnect();
      window.clearTimeout(fallback);
    };
  }, []);

  return { ref, armed, visible };
}
