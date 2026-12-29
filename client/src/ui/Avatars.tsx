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

/** Player 3: an orange one-eyed monster with stubby horns and a crooked tooth. */
function Monster() {
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true">
      <g stroke={INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M27 27C20 22 17 14 20 8c6 1 13 6 16 13M69 27c7-5 10-13 7-19-6 1-13 6-16 13" fill="#FAF7FF" />
        <path d="M48 19c23 0 35 14 35 35v29c0 5-6 6-9 2l-3-4-6 6c-3 3-6 2-8-1l-3-4-6 6-6-6-3 4c-2 3-5 4-8 1l-6-6-3 4c-3 4-9 3-9-2V54c0-21 12-35 35-35Z" fill="#FFAC52" />
        <circle cx="48" cy="44" r="15" fill="#FAF7FF" />
        <path d="M33 66c9 7 21 7 30 0" fill="none" />
        <path d="m40 69.500 1.500 6 5-4.500" fill="#FAF7FF" strokeWidth="3" />
      </g>
      <circle cx="50" cy="45" r="7.500" fill={INK} /><circle cx="52.500" cy="42" r="2.500" fill="#FAF7FF" />
      <path d="M21 46c1-7 4-12 9-15" stroke="#FFD9AE" strokeWidth="4" strokeLinecap="round" fill="none" />
      <circle cx="25" cy="62" r="3.500" fill="#E07F1F" /><circle cx="71" cy="62" r="3.500" fill="#E07F1F" /><circle cx="73" cy="53" r="2.500" fill="#E07F1F" />
    </svg>
  )
}

/** Player 4: a cheerful blue robot with a screen for a face. */
function Robot() {
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true">
      <g stroke={INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M30 20 24 9M66 20l6-11" fill="none" />
        <circle cx="23" cy="8" r="4.500" fill="#FF637D" /><circle cx="73" cy="8" r="4.500" fill="#FF637D" />
        <path d="M14 42H9c-3 0-4 2-4 5v14c0 3 1 5 4 5h5M82 42h5c3 0 4 2 4 5v14c0 3-1 5-4 5h-5" fill="#3FA9DE" />
        <rect x="13" y="20" width="70" height="66" rx="17" fill="#7FD6FF" />
        <rect x="22" y="32" width="52" height="33" rx="11" fill={INK} />
        <path d="M37 75h22" fill="none" />
      </g>
      <path d="M31 50c1-6 9-6 10 0M55 50c1-6 9-6 10 0" stroke="#99E649" strokeWidth="4.500" strokeLinecap="round" fill="none" />
      <path d="M42 56c3 4 9 4 12 0" stroke="#99E649" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M23 27c3-2 6-2.500 10-2.500" stroke="#D5F2FF" strokeWidth="4" strokeLinecap="round" fill="none" />
      <circle cx="24" cy="75" r="3" fill="#3FA9DE" /><circle cx="72" cy="75" r="3" fill="#3FA9DE" />
    </svg>
  )
}

const FACES = [Alien, Cat, Monster, Robot]

export function Avatar({ seat, className = '' }: { seat: Seat; className?: string }) {
  const Face = FACES[seat]
  return <span className={`avatar avatar-${seat} ${className}`}><Face /></span>
}
