// Screenshots each screen drawn from a prototype beside the component
// library's own hand-written example of it, at the same size, in light and
// dark, and counts the pixels that differ. A screen is done when nothing
// differs but what's known, which each screen's `known` takes out and says why.
//
//   npm start                                   the viewer, on :8000
//   npm start, in the library's own checkout    its examples, on :8080
//   npm run compare [-- name…]
//
// The examples aren't in the library's package, so they're served from its
// checkout. VIEWER and EXAMPLES name other addresses.
//
// For each screen and colour scheme it writes .compare/<screen>-<scheme>.png:
// the prototype, the example, and where they differ, in magenta. It exits with
// 1 if any differ.
//
// The glass is turned off in both, since it blurs what's behind it differently
// from one load to the next.

import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { launch } from './chrome.js'

const VIEWER = process.env.VIEWER ?? 'http://localhost:8000/'
const EXAMPLES = process.env.EXAMPLES ?? 'http://localhost:8080/examples/'
const OUTPUT = '.compare'

/**
 * Each screen, as the prototype draws it, reached from its start by tapping
 * what `taps` says, or opened on `screen`, and the example of it, after tapping what `exampleTaps`
 * says, both once `ready` finds something, if it's given. `known` is a script that takes out
 * of the example a difference already known, saying why, so the rest can be
 * seen.
 */
export const SCREENS = [
  { name: 'home', prototype: 'app', example: 'home/index.html' },
  { name: 'home-all-topics', prototype: 'app', taps: ['All topics'], example: 'home/index.html', exampleTaps: ['All topics'] },
  { name: 'driving', prototype: 'app', taps: ['Driving'], example: 'driving/index.html' },
  { name: 'vehicle', prototype: 'app', taps: ['Driving', 'Details'], example: 'driving/vehicle.html' },
  { name: 'licence', prototype: 'app', taps: ['Driving', 'Licence'], example: 'driving/licence.html' },
  { name: 'licence-expired', prototype: 'app', screen: 'licence-expired', example: 'driving/licence-expired.html' },
  { name: 'licence-revoked', prototype: 'app', screen: 'licence-revoked', example: 'driving/licence-revoked.html' },
  { name: 'licence-disqualified', prototype: 'app', screen: 'licence-disqualified', example: 'driving/licence-disqualified.html' },
  // A new chat, without the example's questions to try: the prototype starts
  // empty, as the app's Chat does, and offers them only once it can't
  // answer what's asked.
  { name: 'chat', prototype: 'app', taps: ['Chat'], example: 'chat/index.html', known: `document.querySelector('govuk-app-chat-example-questions').remove()` },
  // Asked from the questions offered once Chat can't answer, as the answer is
  // to the question asked.
  { name: 'chat-generating', prototype: 'app', screen: 'chat-answer', taps: ['How do I renew my passport?'], example: 'chat/generating.html' },
  { name: 'chat-answer', prototype: 'app', screen: 'chat-answer', taps: ['How do I renew my passport?'], ready: 'govuk-app-chat-source', example: 'chat/answer.html' },
  { name: 'register-to-vote', prototype: 'app', screen: 'register-to-vote', example: 'chat/register-to-vote.html' },
  // The example, come back to from info from chats, without an address typed.
  // The example writes the address in a span of its own, which Chrome
  // shapes apart from the words around it, a fraction of a pixel off. Its
  // text, in one piece, as the prototype's is.
  { name: 'register-answered', prototype: 'app', screen: 'register-answered', example: 'chat/register-to-vote.html#saved', ready: 'govuk-app-chat-remembered', known: `for (const span of document.querySelectorAll('[data-address]')) { const parent = span.parentElement; span.replaceWith(span.textContent); parent.normalize() }` },
  { name: 'info-from-chats', prototype: 'app', screen: 'register-answered', taps: ['See all info picked up from chats'], example: 'chat/info-from-chats.html' },
  { name: 'universal-credit', prototype: 'app', screen: 'universal-credit', example: 'chat/universal-credit.html', ready: 'govuk-app-chat-saved-details' },
  // The example's One Login picture is the app's own, which isn't in the
  // library's package, so a prototype can't show it yet. Taken out of the example.
  { name: 'settings', prototype: 'app', taps: ['Settings'], example: 'settings/index.html', known: `document.querySelector('[image]').removeAttribute('image')` },
  { name: 'face-id', prototype: 'app', taps: ['Settings', 'Face ID'], example: 'settings/face-id.html' },
  { name: 'your-app-data', prototype: 'app', taps: ['Settings', 'Your app data'], example: 'settings/your-app-data.html' },
  { name: 'sign-out', prototype: 'app', taps: ['Settings', 'Sign out'], example: 'settings/sign-out.html' },
  { name: 'signed-out', prototype: 'app', taps: ['Settings', 'Sign out', 'Sign out'], example: 'settings/signed-out.html' },
]

