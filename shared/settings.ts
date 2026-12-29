import { CATEGORY_INFO } from './categories.ts'
import { CATEGORIES, type Category } from './pack.ts'

/** Categories small enough to have at hand when the wheel sends players on a detour. */
export const DETOURS: Category[] = ['countries', 'capitals', 'animals']
/** Where a medley goes, unless the players choose. All of them together are a smaller download than the movies. */
export const MEDLEY: Category[] = [...DETOURS, 'cities', 'brands', 'games']

/** Every mode on the chaos wheel, in wheel order. */
export const CHAOS = ['bomb', 'long', 'rewind', 'jackpot', 'rush', 'fog', 'ban', 'detour', 'double', 'short', 'roulette', 'second', 'dip'] as const
export type ChaosId = (typeof CHAOS)[number]

/** A mode as it applies right now, with the details that were drawn for it. */
export interface Rule {
  id: ChaosId
  /** The forbidden letter. */
  letter?: string
  /** The fewest or most letters an answer may have. */
  length?: number
  seconds?: number
  /** Where a detour goes. */
  category?: Category
}

export const CHAOS_INFO: Record<ChaosId, { name: string; blurb: string }> = {
  bomb: { name: 'Hot potato', blurb: 'A hidden bomb is ticking. Don’t be the one answering when it goes off.' },
  long: { name: 'Go long', blurb: 'Only long answers count.' },
  rewind: { name: 'Rewind', blurb: 'The chain runs backwards: answers have to end with the letter, and their first letter is up next.' },
  jackpot: { name: 'Jackpot', blurb: 'Everyone gets an extra skip and random letter.' },
  rush: { name: 'Rush hour', blurb: 'The clock is cut in half, or set to 10 seconds if there was none.' },
  fog: { name: 'Lights out', blurb: 'The last answer and its letter vanish after a few seconds. Remember them.' },
  ban: { name: 'Forbidden letter', blurb: 'One letter may not appear anywhere in an answer.' },
  detour: { name: 'Detour', blurb: 'The category switches to countries, capital cities or animals.' },
  double: { name: 'Double trouble', blurb: 'Every turn takes two answers in a row.' },
  short: { name: 'Keep it short', blurb: 'Only short answers count.' },
  roulette: { name: 'Who’s next?', blurb: 'A random player goes next after every turn. Needs three players.' },
  second: { name: 'Almost last', blurb: 'The second-to-last letter is up next instead of the last.' },
  dip: { name: 'Lucky dip', blurb: 'The next letter is a random one from the answer.' },
}

/** The name of a drawn mode, with the detail that matters most. */
export function ruleTitle(rule: Rule): string {
  const { name } = CHAOS_INFO[rule.id]
  if (rule.id === 'detour') return `${name}: ${CATEGORY_INFO[rule.category!].label.toLowerCase()}`
  if (rule.id === 'ban') return `${name}: ${rule.letter}`
  return name
}

/** What a drawn mode means for the players, e.g. "No answer may contain the letter E." */
export function ruleText(rule: Rule): string {
  switch (rule.id) {
    case 'long': return `Answers need at least ${rule.length} letters.`
    case 'short': return `Answers can have ${rule.length} letters at most.`
    case 'rush': return `Only ${rule.seconds} seconds per answer.`
    case 'ban': return `No answer may contain the letter ${rule.letter}.`
    case 'detour': return `Only ${CATEGORY_INFO[rule.category!].many} count until the wheel spins again.`
    default: return CHAOS_INFO[rule.id].blurb.replace(/ Needs three players\.$/, '')
  }
}

export interface Settings {
  /** Seconds per answer; 0 means no limit. */
  time: number
  /** How often a player can run out of time or give up before being out. */
  lives: number
  /** Whether the clock gets shorter as the chain grows. Only matters with a time limit. */
  speedup: boolean
  /** Skips per player, and as many random letters. */
  helps: number
  /** Whether the others can approve answers the database does not know. */
  prove: boolean
  /** Rounds between spins of the chaos wheel; 0 means no wheel. */
  chaos: number
  /** The modes that can come up. */
  wheel: ChaosId[]
  /** Everyone on one side: a shared clock that every answer refills, and nobody loses. */
  together: boolean
  /** The categories of a medley, if they are not the usual ones. The one that was picked always joins in. */
  mix?: Category[]
  /** Games someone has to win to win the match. Without it, every game stands on its own. */
  match?: number
}

export const CHOICES = {
  time: [0, 10, 15, 20, 30, 45, 60],
  lives: [1, 2, 3, 5],
  helps: [0, 1, 2, 3],
  chaos: [0, 1, 2, 3],
  match: [2, 3, 5],
} as const

/** The rules the game had before there were settings. */
export const CLASSIC: Settings = { time: 0, speedup: false, lives: 1, helps: 1, prove: true, chaos: 0, wheel: [...CHAOS], together: false }
/** The shared clock sets the pace by itself, so everything else is off. */
export const TOGETHER: Settings = { ...CLASSIC, helps: 0, prove: false, together: true }

