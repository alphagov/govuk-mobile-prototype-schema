// A look draws the phone rougher (src/adapters/look.js, viewer/looks.css),
// and changes nothing else: only when it's asked for, and never one it
// doesn't know, and every press and field works in each as without one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { LOOKS, createLook, frameStyles, lookNamed } from '../src/adapters/look.js'
import { CHROME, launch } from '../tools/chrome.js'
import { viewerServer } from '../tools/serve.js'

/** Just enough of a page for the adapter: its root's classes, and the elements it makes. */
function fakeDocument() {
  const classes = new Set()
  const element = () => {
    const listeners = {}
    return {
      children: [],
      append(...nodes) { this.children.push(...nodes) },
      addEventListener: (type, listener) => { listeners[type] = listener },
      fire: type => listeners[type]?.(),
    }
  }
  const body = element()
  return {
    documentElement: { classList: { toggle: (name, on) => on ? classes.add(name) : classes.delete(name) } },
    body,
    createElement: element,
    classes: () => [...classes],
    inputs: () => body.children[0].children.slice(1).map(label => label.children[0]),
  }
}

test('with no look asked for, the phone is drawn as it is', () => {
  const document = fakeDocument()
  createLook(document, { look: undefined })
  assert.deepEqual(document.classes(), [])
  assert.deepEqual(document.inputs().map(input => input.checked), [true, false, false])
})

test('a look asked for is drawn', () => {
  for (const look of Object.keys(LOOKS)) {
    const document = fakeDocument()
    assert.equal(createLook(document, { look }).look(), look)
    assert.deepEqual(document.classes(), [`viewer--look-${look}`])
  }
})

test('a look it doesn\'t know is no look', () => {
  for (const look of ['sepia', 'GRAYSCALE', '', 'constructor', '__proto__', 'toString']) {
    const document = fakeDocument()
    assert.equal(createLook(document, { look }).look(), undefined, look)
    assert.deepEqual(document.classes(), [], look)
    assert.equal(lookNamed(look), undefined, look)
  }
})

test('choosing a look draws it, and remembers it, so a link can share it', () => {
  const document = fakeDocument()
  const remembered = []
  createLook(document, { look: 'grayscale', remember: look => remembered.push(look) })
  const [app, , crayon] = document.inputs()
  crayon.checked = true
  crayon.fire('change')
  assert.deepEqual(document.classes(), ['viewer--look-crayon'])
  app.checked = true
  app.fire('change')
  assert.deepEqual(document.classes(), [])
  assert.deepEqual(remembered, ['crayon', undefined])
})

