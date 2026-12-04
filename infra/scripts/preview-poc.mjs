#!/usr/bin/env node
// Local same-origin preview for Phase 0–3 browser tests. This is deliberately
// not a production server: Nginx/Docker provide the deployment topology.
import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repository = path.resolve(here, '..', '..')
const dist = path.resolve(process.env.DIST_DIR || path.join(repository, 'dist'))
const cms = new URL(process.env.CMS_URL || 'http://127.0.0.1:3300')
const port = Number(process.env.PREVIEW_PORT || 8088)
const host = process.env.PREVIEW_HOST || '127.0.0.1'
const dynamicApi = process.env.DOCIA_POC_DYNAMIC === '1' ? '/api/v1/public' : ''
const cmsBase = cms.origin
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url || '/', `http://${request.headers.host || host}`)
    if (url.pathname === '/runtime-config.js') {
      response.writeHead(200, {
        'content-type': 'text/javascript; charset=utf-8',
        'cache-control': 'no-store'
      })
      response.end(`window.__DOCIA_CONTENT_API__ = ${JSON.stringify(dynamicApi)};\n`)
      return
    }
    if (isProxied(url.pathname)) {
      await proxy(request, response, url)
      return
    }
    await serveStatic(response, url.pathname)
  } catch (error) {
    response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
    response.end(`Preview error: ${error instanceof Error ? error.message : String(error)}`)
  }
})

server.listen(port, host, () => {
  console.log(`DOCIA PoC preview: http://${host}:${port}`)
  console.log(`CMS proxy: ${cmsBase}; dynamic API: ${dynamicApi || 'disabled (static build)'}`)
})

function isProxied(pathname) {
  return pathname.startsWith('/api/') || pathname === '/api' ||
    pathname.startsWith('/admin') || pathname.startsWith('/_next/')
}

async function proxy(request, response, url) {
  const target = new URL(url.pathname + url.search, cmsBase)
  const headers = new Headers()
  for (const [key, value] of Object.entries(request.headers)) {
    if (['host', 'connection', 'content-length', 'origin', 'referer'].includes(key.toLowerCase())) continue
    if (Array.isArray(value)) value.forEach(item => headers.append(key, item))
    else if (value != null) headers.set(key, value)
  }
  headers.set('host', target.host)
  // Payload's same-origin CSRF check must see the CMS origin even though the
  // browser talks to this local preview origin.
  headers.set('origin', cmsBase)
  headers.set('referer', `${cmsBase}/admin`)
  const method = request.method || 'GET'
  const body = ['GET', 'HEAD'].includes(method) ? undefined : await readRequestBody(request)
  const upstream = await fetch(target, {
    method,
    headers,
    body,
    redirect: 'manual',
    signal: AbortSignal.timeout(30_000)
  })
  const payload = Buffer.from(await upstream.arrayBuffer())
  const responseHeaders = {}
  for (const [key, value] of upstream.headers.entries()) {
    if (['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie'].includes(key.toLowerCase())) continue
    responseHeaders[key] = value
  }
  const cookies = typeof upstream.headers.getSetCookie === 'function' ? upstream.headers.getSetCookie() : []
  if (cookies.length) responseHeaders['set-cookie'] = cookies
  response.writeHead(upstream.status, responseHeaders)
  response.end(method === 'HEAD' ? undefined : payload)
}

async function serveStatic(response, pathname) {
  let decoded
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    response.writeHead(400).end('Bad request')
    return
  }
  let file = path.resolve(dist, `.${decoded}`)
  if (file !== dist && !file.startsWith(dist + path.sep)) {
    response.writeHead(403).end('Forbidden')
    return
  }
  let info = await stat(file).catch(() => null)
  if (info?.isDirectory()) {
    file = path.join(file, 'index.html')
    info = await stat(file).catch(() => null)
  }
  if (!info?.isFile() && !path.extname(decoded)) {
    file = path.join(dist, 'index.html')
    info = await stat(file).catch(() => null)
  }
  if (!info?.isFile()) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found')
    return
  }
  const bytes = await readFile(file)
  response.writeHead(200, {
    'content-type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'content-length': bytes.byteLength,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  })
  response.end(bytes)
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    request.on('data', chunk => chunks.push(chunk))
    request.on('end', () => resolve(Buffer.concat(chunks)))
    request.on('error', reject)
  })
}
