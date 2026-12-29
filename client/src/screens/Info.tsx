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
                    <small className="meta">{CATEGORY_INFO[g.category].label}{g.chaos && ' · Chaos'} · {{ online: 'Online', local: 'Same screen', solo: 'Solo' }[g.mode]}<br /><time dateTime={new Date(g.at).toISOString()}>{when.format(g.at)}</time></small>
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
        <p>Two to four players, or you and the computer, take turns naming something from the category. The first letter is drawn, and then every answer starts with the last letter of the one before: <b>Pirlo</b> → <b>Omar Rekik</b> → <b>Kanté</b>. Numbers don’t count, so <b>CR7</b> ends on R.</p>
        <h3>Losing</h3>
        <p>You’re out if you give up or run out of time, and the next player gets the same letter. The last one standing wins, but has to <b>back it up</b> first by answering that letter too. If nobody can, nobody is out and the game picks another letter from the last answer: after <b>Germany</b>, the Y could become an R.</p>
        <h3>The clock</h3>
        <p>Three wrong guesses in one turn start a 10-second timer, and more guesses won’t reset it. When any clock runs out, whatever you’ve typed is sent, so half a second is enough. Online, a turn without a time limit still ends after two minutes.</p>
        <h3>Game settings</h3>
        <p>Pick <b>Classic</b>, <b>Party</b>, <b>Blitz</b> or <b>Full chaos</b>, or change the details yourself. You can set a time limit that may get shorter as the chain grows, give everyone more lives, change how many skips and random letters there are, and turn off votes on unknown answers. With more lives, running out of time or giving up costs one, and the next player gets the same letter.</p>
        <h3>Chaos wheel</h3>
        <p>Turn it on in the settings and a wheel picks a special rule at the start, then a new one every one, two or three rounds. You choose which of these can come up:</p>
        <ul className="chaos-list">{CHAOS.map((id) => { const Icon = CHAOS_ICONS[id]; return <li key={id}><Icon size={20} /><span><b>{CHAOS_INFO[id].name.replace(/([^?])$/, '$1.')}</b> {CHAOS_INFO[id].blurb}</span></li> })}</ul>
        <h3>Skip turn and random letter</h3>
        <p><b>Skip turn</b> hands the same letter to the next player. <b>Random letter</b> gives you a new one and you keep your turn. You start with one of each, unless the settings say otherwise.</p>
        <h3>Prove it</h3>
        <p>If we don’t know your answer, prove it with a fact and your opponent decides. The clock waits up to 30 seconds while you write. With more players, at least half of the others have to accept. A declined answer can’t be sent again. The computer can’t check anything, so it takes your word for it.</p>
        <h3>Good to know</h3>
        <ul>
          <li>One wrong letter in a longer answer is forgiven: <b>Critiano Ronaldo</b> counts.</li>
          <li>A <b>deep cut</b> is an answer that hardly anyone would think of.</li>
          <li>Nicknames work, but <b>Zlatan</b> and <b>Ibrahimović</b> are the same player.</li>
          <li>Playing <b>Home Alone</b> also blocks its numbered sequels.</li>
          <li>Translated titles and country names work too: <b>Ensam hemma</b>, <b>Tyskland</b>.</li>
          <li>Music artists need 50,000 monthly listeners on Spotify.</li>
          <li>If nothing is left on a letter, the next one is another letter from the same answer.</li>
        </ul>
        <h3>Sources</h3>
        <p className="hint">Answers come from <a href="https://www.wikidata.org" target="_blank" rel="noreferrer">Wikidata</a> and, for album tracks, <a href="https://musicbrainz.org" target="_blank" rel="noreferrer">MusicBrainz</a>. Listener counts come from <a href="https://kworb.net" target="_blank" rel="noreferrer">kworb.net</a>. Pictures come from Wikimedia, <a href="https://www.tvmaze.com" target="_blank" rel="noreferrer">TVmaze</a>, Deezer, Apple Music and TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </div>
    </Dialog>
  )
}
