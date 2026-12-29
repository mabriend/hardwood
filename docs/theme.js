// Loaded before first paint to avoid flashing the wrong theme.
try {
  const t = localStorage.getItem('theme');
  if (t) document.documentElement.dataset.theme = t;
} catch { /* storage unavailable */ }
