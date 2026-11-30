import { useQuery } from "@tanstack/react-query";
import { useEffect, type CSSProperties } from "react";
import { brandScale, DEFAULT_PRIMARY, DEFAULT_SECONDARY, SHADES } from "@mc/shared";
import { api } from "./api";

const STYLE_ID = "center-brand";

/**
 * Applies the center's brand colours to the whole dashboard by overriding the
 * `--color-brand-*` and `--color-accent-*` variables Tailwind's classes read.
 * Without chosen colours, the stylesheet defaults (teal and slate) stay.
 */
export function BrandStyle({ enabled }: { enabled: boolean }) {
  const settings = useQuery({ queryKey: ["center", "settings"], queryFn: api.center.settings, enabled });
  const center = enabled ? settings.data?.center : undefined;
  const primary = center?.brandPrimary ?? null;
  const secondary = center?.brandSecondary ?? null;

  useEffect(() => {
    const existing = document.getElementById(STYLE_ID);
    if (!primary && !secondary) {
      existing?.remove();
      return;
    }
    const el = existing ?? Object.assign(document.createElement("style"), { id: STYLE_ID });
    el.textContent = `:root:root{${cssText(brandVars(primary, secondary))}}`;
    if (!existing) document.head.appendChild(el);
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", brandScale(primary)[700]);
  }, [primary, secondary]);

  return null;
}

/** Brand variables as a style object, e.g. to preview colours on part of a page. */
export function brandVars(primary: string | null, secondary: string | null): CSSProperties {
  const p = brandScale(primary, DEFAULT_PRIMARY);
  const s = brandScale(secondary, DEFAULT_SECONDARY);
  const vars: Record<string, string> = {};
  for (const n of SHADES) {
    if (primary) vars[`--color-brand-${n}`] = p[n];
    if (secondary) vars[`--color-accent-${n}`] = s[n];
  }
  return vars as CSSProperties;
}

const cssText = (vars: CSSProperties) =>
  Object.entries(vars)
    .map(([k, v]) => `${k}:${String(v)};`)
    .join("");
