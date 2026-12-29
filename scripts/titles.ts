/** Turns track names into song titles: "Stronger (Remastered 2020) [feat. X]" is just "Stronger". */
import { firstLetter, isLatin, keyOf, tidy } from '../shared/normalize.ts'

/** Another recording rather than the song itself. The song is listed under its plain name too. */
const OTHER_RECORDING = /\b(live|en vivo|ao vivo|en directo|remix(es|ed)?|rmx|instrumental|karaoke|demos?|takes?|out-?takes?|rehearsals?|commentary|interview|sped[ -]up|slowed|nightcore|a ?cappella|acapella|video|visualizer|visualiser|overdubs?|documentary|inst\.?|making (of|clip)|music clip|behind the scenes|background score|multitrack|less vocal|home recording|narration|dialogue|closed-captioned|tv size|soundscape|maqueta|soundalike|megamix|chopped\w*|screwed|medley|backing tracks?|mixed|bootleg|spoken|voice memo|excerpt|preview|snippet|soundcheck|unplugged|sessions?|refix|quad|surround|khz|audio|dub|club|extended|mix)\b/i
/** A label that can go: what remains is the song's title. */
const LABEL = /\b(version|versión|ver\.?|edit|remaster(ed)?|mono|stereo|feat\.?|ft\.?|featuring|with|con|avec|explicit|clean|bonus( track)?|from|vault|deluxe|original|soundtrack|re-?recorded|recorded|album|single|radio|lp|acoustic|alternate|alternative|stripped|dirty|b-?side|ballad|incomplete|reprise|interlude|intro|outro|skit|dolby|atmos|anniversary)\b/i
/** The same, but only when it is the whole label. */
const WHOLE_LABEL = /^(\d+ )?(remasterizad[oa]|vocal|main|reimagined|edited|short|orchestral|redux|ac[uú]stic[oa]|akustik|piano( solo)?|full length|spanish|english|duet|fe?male|amended|studio|rework(ed)?|lo-?fi|revisited|reloaded|jam|score)$/i
/** Audiobook chapters and tracks nobody named. */
const NUMBERED = /^((chapter|cap[ií]tulo|kapitel|chapitre|folge|track|pista)\.? ?#?\d+\b.*|(part|pt|disc|no|teil|side)\.? ?#?\d+)$/i
/** Movements of classical works: "Symphony no. 5 in C minor, op. 67: II. Andante". */
const MOVEMENT = /\b(op\.? ?\d+|bwv|kv? ?\d{2,}|hwv|rv ?\d+|hob\.|no\. ?\d+ in|in [a-g][-♭♯ ]*(flat |sharp )?(major|minor)|(act|atto|akt) [ivx\d]+)\b|: ?[ivx]+\./i
/** Names that say nothing on their own. */
const GENERIC = new Set(['intro', 'outro', 'interlude', 'skit', 'untitled', 'introduction', 'prelude', 'silence', 'unknown', 'track', 'bonustrack', 'hiddentrack', 'medley', 'commentary', 'overture', 'epilogue', 'prologue'])

export function songTitle(raw: string): string | null {
  let name = tidy(raw.replace(/[\u2018\u2019\u02bc]/g, '’').replace(/[\u2010\u2011]/g, '-'))
  if (/^\[.*\]$/.test(name) || MOVEMENT.test(name) || NUMBERED.test(name)) return null
  for (const [, inside, after] of name.matchAll(/[([]([^)\]]*)[)\]]|\s[-–—]\s+(.*)$/g)) if (OTHER_RECORDING.test(inside ?? after)) return null
  for (let again = true; again; ) {
    again = false
    const end = /^(.+?)\s*(?:[([]([^()[\]]*)[)\]]|\s[-–—]\s+([^-–—]+))$/.exec(name)
    if (!end) break
    const note = end[2] ?? end[3]
    // "(Los Angeles, September 1994)" is a concert.
    if (OTHER_RECORDING.test(note) || /,.*\b(19|20)\d\d\b/.test(note)) return null
    if (LABEL.test(note) || WHOLE_LABEL.test(note)) {
      name = end[1]
      again = true
    }
  }
  name = tidy(name.replace(/\s+(feat\.?|ft\.|featuring)\s.*$/i, ''))
  if (/[([][^)\]]*[([]|\bmedley\b/i.test(name)) return null
  const key = keyOf(name)
  if (!key || name.length > 70 || GENERIC.has(key) || !isLatin(name) || !firstLetter(name)) return null
  return name
}
