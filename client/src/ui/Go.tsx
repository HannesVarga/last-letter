import { Fit } from './Fit.tsx'

/** The one thing to do next, as wide as the screen. */
export function Go({ children, tone, disabled, onClick }: { children: string; tone: number; disabled?: boolean; onClick?: () => void }) {
  return (
    <button type={onClick ? 'button' : 'submit'} className={`go c${tone}`} disabled={disabled} onClick={onClick}>
      <Fit text={children} />
    </button>
  )
}
