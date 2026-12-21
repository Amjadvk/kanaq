import type { Settings } from "../shared/types";

const COLORS = { light: "#8E1F1E", dark: "#2A0B0D" };

export function applyTheme(theme: Settings["theme"]) {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
  try {
    localStorage.setItem("kq-theme", theme);
  } catch {
    /* theme still applies for this visit */
  }
  // Keep the iOS status bar in the cloth colour of the theme being shown.
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    if (theme === "system") m.content = m.media.includes("dark") ? COLORS.dark : COLORS.light;
    else m.content = dark ? COLORS.dark : COLORS.light;
  });
}
