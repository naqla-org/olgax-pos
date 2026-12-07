/**
 * Dynamic brand theming utilities for BusinessSettings (primaryColor + accentColor).
 * Computes accessible contrast foregrounds and produces CSS variables for both
 * light and dark themes.
 */

export const DEFAULT_PRIMARY_COLOR = "#0f2044";
export const DEFAULT_ACCENT_COLOR = "#f5c518";

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizeHexColor(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "");
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("")
  );
}

/** WCAG relative luminance in [0, 1]. */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

/** Returns high-contrast foreground (#ffffff or #0f172a) for a hex background. */
export function getContrastForeground(hex: string): string {
  return getRelativeLuminance(hex) > 0.42 ? "#0f172a" : "#ffffff";
}

/** Mix two hex colors by weight t in [0, 1] toward target. */
function mixHex(hex: string, targetHex: string, t: number): string {
  const a = hexToRgb(hex);
  const b = hexToRgb(targetHex);
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  );
}

export interface ComputedThemeTokens {
  light: Record<string, string>;
  dark: Record<string, string>;
  shared: Record<string, string>;
}

export function computeThemeTokens(
  rawPrimary?: string | null,
  rawAccent?: string | null
): ComputedThemeTokens {
  const primary = normalizeHexColor(rawPrimary, DEFAULT_PRIMARY_COLOR);
  const accent = normalizeHexColor(rawAccent, DEFAULT_ACCENT_COLOR);

  const primaryFg = getContrastForeground(primary);
  const accentFg = getContrastForeground(accent);

  // Dark mode primary: if user's primary is very dark, ensure buttons remain visible against dark card surfaces
  const darkPrimary =
    getRelativeLuminance(primary) < 0.12 ? accent : primary;
  const darkPrimaryFg = getContrastForeground(darkPrimary);

  const sidebarAccent =
    getRelativeLuminance(primary) > 0.5
      ? mixHex(primary, "#000000", 0.1)
      : mixHex(primary, "#ffffff", 0.12);
  const sidebarBorder =
    getRelativeLuminance(primary) > 0.5
      ? mixHex(primary, "#000000", 0.16)
      : mixHex(primary, "#ffffff", 0.16);

  return {
    light: {
      "--primary": primary,
      "--primary-foreground": primaryFg,
      "--accent": accent,
      "--accent-foreground": accentFg,
      "--ring": accent,
      "--chart-1": accent,
      "--chart-2": primary,
    },
    dark: {
      "--primary": darkPrimary,
      "--primary-foreground": darkPrimaryFg,
      "--accent": accent,
      "--accent-foreground": accentFg,
      "--ring": accent,
      "--chart-1": accent,
      "--chart-2": getRelativeLuminance(primary) < 0.12 ? mixHex(primary, "#ffffff", 0.45) : primary,
    },
    shared: {
      "--sidebar": primary,
      "--sidebar-foreground": primaryFg,
      "--sidebar-primary": accent,
      "--sidebar-primary-foreground": accentFg,
      "--sidebar-accent": sidebarAccent,
      "--sidebar-accent-foreground": primaryFg,
      "--sidebar-border": sidebarBorder,
      "--sidebar-ring": accent,
    },
  };
}

export function buildBrandingStylesheet(
  rawPrimary?: string | null,
  rawAccent?: string | null
): string {
  const tokens = computeThemeTokens(rawPrimary, rawAccent);
  const formatEntries = (obj: Record<string, string>) =>
    Object.entries(obj)
      .map(([k, v]) => `${k}: ${v};`)
      .join(" ");

  return `
    :root { ${formatEntries({ ...tokens.light, ...tokens.shared })} }
    .dark { ${formatEntries({ ...tokens.dark, ...tokens.shared })} }
  `;
}

/** Immediately update document branding stylesheet on the client after saving settings. */
export function applyThemeColorsToDocument(
  rawPrimary?: string | null,
  rawAccent?: string | null
): void {
  if (typeof document === "undefined") return;
  const css = buildBrandingStylesheet(rawPrimary, rawAccent);
  let styleEl = document.getElementById("olgax-branding-style");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "olgax-branding-style";
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = css;
}
