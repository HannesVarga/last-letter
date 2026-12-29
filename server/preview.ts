import { CATEGORY_INFO } from '../shared/categories.ts'
import { readChallenge } from '../shared/challenge.ts'
import { cleanCode, CODE_LENGTH } from '../shared/protocol.ts'

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => ENTITIES[c])

const ABOUT = 'A word chain game for one to four players. Every answer starts with the last letter of the one before.'

function describe(query: URLSearchParams): { title: string; text: string } {
  const challenge = readChallenge(query.get('challenge'))
  if (challenge) {
    const { name, score, category } = challenge
    return { title: `${name} challenges you!`, text: `${score} in a row in ${CATEGORY_INFO[category].label.toLowerCase()} on Last Letter. Can you beat that?` }
  }
  const code = cleanCode(query.get('room'))
  if (code.length === CODE_LENGTH) return { title: 'Join my Last Letter game', text: `The room code is ${code}. ${ABOUT}` }
  return { title: 'Last Letter', text: ABOUT }
}

/** What a chat shows for a link to the game. Everything in it can come from whoever made the link, so it is escaped. */
export function previewTags(host: string | undefined, query: URLSearchParams): string {
  const { title, text } = describe(query)
  const tags: [string, string][] = [['og:type', 'website'], ['og:site_name', 'Last Letter'], ['og:title', title], ['og:description', text]]
  // Pictures need a whole address, and the server only knows its own from the request.
  if (host && /^[a-z0-9.-]+(:\d+)?$/i.test(host)) {
    const local = /^(localhost|[\d.]+)(:|$)/.test(host)
    tags.push(['og:image', `${local ? 'http' : 'https'}://${host}/preview.png`], ['og:image:width', '1200'], ['og:image:height', '630'])
  }
  return [...tags.map(([name, value]) => `<meta property="${name}" content="${escape(value)}" />`), '<meta name="twitter:card" content="summary_large_image" />'].join('\n    ')
}
