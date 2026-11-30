import { useQuery } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore, type CSSProperties } from "react";
import { brandCss, brandScale, brandScaleDark, DEFAULT_PRIMARY, DEFAULT_SECONDARY, SHADES } from "@mc/shared";
import { api } from "./api";
import { useI18n } from "./i18n";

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
    const el = existing ?? Object.assign(document.createElement("style"), { id: STYLE_ID });
    // Light-mode colours only when chosen; dark-mode brand shades always.
    el.textContent = brandCss(primary, secondary);
    if (!existing) document.head.appendChild(el);
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", brandScale(primary)[700]);
  }, [primary, secondary]);

  return null;
}

/** Brand variables as a style object, e.g. to preview colours on part of a page (light or dark shades). */
export function brandVars(primary: string | null, secondary: string | null, dark = false): CSSProperties {
  const p = dark ? brandScaleDark(primary, DEFAULT_PRIMARY) : brandScale(primary, DEFAULT_PRIMARY);
  const s = brandScale(secondary, DEFAULT_SECONDARY);
  const vars: Record<string, string> = {};
  for (const n of SHADES) {
    if (primary || dark) vars[`--color-brand-${n}`] = p[n];
    if (secondary) vars[`--color-accent-${n}`] = s[n];
  }
  return vars as CSSProperties;
}

/** True while dark mode is on (re-renders when the mode changes). */
export function useIsDark(): boolean {
  useThemeMode();
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
}

// ---------------------------------------------------------------- light / dark

export type ThemeMode = "auto" | "light" | "dark";
const MODE_KEY = "mc.theme";
const listeners = new Set<() => void>();

function readMode(): ThemeMode {
  try {
    const v = localStorage.getItem(MODE_KEY);
    if (v === "light" || v === "dark") return v;
  } catch {
    /* storage unavailable */
  }
  return "auto";
}

function applyMode(mode: ThemeMode) {
  const dark = mode === "dark" || (mode === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function setThemeMode(mode: ThemeMode) {
  try {
    if (mode === "auto") localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, mode);
  } catch {
    /* storage unavailable: applies until reload */
  }
  applyMode(mode);
  listeners.forEach((l) => l());
}

// Follow the device setting while in automatic mode.
if (typeof window !== "undefined") {
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyMode(readMode()));
}

export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    readMode,
    () => "auto",
  );
}

const NEXT: Record<ThemeMode, ThemeMode> = { auto: "light", light: "dark", dark: "auto" };

/** Header button: Automatic → Light → Dark. */
export function ThemeSwitch() {
  const { t } = useI18n();
  const mode = useThemeMode();
  const label = t(`theme.${mode}`);
  return (
    <button
      type="button"
      onClick={() => setThemeMode(NEXT[mode])}
      title={label}
      aria-label={label}
      className="rounded-md p-2 text-slate-600 hover:bg-slate-100"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        {mode === "light" && (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        )}
        {mode === "dark" && <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />}
        {mode === "auto" && (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 3v18" />
            <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
          </>
        )}
      </svg>
    </button>
  );
}
