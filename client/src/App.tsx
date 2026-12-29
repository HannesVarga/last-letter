import { useCallback, useEffect, useRef, useState } from 'react'
import { WATCHING, type Seat } from '../../shared/engine.ts'
import { readChallenge } from '../../shared/challenge.ts'
import { dayOf } from '../../shared/daily.ts'
import { cleanCode } from '../../shared/protocol.ts'
import { isOutdated } from './lib/fresh.ts'
import { record } from './lib/history.ts'
import { award } from './lib/trophies.ts'
import { dailyResult, saveBest } from './lib/scores.ts'
import type { Session } from './lib/session.ts'
import { buzz, isMuted, setMuted, sound } from './lib/sound.ts'
import { loadTheme, save, saveTheme } from './lib/store.ts'
import { useAppHeight } from './lib/useAppHeight.ts'
import { useLocalGame } from './lib/useLocalGame.ts'
import { useOnline } from './lib/useOnline.ts'
import { ChallengeIntro } from './screens/Challenge.tsx'
import { Daily } from './screens/Daily.tsx'
import { GameOver } from './screens/GameOver.tsx'
import { GameScreen, Players } from './screens/GameScreen.tsx'
import { Home, RunningChain } from './screens/Home.tsx'
import { HistoryPopup, HowToPlay } from './screens/Info.tsx'
import { LocalSetup } from './screens/LocalSetup.tsx'
import { Lobby, OnlineEntry } from './screens/OnlineSetup.tsx'
import { TrophiesPopup } from './screens/Trophies.tsx'
import { Logo } from './ui/bits.tsx'
import { Confirm, Dialog } from './ui/Dialog.tsx'

/** Sounds and history follow the game itself, wherever it runs. */
function useGameEvents(session: Session | null) {
  const before = useRef<{ id: string; answers: number; over: boolean; out: number; lost: boolean; lives: number; bomb: boolean } | null>(null)
  const view = session?.view
  const daily = session?.daily
  const you = session?.you ?? null
  useEffect(() => {
    if (!view) return void (before.current = null)
    const now = {
      id: view.id, answers: view.chain.length, over: view.phase === 'over', out: view.players.filter((p) => p.out).length,
      lives: view.players.reduce((n, p) => n + p.lives, 0), bomb: view.rule?.id === 'bomb',
      lost: typeof you === 'number' && !!view.players[you].out,
    }
    const last = before.current
    before.current = now
    if (now.over && you !== WATCHING) {
      saveBest(view)
      record(view, daily?.day)
      award(view, you, daily)
    }
    if (last?.id !== now.id) return
    if (last.bomb && now.lives < last.lives && (!now.bomb || view.result?.reason === 'bomb')) sound('boom')
    if (now.lost && !last.lost) sound('lose')
    else if (now.over && !last.over) sound(now.lost ? 'pop' : 'win')
    else if (now.out > last.out) sound(you === null ? 'lose' : 'pop')
    else if (now.lives < last.lives) sound('hurt')
    else if (now.answers > last.answers) sound('pop')
  }, [view, you])
}

const TITLE = document.title

/** Online, players look away while they wait: a sound, a buzz and the tab's title call them back. */
function useTurnSignal(session: Session | null, online: boolean) {
  const view = session?.view
  const you = session?.you ?? null
  let wanted: 'turn' | 'vote' | null = null
  if (online && view && typeof you === 'number' && view.phase !== 'over' && !view.players[you].out) {
    const { proposal } = view
    if (proposal) wanted = proposal.by !== you && !proposal.voted.includes(you) ? 'vote' : null
    else if (view.turn === you) wanted = 'turn'
  }
  const was = useRef(wanted)
  useEffect(() => {
    if (wanted && wanted !== was.current) {
      sound('turn')
      buzz()
    }
    was.current = wanted
  }, [wanted, view?.id])
  const waiting = online && view && view.phase !== 'over' && !wanted ? (view.proposal ? 'Voting' : `${view.players[view.turn].name}’s turn`) : null
  const title = wanted === 'turn' ? '▶ Your turn!' : wanted === 'vote' ? '▶ Your vote!' : waiting
  useEffect(() => {
    document.title = title ? `${title} · ${TITLE}` : TITLE
    return () => { document.title = TITLE }
  }, [title])
}