const SCHEMES = ['light', 'dark']

// The phone, which both draw with the library's frame.
const PHONE = '.govuk-prototype-frame__phone'

// How far apart, out of 255, a pixel's colour can be in the two before it
// counts as different. Chrome smooths an edge differently depending on where
// it falls on the page, and the example's phone is lower than the viewer's,
// under its link back to the examples: the same example, moved up, differs
// from itself by up to 19 at a few edges. A different colour, a missing
// picture or anything moved differs by far more.
//
// A pixel further apart than that still doesn't count if it's alone, with
// none of the eight around it further apart too. Where an edge is white on
// black, such as the status bar over a sheet, one pixel of its smoothing can
// differ by far more: the corner of the battery, drawn the same size, in the
// same place, with the same styles, is 124 in one and 181 in the other.
// Anything real, a point or more at twice the scale, is two pixels or more.
const TOLERANCE = 32

// The phone's rounded corners, which the library's frame draws the same in
// both: its radius, and the band along it that isn't compared, in points.
// Chrome smooths that edge differently where what's behind it is dark on
// light, as a sheet's text can be at the bottom.
const CORNER = { radius: 48, band: 2 }

// Glass off. A constructed stylesheet, which the viewer's Content Security
// Policy allows, as it would not a <style>.
const NO_GLASS = `(() => {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync('* { backdrop-filter: none !important; -webkit-backdrop-filter: none !important }')
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
})()`

// What repeats for ever, such as Chat's loading dots, held at its start, so
// both are drawn at the same moment of it.
const STILL = `for (const animation of document.getAnimations()) {
  if (animation.effect?.getComputedTiming().iterations === Infinity) { animation.pause(); animation.currentTime = 0 }
}`

async function capture(page, url, phone, { taps = [], known, ready } = {}) {
  await page.open(url)
  for (const text of taps) await page.tap(text)
  // What arrives after a while, such as Chat's reply, once it has.
  if (ready) await page.evaluate(`new Promise(resolve => { const check = () => document.querySelector(${JSON.stringify(ready)}) ? resolve() : setTimeout(check, 100); check() })`)
  if (ready) await page.settle()
  if (known) await page.evaluate(known)
  await page.evaluate(NO_GLASS)
  await page.evaluate(STILL)
  await page.evaluate('new Promise(requestAnimationFrame)')
  return page.screenshot(phone)
}

/**
 * How many pixels of two PNGs differ, and a PNG of the two side by side with
 * a third showing where. Worked out by the browser, which can read PNGs.
 */
