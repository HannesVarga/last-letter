import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Cross } from './Icons.tsx'

interface Props {
  title: string
  children: ReactNode
  /** Omit when the popup needs an answer and cannot just be closed. */
  onClose?: () => void
  aside?: ReactNode
  wide?: boolean
}

/** A modal built on <dialog>, which traps focus and handles Escape natively. */
export function Dialog({ title, children, onClose, aside, wide }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const el = ref.current
    const before = document.activeElement
    if (el && !el.open) {
      el.showModal()
      // Focus the marked control, or the heading: never a button by accident,
      // since a stray Enter could then accept an answer or end the game.
      ;(el.querySelector<HTMLElement>('[data-focus]') ?? el.querySelector('h2'))?.focus()
    }
    return () => {
      el?.close()
      // Browsers only go back to the button that opened it when the popup closes before it is removed.
      if (before instanceof HTMLElement && before.isConnected && (!document.activeElement || document.activeElement === document.body)) before.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={`dialog ${wide ? 'dialog-wide' : ''}`}
      aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onClose?.() }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose?.() }}
    >
      <div className="dialog-body">
        <header className="dialog-head">
          <h2 id={id} tabIndex={-1}>{title}</h2>
          {aside}
          {onClose && <button type="button" className="icon-button plain" onClick={onClose} aria-label="Close"><Cross /></button>}
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function Confirm({ title, children, yes, no, onYes, onNo }: { title: string; children: ReactNode; yes: string; no: string; onYes: () => void; onNo: () => void }) {
  return (
    <Dialog title={title} onClose={onNo}>
      <p>{children}</p>
      <div className="row end">
        <button type="button" className="button quiet" onClick={onNo} data-focus>{no}</button>
        <button type="button" className="button danger" onClick={onYes}>{yes}</button>
      </div>
    </Dialog>
  )
}
