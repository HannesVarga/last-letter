// Runs before the first paint so a saved light theme does not flash dark.
try {
  if (localStorage.getItem('last-letter:theme') === 'light') document.documentElement.dataset.theme = 'light'
} catch {}
