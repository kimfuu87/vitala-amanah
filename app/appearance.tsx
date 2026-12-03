"use client";

import { Moon, Sun } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Theme = "light" | "dark" | "system";
type Appearance = { theme: Theme; largeText: boolean; reduceMotion: boolean };
const defaults: Appearance = { theme: "system", largeText: false, reduceMotion: false };
const storageKey = "vitala-appearance";
const colorScheme = "(prefers-color-scheme: dark)";
const Context = createContext<{
  preferences: Appearance;
  dark: boolean;
  set: (preferences: Partial<Appearance>) => void;
} | null>(null);

function resolveDark(theme: Theme) {
  return theme === "dark" || (theme === "system" && matchMedia(colorScheme).matches);
}

function readPreferences(): Appearance {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? "{}") ?? {};
    return {
      theme: value.theme === "dark" || value.theme === "light" ? value.theme : "system",
      largeText: value.largeText === true,
      reduceMotion: value.reduceMotion === true,
    };
  } catch {
    return defaults;
  }
}

function paint(preferences: Appearance) {
  const dark = resolveDark(preferences.theme);
  const root = document.documentElement;
  root.dataset.theme = dark ? "dark" : "light";
  root.classList.toggle("large-text", preferences.largeText);
  root.classList.toggle("reduce-motion", preferences.reduceMotion);
  return dark;
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(defaults);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const refresh = () => {
      const preferences = readPreferences();
      setPreferences(preferences);
      setDark(paint(preferences));
    };
    const scheme = matchMedia(colorScheme);
    const whenOtherTabChanges = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) refresh();
    };
    refresh();
    scheme.addEventListener("change", refresh);
    window.addEventListener("storage", whenOtherTabChanges);
    return () => {
      scheme.removeEventListener("change", refresh);
      window.removeEventListener("storage", whenOtherTabChanges);
    };
  }, []);

  function set(changes: Partial<Appearance>) {
    const next = { ...preferences, ...changes };
    setPreferences(next);
    setDark(paint(next));
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* The current tab still applies the preference. */ }
  }

  return <Context.Provider value={{ preferences, dark, set }}>{children}</Context.Provider>;
}

function useAppearance() {
  const appearance = useContext(Context);
  if (!appearance) throw new Error("AppearanceProvider is missing");
  return appearance;
}

export function ThemeSwitch() {
  const { dark, set } = useAppearance();
  const label = dark ? "Switch to light theme" : "Switch to dark theme";
  return <button type="button" className="theme-switch" aria-label={label} title={label}
    onClick={() => set({ theme: dark ? "light" : "dark" })}>
    <Sun className="theme-sun" aria-hidden="true" size={19} /><Moon className="theme-moon" aria-hidden="true" size={19} />
  </button>;
}

export function AppearanceSettings() {
  const { preferences, set } = useAppearance();
  return <section className="panel appearance-settings" aria-labelledby="appearance-title">
    <div><h2 id="appearance-title">Appearance</h2><p>These preferences apply to this browser.</p></div>
    <fieldset>
      <legend>Theme</legend>
      <div className="appearance-options">{(["light", "dark", "system"] as const).map(theme => <label key={theme}>
        <input type="radio" name="appearance-theme" value={theme} checked={preferences.theme === theme}
          onChange={() => set({ theme })} />
        <span>{theme === "system" ? "Follow device" : theme === "light" ? "Light" : "Dark"}</span>
      </label>)}</div>
    </fieldset>
    <label className="appearance-toggle"><span><b>Larger text</b><small>Increase reading size across the organiser.</small></span>
      <input type="checkbox" checked={preferences.largeText} onChange={event => set({ largeText: event.target.checked })} /></label>
    <label className="appearance-toggle"><span><b>Reduce motion</b><small>Minimise animated transitions.</small></span>
      <input type="checkbox" checked={preferences.reduceMotion} onChange={event => set({ reduceMotion: event.target.checked })} /></label>
  </section>;
}
