// Static SPA file server for the built web app (apps/web/dist).
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { pipeline } from 'node:stream/promises'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.map': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
}

// Files whose names change with their contents (Vite's hashes; the hand tracker's versions, apps/web/src/trackers.ts):
// browsers can keep them for a year.
const FOREVER = /^(assets|mediapipe)\//

/** The file's size and time, or null if there's no such file. */
const statFile = (file: string) => stat(file).then((s) => (s.isFile() ? s : null), () => null)

export async function serveStatic(distDir: string, req: IncomingMessage, res: ServerResponse) {
  let path: string
  try {
    path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replaceAll('\\', '/').replace(/^\/+/, '')
  } catch {
    res.writeHead(400).end()
    return
  }
  if (path.includes('..')) {
    res.writeHead(400).end()
    return
  }
  let file = join(distDir, path || 'index.html')
  let info = await statFile(file)
  // A missing file is a 404; anything else is a page of the app, which finds its own way from index.html.
  if (!info && extname(path)) {
    res.writeHead(404, { 'Cache-Control': 'no-store' }).end('Not found')
    return
  }
  if (!info) info = await statFile((file = join(distDir, 'index.html')))
  if (!info) {
    res.writeHead(404).end('Not built yet: run `npm run build` in apps/web')
    return
  }
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`
  const headers = {
    'Cache-Control': extname(file) === '.html' ? 'no-cache' : FOREVER.test(path) ? 'public, max-age=31536000, immutable' : 'public, max-age=86400, stale-while-revalidate=604800',
    ETag: etag,
  }
  // The browser's copy is still good. (Weak or strong doesn't matter here: a proxy may drop the W/.)
  const has = (req.headers['if-none-match'] ?? '').split(',').map((t) => t.trim().replace(/^W\//, ''))
  if (has.includes('*') || has.includes(etag.slice(2))) {
    res.writeHead(304, headers).end()
    return
  }
  res.writeHead(200, { ...headers, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Length': info.size })
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  // Streamed, so a 20 MB file is never held in memory. If they leave halfway, the file is closed too.
  await pipeline(createReadStream(file), res).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error('sending a file failed', path, err.message)
  })
}
