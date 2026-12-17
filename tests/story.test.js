// A story, a screen with `story`, drawn by src/adapters/dom.js in place of a
// screen, as the library says, fills the phone over the screen it came from,
// moves between its story screens by itself, without being drawn again, and,
// once it has closed itself, is closed in the journey too. A story card opens
// it with its action, and its close button doesn't. This is held in a
// browser, where the library's story runs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { CHROME, launch } from '../tools/chrome.js'
import { viewerServer } from '../tools/serve.js'

const footer = buttons => ({ type: 'button-stack', slot: 'footer', children: buttons })

// Served for this test only, beside the prototypes the bare page is served.
const PROTOTYPE = {
  version: '0',
  id: 'story-test',
  title: 'A story',
  start: 'home',
  screens: {
    home: {
      components: [
        { type: 'story-card', name: 'turning-16', attributes: { href: '#turning-16', title: 'Turning 16', dismissible: true }, text: 'See what changes', action: { go: 'turning-16' } },
        { type: 'text', text: 'Home screen' },
      ],
    },
    'turning-16': {
      story: { label: 'Turning 16' },
      components: [
        {
          type: 'story-screen',
          attributes: { background: 'green' },
          children: [
            { type: 'heading', attributes: { level: '1' }, text: 'You are turning 16' },
            footer([{ type: 'button', name: 'story', attributes: { value: 'next' }, text: 'Show me' }]),
          ],
        },
        {
          type: 'story-screen',
          children: [
            { type: 'heading', attributes: { level: '1' }, text: 'You can apply for a provisional licence' },
            { type: 'toggle', name: 'remind', attributes: { label: 'Remind me' } },
            { type: 'text', when: { is: { remind: true } }, text: 'We will remind you' },
            footer([
              { type: 'button', name: 'story', attributes: { value: 'close' }, text: 'Done' },
              { type: 'button', attributes: { variant: 'secondary' }, text: 'Open settings', action: { go: 'settings' } },
            ]),
          ],
        },
      ],
    },
    settings: { components: [{ type: 'text', text: 'Settings screen' }] },
  },
}

/** The viewer's server, which also serves PROTOTYPE as story-test. */
function server() {
  const viewer = viewerServer()
  return createServer((request, response) => {
    if (new URL(request.url, 'http://localhost').pathname === '/prototypes/story-test.json') {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' }).end(JSON.stringify(PROTOTYPE))
      return
    }
    viewer.emit('request', request, response)
  })
}

// Where the story is, against the phone's app, which story screen it's on,
// whether it's the one drawn first, and what's on show.
const MEASURE = `(() => {
  const app = document.getElementById('app').getBoundingClientRect()
  const story = document.querySelector('govuk-app-story')
  // The element is display: contents, as the library's are: its box is the
  // one its template draws.
  const rect = story?.querySelector('.govuk-app-story__body[data-open]')?.getBoundingClientRect()
  const screens = [...(story?.querySelectorAll('govuk-app-story-screen') ?? [])]
  return {
    app: [app.x, app.y, app.width, app.height].map(Math.round),
    story: rect && [rect.x, rect.y, rect.width, rect.height].map(Math.round),
    current: screens.findIndex(screen => screen.dataset.state === 'current'),
    first: story?.first === true,
    behind: story?.querySelector('.govuk-app-story__behind')?.textContent.includes('Home screen'),
    text: document.getElementById('app').innerText,
    card: Boolean(document.querySelector('.govuk-app-story-card:not([hidden])')),
  }
})()`

// Marks the story on show, to tell whether it has been drawn again.
const MARK = `document.querySelector('govuk-app-story').first = true`

// A story comes up over half a second, and goes down over a third of one.
const moved = page => page.evaluate('new Promise(resolve => setTimeout(resolve, 700))')

/** Clicks what `selector` finds. */
const click = (page, selector) => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)

test('in a browser, a story fills the phone, moves by itself, and closing it closes it in the journey', { skip: !existsSync(CHROME) && 'Chrome isn\'t installed' }, async () => {
  const served = server()
  await new Promise(resolve => served.listen(0, '127.0.0.1', resolve))
  const { page, close } = await launch()
  const open = async () => {
    await page.tap('Turning 16')
    await moved(page)
    await page.settle()
  }
  try {
    await page.open(`http://127.0.0.1:${served.address().port}/viewer/?prototype=story-test`)
    await page.settle()

    // Its card opens it, over the screen it came from.
    await open()
    let seen = await page.evaluate(MEASURE)
    assert.deepEqual(seen.story, seen.app, 'the story fills the phone')
    assert.ok(seen.app[3] > 400)
    assert.equal(seen.behind, true, 'with the screen it came from behind it')
    assert.equal(seen.current, 0)
    assert.match(seen.text, /You are turning 16/)

    // Its own buttons move it, without the engine drawing it again.
    await page.evaluate(MARK)
    await page.tap('Show me')
    seen = await page.evaluate(MEASURE)
    assert.equal(seen.current, 1, 'Show me moves it on')
    assert.equal(seen.first, true, 'it isn\'t drawn again')

    // Drawn again, as something on it changes, it stays where it was.
    await click(page, 'govuk-app-toggle input')
    await page.settle()
    seen = await page.evaluate(MEASURE)
    assert.match(seen.text, /We will remind you/)
    assert.equal(seen.first, false, 'it is drawn again')
    assert.equal(seen.current, 1, 'on the story screen it was on')
    assert.deepEqual(seen.story, seen.app, 'still open')

    // Done closes it, and the journey goes back to the screen it came over.
    await page.tap('Done')
    await moved(page)
    await page.settle()
    seen = await page.evaluate(MEASURE)
    assert.equal(seen.story, undefined)
    assert.equal(seen.current, -1, 'the story has gone')
    assert.match(seen.text, /Home screen/)

    // So does its own close button.
    await open()
    await click(page, '.govuk-app-story__control[value="close"]')
    await moved(page)
    await page.settle()
    seen = await page.evaluate(MEASURE)
    assert.equal(seen.current, -1)
    assert.match(seen.text, /Home screen/)

    // Going on from it closes it first: back goes to the screen it was over.
    await open()
    await page.tap('Show me')
    await page.tap('Open settings')
    seen = await page.evaluate(MEASURE)
    assert.equal(seen.current, -1)
    assert.match(seen.text, /Settings screen/)

    // The card's close button hides it, and doesn't open the story.
    await page.open(`http://127.0.0.1:${served.address().port}/viewer/?prototype=story-test`)
    await page.settle()
    await click(page, '.govuk-app-story-card__dismiss')
    await moved(page)
    seen = await page.evaluate(MEASURE)
    assert.equal(seen.current, -1, 'closing the card opens nothing')
    assert.equal(seen.card, false, 'the card is hidden')
    assert.match(seen.text, /Home screen/)
  } finally {
    await close()
    await new Promise(resolve => { served.close(resolve); served.closeAllConnections() })
  }
})