/** What happens to a game when this player walks away from it. */
function leaving({ view, you, daily }: Session): string {
  const { length } = view.chain
  if (daily) return `You only get one try a day, so your result will be ${length === 1 ? '1 answer' : `${length} answers`}.`
  if (view.settings.together) return view.mode === 'online' && view.players.filter((p) => !p.out).length > 1 ? 'The others carry on with the chain.' : 'This chain won’t count for your record.'
  const standing = view.players.filter((p) => !p.out)
  if (typeof you === 'number' && !view.players[you].out) {
    // In a bigger online game, the others play on.
    if (standing.length > 2) return 'You’ll be out, and the others keep playing.'
    if (view.players.some((p) => p.out && p.out.reason !== 'left')) return `${standing.find((p) => p !== view.players[you])!.name} wins if you leave now.`
  } else if (you !== null) return 'The others keep playing without you.'
  return 'It ends without a winner and won’t be saved in your history.'
}

const dailyDone = () => !!dailyResult(dayOf())

export function App() {
  const [invite, setInvite] = useState(() => cleanCode(new URLSearchParams(location.search).get('room')))
  const [challenge] = useState(() => readChallenge(new URLSearchParams(location.search).get('challenge')))
  const [screen, setScreen] = useState<'home' | 'local' | 'solo' | 'online' | 'daily' | 'challenge'>(() => (invite ? 'online' : challenge ? 'challenge' : 'home'))
  const [popup, setPopup] = useState<'help' | 'history' | 'trophies' | 'leave' | 'menu' | null>(null)
  const [theme, setTheme] = useState(loadTheme)
  const [quiet, setQuiet] = useState(isMuted)
  const local = useLocalGame()
  const online = useOnline()

  const room = online.room?.view ?? null
  const remote: Session | null = room?.game && online.room
    ? {
        view: room.game, at: online.room.at, you: room.playing ?? WATCHING, act: online.act, draft: online.draft,
        wins: room.game.players.map((_, seat) => room.wins[room.seats.indexOf(seat as Seat)] ?? 0),
        typing: online.typing, reactions: { list: online.reactions, send: online.react },
      }
    : null
  const session = room ? remote : local.session
  const active = !!session && session.view.phase !== 'over'
  useGameEvents(session)
  useTurnSignal(session, !!room)
  useAppHeight(active)

  // The room code only matters for the first visit through an invite link.
  useEffect(() => { if (location.search) history.replaceState(null, '', location.pathname) }, [])

  // One soft click for every button, wherever it is.
  useEffect(() => {
    const click = (e: MouseEvent) => { if ((e.target as Element).closest?.('button:not(:disabled)')) sound('click') }
    document.addEventListener('click', click)
    return () => document.removeEventListener('click', click)
  }, [])

  // Same-screen games live in this tab, so warn before closing it.
  const localActive = active && !room
  useEffect(() => {
    if (!localActive) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [localActive])

  // A phone can keep the game open for weeks. Coming back to the main menu is a good moment for a newer version.
  const idle = screen === 'home' && !session && !room && !popup && !online.resuming && !online.message
  const idleNow = useRef(idle)
  idleNow.current = idle
  useEffect(() => {
    if (!idle) return
    const check = async () => {
      if (document.visibilityState === 'visible' && (await isOutdated()) && idleNow.current) location.reload()
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [idle])

  // Every new screen starts at the top.
  const place = room ? (session ? `${session.view.id}${active}` : 'lobby') : session ? `${session.view.id}${active}` : screen
  // scrollTo returns a promise in newer browsers, which an effect must not return.
  useEffect(() => { void scrollTo(0, 0) }, [place])

  const goHome = useCallback(() => {
    // Also puts away a message about a room that is gone.
    if (room || online.message) online.leave()
    local.stop()
    setInvite('')
    setPopup(null)
    setScreen('home')
  }, [room, online.message, online.leave, local.stop])
  const askHome = () => (active ? setPopup('leave') : goHome())

  // Anyone can go on at one device; online, that is up to the host.
  const together = !!room && room.names.filter(Boolean).length > 1
  const again = !room ? local.again : room.you === 0 && together ? online.start : undefined
  const rematch = room && together
    ? { names: room.names.filter((name, place) => name !== null && place !== room.you && room.rematch[place]) as string[], asked: room.rematch[room.you], ask: room.you === 0 ? undefined : online.askRematch }
    : undefined

  let content
  if (online.resuming && !room) content = <main className="page c0"><h1 className="say">Getting you back in…</h1></main>
  // Its result stays there all day, so it is not a game over like the others.
  else if (session && !(session.daily && !active)) {
    content = active
      ? <GameScreen key={session.view.id} session={session} lost={!!room && online.lost} away={room?.away ?? []} />
      : <GameOver session={session} onAgain={again} rematch={rematch} onHistory={() => setPopup('history')} onHome={goHome} onNewGame={() => { if (room) void online.lobby(); else local.stop() }} />
  } else if (room) content = <Lobby room={room} online={online} />
  else if (screen === 'challenge' && challenge) content = <ChallengeIntro challenge={challenge} onStart={local.start} />
  else if (screen === 'daily') content = <Daily onStart={local.start} onHome={goHome} onPractice={() => { save('level', 'clock'); local.stop(); setScreen('solo') }} />
  else if (screen === 'local' || screen === 'solo') content = <LocalSetup key={screen} solo={screen === 'solo'} onStart={local.start} />
  else if (screen === 'online' || online.message) content = <OnlineEntry online={online} invite={invite} />
  else content = <Home onOnline={() => setScreen('online')} onLocal={() => setScreen('local')} onSolo={() => setScreen('solo')} onDaily={() => setScreen('daily')} onHistory={() => setPopup('history')} onTrophies={() => setPopup('trophies')} onHelp={() => setPopup('help')} />

  const home = idle || (screen === 'home' && !session && !room && !online.message)
  // The page around the game takes its colour, down to the bars of the browser.
  const tone = active ? 'cn' : session || room ? 'cn' : online.resuming || online.message ? 'c0' : { home: 'cn', local: 'c2', solo: 'c1', online: 'c0', daily: dailyDone() ? 'cn' : 'c3', challenge: 'c1' }[screen]
  const header = useRef<HTMLElement>(null)
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(header.current!).backgroundColor)
  }, [tone, theme])

  const leaveWord = active ? 'Leave game' : room && !session ? 'Leave room' : 'Main menu'
  const toggles = (
    <>
      <button type="button" aria-pressed={!quiet} onClick={() => { setMuted(!quiet); setQuiet(!quiet) }}>{quiet ? 'Sound is off' : 'Sound is on'}</button>
      <button type="button" onClick={() => { const next = theme === 'day' ? 'night' : 'day'; saveTheme(next); setTheme(next) }}>{theme === 'day' ? 'Lights off' : 'Lights on'}</button>
      {!home && <button type="button" onClick={() => setPopup('help')}>How to play</button>}
      {!home && <button type="button" onClick={askHome}>{leaveWord}</button>}
    </>
  )

  return (
    <>
      <header ref={header} className={`top ${tone} ${active ? 'top-game' : ''}`}>
        <Logo onClick={askHome} />
        {home && <RunningChain />}
        {active && <Players session={session} away={room?.away ?? []} />}
        <nav className="top-words" aria-label="Game controls">{toggles}</nav>
        <button type="button" className="top-menu" aria-haspopup="dialog" onClick={() => setPopup('menu')}>Menu</button>
      </header>
      {content}
      {popup === 'menu' && <Dialog title="Menu" onClose={() => setPopup(null)}><nav className="menu">{toggles}</nav></Dialog>}
      {popup === 'help' && <HowToPlay onClose={() => setPopup(null)} />}
      {popup === 'history' && <HistoryPopup onClose={() => setPopup(null)} />}
      {popup === 'trophies' && <TrophiesPopup onClose={() => setPopup(null)} />}
      {popup === 'leave' && active && (
        <Confirm title="Leave this game?" yes="Leave game" no="Keep playing" onNo={() => setPopup(null)} onYes={goHome}>
          {leaving(session)}
        </Confirm>
      )}
    </>
  )
}
