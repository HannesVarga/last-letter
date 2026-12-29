import { useEffect, useRef, useState } from 'react'
import { CHOICE_INFO } from '../../../shared/categories.ts'
import { MAX_PLAYERS, MIN_PLAYERS, type Reply, type Seat } from '../../../shared/engine.ts'
import { cleanSettings, CLASSIC, sameSettings, type Settings } from '../../../shared/settings.ts'
import { cleanCode, CODE_LENGTH, type RoomView } from '../../../shared/protocol.ts'
import { load, save } from '../lib/store.ts'
import type { Online } from '../lib/useOnline.ts'
import { Avatar } from '../ui/Avatars.tsx'
import { CategoryPicker } from '../ui/bits.tsx'
import { Back, Check, CHOICE_ICONS, Copy, Link } from '../ui/Icons.tsx'
import { SettingsPanel, SettingsTags } from '../ui/Settings.tsx'
import { NameField, nameOf, type NameValue } from '../ui/NameField.tsx'

export function OnlineEntry({ online, invite, onBack }: { online: Online; invite: string; onBack: () => void }) {
  const [name, setName] = useState<NameValue>(() => load('online-name', { text: '', guest: false }))
  const [code, setCode] = useState(invite)
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState<'create' | 'join' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const chosen = nameOf(name, '')

  // Start waking a sleeping server while the player types their name.
  useEffect(() => { fetch('/api/health').catch(() => {}) }, [])

  const go = async (what: 'create' | 'join') => {
    setChecked(true)
    if (chosen === null) return
    if (what === 'join' && cleanCode(code).length !== CODE_LENGTH) return setError(`Room codes have ${CODE_LENGTH} characters.`)
    save('online-name', name)
    setBusy(what)
    setError(null)
    online.clearMessage()
    const reply = await (what === 'create' ? online.create(chosen) : online.join(cleanCode(code), chosen))
    if (!reply.ok) setError(reply.error)
    setBusy(null)
  }

  const join = (
    <form className="panel entry" onSubmit={(e) => { e.preventDefault(); void go('join') }}>
      <h2>{invite ? 'You’re invited' : 'Join a room'}</h2>
      <label htmlFor="code">Room code</label>
      <input id="code" className="input code-input" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="8 characters" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
      <button type="submit" className="button purple big" disabled={!!busy}>{busy === 'join' ? 'Joining…' : 'Join room'}</button>
    </form>
  )
  const create = (
    <section className="panel entry">
      <h2>Create a room</h2>
      <p>You get a code to send to up to three friends. You pick the category and play first.</p>
      <button type="button" className="button primary big" disabled={!!busy} onClick={() => void go('create')}>{busy === 'create' ? 'Creating…' : 'Create room'}</button>
    </section>
  )

  return (
    <main className="setup">
      <button type="button" className="link" onClick={onBack}><Back size={18} /> Main menu</button>
      <h1>Online</h1>
      {(error ?? online.message) && <p className="banner bad" role="alert">{error ?? online.message}</p>}
      {online.waking && <p className="banner warn" role="status">Waking up the game server. This can take a minute.</p>}
      <section className="panel setup-panel"><NameField id="online-name" label="Your name" value={name} onChange={setName} error={checked && chosen === null} /></section>
      <div className="entries">{invite ? <>{join}{create}</> : <>{create}{join}</>}</div>
    </main>
  )
}

function CopyButton({ text, label, icon }: { text: string; label: string; icon: 'code' | 'link' }) {
  const [done, setDone] = useState<boolean | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    const ok = await navigator.clipboard?.writeText(text).then(() => true, () => false)
    setDone(!!ok)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setDone(null), 2_000)
  }
  const Icon = done ? Check : icon === 'code' ? Copy : Link
  return <button type="button" className="button quiet" onClick={copy}><Icon size={18} /> {done === null ? label : done ? 'Copied' : 'Copy blocked, select it instead'}</button>
}

export function Lobby({ room, online, onLeave }: { room: RoomView; online: Online; onLeave: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const host = room.you === 0
  const count = room.names.filter((n) => n !== null).length
  const ready = count >= MIN_PLAYERS
  const Icon = CHOICE_ICONS[room.category]
  const change = (settings: Settings) => {
    save('settings', settings)
    void run(() => online.setSettings(settings))
  }
  // A new room starts with the settings its host used last time.
  useEffect(() => {
    const mine = cleanSettings(load('settings', null))
    if (host && count === 1 && !room.abandonedBy && sameSettings(room.settings, CLASSIC) && !sameSettings(mine, CLASSIC)) void online.setSettings(mine)
  }, [])
  const run = async (job: () => Promise<Reply>) => {
    setBusy(true)
    const reply = await job()
    setError(reply.ok ? null : reply.error)
    setBusy(false)
  }
  return (
    <main className="setup">
      <button type="button" className="link" onClick={onLeave}><Back size={18} /> Leave room</button>
      <h1>{ready ? 'Ready when you are' : 'Waiting for friends'}</h1>
      {room.abandonedBy && <p className="banner warn" role="status">{room.abandonedBy} left, so that game doesn’t count.</p>}
      {online.lost && <p className="banner warn" role="status">Connection lost. Reconnecting…</p>}
      <section className="panel lobby-code">
        <p id="code-label">Room code</p>
        <p className="code" aria-labelledby="code-label" aria-description={[...room.code].join(' ')}>{room.code.slice(0, 4)}<i />{room.code.slice(4)}</p>
        <div className="row">
          <CopyButton text={room.code} label="Copy code" icon="code" />
          <CopyButton text={`${location.origin}/?room=${room.code}`} label="Copy invite link" icon="link" />
        </div>
      </section>
      <section className="lobby-seats" aria-live="polite">
        {room.names.map((name, i) => (
          <div key={i} className={`panel lobby-seat ${name ? '' : 'empty'}`}>
            <Avatar seat={i as Seat} />
            <span>
              <strong>{name ?? 'Free seat'}</strong>
              <small>{name === null ? (i < MIN_PLAYERS ? 'Send them the code' : 'Optional') : !room.connected[i] ? 'Reconnecting…' : [i === room.you ? 'You' : 'Connected', i === 0 && 'Host', ready && i === room.starter && 'Plays first', room.wins[i] > 0 && `${room.wins[i]} ${room.wins[i] === 1 ? 'win' : 'wins'}`].filter(Boolean).join(' · ')}</small>
            </span>
          </div>
        ))}
      </section>
      <section className="panel setup-panel">
        {host
          ? <CategoryPicker value={room.category} onChange={(c) => void run(() => online.setCategory(c))} />
          : <p className="picked"><Icon size={34} /><span><small>{room.names[0]} is picking the category</small><strong>{CHOICE_INFO[room.category].label}</strong></span></p>}
        {host ? <SettingsPanel value={room.settings} onChange={change} /> : <SettingsTags value={room.settings} />}
        {error && <p className="field-error" role="alert">{error}</p>}
        {host
          ? <button type="button" className="button primary big" disabled={!ready || busy || online.lost} onClick={() => void run(online.start)}>{!ready ? 'Waiting for someone to join' : busy ? 'Starting…' : `Start with ${count} players`}</button>
          : <p className="hint">The game starts when {room.names[0]} is ready.</p>}
        {ready && count < MAX_PLAYERS && <p className="hint">{MAX_PLAYERS - count === 1 ? 'One more friend' : `Up to ${MAX_PLAYERS - count} more friends`} can still join with the same code.</p>}
      </section>
    </main>
  )
}
