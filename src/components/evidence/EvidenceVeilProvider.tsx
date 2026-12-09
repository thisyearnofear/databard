"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { hash01 } from "@/lib/dither-field";
import {
  bayerThreshold,
  resolveTokenRgb,
  rgba,
  snapPx,
} from "@/lib/evidence-surface";
import {
  transitionForRoute,
  type EvidenceTransitionKind,
} from "@/lib/evidence-transitions";

export interface NavigateOptions {
  href: string;
  origin?: { x: number; y: number };
  transition?: EvidenceTransitionKind;
}

interface EvidenceNavigationContextValue {
  navigate: (opts: NavigateOptions) => void;
  prefetch: (href: string) => void;
}

const EvidenceNavigationContext = createContext<EvidenceNavigationContextValue | null>(null);

export function useEvidenceNavigation() {
  return useContext(EvidenceNavigationContext);
}

const COVER_MS = 210;
const REVEAL_MS = 250;
const FAILSAFE_MS = 850;

export function EvidenceVeilProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<{
    phase: "idle" | "covering" | "covered" | "revealing";
    kind: EvidenceTransitionKind;
    origin: { x: number; y: number };
    raf: number;
    timer: number;
    targetPath: string;
  }>({
    phase: "idle",
    kind: "none",
    origin: { x: 0, y: 0 },
    raf: 0,
    timer: 0,
    targetPath: "",
  });

  const paintFrame = useCallback(
    (kind: EvidenceTransitionKind, progress: number, origin: { x: number; y: number }, revealing: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (progress <= 0.001) return;

      const bg = resolveTokenRgb("--bg");
      const accent = resolveTokenRgb("--accent");
      const paper = resolveTokenRgb("--paper");

      if (kind === "receipt-scan") {
        const yCut = revealing ? h * (1 - progress) : h * progress;
        const cell = 10;
        const cols = Math.ceil(w / cell);
        const rows = Math.ceil(h / cell);
        for (let gy = 0; gy < rows; gy++) {
          const py = gy * cell;
          const inside = revealing ? py >= yCut : py <= yCut;
          if (!inside) continue;
          const dist = Math.abs(py - yCut) / 72;
          const density = Math.min(1, 0.3 + dist * 0.85);
          for (let gx = 0; gx < cols; gx++) {
            if (density > bayerThreshold(gx, gy)) {
              ctx.fillStyle = rgba(dist < 0.25 ? accent : bg, dist < 0.25 ? 0.55 : 0.94);
              ctx.fillRect(snapPx(gx * cell, dpr), snapPx(py, dpr), snapPx(cell - 1, dpr), snapPx(cell - 1, dpr));
            }
          }
        }
        ctx.fillStyle = rgba(accent, 0.85);
        ctx.fillRect(0, snapPx(yCut - 1, dpr), w, 2);
        return;
      }

      if (kind === "paper-peel") {
        const diag = (w + h) * progress;
        ctx.fillStyle = rgba(bg, 0.92);
        ctx.beginPath();
        ctx.moveTo(w, h);
        ctx.lineTo(w - diag, h);
        ctx.lineTo(w, h - diag);
        ctx.closePath();
        ctx.fill();

        const band = 26;
        ctx.fillStyle = rgba(paper, 0.22 * progress);
        ctx.beginPath();
        ctx.moveTo(w - diag, h);
        ctx.lineTo(w - diag + band, h);
        ctx.lineTo(w, h - diag + band);
        ctx.lineTo(w, h - diag);
        ctx.closePath();
        ctx.fill();
        return;
      }

      // dither-resolve & agent-scan (nested grid vs radial origin)
      const cell = kind === "agent-scan" ? 14 : 12;
      const cols = Math.ceil(w / cell);
      const rows = Math.ceil(h / cell);
      const ox = origin.x || w / 2;
      const oy = origin.y || h / 2;
      const maxD = Math.hypot(Math.max(ox, w - ox), Math.max(oy, h - oy)) || 1;
      const seed = revealing ? 73 : 31;

      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          const cx = gx * cell + cell / 2;
          const cy = gy * cell + cell / 2;
          const spatial = kind === "agent-scan"
            ? cx / Math.max(w, 1)
            : Math.hypot(cx - ox, cy - oy) / maxD;
          const threshold = spatial * 0.68 + hash01(gx, gy, seed) * 0.32;
          const edge = progress - threshold;
          if (edge > 0) {
            const isRim = edge < 0.14;
            ctx.fillStyle = rgba(isRim ? accent : bg, isRim ? 0.5 : 0.96);
            ctx.fillRect(snapPx(gx * cell, dpr), snapPx(gy * cell, dpr), snapPx(cell - 1, dpr), snapPx(cell - 1, dpr));
          }
        }
      }
    },
    [],
  );

  const clearVeil = useCallback(() => {
    const s = stateRef.current;
    cancelAnimationFrame(s.raf);
    window.clearTimeout(s.timer);
    s.phase = "idle";
    s.kind = "none";
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  const startReveal = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== "covered" && s.phase !== "covering") return;
    cancelAnimationFrame(s.raf);
    window.clearTimeout(s.timer);
    s.phase = "revealing";
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min((now - start) / REVEAL_MS, 1);
      const eased = 1 - Math.pow(1 - t, 2);
      paintFrame(s.kind, 1 - eased, s.origin, true);
      if (t < 1) s.raf = requestAnimationFrame(tick);
      else clearVeil();
    };
    s.raf = requestAnimationFrame(tick);
  }, [clearVeil, paintFrame]);

  useEffect(() => {
    if (stateRef.current.phase === "covered" || stateRef.current.phase === "covering") {
      startReveal();
    }
  }, [pathname, startReveal]);

  // Query-only navigations (?start=connect, patched history) don't change
  // pathname — reveal on the shared location event instead of waiting for the
  // failsafe timer.
  useEffect(() => {
    const onLocationChange = () => {
      if (stateRef.current.phase === "covered" || stateRef.current.phase === "covering") {
        startReveal();
      }
    };
    window.addEventListener("databard:location-change", onLocationChange);
    return () => window.removeEventListener("databard:location-change", onLocationChange);
  }, [startReveal]);

  useEffect(() => () => clearVeil(), [clearVeil]);

  const navigate = useCallback(
    ({ href, origin, transition }: NavigateOptions) => {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const kind = transition ?? transitionForRoute(pathname, href);
      if (reduced || kind === "none") {
        router.push(href);
        return;
      }

      const s = stateRef.current;
      cancelAnimationFrame(s.raf);
      window.clearTimeout(s.timer);
      s.phase = "covering";
      s.kind = kind;
      s.origin = origin ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      s.targetPath = href.split(/[?#]/)[0];

      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min((now - start) / COVER_MS, 1);
        const eased = t * t * (3 - 2 * t);
        paintFrame(kind, eased, s.origin, false);
        if (t < 1) {
          s.raf = requestAnimationFrame(tick);
        } else {
          s.phase = "covered";
          router.push(href);
          s.timer = window.setTimeout(() => startReveal(), FAILSAFE_MS);
        }
      };
      s.raf = requestAnimationFrame(tick);
    },
    [pathname, paintFrame, router, startReveal],
  );

  const prefetch = useCallback((href: string) => {
    try { router.prefetch(href); } catch {}
  }, [router]);

  return (
    <EvidenceNavigationContext.Provider value={{ navigate, prefetch }}>
      {children}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[80] h-screen w-screen"
      />
    </EvidenceNavigationContext.Provider>
  );
}
