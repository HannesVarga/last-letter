import { useEffect } from 'react'

/** Keeps the game in the part of the screen that a phone's keyboard leaves free. Not every browser does that by itself. */
export function useAppHeight(playing: boolean) {
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('playing', playing)
    const view = window.visualViewport
    if (!playing || !view) return
    const fit = () => {
      root.style.setProperty('--app', `${Math.round(view.height * view.scale)}px`)
      // Safari moves the page up to show the field, which is in view already.
      if (view.scale === 1 && scrollY) scrollTo(0, 0)
    }
    fit()
    view.addEventListener('resize', fit)
    return () => {
      view.removeEventListener('resize', fit)
      root.style.removeProperty('--app')
    }
  }, [playing])
}
