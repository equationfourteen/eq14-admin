export type AdminPalettePreset =
  | "cobalt"
  | "indigo"
  | "emerald"
  | "obsidian"
  | "pure-white"
  | "pure-black";

export type FixedThemeMode = "dynamic" | "pure-white" | "pure-black";

export interface DynamicThemeTokens {
  hue: number;
  secondaryHue: number;
  highlightHue: number;
  label: string;
  swatches: [string, string, string];
  isDarkSurface: boolean;
  vars: Record<string, string>;
}

const HARMONY_MODES: { label: string; offset: number; railShift: number }[] = [
  { label: "Analogous Flow", offset: 34, railShift: -12 },
  { label: "Split Complement", offset: 148, railShift: 18 },
  { label: "Triadic Harmony", offset: 118, railShift: -20 },
  { label: "Chromatic Contrast", offset: 205, railShift: 14 },
  { label: "Aurora Triad", offset: 268, railShift: -16 },
  { label: "Solar Complement", offset: 172, railShift: 22 },
];

export const PRESET_ANCHORS: {
  id: AdminPalettePreset;
  name: string;
  mode: FixedThemeMode;
  seedStep: number;
  swatches: [string, string, string];
}[] = [
  {
    id: "cobalt",
    name: "Cobalt",
    mode: "dynamic",
    seedStep: 0,
    swatches: ["#081226", "#0369A1", "#FFCA20"],
  },
  {
    id: "indigo",
    name: "Indigo",
    mode: "dynamic",
    seedStep: 1,
    swatches: ["#13112E", "#4F46E5", "#22D3EE"],
  },
  {
    id: "emerald",
    name: "Emerald",
    mode: "dynamic",
    seedStep: 4,
    swatches: ["#061D18", "#047857", "#F59E0B"],
  },
  {
    id: "obsidian",
    name: "Amber",
    mode: "dynamic",
    seedStep: 7,
    swatches: ["#141210", "#B45309", "#FACC15"],
  },
  {
    id: "pure-white",
    name: "Pure White",
    mode: "pure-white",
    seedStep: 0,
    swatches: ["#FFFFFF", "#E2E8F0", "#0F172A"],
  },
  {
    id: "pure-black",
    name: "Pure Black",
    mode: "pure-black",
    seedStep: 0,
    swatches: ["#000000", "#18181B", "#FFFFFF"],
  },
];

