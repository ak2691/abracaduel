// Preloaded by accounts.test.ts: stands in for Postgres inside the server. Three signed-in players (session cookie
// sid=<name>), a database that's down for the first FAKE_DB_DOWN tries, and rating lookups the test can hold up
// (messages 'hold' and 'release').
import { createHash } from 'node:crypto'
import pg from 'pg'

const NAMES: Record<string, string> = { 1: 'Ann', 2: 'Bob', 3: 'Cat' }
const SIDS: Record<string, string> = { 'ann-laptop': '1', 'ann-phone': '1', bob: '2', cat: '3' }
const sessions = new Map(Object.entries(SIDS).map(([sid, id]) => [createHash('sha256').update(sid).digest('hex'), id]))
let down = Number(process.env.FAKE_DB_DOWN ?? 0)
let held: Promise<void> | null = null
let release = () => {}
process.on('message', (m) => {
  if (m === 'hold') held = new Promise((resolve) => (release = resolve))
  else {
    release()
    held = null
  }
  setImmediate(() => process.send!(m)) // done: whatever was waiting has carried on
})

async function query(sql: string, params: unknown[] = []) {
  const answer = (rows: object[]) => ({ rows, rowCount: rows.length })
  if (sql.includes('CREATE TABLE')) {
    if (down-- > 0) throw new Error('connect ECONNREFUSED')
  } else if (sql.includes('FROM sessions s JOIN users')) {
    const id = sessions.get(String(params[0]))
    if (id) return answer([{ id, username: NAMES[id], portrait: 'apprentice', tower_beaten: [], expires_at: new Date(Date.now() + 30 * 86400_000) }])
  } else if (sql.startsWith('DELETE FROM sessions WHERE user_id') || sql.startsWith('DELETE FROM users')) {
    for (const [hash, id] of sessions) if (id === params[0]) sessions.delete(hash)
  } else if (sql.startsWith('DELETE FROM sessions WHERE token_hash')) sessions.delete(String(params[0]))
  else if (sql.includes('AS recent FROM sessions')) return answer([{ recent: true }])
  else if (sql.includes('FROM ratings')) await held
  return answer([])
}
Object.assign(pg.Pool.prototype, { query, connect: async () => ({ query, release: () => {} }) })
