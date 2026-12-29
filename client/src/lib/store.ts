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

export type Theme = 'day' | 'night'

/** Stored as plain text because theme.js reads it before the app. */
export function loadTheme(): Theme {
  try {
    return localStorage.getItem(`${PREFIX}look`) === 'night' ? 'night' : 'day'
  } catch {
    return 'day'
  }
}

export function saveTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(`${PREFIX}look`, theme)
  } catch {
    // See save().
  }
}