export interface Preset {
  id: 'classic' | 'party' | 'blitz' | 'chaos' | 'medley' | 'together'
  name: string
  blurb: string
  settings: Settings
}
/** With nothing but detours on the wheel, the game is a new category every time it spins. */
export const isMedley = (s: Settings): boolean => s.chaos > 0 && s.wheel.length === 1 && s.wheel[0] === 'detour'
/** The categories to have at hand for these settings, besides the one that was picked. */
export const detoursFor = (s: Settings): Category[] => (isMedley(s) ? (s.mix ?? MEDLEY) : s.chaos ? DETOURS : [])

/** Ready-made settings for people who just want to play. */
export const PRESETS: readonly Preset[] = [
  { id: 'classic', name: 'Classic', blurb: 'No clock, one life', settings: CLASSIC },
  { id: 'party', name: 'Party', blurb: '30 seconds, 3 lives, some chaos', settings: { ...CLASSIC, time: 30, lives: 3, helps: 2, chaos: 3 } },
  { id: 'blitz', name: 'Blitz', blurb: '15 seconds and getting faster', settings: { ...CLASSIC, time: 15, speedup: true, lives: 2, prove: false } },
  { id: 'chaos', name: 'Full chaos', blurb: 'A new rule every round', settings: { ...CLASSIC, time: 20, lives: 3, helps: 2, chaos: 1 } },
  { id: 'medley', name: 'Medley', blurb: 'A new category every round', settings: { ...CLASSIC, time: 30, lives: 3, helps: 2, chaos: 1, wheel: ['detour'] } },
  { id: 'together', name: 'Team up', blurb: 'One clock for everyone, and every answer adds time. How long can your chain get?', settings: TOGETHER },
]

export const sameSettings = (a: Settings, b: Settings) => JSON.stringify(cleanSettings(a)) === JSON.stringify(cleanSettings(b))

/** Whether these wins have decided the match, so that the next game starts a new one. */
export const matchWon = (s: Settings, wins: readonly number[]): boolean => !!s.match && wins.some((n) => n >= s.match!)

/** Settings from storage or another player's browser, with anything odd replaced. */
export function cleanSettings(raw: unknown): Settings {
  const given = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Settings, unknown>>
  if (given.together === true) return { ...TOGETHER, wheel: [...CHAOS] }
  const pick = (key: Exclude<keyof typeof CHOICES, 'match'>) => ((CHOICES[key] as readonly unknown[]).includes(given[key]) ? (given[key] as number) : CLASSIC[key])
  const listed = Array.isArray(given.wheel) ? CHAOS.filter((id) => (given.wheel as unknown[]).includes(id)) : []
  const clean: Settings = {
    time: pick('time'), speedup: given.speedup === true && pick('time') > 0,
    lives: pick('lives'), helps: pick('helps'),
    prove: typeof given.prove === 'boolean' ? given.prove : CLASSIC.prove,
    chaos: pick('chaos'),
    wheel: listed.length ? listed : [...CHAOS],
    together: false,
  }
  if (isMedley(clean) && Array.isArray(given.mix)) {
    const mix = CATEGORIES.filter((c) => (given.mix as unknown[]).includes(c))
    // With one category there would be nothing to switch to.
    const usual = mix.length === MEDLEY.length && MEDLEY.every((c) => mix.includes(c))
    if (mix.length > 1 && !usual) clean.mix = mix
  }
  if ((CHOICES.match as readonly unknown[]).includes(given.match)) clean.match = given.match as number
  return clean
}

/** The settings that differ from the classic rules, in a few words each. */
export function settingsSummary(s: Settings): string[] {
  if (s.together) return ['Team up', 'One shared clock', 'Every answer adds time']
  return [
    !!s.match && `First to ${s.match} wins`,
    s.time ? `${s.time} seconds per answer${s.speedup ? ', getting faster' : ''}` : 'No time limit',
    s.lives > 1 && `${s.lives} lives`,
    s.helps !== CLASSIC.helps && (s.helps ? `${s.helps} skips and random letters` : 'No skips or random letters'),
    !s.prove && 'Only answers we know',
    s.chaos > 0 && `${isMedley(s) ? 'New category' : 'Chaos wheel'} every ${s.chaos === 1 ? 'round' : `${s.chaos} rounds`}`,
    !!s.mix && isMedley(s) && s.mix.map((c) => CATEGORY_INFO[c].label).join(', '),
  ].filter((text) => text !== false)
}

/** Lengths that are a challenge in each category without being hopeless. */
export const LENGTHS: Record<Category, { long: number; short: number }> = {
  footballers: { long: 13, short: 7 },
  actors: { long: 14, short: 10 },
  movies: { long: 14, short: 7 },
  countries: { long: 8, short: 6 },
  capitals: { long: 8, short: 6 },
  artists: { long: 11, short: 6 },
  games: { long: 14, short: 8 },
  brands: { long: 10, short: 6 },
  animals: { long: 11, short: 6 },
  cities: { long: 9, short: 6 },
}
