/**
 * Center branding (primary and secondary colours).
 *
 * From one chosen colour we build a full shade scale (50 … 950) in the OKLCH colour space,
 * so light shades work as backgrounds and dark shades as buttons and text whatever colour
 * the center picks. The 700 shade (buttons, links) is always dark enough for white text.
 */

export const HEX_COLOR = /^#[0-9a-f]{6}$/i;
export const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type Shade = (typeof SHADES)[number];
export type Scale = Record<Shade, string>;

/** Defaults when a center hasn't chosen colours (teal and slate). */
export const DEFAULT_PRIMARY = "#0d9488";
export const DEFAULT_SECONDARY = "#334155";

/** Target lightness (OKLCH L) and share of the source chroma for each shade. */
const STEPS: Record<Shade, { l: number; c: number }> = {
  50: { l: 0.975, c: 0.12 },
  100: { l: 0.945, c: 0.25 },
  200: { l: 0.89, c: 0.45 },
  300: { l: 0.82, c: 0.65 },
  400: { l: 0.72, c: 0.85 },
  500: { l: 0.63, c: 1 },
  600: { l: 0.55, c: 1 },
  700: { l: 0.47, c: 0.92 },
  800: { l: 0.4, c: 0.82 },
  900: { l: 0.34, c: 0.72 },
  950: { l: 0.26, c: 0.6 },
};

// ---------------------------------------------------------------- colour maths

type RGB = [number, number, number];

function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) as RGB;
}

function rgbToHex([r, g, b]: RGB): string {
  return `#${[r, g, b].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("")}`;
}

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function rgbToOklch(rgb: RGB): { l: number; c: number; h: number } {
  const [r, g, b] = rgb.map(toLinear) as RGB;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: L, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}

/** OKLCH → sRGB (gamma-encoded, possibly out of the 0–1 range). */
function oklchToRgb(L: number, C: number, h: number): RGB {
  const A = C * Math.cos(h);
  const B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(fromLinear) as RGB;
}

const inGamut = (rgb: RGB) => rgb.every((v) => v >= -0.0005 && v <= 1.0005);

/** The colour at lightness L and hue h, with as much of chroma C as fits in sRGB. */
function fit(L: number, C: number, h: number): string {
  let lo = 0;
  let hi = C;
  if (inGamut(oklchToRgb(L, C, h))) return rgbToHex(oklchToRgb(L, C, h));
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToRgb(L, mid, h))) lo = mid;
    else hi = mid;
  }
  return rgbToHex(oklchToRgb(L, lo, h));
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(toLinear) as RGB;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours (1 … 21). */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

// ---------------------------------------------------------------- scales

/** The full shade scale for a colour. Invalid input falls back to the default primary. */
export function brandScale(hex: string | null | undefined, fallback = DEFAULT_PRIMARY): Scale {
  const source = hex && HEX_COLOR.test(hex) ? hex : fallback;
  const { c, h } = rgbToOklch(hexToRgb(source));
  // Very grey colours keep a hint of their hue but stay neutral.
  const chroma = Math.min(c, 0.2);
  const scale = {} as Scale;
  for (const shade of SHADES) scale[shade] = fit(STEPS[shade].l, chroma * STEPS[shade].c, h);
  // Buttons and links: white text must stay readable (WCAG AA, 4.5:1).
  let l = STEPS[700].l;
  while (contrast(scale[700], "#ffffff") < 4.5 && l > 0.2) {
    l -= 0.02;
    scale[700] = fit(l, chroma * STEPS[700].c, h);
  }
  return scale;
}

/** How readable white text is on the chosen colour itself (for a hint in the settings). */
export function isLightColor(hex: string): boolean {
  return contrast(hex, "#ffffff") < 3;
}

/** Lightness of each shade in dark mode: tints become dark, text shades become light. */
const DARK_STEPS: Record<Shade, { l: number; c: number }> = {
  50: { l: 0.25, c: 0.35 },
  100: { l: 0.29, c: 0.45 },
  200: { l: 0.37, c: 0.6 },
  300: { l: 0.45, c: 0.75 },
  400: { l: 0.53, c: 0.9 },
  500: { l: 0.57, c: 1 },
  // Backgrounds with white text (buttons, coloured bands) stay mid-dark…
  600: { l: 0.55, c: 1 },
  700: { l: 0.5, c: 0.95 },
  800: { l: 0.45, c: 0.85 },
  900: { l: 0.4, c: 0.75 },
  950: { l: 0.34, c: 0.6 },
};
/** …and text in the brand colour becomes this light shade in dark mode. */
const DARK_TEXT_L = 0.83;

/** The dark-mode shade scale for a colour. */
export function brandScaleDark(hex: string | null | undefined, fallback = DEFAULT_PRIMARY): Scale {
  const source = hex && HEX_COLOR.test(hex) ? hex : fallback;
  const { c, h } = rgbToOklch(hexToRgb(source));
  const chroma = Math.min(c, 0.2);
  const scale = {} as Scale;
  for (const shade of SHADES) scale[shade] = fit(DARK_STEPS[shade].l, chroma * DARK_STEPS[shade].c, h);
  return scale;
}

/**
 * The page's colour rules for a center: its own colours (light mode, only if chosen)
 * and the dark-mode brand shades (always, so dark mode works with the defaults too).
 * Dark mode is the `dark` class on <html>.
 */
export function brandCss(primary: string | null | undefined, secondary: string | null | undefined): string {
  const light = primary || secondary ? `:root:root{${brandCssVars(primary, secondary)}}` : "";
  const dark = brandScaleDark(primary, DEFAULT_PRIMARY);
  const source = primary && HEX_COLOR.test(primary) ? primary : DEFAULT_PRIMARY;
  const { c, h } = rgbToOklch(hexToRgb(source));
  const text = fit(DARK_TEXT_L, Math.min(c, 0.2) * 0.6, h);
  // Any text in the brand colour (links, labels, hover states) is lightened on dark backgrounds.
  return `${light}:root:root.dark{${SHADES.map((n) => `--color-brand-${n}:${dark[n]};`).join("")}}` +
    `:root.dark :is([class*=" text-brand-"],[class^="text-brand-"],[class*=":text-brand-"]){color:${text}}`;
}

/**
 * CSS custom properties for a center's brand: `--color-brand-*` (primary) and
 * `--color-accent-*` (secondary). Used by the dashboard and the website.
 */
export function brandCssVars(primary: string | null | undefined, secondary: string | null | undefined): string {
  const p = brandScale(primary, DEFAULT_PRIMARY);
  const s = brandScale(secondary, DEFAULT_SECONDARY);
  return SHADES.map((n) => `--color-brand-${n}:${p[n]};--color-accent-${n}:${s[n]};`).join("");
}
