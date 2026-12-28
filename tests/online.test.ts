import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, before, describe, test } from 'node:test'
import { io, type Socket } from 'socket.io-client'
import type { Action, Reply } from '../shared/engine.ts'
import type { ClientEvents, JoinReply, RoomView, ServerEvents, Ticket } from '../shared/protocol.ts'

process.env.CACHE_DB = ':memory:'
const { createApp } = await import('../server/app.ts')
const http = createApp({ reconnectMs: 400 })
let url = ''
const open: Client[] = []

before(async () => {
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r))
  url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`
})
after(() => {
  for (const c of open) c.socket.disconnect()
  http.closeAllConnections()
  http.close()
})

let visitor = 0
class Client {
  readonly socket: Socket<ServerEvents, ClientEvents>
  room!: RoomView
  closed = ''
  private waiting: (() => void)[] = []

  constructor() {
    // Each client gets its own address, so tests do not share a rate limit.
    this.socket = io(url, { transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders: { 'x-forwarded-for': `10.0.0.${++visitor}` } })
    this.socket.on('room', (r) => { this.room = r; this.wake() })
    this.socket.on('closed', (reason) => { this.closed = reason; this.wake() })
    open.push(this)
  }
  private wake() { this.waiting.splice(0).forEach((f) => f()) }
  async until(check: () => unknown, ms = 3_000) {
    const end = Date.now() + ms
    while (!check()) {
      if (Date.now() > end) throw new Error('timed out waiting for the room')
      await new Promise<void>((r) => { const t = setTimeout(r, 50); this.waiting.push(() => { clearTimeout(t); r() }) })
    }
  }
  create = (name: string) => new Promise<JoinReply>((r) => this.socket.emit('create', name, r))
  join = (code: string, name: string) => new Promise<JoinReply>((r) => this.socket.emit('join', code, name, r))
  resume = (ticket: Ticket) => new Promise<JoinReply>((r) => this.socket.emit('resume', ticket, r))
  start = () => new Promise<Reply>((r) => this.socket.emit('start', r))
  pick = (c: string) => new Promise<Reply>((r) => this.socket.emit('category', c as never, r))
  lobby = () => new Promise<Reply>((r) => this.socket.emit('lobby', r))
  act = (a: Action) => new Promise<Reply>((r) => this.socket.emit('act', a, r))
}

async function pair(category = 'countries') {
  const a = new Client()
  const b = new Client()
  const made = await a.create('Ada')
  assert.ok(made.ok)
  const joined = await b.join(made.ticket.code.toLowerCase(), '')
  assert.ok(joined.ok)
  await a.pick(category)
  assert.deepEqual(await a.start(), { ok: true })
  await b.until(() => b.room?.game)
  await a.until(() => a.room?.game)
  return { a, b, ticketA: made.ticket, ticketB: joined.ticket }
}

describe('rooms', () => {
  test('codes are eight characters, rooms hold two, only the host starts', async () => {
    const [a, b, c] = [new Client(), new Client(), new Client()]
    const made = await a.create('Ada')
    assert.ok(made.ok)
    assert.match(made.ticket.code, /^[A-HJKMNP-Z2-9]{8}$/)
    assert.equal((await a.start()).ok, false, 'needs an opponent')
    assert.ok((await b.join(made.ticket.code, 'Bo')).ok)
    assert.deepEqual(await c.join(made.ticket.code, 'Cy'), { ok: false, error: 'That room already has two players.' })
    assert.equal((await c.join('ZZZZZZZZ', 'Cy')).ok, false)
    assert.equal((await b.start()).ok, false)
    assert.equal((await b.pick('songs')).ok, false)
    assert.equal((await a.pick('nonsense')).ok, false)
    await b.until(() => b.room.names[0] === 'Ada')
    assert.equal(JSON.stringify(b.room).includes(made.ticket.token), false, 'tokens stay private')
  })

  test('a full game: turns, approvals and the result reach both players', async () => {
    const { a, b } = await pair()
    assert.equal(a.room.game!.turn, 0)
    assert.equal(a.room.names[1], 'Guest 2')
    assert.equal((await b.act({ type: 'submit', text: 'Sweden' })).ok, false, 'not your turn')
    await a.act({ type: 'submit', text: 'sverige' })
    await b.until(() => b.room.game!.chain.length === 1)
    assert.equal(b.room.game!.chain[0].text, 'Sverige')
    assert.equal(b.room.game!.letter, 'E')
    await b.act({ type: 'submit', text: 'Elbonia' })
    await b.act({ type: 'propose', kind: 'niche', proof: 'Mudville' })
    await a.until(() => a.room.game!.phase === 'review')
    assert.equal(a.room.game!.proposal!.proof, 'Mudville')
    assert.equal((await b.act({ type: 'review', accept: true })).ok, false, 'cannot approve your own answer')
    await a.act({ type: 'review', accept: true })
    await b.until(() => b.room.game!.chain.length === 2)
    await a.act({ type: 'give-up' })
    await b.until(() => b.room.game!.phase === 'over')
    assert.deepEqual(b.room.game!.result, { winner: 1, loser: 0, reason: 'gave-up' })
    await b.lobby()
    await a.until(() => a.room.game === null)
    assert.equal(a.room.starter, 1, 'the other player starts the rematch')
  })

  test('both players see the same countdown, and the server ends the game', async () => {
    const { a, b } = await pair()
    for (const t of ['Zzz one', 'Zzz two', 'Zzz three']) await a.act({ type: 'submit', text: t })
    await b.until(() => b.room.game!.timer)
    const gap = Math.abs(a.room.game!.timer!.left - b.room.game!.timer!.left)
    assert.ok(gap < 50, `countdowns differ by ${gap} ms`)
    const started = Date.now()
    await b.until(() => b.room.game!.phase === 'over', 11_000)
    const took = Date.now() - started
    assert.ok(took > 9_700 && took < 10_500, `ended after ${took} ms`)
    assert.equal(b.room.game!.result!.reason, 'timeout')
  })

  test('a dropped player can return, and a missing one ends the game unrecorded', async () => {
    const { a, b, ticketB } = await pair()
    await a.act({ type: 'submit', text: 'Sweden' })
    b.socket.disconnect()
    await a.until(() => !a.room.connected[1])
    const again = new Client()
    assert.equal((await again.resume({ code: ticketB.code, token: 'guess' })).ok, false)
    assert.ok((await again.resume(ticketB)).ok)
    await again.until(() => again.room?.game)
    assert.equal(again.room.you, 1)
    assert.equal(again.room.game!.chain.length, 1)
    again.socket.disconnect()
    await a.until(() => a.room.abandonedBy)
    assert.equal(a.room.game, null)
  })

  test('malformed messages are refused, floods are slowed, the server survives', async () => {
    const { a, b } = await pair()
    for (const junk of [null, 7, 'x', {}, { type: 'submit' }, { type: 'submit', text: { a: 1 } }, { type: 'constructor' }, { type: 'choose', id: {} }, { type: 'propose', proof: [] }]) {
      assert.equal((await a.act(junk as never)).ok, false, JSON.stringify(junk))
    }
    a.socket.emit('act', { type: 'skip' } as never, undefined as never)
    const replies = await Promise.all(Array.from({ length: 60 }, () => b.act({ type: 'skip' })))
    assert.ok(replies.some((r) => !r.ok && r.error.startsWith('Slow down')))
    assert.ok((await fetch(`${url}/api/health`)).ok)
  })
})

describe('http', () => {
  test('packs are compressed, versioned and cacheable; unknown paths are 404', async () => {
    const list = await (await fetch(`${url}/api/packs`)).json()
    const res = await fetch(`${url}/api/packs/countries?v=${list.countries.hash}`)
    assert.match(res.headers.get('cache-control')!, /immutable/)
    assert.equal((await res.json()).entries.length, 197)
    for (const path of ['/api/packs/nope', '/api/art/countries/Q0', '/api/art/__proto__/Q1', '/api/other']) assert.equal((await fetch(url + path)).status, 404, path)
  })
})
