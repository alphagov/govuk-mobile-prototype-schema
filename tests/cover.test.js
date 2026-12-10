// A full-screen cover, drawn by src/adapters/dom.js in place of a screen, as
// the library says, can be seen, fills the phone, and can be left, by
// dismissing it and by going back. Drawn as a component of a screen, it was
// 0px tall, so this is held in a browser, where its size is known.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { CHROME, launch } from '../tools/chrome.js'
import { viewerServer } from '../tools/serve.js'

// Served for this test only, beside the prototypes the bare page is served.
const PROTOTYPE = {
  version: '0',
  id: 'cover-test',
  title: 'A full-screen cover',
  start: 'driving',
  screens: {
    driving: {
      components: [
        { type: 'nav-bar', attributes: { title: 'Driving' } },
        { type: 'button', text: 'Add account', action: { go: 'add', history: 'cover' } },
      ],
    },
    add: {
      attributes: { background: 'green' },
      components: [
        { type: 'nav-bar', children: [{ type: 'nav-bar-item', slot: 'leading', text: 'Close', action: 'dismiss' }] },
        { type: 'heading', attributes: { level: '1' }, text: 'Add your driver and vehicles account' },
        { type: 'button', text: 'Continue', action: { go: 'sign-in' } },
      ],
    },
    'sign-in': {
      components: [
        { type: 'nav-bar', attributes: { title: 'Sign in', back: true }, children: [{ type: 'nav-bar-item', slot: 'trailing', text: 'Close', action: 'dismiss' }] },
        { type: 'text', text: 'Still in the cover' },
      ],
    },
  },
}

/** The viewer's server, which also serves PROTOTYPE as cover-test. */
function server() {
  const viewer = viewerServer()
  return createServer((request, response) => {
    if (new URL(request.url, 'http://localhost').pathname === '/prototypes/cover-test.json') {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' }).end(JSON.stringify(PROTOTYPE))
      return
    }
    viewer.emit('request', request, response)
  })
}

// Where the cover is, against the phone's app, once it's come up, and what's
// on top in its middle.
const MEASURE = `(() => {
  const app = document.getElementById('app').getBoundingClientRect()
  const cover = document.querySelector('govuk-app-full-screen-cover')
  // The element is display: contents, as the library's are: its box is the
  // one its template draws.
  const rect = cover?.querySelector('.govuk-app-full-screen-cover').getBoundingClientRect()
  const middle = document.elementFromPoint(app.x + app.width / 2, app.y + app.height / 2)
  return {
    app: [app.x, app.y, app.width, app.height].map(Math.round),
    cover: rect && [rect.x, rect.y, rect.width, rect.height].map(Math.round),
    present: cover?.hasAttribute('present'),
    behind: cover?.querySelector('.govuk-app-full-screen-cover__behind')?.textContent.includes('Add account'),
    onTop: middle?.closest('.govuk-app-full-screen-cover__body') ? 'cover' : middle?.closest('.govuk-app-full-screen-cover__behind') ? 'behind' : 'screen',
    text: document.getElementById('app').innerText,
  }
})()`

// The cover comes up over half a second.
const risen = page => page.evaluate('new Promise(resolve => setTimeout(resolve, 700))')

test('in a browser, a full-screen cover fills the phone, and dismissing it or going back leaves it', { skip: !existsSync(CHROME) && 'Chrome isn\'t installed' }, async () => {
  const served = server()
  await new Promise(resolve => served.listen(0, '127.0.0.1', resolve))
  const { page, close } = await launch()
  try {
    await page.open(`http://127.0.0.1:${served.address().port}/viewer/?prototype=cover-test`)
    await page.settle()

    await page.tap('Add account')
    await page.settle()
    await risen(page)
    let seen = await page.evaluate(MEASURE)
    assert.deepEqual(seen.cover, seen.app, 'the cover fills the phone')
    assert.ok(seen.app[3] > 400)
    assert.equal(seen.present, true, 'it comes up as it first appears')
    assert.equal(seen.behind, true, 'with the screen it came from behind it')
    assert.equal(seen.onTop, 'cover', 'and nothing of that screen shows')
    assert.match(seen.text, /Add your driver and vehicles account/)

    // Dismissing it goes back to the screen it came from.
    await page.tap('Close')
    await page.settle()
    seen = await page.evaluate(MEASURE)
    assert.equal(seen.cover, undefined)
    assert.match(seen.text, /Add account/)

    // A later screen stays in the cover, not coming up again, and going back
    // from it is still in the cover.
    await page.tap('Add account')
    await page.settle()
    await page.tap('Continue')
    await page.settle()
    seen = await page.evaluate(MEASURE)
    assert.deepEqual(seen.cover, seen.app)
    assert.equal(seen.present, false, 'a later screen is already in the cover')
    assert.match(seen.text, /Still in the cover/)

    await page.evaluate(`document.querySelector('govuk-app-full-screen-cover govuk-app-nav-bar button[name="back"]').click()`)
    await page.settle()
    seen = await page.evaluate(MEASURE)
    assert.match(seen.text, /Add your driver and vehicles account/)
    assert.deepEqual(seen.cover, seen.app)

    // Closed from a later screen, the whole cover goes.
    await page.tap('Continue')
    await page.settle()
    await page.tap('Close')
    await page.settle()
    seen = await page.evaluate(MEASURE)
    assert.equal(seen.cover, undefined, 'dismissing a later screen leaves the cover')
    assert.match(seen.text, /Add account/)
  } finally {
    await close()
    await new Promise(resolve => { served.close(resolve); served.closeAllConnections() })
  }
})
