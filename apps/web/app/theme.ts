import { createTheme, lightDark } from "pitlane/theme";
import * as s from "pitlane/theme/schema";

/** The self-hosted dashboard palette, from packages/dashboard/src/theme.css. */
export const { token: t, Theme } = createTheme({
  schema: {
    color: s.color(),
    spacing: s.scale(),
    radius: s.dimension(),
    font: s.font.family(),
    shadow: s.shadow(),
  },
  tokens: {
    color: {
      panel: lightDark("#f3f3f1", "#161614"),
      frame: lightDark("#ffffff", "#111110"),
      text: lightDark("#151515", "#f4f4f2"),
      secondary: lightDark("#3f3f3c", "#d6d6d1"),
      muted: lightDark("#6b6b66", "#a3a39c"),
      faint: lightDark("#8e8e88", "#8a8a84"),
      border: lightDark("#e7e7e4", "#2c2c2a"),
      hover: lightDark("#f1f1ef", "#222220"),
      field: lightDark("#ffffff", "#1b1b19"),
      accent: lightDark("#1c4bb0", "#8eb0ff"),
      accentText: lightDark("#ffffff", "#0d1b3d"),
      green: lightDark("#15803d", "#4ade80"),
      red: lightDark("#b42318", "#fca5a5"),
      amber: lightDark("#b45309", "#fbbf24"),
      inverse: lightDark("#151515", "#f4f4f2"),
      inverseText: lightDark("#ffffff", "#151515"),
    },
    spacing: "0.25rem",
    radius: { sm: "0.375rem", md: "0.625rem", full: "999px" },
    font: {
      sans: "Inter, ui-sans-serif, system-ui, sans-serif",
      mono: "ui-monospace, SFMono-Regular, Menlo, monospace",
    },
    shadow: {
      card: "rgb(0 0 0 / 0.06) 0 1px 2px, rgb(0 0 0 / 0.08) 0 0 0 1px",
      pop: "rgb(0 0 0 / 0.08) 0 12px 40px -12px, rgb(0 0 0 / 0.06) 0 0 0 1px",
    },
  },
});

export type Appearance = "light" | "dark" | "system";

const APPEARANCE_KEY = "openinary-appearance";

export function readAppearance(): Appearance {
  const stored = localStorage.getItem(APPEARANCE_KEY);
  return stored === "light" || stored === "dark" || stored === "system" ? stored : "system";
}

/** Pins light-dark() tokens. System leaves the choice to the browser. */
export function applyAppearance(mode: Appearance) {
  localStorage.setItem(APPEARANCE_KEY, mode);
  document.documentElement.style.colorScheme = mode === "system" ? "light dark" : mode;
}
