import { useCallback, useEffect, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import type { Action, Reply } from '../../../shared/engine.ts'
import type { Choice } from '../../../shared/pack.ts'
import type { Settings } from '../../../shared/settings.ts'
import { REACTIONS, type ClientEvents, type JoinReply, type RoomView, type ServerEvents, type Ticket } from '../../../shared/protocol.ts'
import type { Reaction } from './session.ts'

const TICKET = 'last-letter:ticket'

function readTicket(): Ticket | null {
  try {
    return JSON.parse(sessionStorage.getItem(TICKET) ?? 'null')
  } catch {
    return null
  }
}
function writeTicket(ticket: Ticket | null) {
  try {
    if (ticket) sessionStorage.setItem(TICKET, JSON.stringify(ticket))
    else sessionStorage.removeItem(TICKET)
  } catch {
    // Without storage the seat cannot be reclaimed after a refresh.
  }
}

/** Free hosting puts an idle server to sleep, and waking it takes about a minute. */
const WAKE_MS = 75_000
const SLOW_MS = 4_000

/** The others see "typing" for this long after the last sign of it. */
const TYPING_MS = 1_800
const REACTION_SHOWN_MS = 2_600
/** Often enough that the last letters still arrive when time runs out. */
const DRAFT_MS = 250

const OFFLINE = { ok: false as const, error: 'Can’t reach the game server. Check your connection and try again.' }

/** Online play: the server runs the game and this only shows it. */
export function useOnline() {
  const socket = useRef<Socket<ServerEvents, ClientEvents> | null>(null)
  const [room, setRoom] = useState<{ view: RoomView; at: number } | null>(null)
  const [lost, setLost] = useState(false)
  const [typing, setTyping] = useState(false)
  const [reactions, setReactions] = useState<Reaction[]>([])
  const latest = useRef<RoomView | null>(null)
  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const draftTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const draftText = useRef('')
  const reactionId = useRef(0)
  const [message, setMessage] = useState<string | null>(null)
  /** The server is taking so long that it is probably waking up. */
  const [waking, setWaking] = useState(false)
  const [resuming, setResuming] = useState(() => readTicket() !== null)

  const forget = useCallback((why: string | null) => {
    writeTicket(null)
    setRoom(null)
    setLost(false)
    setResuming(false)
    setMessage(why)
  }, [])

  const connect = useCallback(() => {
    if (socket.current) return socket.current
    const s: Socket<ServerEvents, ClientEvents> = io({ transports: ['websocket', 'polling'], reconnectionDelayMax: 3_000 })
    socket.current = s
    s.on('room', (view) => {
      const before = latest.current?.game
      if (before?.turn !== view.game?.turn || before?.chain.length !== view.game?.chain.length) setTyping(false)
      latest.current = view
      setRoom({ view, at: performance.now() })
      setLost(false)
      setResuming(false)
    })
    s.on('typing', () => {
      setTyping(true)
      clearTimeout(typingTimer.current)
      typingTimer.current = setTimeout(() => setTyping(false), TYPING_MS)
    })
    s.on('reaction', (place, n) => {
      const name = latest.current?.names[place]
      if (!name || !REACTIONS[n]) return
      const id = ++reactionId.current
      setReactions((all) => [...all.slice(-7), { id, name, seat: latest.current!.seats[place], emoji: REACTIONS[n] }])
      setTimeout(() => setReactions((all) => all.filter((r) => r.id !== id)), REACTION_SHOWN_MS)
    })
    s.on('closed', (reason) => {
      forget(reason)
      s.disconnect()
      socket.current = null
    })
    s.on('connect', () => {
      const ticket = readTicket()
      if (ticket) s.emit('resume', ticket, (r) => { if (!r.ok) forget(r.error) })
    })
    s.on('disconnect', () => { if (readTicket()) setLost(true) })
    s.on('connect_error', () => setResuming(false))
    return s
  }, [forget])

  // Pick up a running game after a refresh.
  useEffect(() => { if (readTicket()) connect() }, [connect])
  useEffect(() => () => { socket.current?.disconnect(); socket.current = null }, [])

  const enter = useCallback(async (ask: (s: Socket<ServerEvents, ClientEvents>) => Promise<JoinReply>): Promise<Reply> => {
    setMessage(null)
    writeTicket(null)
    if (!navigator.onLine) return OFFLINE
    const s = connect()
    const slow = setTimeout(() => setWaking(true), SLOW_MS)
    try {
      const reply = await ask(s)
      if (reply.ok) writeTicket(reply.ticket)
      return reply.ok ? { ok: true } : reply
    } catch {
      return OFFLINE
    } finally {
      clearTimeout(slow)
      setWaking(false)
    }
  }, [connect])

  const create = useCallback((name: string) => enter((s) => s.timeout(WAKE_MS).emitWithAck('create', name)), [enter])
  const join = useCallback((code: string, name: string) => enter((s) => s.timeout(WAKE_MS).emitWithAck('join', code, name)), [enter])

  const ask = useCallback(async (run: (s: Socket<ServerEvents, ClientEvents>) => Promise<Reply>): Promise<Reply> => {
    const s = socket.current
    if (!s?.connected) return OFFLINE
    return run(s).catch(() => OFFLINE)
  }, [])
  const act = useCallback((action: Action) => ask((s) => s.timeout(5_000).emitWithAck('act', action)), [ask])
  const start = useCallback(() => ask((s) => s.timeout(15_000).emitWithAck('start')), [ask])
  const lobby = useCallback(() => ask((s) => s.timeout(5_000).emitWithAck('lobby')), [ask])
  const askRematch = useCallback(() => ask((s) => s.timeout(5_000).emitWithAck('rematch')), [ask])
  const react = useCallback((n: number) => { socket.current?.emit('react', n) }, [])
  /** Sends the first letter at once and then the latest text a few times a second. */
  const draft = useCallback((text: string) => {
    const waiting = draftTimer.current !== undefined
    draftText.current = text
    if (waiting) return
    const send = (sent: string | null) => {
      if (draftText.current === sent) return void (draftTimer.current = undefined)
      const now = draftText.current
      socket.current?.emit('draft', now)
      draftTimer.current = setTimeout(() => send(now), DRAFT_MS)
    }
    send(null)
  }, [])
  const setCategory = useCallback((c: Choice) => ask((s) => s.timeout(5_000).emitWithAck('category', c)), [ask])

  const setSettings = useCallback((settings: Settings) => ask((s) => s.timeout(5_000).emitWithAck('settings', settings)), [ask])

  const leave = useCallback(() => {
    socket.current?.emit('leave')
    // Give the message a moment to go out before closing the connection.
    const s = socket.current
    socket.current = null
    setTimeout(() => s?.disconnect(), 200)
    forget(null)
  }, [forget])

  return { room, lost, message, resuming, waking, create, join, start, act, draft, typing, react, reactions, askRematch, lobby, setCategory, setSettings, leave, clearMessage: () => setMessage(null) }
}

export type Online = ReturnType<typeof useOnline>
