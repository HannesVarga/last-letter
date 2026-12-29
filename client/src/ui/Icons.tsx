import type { ReactNode, SVGProps } from 'react'
import type { Category, Choice } from '../../../shared/pack.ts'
import type { ChaosId } from '../../../shared/settings.ts'

/** One drawing style for every icon: 24px grid, chunky round strokes. */
function icon(children: ReactNode) {
  return function Icon({ size = 24, ...props }: { size?: number } & SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
        {children}
      </svg>
    )
  }
}

export const Globe = icon(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3.800 6 3.800 9s-.8 6-3.800 9c-3-3-3.800-6-3.800-9S9 6 12 3Z" /></>)
export const Monitor = icon(<><rect x="3" y="4" width="18" height="12" rx="2.500" /><path d="M12 16v4M8 20h8" /></>)
export const Robot = icon(<><rect x="4" y="8" width="16" height="12" rx="3.500" /><path d="M12 8V4M9 13v1.500M15 13v1.500M1.800 12.500v3M22.200 12.500v3" /><circle cx="12" cy="3.300" r="0.600" /></>)
export const Search = icon(<><circle cx="10.500" cy="10.500" r="6.500" /><path d="m15.500 15.500 5 5" /></>)
export const Arrow = icon(<path d="M4 12h15M13 6l6 6-6 6" />)
export const Back = icon(<path d="M20 12H5M11 6l-6 6 6 6" />)
export const SoundOn = icon(<><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4Z" /><path d="M15.500 9.200a4 4 0 0 1 0 5.600M18.300 6.500a8 8 0 0 1 0 11" /></>)
export const SoundOff = icon(<><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4Z" /><path d="m16 9.500 5 5M21 9.500l-5 5" /></>)
export const Sun = icon(<><circle cx="12" cy="12" r="4" /><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400" /></>)
export const Moon = icon(<path d="M20 14.200A8.300 8.300 0 0 1 9.800 4 8.300 8.300 0 1 0 20 14.200Z" />)
export const Help = icon(<><path d="M8.500 8.800a3.600 3.600 0 1 1 5.300 3.200c-1.100.6-1.800 1.300-1.800 2.600" /><path d="M12 18.800v.1" strokeWidth={3.200} /></>)
export const Exit = icon(<><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="M10 12h10M16 8l4 4-4 4" /></>)
export const Clock = icon(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.500 2" /></>)
export const Copy = icon(<><rect x="9" y="9" width="11" height="11" rx="2.500" /><path d="M5.500 15H5a1.500 1.500 0 0 1-1.500-1.500V5A1.500 1.500 0 0 1 5 3.500h8.500A1.500 1.500 0 0 1 15 5v.5" /></>)
export const Check = icon(<path d="m5 12.500 4.500 4.500L19 7.500" />)
export const Cross = icon(<path d="M6 6l12 12M18 6 6 18" />)
export const Plus = icon(<path d="M12 5v14M5 12h14" />)
export const Skip = icon(<path d="M5 6l8 6-8 6V6ZM18 6v12" />)
export const Dice = icon(<><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8.800 8.800v.1M15.200 15.200v.1M12 12v.1M15.200 8.800v.1M8.800 15.200v.1" strokeWidth={2.800} /></>)
export const Flag = icon(<path d="M5 21V4h13l-3 4.500L18 13H5" />)
export const Shield = icon(<><path d="M12 3 4.500 6v5.500c0 4.500 3 7.800 7.500 9.500 4.500-1.700 7.500-5 7.500-9.500V6L12 3Z" /><path d="m9 12 2.200 2.200L15.200 10" /></>)
export const Download = icon(<path d="M12 4v11M7 10.500l5 5 5-5M5 20h14" />)
export const Calendar = icon(<><rect x="3.500" y="5" width="17" height="15.500" rx="3" /><path d="M3.500 10h17M8 2.800v4M16 2.800v4M8.500 15.200l2.300 2.300 4.700-4.700" /></>)
export const Flame = icon(<path d="M12 21.500c4 0 7-2.700 7-6.700 0-4.300-3.500-6-3.800-10.300-2.300.8-4.200 3-4.200 5.500-1.200-.3-1.900-1.300-2-2.500C6.800 9 5 11.500 5 14.800c0 4 3 6.700 7 6.700Z" />)
export const Share = icon(<path d="M12 15V3.500M7.500 7.500 12 3l4.500 4.500M5 12.500V19a1.500 1.500 0 0 0 1.500 1.500h11A1.500 1.500 0 0 0 19 19v-6.500" />)
export const Link = icon(<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700L12 17" />)

const Ball = icon(<><circle cx="12" cy="12" r="9" /><path d="m12 7.500 4 3-1.500 4.700h-5L8 10.500l4-3ZM12 3v4.500M20.500 9.500 16 10.500M17.300 19.200l-2.800-4M6.700 19.200l2.800-4M3.500 9.500l4.500 1" /></>)
const Masks = icon(<><path d="M4 5c3 1.300 7 1.300 10 0v6.500a5 5 0 0 1-10 0V5Z" /><path d="M7 9.200v.1M11 9.200v.1" strokeWidth={2.800} /><path d="M7.200 12.300c1 .9 2.600.9 3.600 0M17 8.300c1.200 0 2.200-.2 3.200-.6v6.500a5 5 0 0 1-8.200 3.900" /></>)
const Film = icon(<><path d="M4 9.500h16V19a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 19V9.500ZM4 9.500 3.300 6.400 18.700 3l.7 3.100L4 9.500Z" /><path d="m8 5.500 2.500 2.700M13 4.400l2.500 2.700" /></>)
const Pin = icon(<><path d="M12 21c4.500-4.700 7-8 7-11.200A7 7 0 0 0 5 9.800C5 13 7.500 16.300 12 21Z" /><circle cx="12" cy="9.800" r="2.300" /></>)
const Landmark = icon(<path d="M4 9.500 12 4l8 5.500H4ZM6.500 10v7M10.200 10v7M13.800 10v7M17.500 10v7M4 20h16" />)
const Mic = icon(<><rect x="8.800" y="3" width="6.400" height="11" rx="3.200" /><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3M8.500 21h7" /></>)
const Pad = icon(<><path d="M7.500 6.500h9A5 5 0 0 1 21.500 11.500l.3 3.700a2.800 2.800 0 0 1-4.900 2L15 15H9l-1.900 2.200a2.800 2.800 0 0 1-4.900-2l.3-3.700a5 5 0 0 1 5-5Z" /><path d="M8 9.300v3.200M6.400 10.900h3.200" /><path d="M14.800 11.900v.1M17.400 9.900v.1" strokeWidth={2.900} /></>)
const Tag = icon(<><path d="M3.500 11.700V5A1.500 1.500 0 0 1 5 3.500h6.700c.4 0 .8.2 1.100.400l7.700 7.700a1.500 1.500 0 0 1 0 2.100l-6.800 6.800a1.500 1.500 0 0 1-2.100 0l-7.700-7.700a1.500 1.500 0 0 1-.4-1.100Z" /><path d="M8 8v.1" strokeWidth={3} /></>)
const Paw = icon(<><path d="M12 12c2.800 0 5.700 2.900 5.700 5.400 0 1.700-1.300 2.800-2.900 2.800-1 0-1.800-.5-2.800-.5s-1.800.5-2.800.5c-1.600 0-2.900-1.100-2.900-2.800C6.300 14.900 9.200 12 12 12Z" /><ellipse cx="4.700" cy="11" rx="1.500" ry="2" /><ellipse cx="9" cy="6" rx="1.600" ry="2.200" /><ellipse cx="15" cy="6" rx="1.600" ry="2.200" /><ellipse cx="19.300" cy="11" rx="1.500" ry="2" /></>)
const Skyline = icon(<><path d="M2.500 20.500h19M4.500 20.500V11h5v9.500M9.500 20.500V5.500L14.500 3v17.500M14.500 20.500V9.500h5v11" /><path d="M12 8.500v.1M12 12.300v.1M12 16.100v.1M17 13.300v.1M17 16.800v.1M7 14.500v.1" strokeWidth={2.200} /></>)

export const Cup = icon(<><path d="M7.500 4h9v5.500a4.500 4.500 0 0 1-9 0V4ZM12 14v3.500M8.500 20.500h7c0-1.800-1.500-3-3.500-3s-3.500 1.200-3.500 3Z" /><path d="M7.500 5.500H4c0 3 1.300 5 3.800 5.300M16.500 5.500H20c0 3-1.300 5-3.800 5.300" /></>)

const Surprise = icon(<><path d="M4.500 11v9.500h15V11M3 7.500h18V11H3V7.500Z" /><path d="M9.800 14.800a2.300 2.300 0 1 1 3.300 1.200c-.7.300-1.100.600-1.100 1.200" transform="translate(0 -1)" /><path d="M12 7.500C10.500 3 5.500 3.500 6.800 6.200c.5 1 2.200 1.300 5.200 1.300 3 0 4.700-.3 5.200-1.300C18.500 3.500 13.500 3 12 7.500Z" /></>)

export const CATEGORY_ICONS: Record<Category, ReturnType<typeof icon>> = {
  footballers: Ball, actors: Masks, movies: Film, artists: Mic, games: Pad, brands: Tag, animals: Paw, countries: Pin, capitals: Landmark, cities: Skyline,
}
export const CHOICE_ICONS: Record<Choice, ReturnType<typeof icon>> = { ...CATEGORY_ICONS, surprise: Surprise }

export const Heart = icon(<path d="M12 20C6.500 16 3.500 12.800 3.500 9.200A4.400 4.400 0 0 1 12 7.600a4.400 4.400 0 0 1 8.500 1.600C20.500 12.800 17.500 16 12 20Z" />)
export const Wheel = icon(<><circle cx="12" cy="12" r="9" /><path d="M12 3v18M3 12h18M5.700 5.700l12.600 12.600M18.300 5.700 5.700 18.300" strokeWidth={1.800} /></>)

export const CHAOS_ICONS: Record<ChaosId, ReturnType<typeof icon>> = {
  bomb: icon(<><circle cx="10.500" cy="14" r="7" /><path d="m15.500 9 1.800-1.800c1-1.500 2.200-1.700 3.700-1M7.300 13a3.300 3.300 0 0 1 2.500-2.500" /></>),
  long: icon(<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" />),
  rewind: icon(<path d="M11 6l-7.500 6 7.500 6V6ZM20.500 6 13 12l7.500 6V6Z" />),
  jackpot: icon(<><path d="M4.500 11v9.500h15V11M3 7.500h18V11H3V7.500ZM12 7.500v13" /><path d="M12 7.500C10.500 3 5.500 3.500 6.800 6.200c.5 1 2.200 1.300 5.200 1.300 3 0 4.700-.3 5.200-1.300C18.500 3.500 13.500 3 12 7.500Z" /></>),
  rush: icon(<path d="M13 2.500 5 13.500h6l-1 8 9-11.500h-6.500L13 2.500Z" />),
  fog: icon(<><path d="M3 12c2.500-4.300 5.500-6.500 9-6.500s6.500 2.200 9 6.500c-2.500 4.300-5.500 6.500-9 6.500S5.500 16.300 3 12Z" /><path d="m4 4 16 16" /></>),
  ban: icon(<><circle cx="12" cy="12" r="9" /><path d="m5.700 5.700 12.600 12.600" /></>),
  detour: icon(<path d="M11 21V3M11 5h6.500L20 7.500 17.500 10H11M11 11.500H6L3.500 14 6 16.500h5" />),
  double: icon(<path d="m3.500 9 6 6.500M9.500 9l-6 6.500M13.500 9.500a3.200 3.200 0 1 1 5.600 2.100L13.500 18h7" />),
  short: icon(<path d="M2.500 12H9M15 12h6.500M5.500 8.500 9 12l-3.500 3.500M18.500 8.500 15 12l3.500 3.500" />),
  roulette: icon(<path d="M3 7h3.500l9 10H21M3 17h3.500l2.700-3M12.700 10l2.800-3H21M18.300 4.300 21 7l-2.700 2.700M18.300 14.300 21 17l-2.700 2.700" />),
  second: icon(<><rect x="3" y="9.500" width="8" height="10" rx="2" /><rect x="14" y="9.500" width="7" height="10" rx="2" strokeDasharray="2.500 3.200" /><path d="M7 2.500V6M5 4.500l2 2 2-2" /></>),
  dip: icon(<><path d="M4 11h16l-1.800 8.500H5.800L4 11Z" /><path d="M9.800 5a2.300 2.300 0 1 1 3.300 2.100c-.7.400-1.100.7-1.100 1.400" /><path d="M2.500 11h19" /></>),
}

/** The four-pointed sparkle used as decoration. */
export function Sparkle({ className = '' }: { className?: string }) {
  return (
    <svg className={`sparkle ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 1.500c1.200 6.300 3.200 8.700 10.500 10.500C15.200 13.800 13.200 16.200 12 22.500 10.800 16.200 8.800 13.800 1.500 12 8.800 10.200 10.800 7.800 12 1.500Z" />
    </svg>
  )
}
