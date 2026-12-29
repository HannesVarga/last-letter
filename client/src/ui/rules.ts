import { createElement } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { CATEGORIES, SURPRISE, type Category, type Choice } from '../../../shared/pack.ts'
import { CHAOS, CHAOS_INFO, CHOICES, detoursFor, isMedley, PRESETS, sameSettings, type ChaosId, type Settings } from '../../../shared/settings.ts'
import { count, say } from './bits.tsx'
import { Options, Toggles, type Line, type Option, type Part, type Slot } from './Sentence.tsx'

const SAID: Record<Choice, string> = {
  footballers: 'footballers', actors: 'actors', movies: 'movies and series', artists: 'music artists', games: 'video games',
  brands: 'brands', animals: 'animals', countries: 'countries', capitals: 'capital cities', cities: 'cities', surprise: 'a surprise',
}

function pick<T extends string | number | boolean>(id: string, what: string, text: string, value: T | null, options: readonly Option<T>[], onPick: (value: T) => void): Slot {
  return { id, what, text, panel: (close) => createElement(Options<T>, { value, options, onPick: (v: T) => { onPick(v); close() } }) }
}

export const categorySlot = (value: Choice, onPick: (c: Choice) => void): Slot =>
  pick('category', 'Category', SAID[value], value, [...CATEGORIES, SURPRISE].map((c) => ({ value: c, text: c === SURPRISE ? 'surprise me' : SAID[c] })), onPick)

export { pick }

const every = (n: number) => (n === 1 ? 'every round' : `every ${say(n)} rounds`)
const twist = (s: Settings) => (!s.chaos ? 'no surprises' : `${isMedley(s) ? 'a new category' : 'a chaos wheel'} ${every(s.chaos)}`)
const helps = (n: number) => (n ? `${count(n, 'skip')} and ${count(n, 'new letter')}` : 'no skips')
const match = (n: number) => (n ? `the first to ${say(n)} wins` : 'one game')

/** The pace of a game, for the end of the main sentence. */
export function paceParts(s: Settings, set: (change: Partial<Settings>) => void, each: boolean): Part[] {
  return [
    ' with ',
    pick('time', 'Time for an answer', s.time ? `${s.time} seconds` : 'no clock', s.time, CHOICES.time.map((value) => ({ value, text: value ? `${value} seconds` : 'no clock' })), (time) => set({ time })),
    s.time ? ' an answer and ' : ' and ',
    pick('lives', 'Lives', count(s.lives, 'life', 'lives'), s.lives, CHOICES.lives.map((value) => ({ value, text: count(value, 'life', 'lives') })), (lives) => set({ lives })),
    each ? ' each.' : '.',
  ]
}

