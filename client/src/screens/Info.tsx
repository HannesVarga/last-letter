import { useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { numberOf } from '../../../shared/daily.ts'
import { clearHistory, pastGames } from '../lib/history.ts'
import { Dialog } from '../ui/Dialog.tsx'
import { CHAOS, CHAOS_INFO } from '../../../shared/settings.ts'
import { CHAOS_ICONS } from '../ui/Icons.tsx'
import { listNames } from '../ui/bits.tsx'
import { WHY } from './GameOver.tsx'

export function HistoryPopup({ onClose }: { onClose: () => void }) {
  const [games, setGames] = useState(() => pastGames())
  const when = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  return (
    <Dialog title="Game history" onClose={onClose} wide>
      <p>Finished games from the last seven days, saved on this device only.</p>
      {games.length === 0
        ? <p className="empty">No finished games yet. Play one and it shows up here.</p>
        : (
          <>
            <ul className="past">
              {games.map((g) => {
                const beaten = g.beaten ?? [g.loser]
                const kind = g.daily !== undefined ? `Daily #${numberOf(g.daily)}` : g.team?.length === 1 ? 'Against the clock' : { online: 'Online', local: 'Same screen', solo: 'Solo' }[g.mode]
                return (
                  <li key={g.id}>
                    <div>
                      {g.team ? (
                        <>
                          <strong>{g.answers} in a row{g.team.length > 1 && ` by ${listNames(g.team)}`}</strong>
                          <small>{g.reason === 'gave-up' ? 'Stopped before time ran out' : 'Until time ran out'}</small>
                        </>
                      ) : (
                        <>
                          <strong>{g.winner} beat {listNames(beaten)}</strong>
                          <small>{g.loser} {WHY[g.reason]}{beaten.length > 1 ? ' last,' : ''} after {g.answers === 1 ? '1 answer' : `${g.answers} answers`}</small>
                        </>
                      )}
                    </div>
                    {/* The category may have been removed since the game was played. */}
                    <small className="meta">{g.medley ? 'Medley' : CATEGORY_INFO[g.category]?.label ?? 'Old category'}{!g.medley && g.chaos && ' with chaos'}, {kind.toLowerCase()}<br /><time dateTime={new Date(g.at).toISOString()}>{when.format(g.at)}</time></small>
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
        <p>Two to four players, or you and the computer, take turns naming something from the category. The first letter is drawn, and then every answer starts with the last letter of the one before: <b>Pirlo</b>, <b>Omar Rekik</b>, <b>Kanté</b>. That letter is already on the screen, so you can type the whole answer or just go on from there. Numbers don’t count, so <b>CR7</b> ends on R.</p>
        <h3>Losing</h3>
        <p>You’re out if you give up or run out of time, and the next player gets the same letter. The last one standing wins, but has to <b>back it up</b> first by answering that letter too. If nobody can, nobody is out and the game picks another letter from the last answer: after <b>Germany</b>, the Y could become an R.</p>
        <h3>Team up and against the clock</h3>
        <p>In <b>Team up</b>, everyone shares one clock that starts at 60 seconds. Every answer adds a few more, and a <b>deep cut</b> adds three on top. The longer the chain, the less an answer adds. Nobody can lose: you play for the longest chain. A new letter costs 10 seconds. <b>Against the clock</b> is the same game on your own, under Solo.</p>
        <h3>Daily challenge</h3>
        <p>One category and one first letter for everyone, every day, against the clock. You get one try, and three computers have left a score to beat.</p>
        <h3>Challenge a friend</h3>
        <p>After a game against the clock you can send a friend a link. They get the same category and the same first letter, and your score to beat.</p>
        <h3>Trophies</h3>
        <p>Long chains, fast answers and beaten computers earn trophies. You find them on the main menu, and they stay on this device.</p>
        <h3>The poster</h3>
        <p>Every game ends as a poster: the whole chain, each answer in the colour of whoever said it. Tap an answer to read more about it, or save the poster as a picture.</p>
        <h3>The clock</h3>
        <p>Three wrong guesses in one turn start a 10-second timer, and more guesses won’t reset it. When any clock runs out, whatever you’ve typed is sent, so half a second is enough. Online, a turn without a time limit still ends after two minutes.</p>
        <h3>Game settings</h3>
        <p>Every underlined word in the setup can be changed. Pick <b>Classic</b>, <b>Party</b>, <b>Blitz</b>, <b>Full chaos</b> or <b>Medley</b> rules, or change the details yourself. In a Medley, every round is another category and the letter carries over. You choose which categories are in it. You can set a time limit that may get shorter as the chain grows, give everyone more lives, change how many skips and random letters there are, and turn off votes on unknown answers. With more lives, running out of time or giving up costs one, and the next player gets the same letter.</p>
        <h3>Matches</h3>
        <p>One game is quickly over, so you can also play a match: the first to win two, three or five games takes it. The next player starts each new game.</p>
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
        <p>Answers come from <a href="https://www.wikidata.org" target="_blank" rel="noreferrer">Wikidata</a>. Listener counts come from <a href="https://kworb.net" target="_blank" rel="noreferrer">kworb.net</a>. Pictures come from Wikimedia, <a href="https://www.tvmaze.com" target="_blank" rel="noreferrer">TVmaze</a>, Deezer and TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </div>
    </Dialog>
  )
}
