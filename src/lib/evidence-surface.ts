/**
 * Shared canvas/material primitives for the Evidence Instrument surfaces.
 *
 * `src/lib/` is exempt from the no-hardcoded-hex surface rule — this module is
 * the single place runtime color fallbacks live, so components never carry hex
 * literals. Everything resolves CSS custom properties first and only falls
 * back to these values when computed styles are unavailable (SSR, tests).
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

export function bayerThreshold(x: number, y: number): number {
  const row = BAYER_4X4[((y % 4) + 4) % 4];
  return (row[((x % 4) + 4) % 4] + 0.5) / 16;
}

const TOKEN_FALLBACKS: Record<string, Rgb> = {
  "--bg": { r: 21, g: 15, b: 32 },
  "--surface": { r: 32, g: 24, b: 48 },
  "--border": { r: 55, g: 42, b: 77 },
  "--text": { r: 240, g: 234, b: 247 },
  "--text-muted": { r: 163, g: 148, b: 187 },
  "--accent": { r: 139, g: 92, b: 246 },
  "--accent-light": { r: 196, g: 181, b: 253 },
  "--success": { r: 91, g: 245, b: 140 },
  "--warning": { r: 245, g: 200, b: 66 },
  "--danger": { r: 245, g: 91, b: 91 },
  "--paper": { r: 245, g: 240, b: 228 },
  "--paper-ink": { r: 37, g: 27, b: 49 },
  "--paper-accent": { r: 109, g: 40, b: 217 },
  "--palm-light": { r: 90, g: 155, b: 104 },
};

export function parseCssColorToRgb(raw: string, fallback: Rgb): Rgb {
  const trimmed = raw.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (hex) {
    const body = hex[1].length === 3
      ? hex[1].split("").map((c) => c + c).join("")
      : hex[1];
    const value = parseInt(body, 16);
    return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
  }
  const rgb = /^rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)/i.exec(trimmed);
  if (rgb) {
    return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]) };
  }
  return fallback;
}

export function resolveTokenRgb(token: keyof typeof TOKEN_FALLBACKS | string, el?: Element | null): Rgb {
  const fallback = TOKEN_FALLBACKS[token] ?? TOKEN_FALLBACKS["--accent"];
  if (typeof window === "undefined" || typeof document === "undefined") return fallback;
  try {
    const target = el ?? document.documentElement;
    const raw = getComputedStyle(target).getPropertyValue(token);
    return raw ? parseCssColorToRgb(raw, fallback) : fallback;
  } catch {
    return fallback;
  }
}

export function rgba(c: Rgb, alpha: number): string {
  return `rgba(${c.r},${c.g},${c.b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

export function snapPx(value: number, dpr: number): number {
  return Math.round(value * dpr) / dpr;
}

export const MONO_CANVAS_FONT = `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;

export function displayCanvasFontFamily(): string {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return `system-ui, -apple-system, sans-serif`;
  }
  const val = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim();
  return val ? `${val}, system-ui, sans-serif` : `"Space Grotesk", system-ui, sans-serif`;
}
