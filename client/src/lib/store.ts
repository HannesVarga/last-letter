/** localStorage that keeps working when storage is blocked. */
const PREFIX = 'last-letter:'

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // Private browsing or full storage: the setting just is not remembered.
  }
}

/** The theme is stored as plain text because theme.js reads it before the app. */
export function loadTheme(): 'dark' | 'light' {
  try {
    return localStorage.getItem(`${PREFIX}theme`) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function saveTheme(theme: 'dark' | 'light') {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#ECE6FF' : '#181733')
  try {
    localStorage.setItem(`${PREFIX}theme`, theme)
  } catch {
    // See save().
  }
}
