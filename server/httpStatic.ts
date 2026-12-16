// Static SPA file server for the built web app (apps/web/dist).
import type { IncomingMessage, ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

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
}

export async function serveStatic(distDir: string, req: IncomingMessage, res: ServerResponse) {
  let path: string
  try {
    path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^([/\\])+/, '')
  } catch {
    res.writeHead(400).end()
    return
  }
  if (path.includes('..')) {
    res.writeHead(400).end()
    return
  }
  for (const file of [join(distDir, path || 'index.html'), join(distDir, 'index.html')]) {
    try {
      const body = await readFile(file)
      const page = extname(file) === '.html'
      const cache = page ? 'no-cache' : path.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400, stale-while-revalidate=604800'
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': cache })
      res.end(body)
      return
    } catch {
      /* try SPA fallback */
    }
  }
  res.writeHead(404).end('Not built yet: run `npm run build` in apps/web')
}
