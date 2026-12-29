/** The script this page runs, whose name changes with every version. */
const scriptIn = (html: ParentNode) => html.querySelector('script[type="module"][src]')?.getAttribute('src') ?? null

/** Whether the server has a newer version than this page. Offline, or when in doubt, it does not. */
export async function isOutdated(): Promise<boolean> {
  try {
    // The service worker answers '/' with the copy it saved for offline use, but it has none of this.
    const res = await fetch('/?latest', { cache: 'no-store' })
    if (!res.ok) return false
    const theirs = scriptIn(new DOMParser().parseFromString(await res.text(), 'text/html'))
    const ours = scriptIn(document)
    return !!theirs && !!ours && theirs !== ours
  } catch {
    return false
  }
}
