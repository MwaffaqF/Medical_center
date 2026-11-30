import { describe, expect, it } from "vitest";
import { brandCssVars, brandScale, contrast, DEFAULT_PRIMARY, isLightColor, SHADES } from "../src/brand";

const lum = (hex: string) => contrast(hex, "#000000");

describe("brand colours", () => {
  it("builds a scale from light to dark", () => {
    const scale = brandScale("#9ab5c8");
    for (let i = 1; i < SHADES.length; i++) {
      expect(lum(scale[SHADES[i]!])).toBeLessThan(lum(scale[SHADES[i - 1]!]));
    }
    expect(Object.values(scale).every((v) => /^#[0-9a-f]{6}$/.test(v))).toBe(true);
  });

  it("keeps white text readable on the 700 shade, even for pale or bright colours", () => {
    for (const hex of ["#9ab5c8", "#ffff00", "#00ff00", "#f5f5f5", "#ff69b4", "#0d9488", "#000000"]) {
      expect(contrast(brandScale(hex)[700], "#ffffff")).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the hue of the chosen colour", () => {
    const blue = brandScale("#2563eb")[700];
    const [r, , b] = [1, 3, 5].map((i) => parseInt(blue.slice(i, i + 2), 16)) as [number, number, number];
    expect(b).toBeGreaterThan(r);
  });

  it("falls back to the default colour for invalid input", () => {
    expect(brandScale("not-a-colour")).toEqual(brandScale(DEFAULT_PRIMARY));
    expect(brandScale(null)).toEqual(brandScale(DEFAULT_PRIMARY));
  });

  it("flags pale colours", () => {
    expect(isLightColor("#9ab5c8")).toBe(true);
    expect(isLightColor("#0f766e")).toBe(false);
  });

  it("writes CSS variables for both colours", () => {
    const css = brandCssVars("#9ab5c8", "#4d4d4d");
    expect(css).toContain("--color-brand-700:#");
    expect(css).toContain("--color-accent-900:#");
    expect(css.split(";").filter(Boolean)).toHaveLength(SHADES.length * 2);
  });
});

describe("dark mode brand colours", () => {
  it("turns tints dark and text shades light", async () => {
    const { brandScaleDark } = await import("../src/brand");
    const d = brandScaleDark("#9ab5c8");
    expect(contrast(d[50], "#000000")).toBeLessThan(3);
    // Buttons keep white text readable in dark mode too.
    expect(contrast(d[700], "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  it("always includes dark-mode rules, and light rules only for chosen colours", async () => {
    const { brandCss } = await import("../src/brand");
    expect(brandCss(null, null)).not.toContain(":root:root{");
    expect(brandCss(null, null)).toContain(":root:root.dark{--color-brand-50:");
    expect(brandCss("#9ab5c8", null)).toContain(":root:root{--color-brand-50:");
    // Brand-coloured text is lightened in dark mode.
    const light = /\{color:(#[0-9a-f]{6})\}/.exec(brandCss("#9ab5c8", null))![1]!;
    expect(contrast(light, "#111a2c")).toBeGreaterThanOrEqual(7);
  });
});