test('in a browser, each look is drawn only when asked for, and pressing, typing and choosing work in it', { skip: !existsSync(CHROME) && 'Chrome isn\'t installed' }, async () => {
  const server = viewerServer()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const viewer = `http://127.0.0.1:${server.address().port}/viewer/`
  const { page, close } = await launch()
  // The screen's filter, and the stage's, which holds the phone around it too.
  const filter = () => page.evaluate(`['#app', '.viewer-stage'].map(selector => getComputedStyle(document.querySelector(selector)).filter).join(' / ')`)
  const shows = text => page.evaluate(`document.getElementById('app').textContent.includes(${JSON.stringify(text)})`)
  try {
    for (const [look, drawn] of [['', /^none \/ none$/], ['sepia', /^none \/ none$/], ['grayscale', /^grayscale\(1\) \/ none$/], ['crayon', /^none \/ grayscale\(1\) url\("?#viewer-crayon"?\)$/]]) {
      // A press goes to its screen.
      await page.open(`${viewer}?prototype=app${look ? `&look=${look}` : ''}`)
      assert.match(await filter(), drawn, look)
      await page.tap('Settings')
      assert.ok(await shows('Face ID'), `${look}: pressing Settings went nowhere`)

      // A field takes what's typed, and its screen's submit button goes on with it.
      await page.open(`${viewer}?prototype=app&screen=postcode${look ? `&look=${look}` : ''}`)
      await page.evaluate(`document.querySelector('#app input').focus()`)
      await page.send('Input.insertText', { text: 'RV1 2AB' })
      await page.tap('Confirm postcode')
      assert.ok(await shows('Your local council is'), `${look}: the postcode wasn't taken`)
    }

    // Chosen in the viewer, a look is drawn at once, without drawing the screen again.
    await page.open(`${viewer}?prototype=app&screen=postcode`)
    await page.evaluate(`document.querySelector('#app input').focus()`)
    await page.send('Input.insertText', { text: 'RV1' })
    // Clicked, as a person would, on its label.
    const box = await page.evaluate(`(() => {
      const label = [...document.querySelectorAll('.viewer-look__option')].find(label => label.textContent === 'Crayon')
      const { x, y, width, height } = label.getBoundingClientRect()
      return { x: x + width / 2, y: y + height / 2 }
    })()`)
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, ...box, button: 'left', clickCount: 1 })
    await page.settle()
    assert.match(await filter(), /url/)
    assert.equal(await page.evaluate(`document.querySelector('#app input').value`), 'RV1')
    assert.match(await page.evaluate('location.search'), /[?&]look=crayon(&|$)/)
  } finally {
    await close()
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  }
})

test('a custom component\'s frame is made grey in crayon, as no filter around it reaches it', () => {
  assert.deepEqual(frameStyles(undefined), [])
  assert.deepEqual(frameStyles('grayscale'), [])
  assert.deepEqual(frameStyles('crayon'), [':root { filter: grayscale(1) }'])
})

// The crayon look is handwritten, in a font from the viewer's own origin,
// with its licence beside it, as the Open Font License asks.
const FONT = 'viewer/fonts/patrick-hand.woff2'

test('crayon\'s font is the viewer\'s own, with its licence beside it', () => {
  const css = readFileSync('viewer/looks.css', 'utf8')
  assert.match(css, /src: url\("fonts\/patrick-hand\.woff2"\) format\("woff2"\)/)
  assert.equal(readFileSync(FONT).subarray(0, 4).toString('latin1'), 'wOF2')
  assert.ok(statSync(FONT).size < 40 * 1024, 'the font has grown: cut it down to Latin')
  assert.match(readFileSync('viewer/fonts/patrick-hand-OFL.txt', 'utf8'), /SIL Open Font License, Version 1\.1/)
})

test('in a browser, crayon loads its font and writes in it, and no other look fetches it', { skip: !existsSync(CHROME) && 'Chrome isn\'t installed' }, async () => {
  const server = viewerServer()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const viewer = `http://127.0.0.1:${server.address().port}/viewer/`
  const { page, close } = await launch()
  const font = () => page.evaluate(`document.fonts.ready.then(() => ({
    status: [...document.fonts].find(face => face.family.replace(/"/g, '') === 'Patrick Hand')?.status,
    fetched: performance.getEntriesByType('resource').some(entry => entry.name.endsWith('/fonts/patrick-hand.woff2')),
    heading: getComputedStyle(document.querySelector('#app h1, #app h2')).fontFamily,
  }))`)
  try {
    for (const look of ['', 'grayscale']) {
      await page.open(`${viewer}?prototype=app&screen=postcode${look ? `&look=${look}` : ''}`)
      const { status, fetched, heading } = await font()
      assert.equal(status, 'unloaded', look)
      assert.equal(fetched, false, look)
      assert.doesNotMatch(heading, /Patrick Hand/, look)
    }
    await page.open(`${viewer}?prototype=app&screen=postcode&look=crayon`)
    const { status, fetched, heading } = await font()
    assert.equal(status, 'loaded')
    assert.equal(fetched, true)
    assert.match(heading, /^"?Patrick Hand"?,/)
  } finally {
    await close()
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  }
})
