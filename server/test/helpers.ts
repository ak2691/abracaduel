// For the integration tests: starts the real server on a free port, and a fake player that waits on messages.
import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createServer, type AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { WebSocket } from 'ws'
import type { ServerMsg } from '../../apps/web/src/protocol.ts'

const SERVER = fileURLToPath(new URL('..', import.meta.url))
const WAIT_MS = 8_000 // longer than anything a player waits for here (the countdown is 3 s)
const LOG_MS = 15_000 // starting up, or the 5 s database retry

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = createServer()
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as AddressInfo
      s.close(() => resolve(port))
    })
  })

export interface Server {
  port: number
  child: ChildProcess
  log: () => string
  /** Waits until the server has logged this. */
  logged: (text: string) => Promise<void>
  stop: () => Promise<void>
}

/** preload: a module of ours that runs before the server (it can stand in for the database). */
export async function startServer(opts: { preload?: string; env?: Record<string, string> } = {}): Promise<Server> {
  const port = await freePort()
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: '', STATS: '', ...opts.env, PORT: String(port), PUBLIC_URL: `http://localhost:${port}` }
  delete env.NODE_TEST_CONTEXT
  const args = ['--import', 'tsx', ...(opts.preload ? ['--import', new URL(opts.preload, import.meta.url).href] : []), 'index.ts']
  const child = spawn(process.execPath, args, { cwd: SERVER, env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] })
  const kill = () => void child.kill('SIGKILL')
  process.on('exit', kill)
  let out = ''
  const checks = new Set<() => void>()
  for (const s of [child.stdout!, child.stderr!])
    s.on('data', (d) => {
      out += d
      checks.forEach((f) => f())
    })
  const logged = (text: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`the server never logged "${text}". Its log:\n${out}`)), LOG_MS)
      const check = () => {
        if (!out.includes(text)) return
        clearTimeout(timer)
        checks.delete(check)
        resolve()
      }
      checks.add(check)
      check()
    })
  const stop = () =>
    new Promise<void>((resolve) => {
      process.off('exit', kill)
      if (child.exitCode !== null || child.signalCode !== null) return resolve()
      child.once('exit', () => resolve())
      kill()
    })
  try {
    await logged('Game server on')
  } catch (err) {
    await stop()
    throw err
  }
  return { port, child, log: () => out, logged, stop }
}

type Msg<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>

/** A fake player. Messages are kept in order; wait() takes the next one that fits and skips those before it. */
export class Player {
  readonly closed: Promise<{ code: number; reason: string }>
  private msgs: ServerMsg[] = []
  private wake = () => {}
  private constructor(
    readonly ws: WebSocket,
    readonly token: string,
  ) {
    this.closed = new Promise((resolve) => ws.on('close', (code, reason) => resolve({ code, reason: String(reason) })))
    ws.on('message', (d) => {
      this.msgs.push(JSON.parse(String(d)))
      this.wake()
    })
  }
  static async open(port: number, opts: { token?: string; hello?: boolean; cookie?: string } = {}) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: opts.cookie ? { cookie: opts.cookie } : {} })
    const p = new Player(ws, opts.token ?? randomUUID())
    await new Promise((resolve, reject) => ws.once('open', resolve).once('error', reject))
    if (opts.hello !== false) p.send({ t: 'hello', token: p.token })
    return p
  }
  /** A string goes out as it is (for JSON that JSON.stringify can't write). */
  send(msg: object | string) {
    this.ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg))
  }
  /** The index of the first message that fits, once there is one. */
  private async find(what: string, fits: (m: ServerMsg) => boolean) {
    const until = Date.now() + WAIT_MS
    for (;;) {
      const i = this.msgs.findIndex(fits)
      if (i >= 0) return i
      const left = until - Date.now()
      if (left <= 0) throw new Error(`no '${what}' message came. What did: ${JSON.stringify(this.msgs).slice(0, 600)}`)
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left)
        this.wake = () => {
          clearTimeout(timer)
          resolve()
        }
      })
    }
  }
  async wait<T extends ServerMsg['t']>(t: T, fits: (m: Msg<T>) => boolean = () => true): Promise<Msg<T>> {
    const i = await this.find(t, (m) => m.t === t && fits(m as Msg<T>))
    return this.msgs.splice(0, i + 1)[i] as Msg<T>
  }
  /** Every message not taken yet, once the server has dealt with all that was sent so far: it handles messages in
   *  order, and always answers a wrong room code. */
  async settle(): Promise<ServerMsg[]> {
    const errors = this.msgs.filter((m) => m.t === 'error').length
    let seen = 0
    this.send({ t: 'join', code: '????' })
    const i = await this.find('error', (m) => {
      if (m === this.msgs[0]) seen = 0 // a fresh look through the list
      return m.t === 'error' && seen++ === errors
    })
    return this.msgs.splice(0, i + 1).slice(0, i)
  }
  async close() {
    this.ws.close()
    await this.closed
  }
}