function wrapHue(h: number): number {
  return ((Math.round(h) % 360) + 360) % 360;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function hslToRgb(h: number, sPct: number, lPct: number): [number, number, number] {
  const s = clamp(sPct, 0, 100) / 100;
  const l = clamp(lPct, 0, 100) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [Math.round(255 * f(0)), Math.round(255 * f(8)), Math.round(255 * f(4))];
}

function rgbStr(h: number, s: number, l: number, alpha?: number): string {
  const [r, g, b] = hslToRgb(wrapHue(h), s, l);
  if (typeof alpha === "number") {
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgb(${r}, ${g}, ${b})`;
}

function lightModeAccentLightness(h: number): number {
  const deg = wrapHue(h);
  if (deg >= 42 && deg <= 185) return 32;
  if (deg > 185 && deg <= 220) return 36;
  return 43;
}

function darkBtnLightness(h: number): number {
  const deg = wrapHue(h);
  if (deg >= 42 && deg <= 185) return 34;
  return 40;
}

function getHueFamilyName(h: number): string {
  const deg = wrapHue(h);
  if (deg < 18 || deg >= 345) return "Crimson";
  if (deg < 42) return "Amber";
  if (deg < 72) return "Gold";
  if (deg < 135) return "Emerald";
  if (deg < 175) return "Teal";
  if (deg < 205) return "Cyan";
  if (deg < 235) return "Cobalt";
  if (deg < 268) return "Indigo";
  if (deg < 298) return "Violet";
  if (deg < 328) return "Plum";
  return "Rose";
}

function buildFixedMonochromeTheme(mode: "pure-white" | "pure-black"): DynamicThemeTokens {
  if (mode === "pure-white") {
    return {
      hue: 0,
      secondaryHue: 0,
      highlightHue: 0,
      label: "Pure White",
      swatches: ["#FFFFFF", "#E2E8F0", "#0F172A"],
      isDarkSurface: false,
      vars: {
        "--eq-canvas": "#ffffff",
        "--eq-canvas-glow-1": "rgba(255, 255, 255, 0)",
        "--eq-canvas-glow-2": "rgba(255, 255, 255, 0)",
        "--eq-surface": "#ffffff",
        "--eq-surface-muted": "#f8fafc",
        "--eq-header-bg": "rgba(255, 255, 255, 0.96)",
        "--eq-border": "#e2e8f0",
        "--eq-border-strong": "#cbd5e1",
        "--eq-ink": "#0f172a",
        "--eq-ink-muted": "#475569",
        "--eq-ink-subtle": "#64748b",
        "--eq-rail": "#ffffff",
        "--eq-rail-deep": "#f8fafc",
        "--eq-rail-elevated": "#f1f5f9",
        "--eq-rail-glow": "rgba(255, 255, 255, 0)",
        "--eq-rail-ink": "#0f172a",
        "--eq-rail-muted": "#475569",
        "--eq-rail-border": "#e2e8f0",
        "--eq-rail-active-bg": "rgba(15, 23, 42, 0.07)",
        "--eq-rail-hover-bg": "rgba(15, 23, 42, 0.04)",
        "--eq-rail-badge-bg": "rgba(15, 23, 42, 0.08)",
        "--eq-rail-badge-text": "#0f172a",
        "--eq-accent": "#0f172a",
        "--eq-accent-soft": "rgba(15, 23, 42, 0.07)",
        "--eq-accent-ring": "rgba(15, 23, 42, 0.16)",
        "--eq-secondary": "#334155",
        "--eq-gold": "#0f172a",
        "--eq-btn-from": "#0f172a",
        "--eq-btn-to": "#1e293b",
        "--eq-btn-hover-from": "#1e293b",
        "--eq-btn-hover-to": "#334155",
        "--eq-btn-text": "#ffffff",
      },
    };
  }

  return {
    hue: 0,
    secondaryHue: 0,
    highlightHue: 0,
    label: "Pure Black",
    swatches: ["#000000", "#18181B", "#FFFFFF"],
    isDarkSurface: true,
    vars: {
      "--eq-canvas": "#000000",
      "--eq-canvas-glow-1": "rgba(0, 0, 0, 0)",
      "--eq-canvas-glow-2": "rgba(0, 0, 0, 0)",
      "--eq-surface": "#0a0a0c",
      "--eq-surface-muted": "#141418",
      "--eq-header-bg": "rgba(0, 0, 0, 0.94)",
      "--eq-border": "#222228",
      "--eq-border-strong": "#34343d",
      "--eq-ink": "#ffffff",
      "--eq-ink-muted": "#cbd5e1",
      "--eq-ink-subtle": "#94a3b8",
      "--eq-rail": "#000000",
      "--eq-rail-deep": "#050507",
      "--eq-rail-elevated": "#121216",
      "--eq-rail-glow": "rgba(0, 0, 0, 0)",
      "--eq-rail-ink": "#ffffff",
      "--eq-rail-muted": "#a1a1aa",
      "--eq-rail-border": "rgba(255, 255, 255, 0.1)",
      "--eq-rail-active-bg": "rgba(255, 255, 255, 0.12)",
      "--eq-rail-hover-bg": "rgba(255, 255, 255, 0.06)",
      "--eq-rail-badge-bg": "rgba(255, 255, 255, 0.12)",
      "--eq-rail-badge-text": "#f4f4f5",
      "--eq-accent": "#f4f4f5",
      "--eq-accent-soft": "rgba(255, 255, 255, 0.1)",
      "--eq-accent-ring": "rgba(255, 255, 255, 0.22)",
      "--eq-secondary": "#a1a1aa",
      "--eq-gold": "#ffffff",
      "--eq-btn-from": "#27272a",
      "--eq-btn-to": "#18181b",
      "--eq-btn-hover-from": "#3f3f46",
      "--eq-btn-hover-to": "#27272a",
      "--eq-btn-text": "#ffffff",
    },
  };
}

export function buildThemeForStep(
  step: number,
  darkTheme: boolean,
  fixedMode: FixedThemeMode = "dynamic"
): DynamicThemeTokens {
  if (fixedMode === "pure-white" || fixedMode === "pure-black") {
    return buildFixedMonochromeTheme(fixedMode);
  }

  const safeStep = Number.isFinite(step) ? Math.max(0, Math.floor(step)) : 0;

  const primaryHue =
    safeStep === 0
      ? 202
      : safeStep === 1
        ? 243
        : safeStep === 4
          ? 160
          : safeStep === 7
            ? 32
            : wrapHue(202 + safeStep * 137.508);

  const harmony = HARMONY_MODES[safeStep % HARMONY_MODES.length];
  const secondaryHue =
    safeStep === 0
      ? 182
      : safeStep === 1
        ? 192
        : safeStep === 4
          ? 199
          : safeStep === 7
            ? 202
            : wrapHue(primaryHue + harmony.offset);

  const highlightHue =
    safeStep === 0 ? 45 : wrapHue(primaryHue + (safeStep % 2 === 0 ? 158 : -148));

  const railHue = wrapHue(primaryHue + harmony.railShift);
  const railArc = ((secondaryHue - primaryHue + 540) % 360) - 180;
  const railDeepHue = wrapHue(primaryHue + railArc * 0.35);

  const primarySat = 74 + (safeStep % 4) * 5;
  const secondarySat = 70 + ((safeStep + 2) % 4) * 5;
  const railSat = safeStep === 7 ? 24 : 52 + (safeStep % 3) * 8;

  const accentL = lightModeAccentLightness(primaryHue);
  const secL = lightModeAccentLightness(secondaryHue);
  const dBtnL1 = darkBtnLightness(primaryHue);
  const dBtnL2 = darkBtnLightness(secondaryHue) + 4;

  const rail = rgbStr(railHue, railSat, darkTheme ? 6 : 9);
  const railDeep = rgbStr(railDeepHue, Math.max(railSat - 6, 18), darkTheme ? 12 : 16);
  const railElevated = rgbStr(railDeepHue, Math.max(railSat - 4, 20), darkTheme ? 17 : 21);
  const railGlow = rgbStr(primaryHue, 78, 56, 0.14);
  const gold = rgbStr(highlightHue, 92, darkTheme ? 62 : 56);
  const label = `${getHueFamilyName(primaryHue)} × ${getHueFamilyName(secondaryHue)}`;

  if (darkTheme) {
    const accent = rgbStr(primaryHue, clamp(primarySat + 6, 70, 92), 66);
    const secondary = rgbStr(secondaryHue, clamp(secondarySat + 4, 68, 90), 62);

    return {
      hue: primaryHue,
      secondaryHue,
      highlightHue,
      label,
      swatches: [rail, accent, gold],
      isDarkSurface: true,
      vars: {
        "--eq-canvas": rgbStr(primaryHue, 40, 6.5),
        "--eq-canvas-glow-1": rgbStr(primaryHue, 78, 56, 0.1),
        "--eq-canvas-glow-2": rgbStr(secondaryHue, 74, 54, 0.06),
        "--eq-surface": rgbStr(primaryHue, 36, 11),
        "--eq-surface-muted": rgbStr(primaryHue, 34, 15.5),
        "--eq-header-bg": rgbStr(primaryHue, 40, 10, 0.92),
        "--eq-border": rgbStr(primaryHue, 30, 22),
        "--eq-border-strong": rgbStr(primaryHue, 28, 31),
        "--eq-ink": "#f8fafc",
        "--eq-ink-muted": "#cbd5e1",
        "--eq-ink-subtle": "#94a3b8",
        "--eq-rail": rail,
        "--eq-rail-deep": railDeep,
        "--eq-rail-elevated": railElevated,
        "--eq-rail-glow": railGlow,
        "--eq-rail-ink": "#f8fafc",
        "--eq-rail-muted": "#94a3b8",
        "--eq-rail-border": "rgba(255, 255, 255, 0.1)",
        "--eq-rail-active-bg": "rgba(255, 255, 255, 0.12)",
        "--eq-rail-hover-bg": "rgba(255, 255, 255, 0.06)",
        "--eq-rail-badge-bg": "rgba(255, 255, 255, 0.12)",
        "--eq-rail-badge-text": "#e2e8f0",
        "--eq-accent": accent,
        "--eq-accent-soft": rgbStr(primaryHue, 80, 60, 0.14),
        "--eq-accent-ring": rgbStr(primaryHue, 80, 60, 0.25),
        "--eq-secondary": secondary,
        "--eq-gold": gold,
        "--eq-btn-from": rgbStr(primaryHue, 72, dBtnL1),
        "--eq-btn-to": rgbStr(secondaryHue, 74, dBtnL2),
        "--eq-btn-hover-from": rgbStr(primaryHue, 74, dBtnL1 + 4),
        "--eq-btn-hover-to": rgbStr(secondaryHue, 76, dBtnL2 + 4),
        "--eq-btn-text": "#ffffff",
      },
    };
  }

  const accent = rgbStr(primaryHue, primarySat, accentL);
  const secondary = rgbStr(secondaryHue, secondarySat, secL);

  return {
    hue: primaryHue,
    secondaryHue,
    highlightHue,
    label,
    swatches: [rail, accent, gold],
    isDarkSurface: false,
    vars: {
      "--eq-canvas": rgbStr(primaryHue, 50, 94.6),
      "--eq-canvas-glow-1": rgbStr(primaryHue, 74, 52, 0.09),
      "--eq-canvas-glow-2": rgbStr(secondaryHue, 72, 54, 0.06),
      "--eq-surface": rgbStr(primaryHue, 38, 99.4),
      "--eq-surface-muted": rgbStr(primaryHue, 46, 96.5),
      "--eq-header-bg": rgbStr(primaryHue, 54, 97.5, 0.92),
      "--eq-border": rgbStr(primaryHue, 36, 88.5),
      "--eq-border-strong": rgbStr(primaryHue, 30, 79),
      "--eq-ink": "#0f172a",
      "--eq-ink-muted": "#475569",
      "--eq-ink-subtle": "#64748b",
      "--eq-rail": rail,
      "--eq-rail-deep": railDeep,
      "--eq-rail-elevated": railElevated,
      "--eq-rail-glow": railGlow,
      "--eq-rail-ink": "#f8fafc",
      "--eq-rail-muted": "#94a3b8",
      "--eq-rail-border": "rgba(255, 255, 255, 0.1)",
      "--eq-rail-active-bg": "rgba(255, 255, 255, 0.12)",
      "--eq-rail-hover-bg": "rgba(255, 255, 255, 0.06)",
      "--eq-rail-badge-bg": "rgba(255, 255, 255, 0.12)",
      "--eq-rail-badge-text": "#e2e8f0",
      "--eq-accent": accent,
      "--eq-accent-soft": rgbStr(primaryHue, primarySat, 46, 0.11),
      "--eq-accent-ring": rgbStr(primaryHue, primarySat, 46, 0.2),
      "--eq-secondary": secondary,
      "--eq-gold": gold,
      "--eq-btn-from": rgbStr(railHue, clamp(railSat + 8, 28, 70), 15),
      "--eq-btn-to": rgbStr(primaryHue, clamp(primarySat - 4, 62, 86), accentL),
      "--eq-btn-hover-from": rgbStr(railHue, clamp(railSat + 10, 30, 72), 20),
      "--eq-btn-hover-to": rgbStr(primaryHue, clamp(primarySat, 66, 90), accentL + 4),
      "--eq-btn-text": "#ffffff",
    },
  };
}
