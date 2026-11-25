import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'

import { viewerServer } from '../tools/serve.js'

// The local server serves the viewer and the component library, and nothing
// else: it runs on a developer's machine with the whole repository behind it.

let server
let port

before(async () => {
  server = viewerServer()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  port = server.address().port
})

after(() => new Promise(resolve => server.close(resolve)))

/** A raw request, so paths are sent exactly as written, not tidied by a URL parser. */
function get(path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method }, response => {
      let body = ''
      response.on('data', chunk => { body += chunk })
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body }))
    })
    req.on('error', reject)
    req.end()
  })
}

const LIBRARY = '/node_modules/govuk-mobile-prototype-components'

test('serves the viewer and the component library, with their types', async () => {
  for (const [path, type] of [
    ['/viewer/', 'text/html; charset=utf-8'],
    ['/viewer/main.js', 'text/javascript; charset=utf-8'],
    ['/viewer/viewer.css', 'text/css; charset=utf-8'],
    ['/viewer/manifest.webmanifest', 'application/manifest+json; charset=utf-8'],
    ['/viewer/icon.svg', 'image/svg+xml'],
    [`${LIBRARY}/src/foundation/component.js`, 'text/javascript; charset=utf-8'],
    [`${LIBRARY}/src/components/screen/screen.html`, 'text/html; charset=utf-8'],
    [`${LIBRARY}/src/components/button/button.json`, 'application/json; charset=utf-8'],
    [`${LIBRARY}/src/foundation/fonts/material-symbols-rounded.woff2`, 'font/woff2'],
    [`${LIBRARY}/src/components/number-plate/DVLA-VRM.ttf`, 'font/ttf'],
  ]) {
    const response = await get(path)
    assert.equal(response.status, 200, path)
    assert.equal(response.headers['content-type'], type, path)
    assert.equal(response.headers['x-content-type-options'], 'nosniff', path)
  }
})

test('sends the root to the viewer', async () => {
  const response = await get('/')
  assert.equal(response.status, 302)
  assert.equal(response.headers.location, '/viewer/')
})

test('sends the root to the viewer with its query, which names the prototype', async () => {
  const response = await get('/?prototype=settings')
  assert.equal(response.status, 302)
  assert.equal(response.headers.location, '/viewer/?prototype=settings')
})

test('serves nothing else, however the path is written', async () => {
  for (const path of [
    '/package.json', '/tests/serve.test.js', '/tools/serve.js', '/node_modules/', '/node_modules/.package-lock.json',
    '/node_modules/govuk-mobile-prototype-components', `${LIBRARY}/../.package-lock.json`, `${LIBRARY}/%2e%2e/.package-lock.json`,
    '/viewer/../package.json', '/viewer/%2e%2e/package.json', '/viewer/..%2fpackage.json', '/%2e%2e/%2e%2e/etc/passwd',
    '/viewer/%2e%2e%5cpackage.json', '/viewer/%00.js', '/viewer/%E0%A4%A.js', '//etc/passwd',
  ]) {
    assert.equal((await get(path)).status, 404, path)
  }
})

test('serves only the kinds of file the viewer uses', async () => {
  assert.equal((await get(`${LIBRARY}/README.md`)).status, 404)
  assert.equal((await get(`${LIBRARY}/LICENSE`)).status, 404)
})

test('answers HEAD without a body, and refuses anything that would change something', async () => {
  const head = await get('/viewer/main.js', 'HEAD')
  assert.equal(head.status, 200)
  assert.equal(head.body, '')
  assert.equal((await get('/viewer/main.js', 'POST')).status, 405)
})
