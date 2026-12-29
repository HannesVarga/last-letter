import { useEffect, useRef, useState } from 'react'
import { MAX_PLAYERS, MIN_PLAYERS, type Reply } from '../../../shared/engine.ts'
import { cleanCode, cleanName, CODE_LENGTH, type RoomView } from '../../../shared/protocol.ts'
import { cleanSettings, CLASSIC, sameSettings, TOGETHER, type Settings } from '../../../shared/settings.ts'
import { load, save } from '../lib/store.ts'
import type { Online } from '../lib/useOnline.ts'
import { count, say } from '../ui/bits.tsx'
import { Fit } from '../ui/Fit.tsx'
import { Go } from '../ui/Go.tsx'
import { QrCode } from '../ui/Qr.tsx'
import { categorySlot, houseRules, paceParts, pick, readRules, SIDES } from '../ui/rules.ts'
import { NameWord, Sentences, type Line } from '../ui/Sentence.tsx'
import { NOBODY, type NameValue } from './LocalSetup.tsx'

export function OnlineEntry({ online, invite }: { online: Online; invite: string }) {
  const [name, setName] = useState(() => { const last = load<NameValue>('online-name', NOBODY); return last.guest ? '' : last.text })
  const [code, setCode] = useState(invite)
  const [busy, setBusy] = useState<'create' | 'join' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)

  // Start waking a sleeping server while the player types their name.
  useEffect(() => { fetch('/api/health').catch(() => {}) }, [])

  const go = async (what: 'create' | 'join') => {
    if (what === 'join' && cleanCode(code).length !== CODE_LENGTH) {
      setError(`Room codes have ${CODE_LENGTH} characters.`)
      return field.current?.focus()
    }
    const known = cleanName(name)
    save('online-name', { text: name, guest: !known } satisfies NameValue)
    setBusy(what)
    setError(null)
    online.clearMessage()
    const reply = await (what === 'create' ? online.create(known) : online.join(cleanCode(code), known))
    if (!reply.ok) setError(reply.error)
    setBusy(null)
  }

  const join = (
    <form className="way c3" key="join" onSubmit={(e) => { e.preventDefault(); void go('join') }}>
      <div className="way-text">
        <h2>{invite ? 'You’re invited' : 'Join a friend'}</h2>
        <p>{invite ? 'The code is already filled in.' : 'Type the code they gave you.'}</p>
      </div>
      <input ref={field} id="code" className="code-input" aria-label="Room code" value={code} onChange={(e) => { setCode(cleanCode(e.target.value)); setError(null) }} placeholder="Code" enterKeyHint="go" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
      <button type="submit" className="block big-block" disabled={!!busy}>{busy === 'join' ? 'Joining…' : 'Join'}</button>
    </form>
  )
  const create = (
    <button type="button" key="create" className="way way-button c1" disabled={!!busy} onClick={() => void go('create')}>
      <Fit text={busy === 'create' ? 'One moment' : 'Start a room'} />
      <span className="about">You get a code to send to up to three friends</span>
    </button>
  )
  const problem = error ?? online.message

  return (
    <main className="page c0 online">
      <h1 className="sr">Online</h1>
      <Sentences lines={[{ id: 'who', parts: ['I’m ', { key: 'name', node: <NameWord id="online-name" label="Your name" value={name} placeholder="Guest" onChange={setName} /> }, invite ? '. Let me in!' : ' and I want to play with friends.'] }]} />
      {problem && <p className="alert" role="alert">{problem}</p>}
      {online.waking && <p className="alert" role="status">Waking up the game server. This can take a minute.</p>}
      <div className="ways">{invite ? [join, create] : [create, join]}</div>
    </main>
  )
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState<boolean | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    const ok = await navigator.clipboard?.writeText(text).then(() => true, () => false)
    setDone(!!ok)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setDone(null), 2_000)
  }
  return <button type="button" className="act" onClick={copy}>{done === null ? label : done ? 'Copied' : 'Copying is blocked here'}</button>
}

