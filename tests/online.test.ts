import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, before, describe, test } from 'node:test'
import { io, type Socket } from 'socket.io-client'
import type { Action, Reply } from '../shared/engine.ts'
import type { ClientEvents, JoinReply, RoomView, ServerEvents, Ticket } from '../shared/protocol.ts'

process.env.CACHE_DB = ':memory:'
const { createApp } = await import('../server/app.ts')
const http = createApp({ reconnectMs: 400, first: null })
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
  typing = 0
  reactions: [number, number][] = []
  private waiting: (() => void)[] = []

  constructor() {
    // Each client gets its own address, so tests do not share a rate limit.
    this.socket = io(url, { transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders: { 'x-forwarded-for': `10.0.0.${++visitor}` } })
    this.socket.on('room', (r) => { this.room = r; this.wake() })
    this.socket.on('typing', () => { this.typing++; this.wake() })
    this.socket.on('reaction', (place, n) => { this.reactions.push([place, n]); this.wake() })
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
  set = (s: unknown) => new Promise<Reply>((r) => this.socket.emit('settings', s as never, r))
  rematch = () => new Promise<Reply>((r) => this.socket.emit('rematch', r))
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
  test('codes are five characters, rooms hold four, only the host starts', async () => {
    const [a, b, c] = [new Client(), new Client(), new Client()]
    const made = await a.create('Ada')
    assert.ok(made.ok)
    assert.match(made.ticket.code, /^[B-DF-HJKMNP-TV-Z2-9]{5}$/)
    assert.equal((await a.start()).ok, false, 'needs an opponent')
    assert.ok((await b.join(made.ticket.code, 'Bo')).ok)
    for (const name of ['', 'Bo']) assert.ok((await new Client().join(made.ticket.code, name)).ok)
    await a.until(() => a.room.names[3])
    assert.deepEqual(a.room.names, ['Ada', 'Bo', 'Guest 3', 'Bo 2'])
    assert.match((await c.join(made.ticket.code, 'Cy') as { error: string }).error, /full/)
    assert.equal((await c.join('ZZZZZ', 'Cy')).ok, false)
    assert.equal((await b.start()).ok, false)
    assert.equal((await b.pick('actors')).ok, false)
    assert.equal((await a.pick('nonsense')).ok, false)
    assert.equal((await a.pick('songs')).ok, false, 'a page from before the category was removed')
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
    await b.act({ type: 'propose', proof: 'Mudville' })
    await a.until(() => a.room.game!.phase === 'review')
    assert.equal(a.room.game!.proposal!.proof, 'Mudville')
    assert.equal((await b.act({ type: 'review', accept: true })).ok, false, 'cannot approve your own answer')
    await a.act({ type: 'review', accept: true })
    await b.until(() => b.room.game!.chain.length === 2)
    await a.act({ type: 'give-up' })
    await b.until(() => b.room.game!.backup)
    assert.deepEqual([b.room.game!.turn, b.room.game!.letter, b.room.game!.missed], [1, 'A', null])
    await b.act({ type: 'submit', text: 'Albania' })
    await a.until(() => a.room.game!.phase === 'over')
    assert.deepEqual(a.room.game!.result, { winner: 1, loser: 0, reason: 'gave-up', backed: 'Albania' })
    assert.equal(a.room.game!.missed!.answers.length, 3)
    await b.lobby()
    await a.until(() => a.room.game === null)
    assert.equal(a.room.starter, 1, 'the other player starts the rematch')
  })

  test('both players see the same countdown, and the server ends the game', async () => {
    // Meanwhile, at another table: what is typed when the countdown ends still counts.
    const late = pair().then(async ({ a, b }) => {
      for (const t of ['Zzz one', 'Zzz two', 'Zzz three']) await a.act({ type: 'submit', text: t })
      a.socket.emit('draft', 'swe')
      a.socket.emit('draft', 'sweden')
      b.socket.emit('draft', 'norway')
      await b.until(() => b.room.game!.chain.length, 11_500)
      assert.deepEqual([b.room.game!.chain[0].text, b.room.game!.turn], ['Sweden', 1])
    })
    const { a, b } = await pair()
    for (const t of ['Zzz one', 'Zzz two', 'Zzz three']) await a.act({ type: 'submit', text: t })
    await b.until(() => b.room.game!.timer && !b.room.game!.timer.quiet)
    const gap = Math.abs(a.room.game!.timer!.left - b.room.game!.timer!.left)
    assert.ok(gap < 50, `countdowns differ by ${gap} ms`)
    const started = Date.now()
    await b.until(() => b.room.game!.phase === 'over', 11_000)
    const took = Date.now() - started
    assert.ok(took > 9_700 && took < 10_500, `ended after ${took} ms`)
    assert.equal(b.room.game!.result!.reason, 'timeout')
    await late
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

describe('bigger rooms', () => {
  async function table(names: string[], settings?: unknown) {
    const players = names.map(() => new Client())
    const made = await players[0].create(names[0])
    assert.ok(made.ok)
    for (let i = 1; i < names.length; i++) assert.ok((await players[i].join(made.ticket.code, names[i])).ok)
    await players[0].pick('countries')
    if (settings) await players[0].set(settings)
    assert.deepEqual(await players[0].start(), { ok: true })
    for (const p of players) await p.until(() => p.room?.game)
    return { players, code: made.ticket.code }
  }

  test('four players: turns, votes, knockouts and the rematch', async () => {
    const { players: [a, b, c, d] } = await table(['Ada', 'Bo', 'Cy', 'Di'])
    assert.deepEqual([a, b, c, d].map((p) => p.room.playing), [0, 1, 2, 3])
    await a.act({ type: 'submit', text: 'Sweden' })
    await b.act({ type: 'submit', text: 'Nowhereland' })
    await b.act({ type: 'propose', proof: 'Song' })
    await c.act({ type: 'review', accept: true })
    await d.until(() => d.room.game!.proposal?.voted.length === 1)
    await d.act({ type: 'review', accept: true })
    await a.until(() => a.room.game!.chain.length === 2)
    assert.equal(a.room.game!.turn, 2)
    await c.act({ type: 'give-up' })
    await a.until(() => a.room.game!.players[2].out)
    assert.equal(a.room.game!.turn, 3)
    assert.equal((await c.act({ type: 'submit', text: 'Denmark' })).ok, false)
    await d.act({ type: 'give-up' })
    await a.act({ type: 'give-up' })
    await b.until(() => b.room.game!.backup)
    await b.act({ type: 'submit', text: 'Denmark' })
    for (const p of [a, c, d]) await p.until(() => p.room.game!.result)
    assert.deepEqual(c.room.game!.result, { winner: 1, loser: 0, reason: 'gave-up', backed: 'Denmark' })
    assert.deepEqual([c, d, a].map((p) => p.room.game!.missed!.seat), [2, 3, 0], 'everyone sees their own letter')
    await c.lobby()
    await a.until(() => !a.room.game)
    assert.equal(a.room.starter, 1)
    await a.start()
    await b.until(() => b.room.game?.turn === 1)
  })

  test('when someone leaves, the others play on; the host seat moves along', async () => {
    const { players: [a, b, c] } = await table(['Ada', 'Bo', 'Cy'])
    await a.act({ type: 'submit', text: 'Sweden' })
    a.socket.emit('leave')
    await b.until(() => b.room.game!.players[0].out)
    assert.equal(b.room.you, 0, 'Bo is the host now')
    assert.equal(b.room.playing, 1, 'but keeps the seat in the game')
    assert.equal((await b.act({ type: 'submit', text: 'Norway' })).ok, true)
    await c.until(() => c.room.game!.turn === 2)
    c.socket.disconnect()
    await b.until(() => b.room.away.includes(2))
    await b.until(() => b.room.abandonedBy === 'Cy')
    assert.equal(b.room.game, null, 'nobody was beaten, so there is no winner')
  })

  test('a team shares one clock, carries on when someone leaves, and nobody wins', async () => {
    const { players: [a, b, c] } = await table(['Ada', 'Bo', 'Cy'], { together: true })
    await b.until(() => b.room.game!.settings.together)
    assert.ok(b.room.game!.timer!.left > 55_000)
    assert.equal((await a.act({ type: 'give-up' })).ok, false)
    await a.act({ type: 'submit', text: 'Sweden' })
    await c.until(() => c.room.game!.turn === 1)
    assert.equal(c.room.game!.chain[0].gain, 6)
    b.socket.emit('leave')
    await a.until(() => a.room.game!.turn === 2)
    c.socket.emit('leave')
    await a.until(() => a.room.game!.turn === 0)
    assert.equal(a.room.game!.result, null, 'one player can finish the chain')
    assert.equal((await a.act({ type: 'give-up' })).ok, true)
    await a.until(() => a.room.game!.result)
    assert.equal(a.room.game!.result!.winner, null)
    assert.deepEqual(a.room.wins, [0])
  })

  test('a win counts when someone was beaten before the last one left', async () => {
    const { players: [a, b, c] } = await table(['Ada', 'Bo', 'Cy'])
    await b.act({ type: 'give-up' })
    c.socket.emit('leave')
    await a.until(() => a.room.game!.result)
    assert.deepEqual(a.room.game!.result, { winner: 0, loser: 2, reason: 'left' })
  })

  test('someone who joins mid-game watches and plays in the next one', async () => {
    const { players: [a, b], code } = await table(['Ada', 'Bo'])
    const late = new Client()
    assert.ok((await late.join(code, 'Cy')).ok)
    await late.until(() => late.room?.game)
    assert.equal(late.room.playing, null)
    for (const action of [{ type: 'submit', text: 'Sweden' }, { type: 'give-up' }] as Action[]) assert.equal((await late.act(action)).ok, false)
    await a.act({ type: 'give-up' })
    await late.until(() => late.room.game!.result)
    await b.lobby()
    await a.until(() => !a.room.game)
    await a.start()
    await late.until(() => late.room.playing === 2)
    assert.equal(late.room.game!.players.length, 3)
  })
})

describe('company', () => {
  test('wins add up, and guests can ask for a rematch', async () => {
    const { a, b } = await pair()
    assert.equal((await b.rematch()).ok, false, 'not during a game')
    await a.act({ type: 'give-up' })
    await b.until(() => b.room.game!.result)
    assert.deepEqual([b.room.wins, b.room.seats, b.room.rematch], [[0, 1], [0, 1], [false, false]])
    assert.deepEqual(await b.rematch(), { ok: true })
    await a.until(() => a.room.rematch[1])
    assert.deepEqual(a.room.wins, [0, 1], 'one point per game')
    await a.start()
    await b.until(() => !b.room.game!.result)
    assert.equal(b.room.rematch[1], false)
    await b.act({ type: 'give-up' })
    await a.until(() => a.room.game!.result)
    assert.deepEqual(a.room.wins, [1, 1])
  })

  test('a match ends at its number of wins, and the next game starts a new one', async () => {
    const { a, b } = await pair()
    const lose = async (who: Client, wins: number[]) => {
      // Whose turn it is changes from game to game, so the other one may have to answer first.
      if (a.room.game!.turn !== who.room.playing) await [a, b][a.room.game!.turn].act({ type: 'skip' })
      await who.act({ type: 'give-up' })
      await a.until(() => a.room.game!.result)
      assert.deepEqual(a.room.wins, wins)
    }
    await lose(a, [0, 1])
    await a.lobby()
    await a.set({ match: 2 })
    await a.until(() => a.room.settings.match === 2)
    assert.deepEqual(a.room.wins, [0, 0], 'the game before does not count')
    for (const wins of [[0, 1], [0, 2]]) {
      await a.start()
      await a.until(() => a.room.game && !a.room.game.result)
      await lose(a, wins)
    }
    await a.start()
    await a.until(() => !a.room.game!.result)
    assert.deepEqual(a.room.wins, [0, 0])
  })

  test('the others see that someone is typing, but not what', async () => {
    const { a, b } = await pair()
    a.socket.emit('draft', 'Swe')
    await b.until(() => b.typing)
    b.socket.emit('draft', 'Nor')
    a.socket.emit('draft', { nonsense: true } as never)
    await a.act({ type: 'submit', text: 'Sweden' })
    await b.until(() => b.room.game!.chain.length)
    assert.deepEqual([a.typing, b.typing], [0, 1], 'only for the player on turn, and not to themselves')
  })

  test('reactions reach everyone, one at a time', async () => {
    const { a, b } = await pair()
    for (const n of [2, 3, 99, 'x', -1]) b.socket.emit('react', n as number)
    await a.until(() => a.reactions.length)
    await b.until(() => b.reactions.length)
    await a.act({ type: 'submit', text: 'Sweden' })
    assert.deepEqual([a.reactions, b.reactions], [[[1, 2]], [[1, 2]]])
  })

  test('a surprise is another category every time', async () => {
    const { a, b } = await pair('surprise')
    const seen = [a.room.game!.category]
    for (let i = 0; i < 3; i++) {
      await (i % 2 ? b : a).act({ type: 'give-up' })
      await a.until(() => a.room.game!.result)
      assert.deepEqual(await a.start(), { ok: true })
      await a.until(() => !a.room.game!.result)
      assert.notEqual(a.room.game!.category, seen.at(-1))
      seen.push(a.room.game!.category)
    }
    assert.equal(b.room.category, 'surprise')
  })
})

describe('settings', () => {
  test('the host sets them, everyone sees them, and nonsense is replaced', async () => {
    const [a, b] = [new Client(), new Client()]
    const made = await a.create('Ada')
    assert.ok(made.ok)
    assert.ok((await b.join(made.ticket.code, 'Bo')).ok)
    assert.equal((await b.set({ time: 10 })).ok, false)
    assert.deepEqual(await a.set({ time: 20, lives: 3, chaos: 'lots', wheel: [1, null] }), { ok: true })
    await b.until(() => b.room.settings.time === 20)
    assert.deepEqual([b.room.settings.lives, b.room.settings.chaos, b.room.settings.wheel.length], [3, 0, 13])
    assert.deepEqual(await a.set('nonsense'), { ok: true })
    await b.until(() => b.room.settings.time === 0)
    await a.pick('countries')
    await a.set({ time: 10 })
    await a.start()
    await b.until(() => b.room.game)
    assert.equal(b.room.game!.timer!.total, 10_000)
    assert.equal((await a.set({ time: 0 })).ok, false, 'not during a game')
  })

  test('a chaos game: everyone sees the same wheel, and it starts by itself or by the player', async () => {
    const [a, b] = [new Client(), new Client()]
    const made = await a.create('Ada')
    assert.ok(made.ok)
    assert.ok((await b.join(made.ticket.code, 'Bo')).ok)
    await a.pick('countries')
    await a.set({ chaos: 1, wheel: ['detour'] })
    await a.start()
    await b.until(() => b.room.game?.spin)
    const { rule } = b.room.game!.spin!
    const where = rule.category!
    assert.equal(rule.id, 'detour')
    const say = { countries: 'Sweden', capitals: 'Stockholm', animals: 'Squirrel', cities: 'Stockholm', brands: 'Samsung', games: 'Tetris' }[where as string]
    assert.ok(say, where)
    assert.deepEqual(a.room.game!.spin!.rule, rule)
    assert.equal((await a.act({ type: 'ready' })).ok, false)
    await new Promise((r) => setTimeout(r, 3_900))
    assert.deepEqual(await a.act({ type: 'ready' }), { ok: true })
    await a.act({ type: 'submit', text: say })
    await b.until(() => b.room.game!.chain.length === 1)
    assert.deepEqual([b.room.game!.current, b.room.game!.category, b.room.game!.chain[0].category ?? 'countries'], [where, 'countries', where])
  })

  test('the host can go straight into the next game', async () => {
    const { a, b } = await pair()
    await a.act({ type: 'give-up' })
    await b.until(() => b.room.game!.result)
    assert.equal((await b.start()).ok, false)
    assert.deepEqual(await a.start(), { ok: true })
    await b.until(() => b.room.game!.phase === 'play' && b.room.game!.turn === 1)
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
