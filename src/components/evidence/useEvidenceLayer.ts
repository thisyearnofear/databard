"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  buildLayerHref,
  EVIDENCE_LAYERS,
  parseEvidenceLayer,
  type EvidenceLayer,
} from "@/lib/evidence-layer";
import { track } from "@/lib/track";

const LOCATION_EVENT = "databard:location-change";

function subscribe(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", cb);
  window.addEventListener(LOCATION_EVENT, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(LOCATION_EVENT, cb);
  };
}

function getSearchSnapshot() {
  return typeof window === "undefined" ? "" : window.location.search;
}

export function useEvidenceLayer({
  surface,
  allowed = EVIDENCE_LAYERS,
  defaultLayer = allowed[0] ?? "claim",
  enableKeyboard = true,
}: {
  surface: string;
  allowed?: readonly EvidenceLayer[];
  defaultLayer?: EvidenceLayer;
  enableKeyboard?: boolean;
}) {
  const search = useSyncExternalStore(subscribe, getSearchSnapshot, () => "");
  const raw = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("layer");
  const layer = parseEvidenceLayer(raw, allowed, defaultLayer);

  const setLayer = useCallback(
    (next: EvidenceLayer, via: "click" | "keyboard" = "click") => {
      if (!allowed.includes(next) || next === layer) return;
      if (typeof window !== "undefined") {
        const href = buildLayerHref(
          window.location.pathname,
          window.location.search,
          next,
          defaultLayer,
          window.location.hash,
        );
        window.history.replaceState(window.history.state, "", href);
        // Notify listeners even if ClientProviders hasn't patched replaceState in a test harness.
        window.dispatchEvent(new Event(LOCATION_EVENT));
      }
      track("evidence_layer_switch", { surface, layer: next, via });
    },
    [allowed, defaultLayer, layer, surface],
  );

  useEffect(() => {
    if (!enableKeyboard) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable='true']")) {
        return;
      }
      const keyMap: Record<string, EvidenceLayer> = {
        "1": "claim",
        "2": "method",
        "3": "receipt",
        "4": "raw",
      };
      const candidate = keyMap[event.key];
      if (candidate && allowed.includes(candidate)) {
        event.preventDefault();
        setLayer(candidate, "keyboard");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [allowed, enableKeyboard, setLayer]);

  return { layer, setLayer };
}