export async function difference(page, prototype, example) {
  await page.open('about:blank')
  const result = await page.evaluate(`(async () => {
    const TOLERANCE = ${TOLERANCE}
    const load = async data => { const image = new Image(); image.src = 'data:image/png;base64,' + data; await image.decode(); return image }
    const [a, b] = await Promise.all([load(${JSON.stringify(prototype.toString('base64'))}), load(${JSON.stringify(example.toString('base64'))})])
    const width = Math.max(a.width, b.width), height = Math.max(a.height, b.height)
    const pixels = image => {
      const canvas = new OffscreenCanvas(width, height)
      const context = canvas.getContext('2d')
      context.drawImage(image, 0, 0)
      return context.getImageData(0, 0, width, height).data
    }
    const [one, two] = [pixels(a), pixels(b)]
    const marked = new ImageData(width, height)
    const apart = new Uint8Array(width * height)
    for (let p = 0; p < apart.length; p++) {
      apart[p] = Math.max(...[0, 1, 2, 3].map(c => Math.abs(one[p * 4 + c] - two[p * 4 + c])))
    }
    // Along the phone's rounded corners: outside a circle a band smaller than
    // each corner's, nearer the edges than its radius.
    const radius = ${CORNER.radius} * 2, inner = (${CORNER.radius} - ${CORNER.band}) * 2
    const onCorner = (x, y) => {
      const cx = x < radius ? radius : x >= width - radius ? width - radius : null
      const cy = y < radius ? radius : y >= height - radius ? height - radius : null
      return cx !== null && cy !== null && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > inner
    }
    const far = (x, y) => x >= 0 && y >= 0 && x < width && y < height && apart[y * width + x] > TOLERANCE && !onCorner(x, y)
    let differ = 0, slight = 0, alone = 0, left = width, top = height, right = -1, bottom = -1
    for (let p = 0; p < apart.length; p++) {
      const x = p % width, y = Math.floor(p / width)
      // Where they're the same, the prototype, faded; where not, magenta.
      const faded = [0, 1, 2].map(c => 255 - (255 - one[p * 4 + c]) / 4)
      marked.data.set(far(x, y) ? [255, 0, 255, 255] : [...faded, 255], p * 4)
      if (apart[p] === 0) continue
      if (!far(x, y)) { slight++; continue }
      const near = [-1, 0, 1].some(dy => [-1, 0, 1].some(dx => (dx || dy) && far(x + dx, y + dy)))
      if (!near) { alone++; continue }
      differ++
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
    const gap = 20
    const sheet = new OffscreenCanvas(width * 3 + gap * 2, height)
    const context = sheet.getContext('2d')
    context.fillStyle = '#888'
    context.fillRect(0, 0, sheet.width, sheet.height)
    context.drawImage(a, 0, 0)
    context.drawImage(b, width + gap, 0)
    context.putImageData(marked, (width + gap) * 2, 0)
    const blob = await sheet.convertToBlob({ type: 'image/png' })
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    const where = differ ? { left, top, right, bottom } : undefined
    return { slight, alone, where, differ, total: width * height, sizes: [[a.width, a.height], [b.width, b.height]], png: btoa(binary) }
  })()`)
  return { ...result, png: Buffer.from(result.png, 'base64') }
}

async function main(names) {
  const screens = names.length ? SCREENS.filter(screen => names.includes(screen.name)) : SCREENS
  mkdirSync(OUTPUT, { recursive: true })
  // Tall enough that neither page shrinks its phone to fit.
  const { page, close } = await launch({ width: 600, height: 1100, scale: 2 })
  let failed = false
  try {
    for (const scheme of SCHEMES) {
      await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] })
      for (const screen of screens) {
        const prototype = await capture(page, `${VIEWER}?prototype=${screen.prototype}${screen.screen ? `&screen=${screen.screen}` : ''}`, PHONE, { taps: screen.taps, ready: screen.ready })
        const example = await capture(page, new URL(screen.example, EXAMPLES).href, PHONE, { taps: screen.exampleTaps, known: screen.known, ready: screen.ready })
        const { slight, alone, differ, where, total, sizes, png } = await difference(page, prototype, example)
        const file = `${OUTPUT}/${screen.name}-${scheme}.png`
        writeFileSync(file, png)
        const size = sizes[0].join('×') === sizes[1].join('×') ? '' : ` (sizes differ: ${sizes.map(s => s.join('×')).join(' and ')})`
        console.log(`${differ === 0 ? 'same' : 'DIFFERENT'}  ${screen.name}, ${scheme}: ${differ} of ${total} pixels differ (and ${slight} slightly, ${alone} alone)${size}  ${file}`)
        // Where, in the phone's own points, which is half a pixel at this scale.
        if (where) console.log(`      between ${Math.floor(where.left / 2)},${Math.floor(where.top / 2)} and ${Math.ceil(where.right / 2)},${Math.ceil(where.bottom / 2)}`)
        if (differ > 0) failed = true
      }
    }
  } finally {
    await close()
  }
  process.exitCode = failed ? 1 : 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2))
