"use client";

import { useEffect, useRef } from "react";
import { hash01, seedFromString } from "@/lib/dither-field";
import {
  bayerThreshold,
  displayCanvasFontFamily,
  resolveTokenRgb,
  rgba,
  snapPx,
} from "@/lib/evidence-surface";

export type GlyphTone = "accent" | "success" | "warning" | "danger" | "text";

export interface EvidenceGlyphMarkProps {
  text: string;
  tone?: GlyphTone;
  /** Rendered height in px — the glyph is sampled at ~3/4 of this. */
  height?: number;
  /** Deterministic ~450ms cell-settle animation on mount / text change. */
  settle?: boolean;
  className?: string;
}

const SETTLE_MS = 450;

/**
 * A short uppercase display mark rendered as cellular glyph blocks: the text
 * is rasterized in the display face, then each cell is kept when its coverage
 * beats the ordered-Bayer threshold. The accessible text always lives in the
 * DOM (sr-only or paired visible heading via aria-hidden).
 */
export function EvidenceGlyphMark({
  text,
  tone = "accent",
  height = 36,
  settle = true,
  className = "",
}: EvidenceGlyphMarkProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced =
      !settle || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tokenName =
      tone === "success" ? "--success"
      : tone === "warning" ? "--warning"
      : tone === "danger" ? "--danger"
      : tone === "text" ? "--text"
      : "--accent";

    const seed = seedFromString(`glyph:${text}`);
    let raf = 0;
    let width = 0;

    const token = () => resolveTokenRgb(tokenName);
    const textRgb = () => resolveTokenRgb("--text");

    const draw = (progress: number) => {
      if (!width) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // 2px micro-pixel cells at compact heights keep letter strokes resolvable.
      const cell = height <= 44 ? 2 : 3;

      // Rasterize the mark into an offscreen buffer and sample per-cell coverage.
      const off = document.createElement("canvas");
      off.width = Math.max(1, Math.round(width));
      off.height = Math.max(1, Math.round(height));
      const offCtx = off.getContext("2d");
      if (!offCtx) return;
      let fontSize = Math.round(height * 0.72);
      offCtx.font = `700 ${fontSize}px ${displayCanvasFontFamily()}`;
      // Never let the mark clip horizontally: shrink to fit the container.
      const measured = offCtx.measureText(text.toUpperCase()).width;
      if (measured > off.width) {
        fontSize = Math.max(8, Math.floor((fontSize * off.width) / measured));
        offCtx.font = `700 ${fontSize}px ${displayCanvasFontFamily()}`;
      }
      offCtx.fillStyle = "white";
      offCtx.textBaseline = "middle";
      offCtx.textAlign = "left";
      offCtx.fillText(text.toUpperCase(), 0, Math.round(height / 2));
      const pixels = offCtx.getImageData(0, 0, off.width, off.height).data;

      const cols = Math.ceil(width / cell);
      const rows = Math.ceil(height / cell);
      const primary = token();
      const bright = textRgb();

      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          let coverage = 0;
          let samples = 0;
          for (let sy = 0; sy < cell; sy += 1) {
            for (let sx = 0; sx < cell; sx += 1) {
              const px = gx * cell + sx;
              const py = gy * cell + sy;
              if (px >= off.width || py >= off.height) continue;
              coverage += pixels[(py * off.width + px) * 4 + 3] / 255;
              samples++;
            }
          }
          const density = samples ? coverage / samples : 0;
          // Solid glyph cores stay crisp; only anti-aliased edges are dithered.
          const solid = density >= 0.42;
          const edged = !solid && density >= 0.14 && density > bayerThreshold(gx, gy) * 0.48;
          if (!solid && !edged) continue;

          // Settle: cells land in deterministic order; the leading edge flickers.
          const order = hash01(gx, gy, seed);
          if (!reduced) {
            if (order > progress) {
              // A few cells ahead of the frontier ghost in and out.
              if (order - progress < 0.14 && hash01(gx, gy + Math.floor(progress * 48), seed) > 0.6) {
                ctx.fillStyle = rgba(primary, 0.18);
                ctx.fillRect(snapPx(gx * cell, dpr), snapPx(gy * cell, dpr), snapPx(cell - 0.5, dpr), snapPx(cell - 0.5, dpr));
              }
              continue;
            }
          }
          const settled = reduced || progress - order > 0.1;
          const highlight = hash01(gx, gy + 7, seed) > 0.9;
          ctx.fillStyle = rgba(highlight ? bright : primary, settled ? (solid ? 0.94 : 0.78) : 0.45);
          ctx.fillRect(snapPx(gx * cell, dpr), snapPx(gy * cell, dpr), snapPx(cell - 0.5, dpr), snapPx(cell - 0.5, dpr));
        }
      }
    };

    const animate = () => {
      if (reduced) {
        draw(1);
        return;
      }
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min((now - start) / SETTLE_MS, 1);
        draw(t);
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };

    const resizeObserver = new ResizeObserver(() => {
      width = canvas.clientWidth;
      cancelAnimationFrame(raf);
      animate();
    });
    resizeObserver.observe(canvas);

    const themeObserver = new MutationObserver(() => draw(reduced ? 1 : 1));
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      themeObserver.disconnect();
    };
  }, [text, tone, height, settle]);

  return (
    <span className={`block select-none ${className}`}>
      <canvas ref={canvasRef} className="pointer-events-none block w-full" style={{ height }} aria-hidden="true" />
      <span className="sr-only">{text}</span>
    </span>
  );
}
