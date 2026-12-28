// Chargé avant le rendu pour éviter un flash du mauvais thème.
try {
  const t = localStorage.getItem('theme');
  if (t) document.documentElement.dataset.theme = t;
} catch { /* stockage indisponible */ }
