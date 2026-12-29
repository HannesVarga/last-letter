import type { ReactNode, SVGProps } from 'react'
import type { Category } from '../../../shared/pack.ts'
import type { ChaosId } from '../../../shared/settings.ts'

/** One drawing style for every icon: 24px grid, heavy square strokes. */
function icon(children: ReactNode) {
  return function Icon({ size = 24, ...props }: { size?: number } & SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="butt" strokeLinejoin="miter" aria-hidden="true" {...props}>
        {children}
      </svg>
    )
  }
}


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


export const CATEGORY_ICONS: Record<Category, ReturnType<typeof icon>> = {
  footballers: Ball, actors: Masks, movies: Film, artists: Mic, games: Pad, brands: Tag, animals: Paw, countries: Pin, capitals: Landmark, cities: Skyline,
}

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
