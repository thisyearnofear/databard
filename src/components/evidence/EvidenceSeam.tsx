"use client";

import { useEffect, useRef } from "react";
import { hash01 } from "@/lib/dither-field";
import {
  bayerThreshold,
  MONO_CANVAS_FONT,
  resolveTokenRgb,
  rgba,
  snapPx,
} from "@/lib/evidence-surface";

export type SeamTone = "accent" | "success" | "warning" | "danger";

export interface EvidenceSeamProps {
  seed: number;
  /** Real receipt/content/evidence hash typeset along the seam frontier. */
  hash?: string;
  /** Optional short technical caption beside/under the seam (e.g. "receipt boundary"). */
  label?: string;
  height?: number;
  invert?: boolean;
  tone?: SeamTone;
  static?: boolean;
  className?: string;
}

const HEX_POOL = "0123456789abcdef";

export function EvidenceSeam({
  seed,
  hash,
  label,
  height = 72,
  invert = false,
  tone = "accent",
  static: frozen = false,
  className = "",
}: EvidenceSeamProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = frozen || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tokenName =
      tone === "success" ? "--success"
      : tone === "warning" ? "--warning"
      : tone === "danger" ? "--danger"
      : "--accent";

    let width = 0;
    let dpr = 1;
    let inView = true;
    let raf = 0;
    let lastScrollY = window.scrollY;
    let lastTime = performance.now();
    let velocity = 0;
    let palette = {
      primary: resolveTokenRgb(tokenName),
      muted: resolveTokenRgb("--text-muted"),
      text: resolveTokenRgb("--text"),
    };

    const readPalette = () => {
      palette = {
        primary: resolveTokenRgb(tokenName),
        muted: resolveTokenRgb("--text-muted"),
        text: resolveTokenRgb("--text"),
      };
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = canvas.clientWidth;
      if (!width) return;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const computeProgress = () => {
      if (reduced) return 0.68;
      const rect = canvas.getBoundingClientRect();
      const travel = window.innerHeight - rect.top;
      return Math.max(0.38, Math.min(1, travel / (window.innerHeight + rect.height)));
    };

    const draw = (progress: number, speedPxPerSec: number) => {
      if (!width) return;
      ctx.clearRect(0, 0, width, height);

      const cell = 8;
      // With a hash rail typeset along the bottom edge, the dither frontier
      // stops 20px above it so glyphs never sit on top of squares.
      const ditherHeight = hash ? Math.max(16, height - 20) : height;
      const cols = Math.ceil(width / cell);
      const rows = Math.ceil(ditherHeight / cell);
      const speedNorm = reduced ? 0 : Math.min(Math.abs(speedPxPerSec) / 1800, 1);

      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          const vertical = invert ? rows - 1 - gy : gy;
          const normY = vertical / Math.max(rows - 1, 1);
          const wave = (hash01(gx, 0, seed) - 0.5) * 0.28;
          const frontier = progress * 1.15 - normY + wave;
          const jitter = (hash01(gx, gy, seed) - 0.5) * (0.26 + speedNorm * 0.45);
          const density = Math.max(0, Math.min(1, frontier * 0.65 + jitter));

          if (density > bayerThreshold(gx, gy)) {
            const alpha = Math.min(0.58, 0.14 + density * 0.44);
            ctx.fillStyle = rgba(palette.primary, alpha);
            const x0 = snapPx(gx * cell, dpr);
            const y0 = snapPx(gy * cell, dpr);
            ctx.fillRect(x0, y0, snapPx(cell - 1, dpr), snapPx(cell - 1, dpr));
          }
        }
      }

      if (hash) {
        const clean = hash.replace(/[^a-f0-9]/gi, "").toLowerCase();
        if (clean.length > 0) {
          const glyphStep = 11;
          const glyphCols = Math.ceil(width / glyphStep);
          const baselineY = height - 9;
          const tick = Math.floor(performance.now() / 65);

          ctx.font = `600 10px ${MONO_CANVAS_FONT}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";

          for (let col = 0; col < glyphCols; col++) {
            const reach = progress * glyphCols * 1.18 + (hash01(col, 3, seed) - 0.5) * 8;
            if (!reduced && col > reach) continue;

            const settledChar = clean[col % clean.length];
            const shouldScramble = speedNorm > 0.12 && hash01(col, tick, seed) < speedNorm * 0.85;
            const char = shouldScramble
              ? HEX_POOL[Math.floor(hash01(col, tick + 17, seed) * HEX_POOL.length)]
              : settledChar;

            const highlight = hash01(col, 11, seed) > 0.82;
            ctx.fillStyle = rgba(highlight ? palette.text : palette.muted, 0.25 + progress * 0.5);
            ctx.fillText(char, col * glyphStep + glyphStep / 2, baselineY);
          }
        }
      }
    };

    const step = () => {
      raf = 0;
      if (!inView) return;
      const now = performance.now();
      const dt = Math.max(now - lastTime, 16);
      const dy = window.scrollY - lastScrollY;
      const instant = (dy / dt) * 1000;
      velocity += (instant - velocity) * 0.24;
      if (Math.abs(velocity) < 6 && dy === 0) velocity = 0;
      lastScrollY = window.scrollY;
      lastTime = now;

      draw(computeProgress(), velocity);
      if (!reduced && Math.abs(velocity) > 0) {
        raf = requestAnimationFrame(step);
      }
    };

    const schedule = () => {
      if (!inView || raf) return;
      raf = requestAnimationFrame(step);
    };

    resize();
    draw(computeProgress(), 0);

    const resizeObserver = new ResizeObserver(() => {
      resize();
      draw(computeProgress(), 0);
    });
    resizeObserver.observe(canvas);

    const io = new IntersectionObserver(([entry]) => {
      inView = Boolean(entry?.isIntersecting);
      if (inView) draw(computeProgress(), 0);
    });
    io.observe(canvas);

    const themeObserver = new MutationObserver(() => {
      readPalette();
      draw(computeProgress(), 0);
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    if (!reduced) {
      window.addEventListener("scroll", schedule, { passive: true });
    }

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      io.disconnect();
      themeObserver.disconnect();
      window.removeEventListener("scroll", schedule);
    };
  }, [seed, hash, height, invert, tone, frozen]);

  return (
    <div className={`relative my-2 select-none ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} className="pointer-events-none block w-full" style={{ height }} />
      {label && (
        <p className="mt-1 flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
          <span>{label}</span>
          {hash && <span className="truncate opacity-75">{hash.slice(0, 12)}…{hash.slice(-8)}</span>}
        </p>
      )}
    </div>
  );
}
