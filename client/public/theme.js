// Runs before the first paint, so the night version does not flash bright.
try {
  if (localStorage.getItem('last-letter:look') === 'night') document.documentElement.dataset.theme = 'night'
} catch {}