/** Everything else there is to decide, in smaller print. */
export function houseRules(s: Settings, change: (s: Settings) => void, solo: boolean): Line {
  const set = (part: Partial<Settings>) => change({ ...s, ...part })
  // How many games it takes says nothing about the rules, so it goes with every preset.
  const game = { ...s, match: undefined }
  const preset = PRESETS.find((p) => sameSettings(p.settings, game))
  const medley = isMedley(s)
  const mix = detoursFor(s)
  const known = PRESETS.filter((p) => !p.settings.together)
  const twists: Option<string>[] = [
    { value: '0', text: 'no surprises', about: 'The same rules from start to finish' },
    ...CHOICES.chaos.filter(Boolean).map((n) => ({ value: `wheel-${n}`, text: `a chaos wheel ${every(n)}`, about: n === 1 ? 'A wheel spins up a special rule, over and over' : undefined })),
    ...CHOICES.chaos.filter(Boolean).map((n) => ({ value: `mix-${n}`, text: `a new category ${every(n)}`, about: n === 1 ? 'The letter carries over, the category doesn’t' : undefined })),
  ]
  const wheelParts: Part[] = !s.chaos ? [] : medley
    ? [' from ', {
        id: 'mix', what: 'Categories in the medley', text: `${say(mix.length)} categories`,
        panel: (close) => createElement(Toggles<Category>, {
          on: mix, least: 2, onDone: close, note: 'The category you picked always joins in.', options: CATEGORIES.map((c) => ({ value: c, text: CATEGORY_INFO[c].label })),
          onToggle: (id: Category) => {
            const next = CATEGORIES.filter((c) => (c === id) !== mix.includes(c))
            if (next.length > 1) set({ mix: next })
          },
        }),
      }]
    : [' with ', {
        id: 'wheel', what: 'Rules on the wheel', text: s.wheel.length === CHAOS.length ? 'everything on it' : `${count(s.wheel.length, 'thing')} on it`,
        panel: (close) => createElement(Toggles<ChaosId>, {
          on: s.wheel, least: 1, onDone: close, options: CHAOS.map((id) => ({ value: id, text: CHAOS_INFO[id].name, about: CHAOS_INFO[id].blurb })),
          onToggle: (id: ChaosId) => {
            const wheel = CHAOS.filter((c) => (c === id) !== s.wheel.includes(c))
            if (wheel.length) set({ wheel })
          },
        }),
      }]
  return {
    id: 'rules', small: true, parts: [
      'The rules are ',
      pick('preset', 'Ready-made rules', preset ? preset.name.toLowerCase() : solo ? 'my own' : 'our own', preset?.id ?? null, known.map((p) => ({ value: p.id, text: p.name.toLowerCase(), about: p.blurb })), (id) => change({ ...known.find((p) => p.id === id)!.settings, match: s.match })),
      ': ',
      pick('match', 'Length of the match', match(s.match ?? 0), s.match ?? 0, [0, ...CHOICES.match].map((value) => ({ value, text: match(value) })), (n) => set({ match: n || undefined })),
      ', ',
      pick('twist', 'Surprises', twist(s), !s.chaos ? '0' : `${medley ? 'mix' : 'wheel'}-${s.chaos}`, twists, (id) => {
        const [kind, n] = id.split('-')
        set({ chaos: Number(n ?? 0), mix: undefined, wheel: kind === 'mix' ? ['detour'] : medley ? [...CHAOS] : s.wheel })
      }),
      ...wheelParts,
      ', and ',
      pick('helps', 'Skips and new letters', helps(s.helps), s.helps, CHOICES.helps.map((value) => ({ value, text: helps(value) })), (n) => set({ helps: n })),
      solo ? '. ' : ' each. ',
      s.time > 0 && 'The clock ',
      s.time > 0 && pick('speed', 'Speed of the clock', s.speedup ? 'keeps getting faster' : 'stays the same', s.speedup, [{ value: false, text: 'stays the same', about: 'Every answer gets the same time' }, { value: true, text: 'keeps getting faster', about: 'A tenth less after every five answers' }], (speedup) => set({ speedup })),
      s.time > 0 && '. ',
      'Answers we don’t know ',
      pick('prove', 'Unknown answers', s.prove ? (solo ? 'count if I say so' : 'go to a vote') : 'don’t count', s.prove, [
        { value: true, text: solo ? 'count if I say so' : 'go to a vote', about: solo ? 'Rusty and friends take your word for it' : 'Prove them with a fact, and the others decide' },
        { value: false, text: 'don’t count', about: 'Only what is in our database' },
      ], (prove) => set({ prove })),
      '.',
    ],
  }
}

/** The same rules for people who can only read them. */
export function readRules(category: Choice, s: Settings): Line[] {
  if (s.together) return [{ id: 'what', parts: [`We’ll play ${SAID[category]} as one team. One clock for everyone, and every answer adds time.`] }]
  return [
    { id: 'what', parts: [`We’ll play ${SAID[category]} against each other with ${s.time ? `${s.time} seconds an answer` : 'no clock'} and ${count(s.lives, 'life', 'lives')} each.`] },
    { id: 'rules', small: true, parts: [`${match(s.match ?? 0).replace(/^./, (c) => c.toUpperCase())}, ${twist(s)}, and ${helps(s.helps)} each. ${s.time && s.speedup ? 'The clock keeps getting faster. ' : ''}Answers we don’t know ${s.prove ? 'go to a vote' : 'don’t count'}.`] },
  ]
}

export const SIDES = [{ value: false, text: 'against each other', about: 'The last one standing wins' }, { value: true, text: 'as one team', about: 'One clock for everyone, and every answer adds time' }] as const
