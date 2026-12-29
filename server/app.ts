import { createServer, type IncomingHttpHeaders, type Server as HttpServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import compression from 'compression'
import express from 'express'
import { Server } from 'socket.io'
import type { Reply } from '../shared/engine.ts'
import { CATEGORIES, type Category } from '../shared/pack.ts'
import { cleanCode, cleanName, type ClientEvents, type JoinReply, type ServerEvents } from '../shared/protocol.ts'
import { artwork } from './artwork.ts'
import { previewTags } from './preview.ts'
import { Limiter } from './limits.ts'
import { loadBook, manifest, packFile } from './packs.ts'
import { Rooms, type RoomHooks } from './rooms.ts'

interface SocketData {
  code?: string
}

/**
 * The visitor's address, for rate limits. Render puts Cloudflare in front, which
 * sets its own header; other hosts append to X-Forwarded-For. Neither is trusted
 * for anything else.
 */
function visitor(headers: IncomingHttpHeaders, direct: string): string {
  const cloudflare = process.env.RENDER ? headers['cf-connecting-ip'] : undefined
  return String(cloudflare ?? '') || String(headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim() || direct
}

const isCategory = (value: unknown): value is Category => CATEGORIES.includes(value as Category)

export function createApp(options: Pick<RoomHooks, 'reconnectMs' | 'first'> = {}): HttpServer {
  const app = express()
  app.disable('x-powered-by')

  const lookups = new Limiter(60, 4)
  const messages = new Limiter(40, 8)
  const joins = new Limiter(15, 0.25)
  /** Typing and reactions, kept apart so they never use up someone's answers. */
  const drafts = new Limiter(20, 5)

  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': [
        "default-src 'self'", "img-src 'self' https: data:", "style-src 'self' 'unsafe-inline'", "font-src 'self' data:",
        "connect-src 'self' ws: wss:", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'self'",
      ].join('; '),
    })
    next()
  })

  app.get('/api/health', (_req, res) => { res.json({ ok: true, rooms: rooms.size }) })

  app.get('/api/packs', async (_req, res) => {
    res.set('Cache-Control', 'no-cache').json(await manifest())
  })

  app.get('/api/packs/:category', async (req, res) => {
    const { category } = req.params
    if (!isCategory(category)) return void res.sendStatus(404)
    const encoding = (['br', 'gzip'] as const).find((e) => req.acceptsEncodings(e))
    if (!encoding) return void res.sendStatus(406)
    const file = await packFile(category, encoding)
    res.set({
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Encoding': encoding,
      Vary: 'Accept-Encoding',
      ETag: `"${file.hash}"`,
      'Cache-Control': req.query.v === file.hash ? 'public, max-age=31536000, immutable' : 'no-cache',
    })
    res.end(file.body)
  })

  app.get('/api/art/:category/:id', async (req, res) => {
    const { category, id } = req.params
    if (!isCategory(category)) return void res.sendStatus(404)
    if (!lookups.allow(visitor(req.headers, req.socket.remoteAddress ?? ''))) return void res.sendStatus(429)
    const answer = (await loadBook(category)).get(id)
    if (!answer) return void res.sendStatus(404)
    const art = await artwork(category, answer)
    res.set('Cache-Control', art.url ? 'public, max-age=604800' : 'public, max-age=600').json(art)
  })

  app.use('/api', (_req, res) => { res.sendStatus(404) })

  app.use(compression())
  const dist = path.resolve(import.meta.dirname, '../client/dist')
  if (existsSync(dist)) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }))
    const page = readFileSync(path.join(dist, 'index.html'), 'utf8')
    const sendPage = (req: express.Request, res: express.Response) => {
      const tags = previewTags(req.headers.host, new URLSearchParams(req.originalUrl.split('?')[1] ?? ''))
      res.set('Cache-Control', 'no-cache').type('html').send(page.replace('<!--preview-->', () => tags))
    }
    app.get('/', sendPage)
    app.use(express.static(dist, { index: false, setHeaders: (res) => { res.setHeader('Cache-Control', 'no-cache') } }))
    app.get('/{*path}', sendPage)
  }

  app.use((err: Error & { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (!err.status || err.status >= 500) console.error(err)
    if (!res.headersSent) res.sendStatus(err.status ?? 500)
  })

  const http = createServer(app)
  const io = new Server<ClientEvents, ServerEvents, Record<string, never>, SocketData>(http, {
    maxHttpBufferSize: 10_000,
    pingInterval: 10_000,
    pingTimeout: 8_000,
  })

  const rooms = new Rooms({
    book: loadBook,
    send: (connection, view) => io.to(connection).emit('room', view),
    typing: (connection) => io.to(connection).emit('typing'),
    react: (connection, place, reaction) => io.to(connection).emit('reaction', place, reaction),
    close: (connection, reason) => io.to(connection).emit('closed', reason),
    ...options,
  })
  const sweeper = setInterval(() => {
    rooms.sweep()
    for (const l of [lookups, messages, joins, drafts]) l.sweep()
  }, 60_000)
  http.on('close', () => clearInterval(sweeper))

  io.on('connection', (socket) => {
    const address = visitor(socket.handshake.headers, socket.handshake.address)

    // Every message comes from an untrusted browser: check its shape, limit its
    // rate, and let the room decide whether it is allowed.
    const guard = <T extends { ok: boolean }>(reply: unknown, limiter: Limiter, who: string, run: () => T | Promise<T>) => {
      if (typeof reply !== 'function') return
      const answer = reply as (r: T | { ok: false; error: string }) => void
      if (!limiter.allow(who)) return answer({ ok: false, error: 'Slow down a little and try again.' })
      Promise.resolve().then(run).then(answer, (e) => {
        console.error(e)
        answer({ ok: false, error: 'Something went wrong. Try again.' })
      })
    }
    const room = () => (socket.data.code ? rooms.get(socket.data.code) : undefined)
    const inRoom = (run: (r: NonNullable<ReturnType<typeof room>>) => Reply | Promise<Reply>) => () => {
      const current = room()
      return current ? run(current) : ({ ok: false, error: 'You are not in a room.' } as Reply)
    }
    const leave = () => {
      room()?.leave(socket.id)
      socket.data.code = undefined
    }

    socket.on('create', (name, reply) => guard<JoinReply>(reply, joins, address, () => {
      leave()
      const created = rooms.create()
      if (!created) return { ok: false, error: 'The server is full right now. Try again soon.' }
      socket.data.code = created.code
      return { ok: true, ticket: created.join(cleanName(name), socket.id)! }
    }))

    socket.on('join', (code, name, reply) => guard<JoinReply>(reply, joins, address, () => {
      const target = rooms.get(cleanCode(code))
      if (!target || target.empty) return { ok: false, error: 'No room has that code. Check it with your friend.' }
      if (socket.data.code === target.code) return { ok: false, error: 'You are already in this room.' }
      leave()
      const ticket = target.join(cleanName(name), socket.id)
      if (!ticket) return { ok: false, error: 'That room is full. Four players is the maximum.' }
      socket.data.code = target.code
      return { ok: true, ticket }
    }))

    socket.on('resume', (ticket, reply) => guard<JoinReply>(reply, joins, address, () => {
      const target = rooms.get(cleanCode(ticket?.code))
      const back = target?.resume(String(ticket?.token ?? ''), socket.id)
      if (!target || !back) return { ok: false, error: 'That game is no longer running.' }
      socket.data.code = target.code
      if (back.replaced) io.to(back.replaced).emit('closed', 'You opened this game in another tab.')
      return { ok: true, ticket: { code: target.code, token: String(ticket.token) } }
    }))

    socket.on('category', (category, reply) => guard<Reply>(reply, messages, socket.id, inRoom((r) => r.setCategory(socket.id, category))))
    socket.on('settings', (settings, reply) => guard<Reply>(reply, messages, socket.id, inRoom((r) => r.setSettings(socket.id, settings))))
    socket.on('start', (reply) => guard<Reply>(reply, messages, socket.id, inRoom((r) => r.start(socket.id))))
    socket.on('lobby', (reply) => guard<Reply>(reply, messages, socket.id, inRoom((r) => r.toLobby(socket.id))))
    socket.on('rematch', (reply) => guard<Reply>(reply, messages, socket.id, inRoom((r) => r.askRematch(socket.id))))
    // These need no answer, so whatever is odd or too much is simply dropped.
    socket.on('draft', (text) => { if (typeof text === 'string' && drafts.allow(socket.id)) room()?.draft(socket.id, text) })
    socket.on('react', (reaction) => { if (drafts.allow(socket.id)) room()?.react(socket.id, reaction) })
    socket.on('act', (action, reply) => guard<Reply>(reply, messages, socket.id, inRoom((r) => {
      if (!action || typeof action !== 'object') return { ok: false, error: 'Unknown action.' }
      if (action.type === 'submit' && typeof action.text !== 'string') return { ok: false, error: 'Unknown action.' }
      return r.act(socket.id, action)
    })))
    socket.on('leave', leave)
    socket.on('disconnect', () => room()?.disconnected(socket.id))
  })

  return http
}
