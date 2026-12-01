// Serves the viewer and the files it reads, for local use and for the browser
// tests. `npm start`, then open http://localhost:8000/.
//
// The viewer is plain static files and needs nothing from a server, so this is
// as small as a file server can be. It serves only the directories the viewer
// reads, so tests, tools and the rest of node_modules are never on offer: of
// node_modules, only the component library's own directory. The Content
// Security Policy is not set here: it is in the page itself, so it holds on
// whatever host the files end up on.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

/** The only directories served, each as a path from the root. */
export const SERVED = [['viewer'], ['src'], ['components'], ['prototypes'], ['bank'], ['schema', '0'], ['node_modules', 'govuk-mobile-prototype-components']]

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
}

/** A server for the viewer. Listen on port 0 for a free port. */
export function viewerServer() {
  return createServer(async (request, response) => {
    const headers = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-cache' }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, headers).end()
      return
    }

    const { pathname: path, search } = new URL(request.url, 'http://localhost')
    // With its query, which says which prototype to open.
    if (path === '/') {
      response.writeHead(302, { ...headers, Location: `/viewer/${search}` }).end()
      return
    }

    const file = resolveFile(path)
    const type = file && TYPES[file.slice(file.lastIndexOf('.'))]
    if (!file || !type) {
      response.writeHead(404, headers).end()
      return
    }
    try {
      const body = await readFile(file)
      response.writeHead(200, { ...headers, 'Content-Type': type }).end(request.method === 'HEAD' ? undefined : body)
    } catch {
      response.writeHead(404, headers).end()
    }
  })
}

/** The file a URL path names, or undefined if it is outside what is served. */
function resolveFile(path) {
  let decoded
  try {
    decoded = decodeURIComponent(path)
  } catch {
    return undefined
  }
  if (decoded.includes('\0')) return undefined
  const relative = normalize(decoded.endsWith('/') ? `${decoded}index.html` : decoded).replace(/^[/\\]+/, '')
  const parts = relative.split(sep)
  const served = SERVED.some(directory => directory.every((part, index) => parts[index] === part) && parts.length > directory.length)
  if (!served || parts.includes('..')) return undefined
  return join(ROOT, relative)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8000)
  viewerServer().listen(port, () => console.log(`http://localhost:${port}/`))
}
