import { useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { clearHistory, pastGames } from '../lib/history.ts'
import { Dialog } from '../ui/Dialog.tsx'
import { CHAOS, CHAOS_INFO } from '../../../shared/settings.ts'
import { CATEGORY_ICONS, CHAOS_ICONS } from '../ui/Icons.tsx'
import { listNames } from '../ui/bits.tsx'
import { WHY } from './GameOver.tsx'

export function HistoryPopup({ onClose }: { onClose: () => void }) {
  const [games, setGames] = useState(() => pastGames())
  const when = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  return (
    <Dialog title="Game history" onClose={onClose} wide>
      <p className="hint">Finished games from the last seven days, saved on this device only.</p>
      {games.length === 0
        ? <p className="empty">No finished games yet. Play one and it shows up here.</p>
        : (
          <>
            <ul className="past">
              {games.map((g) => {
                const Icon = CATEGORY_ICONS[g.category]
                const beaten = g.beaten ?? [g.loser]
                return (
                  <li key={g.id}>
                    <Icon size={26} />
                    <div>
                      <strong>{g.winner} beat {listNames(beaten)}</strong>
                      <small>{g.loser} {WHY[g.reason]}{beaten.length > 1 ? ' last,' : ''} after {g.answers === 1 ? '1 answer' : `${g.answers} answers`}</small>
                    </div>
                    <small className="meta">{CATEGORY_INFO[g.category].label}{g.chaos && ' · Chaos'} · {g.mode === 'online' ? 'Online' : 'Same screen'}<br /><time dateTime={new Date(g.at).toISOString()}>{when.format(g.at)}</time></small>
                  </li>
                )
              })}
            </ul>
            <button type="button" className="link" onClick={() => { clearHistory(); setGames([]) }}>Clear history</button>
          </>
        )}
    </Dialog>
  )
}

export function HowToPlay({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to play" onClose={onClose} wide>
      <div className="rules">
        <h3>The chain</h3>
        <p>Two to four players take turns naming something from the category. Every answer starts with the last letter of the one before: <b>Pirlo</b> → <b>Omar Rekik</b> → <b>Kanté</b>. Numbers don’t count, so <b>CR7</b> ends on R.</p>
        <h3>Losing</h3>
        <p>You lose if you give up or run out of time. With three or four players you’re knocked out, the next player gets the same letter, and the last one standing wins. Three wrong guesses in one turn start a 10-second timer, and more guesses won’t reset it.</p>
        <h3>Game settings</h3>
        <p>Before a game you can set a time limit for every answer, give everyone more lives, change how many skips and random letters there are, and turn off votes on unknown answers. With more lives, running out of time or giving up costs one, and the next player gets the same letter.</p>
        <h3>Chaos wheel</h3>
        <p>Turn it on in the settings and a wheel picks a special rule at the start, then a new one every one, two or three rounds. You choose which of these can come up:</p>
        <ul className="chaos-list">{CHAOS.map((id) => { const Icon = CHAOS_ICONS[id]; return <li key={id}><Icon size={20} /><span><b>{CHAOS_INFO[id].name.replace(/([^?])$/, '$1.')}</b> {CHAOS_INFO[id].blurb}</span></li> })}</ul>
        <h3>Skip turn and random letter</h3>
        <p><b>Skip turn</b> hands the same letter to the next player. <b>Random letter</b> gives you a new one and you keep your turn. You start with one of each, unless the settings say otherwise.</p>
        <h3>Prove it</h3>
        <p>If we don’t know your answer, back it up with a fact and your opponent decides. The clock waits up to 30 seconds while you write. With more players, at least half of the others have to accept. The same goes for a typo: once per game, one wrong letter can be corrected this way.</p>
        <h3>Good to know</h3>
        <ul>
          <li>Nicknames work, but <b>Zlatan</b> and <b>Ibrahimović</b> are the same player.</li>
          <li>Playing <b>Home Alone</b> also blocks its numbered sequels.</li>
          <li>Translated titles and country names work too: <b>Ensam hemma</b>, <b>Tyskland</b>.</li>
          <li>Music artists need 50,000 monthly listeners on Spotify.</li>
          <li>If nothing is left on a letter, the game picks a new one.</li>
        </ul>
        <h3>Sources</h3>
        <p className="hint">Answers come from <a href="https://www.wikidata.org" target="_blank" rel="noreferrer">Wikidata</a> and, for album tracks, <a href="https://musicbrainz.org" target="_blank" rel="noreferrer">MusicBrainz</a>. Listener counts come from <a href="https://kworb.net" target="_blank" rel="noreferrer">kworb.net</a>. Pictures come from Wikimedia, <a href="https://www.tvmaze.com" target="_blank" rel="noreferrer">TVmaze</a>, Deezer, Apple Music and TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </div>
    </Dialog>
  )
}
