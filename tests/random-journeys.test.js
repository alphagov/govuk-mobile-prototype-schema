// Random journeys through random prototypes: whatever is pressed, in whatever
// order, going back always ends at the first screen, and returning to a
// screen is what pressing back until it's on show would do.
//
// Each is made from a number, so the same ones are tried every time, and one
// that fails names its number.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { SCHEMA_FILES, checkPrototype, createChecker } from '../src/domain/check.js'
import { start, view, press, back, showing } from '../src/domain/journey.js'

const { validate } = createChecker(SCHEMA_FILES.map(name => JSON.parse(readFileSync(`schema/0/${name}.schema.json`, 'utf8'))))

/** Random numbers from `seed`, the same each time: mulberry32. */
function random(seed) {
  const next = () => {
    seed = (seed + 0x6D2B79F5) | 0
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
  return { below: count => Math.floor(next() * count), pick: list => list[Math.floor(next() * list.length)] }
}

const ALL = ['push', 'present', 'cover', 'replace', 'reset', 'return']
// Those that can't take the place of a tab's first screen.
const KEEPING = ['push', 'present', 'cover', 'return']

/** A prototype of a few screens, each with a few buttons, that submits and may go on by itself. */
function randomPrototype({ below, pick }, histories) {
  const names = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, 2 + below(5))
  const go = () => ({ go: pick(names), history: pick(histories) })
  const action = () => pick([go, go, go, go, () => 'back', () => 'dismiss', () => 'submit', () => ({ tab: pick(names) })])()
  return {
    version: '0', id: 'random', title: 'Random', start: names[0],
    screens: Object.fromEntries(names.map(name => [name, {
      components: Array.from({ length: 1 + below(4) }, () => ({ type: 'button', text: 'Go', action: action() })),
      next: [go()],
      ...(below(4) === 0 && { after: { seconds: 1, ...go() } }),
    }])),
  }
}

/** The screen on show, then each that going back shows, until there's nowhere to go. */
function goingBack(j, state) {
  const screens = [showing(state)]
  while (view(j, state).canGoBack) {
    screens.push(showing(state = back(state)))
    assert.ok(screens.length < 1000, 'going back never ends')
  }
  assert.deepEqual(back(state), state, 'there is nowhere further back')
  return screens
}

/** What going back should show after going to `go`, when it showed `before`. */
function expected(before, { go, history }) {
  switch (history) {
    case 'reset': return [go]
    case 'replace': return [go, ...before.slice(1)]
    case 'return': return before.includes(go) ? before.slice(before.indexOf(go))
      : [go, ...(before.length > 1 ? before.slice(1) : before)]
    default: return [go, ...before]
  }
}

/** Walks `steps` random steps, telling `each` of every one, with the state before and after it. */
function walk(seed, histories, steps, each) {
  const chance = random(seed)
  const prototype = randomPrototype(chance, histories)
  const j = { prototype, tables: {} }
  let state = start(prototype)
  for (let step = 0; step < steps; step++) {
    const { components, next, after } = prototype.screens[showing(state)]
    let action = chance.pick([...components.map(component => component.action), ...(after ? [after] : []), 'back'])
    const to = press(j, state, action)
    // Where submitting leads is where its `next` goes.
    if (action === 'submit') action = next[0]
    each({ j, action, before: state, after: to })
    state = to
  }
}

const SEEDS = 400
const STEPS = 60

function journeys(histories, each) {
  for (let seed = 1; seed <= SEEDS; seed++) {
    try {
      walk(seed, histories, STEPS, each)
    } catch (error) {
      error.message = `journey ${seed}: ${error.message}`
      throw error
    }
  }
}

test('every random prototype passes the checks', () => {
  for (let seed = 1; seed <= SEEDS; seed++) assert.deepEqual(checkPrototype(randomPrototype(random(seed), ALL), validate), [], `prototype ${seed}`)
})

test('going back always ends at the first screen, the one the tab on show started on', () => {
  journeys(KEEPING, ({ j, after }) => assert.equal(goingBack(j, after).at(-1), after.tab))
})

test('wherever a journey goes, going back shows what its history says it should', () => {
  let returns = 0
  journeys(ALL, ({ j, action, before, after }) => {
    if (action.go === undefined) return
    if (action.history === 'return') returns++
    assert.deepEqual(goingBack(j, after), expected(goingBack(j, before), action), JSON.stringify(action))
  })
  assert.ok(returns > 1000, `only ${returns} returned`)
})

test('returning to a screen behind is the same as pressing back until it\'s on show, closing the same sheets and covers', () => {
  let found = 0
  journeys(ALL, ({ j, action, before, after }) => {
    if (action.history !== 'return' || !goingBack(j, before).includes(action.go)) return
    found++
    let state = before
    while (showing(state) !== action.go) state = back(state)
    assert.deepEqual(after, state)
  })
  assert.ok(found > 500, `only ${found} were behind`)
})

test('returning to a screen never leaves one more behind than there was, unless there was only one', () => {
  journeys(ALL, ({ j, action, before, after }) => {
    if (action.history !== 'return') return
    assert.equal(showing(after), action.go)
    assert.ok(goingBack(j, after).length <= Math.max(goingBack(j, before).length, 2))
  })
})
