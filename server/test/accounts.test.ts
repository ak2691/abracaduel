// The real server with a stand-in database (fakeDb.ts): what only happens with accounts on.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { Player, startServer, type Server } from './helpers.ts'

let server: Server
before(async () => {
  server = await startServer({ preload: './fakeDb.ts', env: { DATABASE_URL: 'postgres://nowhere', FAKE_DB_DOWN: '1' } })
})
after(() => server?.stop())

const open = (sid: string) => Player.open(server.port, { cookie: `sid=${sid}` })
const post = (path: string, sid: string, body = {}) =>
  fetch(`http://127.0.0.1:${server.port}${path}`, { method: 'POST', headers: { cookie: `sid=${sid}`, origin: `http://127.0.0.1:${server.port}` }, body: JSON.stringify(body) })
const tellDb = async (m: 'hold' | 'release') => {
  const done = once(server.child, 'message')
  server.child.send(m)
  await done
}
const accountsOn = async () => ((await (await fetch(`http://127.0.0.1:${server.port}/healthz`)).json()) as { db: boolean }).db

test('the database is down at start: guests play, and accounts turn on once it answers', async () => {
  assert.equal(await accountsOn(), false)
  const guest = await open('bob')
  assert.equal((await guest.wait('welcome')).guest, true)
  await guest.close()
  await server.logged('accounts are on')
  assert.equal(await accountsOn(), true)
  const bob = await open('bob')
  assert.equal((await bob.wait('welcome')).name, 'Bob')
  await bob.close()
})

test('queueing gives way to a match that starts while the ratings load', async () => {
  const ann = await open('ann-laptop')
  const bob = await open('bob')
  ann.send({ t: 'create' })
  const { code } = await ann.wait('lobby')
  bob.send({ t: 'join', code })
  await bob.wait('lobby', (m) => m.seats.length === 2)
  await tellDb('hold')
  ann.send({ t: 'queue', mode: 'casual', size: '1v1' })
  ann.send({ t: 'ready' })
  bob.send({ t: 'ready' })
  await ann.wait('countdown')
  await tellDb('release')
  assert.ok(!(await ann.settle()).some((m) => m.t === 'queue' && m.queue.state === 'searching'))
  ann.send({ t: 'leave' })
  await ann.close()
  await bob.close()
})

test('invites are limited per account', async () => {
  const ann = await open('ann-laptop')
  for (let i = 0; i < 21; i++) ann.send({ t: 'invite', name: 'Nobody' })
  await ann.wait('error', (m) => m.msg.startsWith('Too many invites'))
  await ann.close()
})

test("signing out everywhere, or deleting the account, closes that player's sockets and nobody else's", async () => {
  const laptop = await open('ann-laptop')
  const phone = await Player.open(server.port, { cookie: 'sid=ann-phone', hello: false })
  phone.send({ t: 'social' }) // a page's friends socket
  const bob = await open('bob')
  const cat = await open('cat')
  await Promise.all([laptop.wait('welcome'), phone.wait('friends'), bob.wait('welcome'), cat.wait('welcome')])

  assert.equal((await post('/auth/logout-all', 'ann-laptop')).status, 200)
  assert.equal((await laptop.closed).reason, 'Signed out')
  assert.equal((await phone.closed).reason, 'Signed out')
  const back = await open('ann-laptop')
  assert.equal((await back.wait('welcome')).guest, true) // the page reconnects as a guest

  assert.equal((await post('/api/account/delete', 'cat', { confirm: 'cat' })).status, 200)
  assert.equal((await cat.closed).reason, 'Signed out')

  assert.equal((await post('/auth/logout', 'bob')).status, 200)
  await bob.settle() // an ordinary sign-out closes nothing: bob is still answered
  await bob.close()
  await back.close()
})
