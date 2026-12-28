import type { Seat } from '../../../shared/engine.ts'

const INK = '#13112D'

/** Player 1: a smiling lime alien behind a dark visor. */
function Alien() {
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true">
      <g stroke={INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M48 22c-1-6 1-9 5-11" fill="none" />
        <circle cx="56" cy="10" r="5" fill="#FFAC52" />
        <path d="M14 50c-6-2-8 2-7 6s5 6 9 4M82 50c6-2 8 2 7 6s-5 6-9 4" fill="#7CC733" />
        <path d="M48 20c22 0 35 13 35 32 0 20-15 36-35 36S13 72 13 52c0-19 13-32 35-32Z" fill="#99E649" />
        <path d="M22 45c0-7 5-11 12-11h28c7 0 12 4 12 11s-5 13-13 13c-6 0-8-4-13-4s-7 4-13 4c-8 0-13-6-13-13Z" fill={INK} />
        <path d="M37 71c6 6 16 6 22 0" fill="none" />
      </g>
      <path d="M31 41c2-2 5-2 8-2M57 41c2-2 5-2 8-2" stroke="#AD91FF" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M24 34c4-6 10-9 16-10" stroke="#D3F7A4" strokeWidth="4" strokeLinecap="round" fill="none" />
      <circle cx="25" cy="66" r="4" fill="#7CC733" /><circle cx="71" cy="66" r="4" fill="#7CC733" />
    </svg>
  )
}

/** Player 2: a winking purple cat with a star on its cheek. */
function Cat() {
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true">
      <g stroke={INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 44 15 13c0-3 3-4 5-2l18 15M78 44l3-31c0-3-3-4-5-2L58 26" fill="#AD91FF" />
        <path d="M22 27l1-7 7 6M74 27l-1-7-7 6" fill="#FF9DB0" strokeWidth="3" />
        <path d="M48 23c22 0 36 12 36 32 0 19-15 32-36 32S12 74 12 55c0-20 14-32 36-32Z" fill="#AD91FF" />
        <path d="M43 62h10l-5 5-5-5Z" fill="#FF9DB0" strokeWidth="3" />
        <path d="M48 67c0 5-4 8-9 6M48 67c0 5 4 8 9 6" fill="none" />
        <path d="M58 51c4-5 11-5 15 0" fill="none" strokeWidth="5" />
        <path d="M6 57l12 2M7 69l11-3M90 57l-12 2M89 69l-11-3" fill="none" strokeWidth="3" />
      </g>
      <ellipse cx="32" cy="50" rx="7" ry="9" fill={INK} /><circle cx="34.500" cy="46.500" r="2.600" fill="#FAF7FF" />
      <path d="M41 30l2 5M48 28v6M55 30l-2 5" stroke="#7D5FE0" strokeWidth="4" strokeLinecap="round" />
      <path d="m72 62 2.400 5 5.500.7-4 3.800 1 5.400-4.900-2.600-4.800 2.600.9-5.400-4-3.800 5.500-.7 2.400-5Z" fill="#FFAC52" stroke={INK} strokeWidth="2.500" strokeLinejoin="round" />
    </svg>
  )
}

export function Avatar({ seat, className = '' }: { seat: Seat; className?: string }) {
  return <span className={`avatar avatar-${seat} ${className}`}>{seat === 0 ? <Alien /> : <Cat />}</span>
}