/** The code, and quicker ways to get friends in: scan it, or send them the link. */
function Invite({ code }: { code: string }) {
  const link = `${location.origin}/?room=${code}`
  // "localhost" means something else on every device.
  const reachable = !/^(localhost|127\.|\[::1\])/.test(location.hostname)
  const sheet = matchMedia('(pointer: coarse)').matches && 'share' in navigator
  return (
    <section className="invite" aria-label="Invite friends">
      <div className="invite-code">
        <p id="code-label">Send this code to your friends{reachable && ', or let them scan it'}</p>
        <p className="code" aria-labelledby="code-label" aria-description={[...code].join(' ')}><Fit text={code} /></p>
        <div className="acts">
          {sheet
            ? <button type="button" className="block" onClick={() => void navigator.share({ title: 'Last Letter', text: `Join my Last Letter game with the code ${code}`, url: link }).catch(() => {})}>Invite friends</button>
            : <CopyButton text={link} label="Copy the link" />}
          <CopyButton text={code} label="Copy the code" />
        </div>
      </div>
      {reachable && <QrCode text={link} label="QR code that opens this room" />}
    </section>
  )
}

export function Lobby({ room, online }: { room: RoomView; online: Online }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const host = room.you === 0
  const players = room.names.filter((n) => n !== null).length
  const ready = players >= MIN_PLAYERS
  const { settings } = room
  const change = (next: Settings) => {
    save('settings', next)
    void run(() => online.setSettings(next))
  }
  const set = (part: Partial<Settings>) => change({ ...settings, ...part })
  // A new room starts with the settings its host used last time.
  useEffect(() => {
    const mine = cleanSettings(load('settings', null))
    if (host && players === 1 && !room.abandonedBy && sameSettings(settings, CLASSIC) && !sameSettings(mine, CLASSIC)) void online.setSettings(mine)
  }, [])
  const run = async (job: () => Promise<Reply>) => {
    setBusy(true)
    const reply = await job()
    setError(reply.ok ? null : reply.error)
    setBusy(false)
  }
  const { together } = settings
  const lines: Line[] = host
    ? [
        { id: 'what', parts: [
          'We’ll play ', categorySlot(room.category, (c) => void run(() => online.setCategory(c))), ' ',
          pick<boolean>('sides', 'Sides', SIDES.find((s) => s.value === together)!.text, together, SIDES, (team) => change(team ? TOGETHER : CLASSIC)),
          ...(together ? ['.'] : [',', ...paceParts(settings, set, true)]),
        ] },
        together ? { id: 'clock', small: true, parts: ['One clock for everyone. It starts at 60 seconds, and every answer adds a few more.'] } : houseRules(settings, change, false),
      ]
    : readRules(room.category, settings)
  const status = (i: number) => (!room.connected[i] ? 'Reconnecting…' : [i === room.you ? 'You' : 'Here', i === 0 && 'host', ready && i === room.starter && 'plays first', room.wins[i] > 0 && count(room.wins[i], 'win')].filter(Boolean).join(', '))
  return (
    <main className="page cn lobby">
      <h1 className="sr">{ready ? 'Ready when you are' : 'Waiting for friends'}</h1>
      {room.abandonedBy && <p className="alert" role="status">{room.abandonedBy} left, so that game doesn’t count.</p>}
      {online.lost && <p className="alert" role="status">Connection lost. Reconnecting…</p>}
      <Invite code={room.code} />
      <ul className="seats" aria-live="polite" aria-label="Players">
        {room.names.map((name, i) => (
          <li key={i} className={name ? `seat c${i}` : 'seat free'}>
            {name ? <Fit text={name} widest={120} /> : <span className="seat-free">{i < MIN_PLAYERS ? 'Waiting…' : 'Free seat'}</span>}
            <small>{name ? status(i) : i < MIN_PLAYERS ? 'Send them the code' : 'Optional'}</small>
          </li>
        ))}
      </ul>
      <Sentences lines={lines} />
      {!host && <p className="say say-small">{room.names[0]} picks the game and starts it.</p>}
      {host && ready && players < MAX_PLAYERS && <p className="say say-small">There’s room for {say(MAX_PLAYERS - players)} more with the same code.</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      {host && (ready
        ? <Go tone={0} disabled={busy || online.lost} onClick={() => void run(online.start)}>{busy ? 'Starting' : 'Let’s play'}</Go>
        : <p className="go go-wait">Waiting for someone to join</p>)}
    </main>
  )
}
