import { useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { clearHistory, pastGames } from '../lib/history.ts'
import { Dialog } from '../ui/Dialog.tsx'
import { CATEGORY_ICONS } from '../ui/Icons.tsx'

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
                return (
                  <li key={g.id}>
                    <Icon size={26} />
                    <div>
                      <strong>{g.winner} beat {g.loser}</strong>
                      <small>{g.loser} {g.reason === 'timeout' ? 'ran out of time' : 'gave up'} after {g.answers === 1 ? '1 answer' : `${g.answers} answers`}</small>
                    </div>
                    <small className="meta">{CATEGORY_INFO[g.category].label} · {g.mode === 'online' ? 'Online' : 'Same screen'}<br /><time dateTime={new Date(g.at).toISOString()}>{when.format(g.at)}</time></small>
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
        <p>Take turns naming something from the category. Every answer starts with the last letter of the one before: <b>Pirlo</b> → <b>Omar Rekik</b> → <b>Kanté</b>. Numbers don’t count, so <b>CR7</b> ends on R.</p>
        <h3>Losing</h3>
        <p>You lose if you give up or run out of time. Three wrong guesses in one turn start a 10-second timer, and more guesses won’t reset it.</p>
        <h3>Lifelines, one of each per game</h3>
        <p><b>Skip turn</b> hands the same letter to your opponent. <b>Random letter</b> gives you a new one and you keep your turn.</p>
        <h3>Prove it</h3>
        <p>If we don’t know your answer, back it up with a fact and your opponent decides. The same goes for a typo: once per game, one wrong letter can be corrected if your opponent accepts.</p>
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
