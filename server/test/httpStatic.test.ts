import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { createServer, request, type IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { after, before } from 'node:test'
import { serveStatic } from '../httpStatic.ts'

const root = mkdtempSync(join(tmpdir(), 'asl-static-'))
const dist = join(root, 'dist')
const BIG = 5_000_000
let port = 0
const served: Promise<void>[] = [] // one per request: settles when the server is done with it
const http = createServer((req, res) => void served.push(serveStatic(dist, req, res)))

before(async () => {
  mkdirSync(join(dist, 'assets'), { recursive: true })
  mkdirSync(join(dist, 'mediapipe/0.10.14'), { recursive: true })
  writeFileSync(join(root, 'secret.txt'), 'secret')
  writeFileSync(join(dist, 'index.html'), '<html>the game</html>')
  writeFileSync(join(dist, 'favicon.svg'), '<svg/>')
  writeFileSync(join(dist, 'assets/app-abc.js'), 'let x = 1')
  writeFileSync(join(dist, 'mediapipe/0.10.14/hand.wasm'), Buffer.alloc(BIG, 7))
  http.listen(0, '127.0.0.1')
  await once(http, 'listening')
  port = (http.address() as AddressInfo).port
})
after(async () => {
  http.closeAllConnections()
  http.close()
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }) // Windows lets go of a file a moment after it's closed
})

/** A raw request: unlike fetch, the path goes out exactly as written (../ included). */
function get(path: string, headers: Record<string, string> = {}, method = 'GET') {
  return new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    request({ port, host: '127.0.0.1', path, method, headers }, (res) => {
      const parts: Buffer[] = []
      res.on('data', (d) => parts.push(d))
      res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(parts) }))
      res.on('error', reject)
    })
      .on('error', reject)
      .end()
  })
}

test('files are sent whole, with their type, length and caching', async () => {
  const page = await get('/')
  assert.equal(page.status, 200)
  assert.equal(String(page.body), '<html>the game</html>')
  assert.equal(page.headers['cache-control'], 'no-cache')
  const js = await get('/assets/app-abc.js?v=1')
  assert.equal(js.headers['content-type'], 'text/javascript')
  assert.equal(js.headers['content-length'], '9')
  assert.match(js.headers['cache-control']!, /31536000, immutable/)
  const wasm = await get('/mediapipe/0.10.14/hand.wasm')
  assert.equal(wasm.body.length, BIG)
  assert.equal(wasm.headers['content-length'], String(BIG))
  assert.match(wasm.headers['cache-control']!, /31536000, immutable/)
  assert.match((await get('/favicon.svg')).headers['cache-control']!, /max-age=86400/)
})

test('a copy the browser still has is a 304', async () => {
  for (const path of ['/', '/assets/app-abc.js']) {
    const first = await get(path)
    const again = await get(path, { 'If-None-Match': first.headers.etag! })
    assert.equal(again.status, 304)
    assert.equal(again.body.length, 0)
    assert.equal(again.headers.etag, first.headers.etag)
    assert.equal((await get(path, { 'If-None-Match': '"other"' })).status, 200)
  }
})

test('a missing file is a 404, and a page of the app is index.html', async () => {
  for (const path of ['/assets/old-xyz.js', '/mediapipe/none.wasm', '/models/none.json', '/sfx/none.ogg', '/none.png', '/assets/%00.js']) assert.equal((await get(path)).status, 404, path)
  for (const path of ['/friends', '/some/page', '/assets']) {
    const r = await get(path)
    assert.equal(r.status, 200, path)
    assert.equal(r.headers['content-type'], 'text/html; charset=utf-8')
  }
})

test('nothing outside the folder is ever sent', async () => {
  for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%5csecret.txt', '/assets/../../secret.txt', '/%2e%2e%2fsecret.txt', '//../secret.txt', '/%']) {
    const r = await get(path)
    assert.ok(r.status === 400 || r.status === 404, `${path}: ${r.status}`)
    assert.ok(!String(r.body).includes('secret'), path)
  }
})

test('HEAD: the headers without the file', async () => {
  const r = await get('/mediapipe/0.10.14/hand.wasm', {}, 'HEAD')
  assert.equal(r.status, 200)
  assert.equal(r.headers['content-length'], String(BIG))
  assert.equal(r.body.length, 0)
  assert.equal((await get('/none.png', {}, 'HEAD')).status, 404)
})

test('someone who leaves halfway through is cleaned up after', { timeout: 5_000 }, async () => {
  const req = request({ port, host: '127.0.0.1', path: '/mediapipe/0.10.14/hand.wasm' }).on('error', () => {})
  req.end()
  const [res] = await once(req, 'response')
  res.on('error', () => {})
  res.destroy()
  await served.at(-1) // never settles if the file is left open, waiting to be read
  assert.equal((await get('/')).status, 200)
})
