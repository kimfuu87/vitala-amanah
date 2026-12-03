// Run before the first paint so saved preferences apply on a direct page load.
export const appearanceScript = `(() => {
  const root = document.documentElement;
  const systemDark = matchMedia("(prefers-color-scheme: dark)").matches;
  let preferences = {};
  try { preferences = JSON.parse(localStorage.getItem("vitala-appearance") || "{}") || {}; } catch {}
  root.dataset.theme = preferences.theme === "dark" || (preferences.theme !== "light" && systemDark) ? "dark" : "light";
  root.classList.toggle("large-text", preferences.largeText === true);
  root.classList.toggle("reduce-motion", preferences.reduceMotion === true);
})();`;
