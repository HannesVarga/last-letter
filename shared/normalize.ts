/**
 * Text matching rules shared by the server, the browser and the database builder.
 *
 * Matching ignores capitals, spaces, accents and punctuation. Chain letters
 * additionally ignore digits, so "Maroon 5" ends in N and "CR7" ends in R.
 */

const SPECIAL: Record<string, string> = {
  ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', ł: 'l', đ: 'd', ð: 'd', þ: 'th',
  ı: 'i', ŋ: 'n', ħ: 'h', ə: 'e', ŧ: 't', ɓ: 'b', ɗ: 'd', ƙ: 'k', ƴ: 'y',
}
const SPECIAL_RE = new RegExp(`[${Object.keys(SPECIAL).join('')}]`, 'g')

/** Lower-cases and removes accents, keeping spaces and punctuation. */
export function fold(text: string): string {
  // Most names are plain ASCII, where the slower steps change nothing.
  if (/^[\x20-\x7e]*$/.test(text)) return text.toLowerCase()
  return text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(SPECIAL_RE, (c) => SPECIAL[c])
}

/** The key two spellings share when they count as the same answer. */
export function keyOf(text: string): string {
  if (/^[\x20-\x7e]*$/.test(text)) return text.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '')
  return fold(text).replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, '')
}

const UMLAUT: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ø: 'oe', å: 'aa' }

/** "Müller" can also be typed "Mueller"; returns that key when it differs. */
export function umlautKeyOf(text: string): string | null {
  if (/^[\x20-\x7e]*$/.test(text)) return null
  const lower = text.normalize('NFC').toLowerCase()
  if (!/[äöüøå]/.test(lower)) return null
  return keyOf(lower.replace(/[äöüøå]/g, (c) => UMLAUT[c]))
}

/** True when every letter is Latin, so its first and last letters can chain. */
export function isLatin(text: string): boolean {
  const letters = text.match(/\p{L}/gu)
  return !letters || letters.every((c) => /\p{Script=Latin}/u.test(c))
}

export function firstLetter(text: string): string | null {
  return fold(text).match(/[a-z]/)?.[0].toUpperCase() ?? null
}

export function lastLetter(text: string): string | null {
  return fold(text).match(/[a-z](?=[^a-z]*$)/)?.[0].toUpperCase() ?? null
}

export function tidy(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim()
}

const SEP = '[\\s:,\\-–—(]+'
const END = '(?=$|[\\s:,\\-–—)])'
/** "Dune: Part Two", "Kill Bill: Volume 1", "Vol. 2" */
const PART_RE = new RegExp(
  `^(.{2,}?)${SEP}(?:part|chapter|volume|vol\\.?|del|teil)\\s+(?:\\d{1,2}|[ivx]{1,4}|one|two|three|four|five|six)${END}`,
  'i',
)
/** "Home Alone 2", "Rocky IV", "Home Alone 2: Lost in New York" */
const NUMBER_RE = new RegExp(`^(.{2,}?)${SEP}(?:[2-9]|1[0-2]|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)${END}`)

export interface SequelInfo {
  /** Key of the title without its number. */
  base: string
  /** Written as "Part 2" or "Vol. 2", so it is a sequel even if the base title is unknown. */
  explicit: boolean
}

/** Splits numbered sequels; null for titles such as "Avengers: Endgame". */
export function sequelInfo(title: string): SequelInfo | null {
  const part = title.match(PART_RE)
  const hit = part ?? title.match(NUMBER_RE)
  const base = hit && keyOf(hit[1])
  return base ? { base, explicit: !!part } : null
}

const TWINS: Record<string, string> = Object.fromEntries([...'ΑAΒBΕEΖZΗHΙIΚKΜMΝNΟOΡPΤTΥYΧXοoАAВBЕEКKМMНHОOРPСCТTХXІIЈJЅSаaеeоoрpсcуyхxіiјjѕs'.matchAll(/(.)(.)/gu)].map(([, from, to]) => [from, to]))

/** Swaps stray Greek and Cyrillic letters in a Latin name for the Latin ones that look the same. */
export function oneScript(text: string): string {
  const strange = text.match(/[\p{Script=Greek}\p{Script=Cyrillic}]/gu)
  if (!strange || !/\p{Script=Latin}/u.test(text) || !strange.every((c) => c in TWINS)) return text
  return text.replace(/[\p{Script=Greek}\p{Script=Cyrillic}]/gu, (c) => TWINS[c])
}
