import { test } from 'node:test'
import assert from 'node:assert/strict'

import { runJourney } from '../src/use-cases/run-journey.js'

// Running a prototype through a fake display, which keeps every screen it is
// asked to show.

function prototype(screens) {
  return { version: '0', id: 't', title: 'T', start: Object.keys(screens)[0], screens }
}

const screens = {
  one: { components: [{ type: 'grouped-list-row', text: 'Two', action: { go: 'two' } }] },
  two: { components: [{ type: 'nav-bar', title: 'Two', back: true }, { type: 'text-field', name: 'a' }] },
}

function run() {
  const shown = []
  const journey = runJourney({ prototype: prototype(screens) }, { show: screen => shown.push(screen) })
  return { journey, shown }
}

test('shows the first screen straight away', () => {
  const { shown } = run()
  assert.equal(shown.length, 1)
  assert.equal(shown[0].screen, 'one')
})

test('pressing something with an action shows where it goes', () => {
  const { journey, shown } = run()
  journey.press({ go: 'two' })
  assert.deepEqual(shown.map(screen => screen.screen), ['one', 'two'])
  assert.equal(shown[1].canGoBack, true)
})

test('going back shows the screen before', () => {
  const { journey, shown } = run()
  journey.press({ go: 'two' })
  journey.back()
  assert.deepEqual(shown.map(screen => screen.screen), ['one', 'two', 'one'])
})

test('nothing is shown again when nothing it shows has changed', () => {
  const { journey, shown } = run()
  journey.back()
  assert.equal(shown.length, 1)
})

test('what is typed is kept, without drawing the screen again', () => {
  const { journey, shown } = run()
  journey.press({ go: 'two' })
  journey.change('a', 'typed')
  assert.equal(shown.length, 2)
  journey.press({ go: 'one' })
  journey.back()
  assert.equal(shown.at(-1).components[1].value, 'typed')
})

test('choosing one of several shows the screen again, with what goes with it', () => {
  const shown = []
  const journey = runJourney({ prototype: prototype({
    home: { components: [
      { type: 'segmented-control', children: [
        { type: 'segmented-control-item', name: 'topics', attributes: { value: 'yours', selected: true }, chosen: { selected: true }, text: 'Yours' },
        { type: 'segmented-control-item', name: 'topics', attributes: { value: 'all' }, chosen: { selected: true }, text: 'All' },
      ] },
      { type: 'text', text: 'Every topic', when: { is: { topics: 'all' } } },
    ] },
  }) }, { show: screen => shown.push(screen) })
  journey.choose('topics', 'all')
  assert.equal(shown.length, 2)
  assert.equal(shown[1].components[1].text, 'Every topic')
  journey.choose('topics', 'all')
  assert.equal(shown.length, 2)
})

test('typing shows the screen again only when something besides the field changes, such as its submit button', () => {
  const shown = []
  const journey = runJourney({ prototype: prototype({
    one: { components: [
      { type: 'text-field', name: 'postcode', attributes: { label: 'Postcode' }, validation: [{ rule: 'required' }] },
      { type: 'button', text: 'Confirm', action: 'submit' },
    ], next: [{ go: 'one' }] },
  }) }, { show: screen => shown.push(screen) })
  assert.equal(shown[0].components[1].disabled, true)
  journey.change('postcode', 'R')
  assert.equal(shown.length, 2)
  assert.equal(shown[1].components[1].disabled, false)
  journey.change('postcode', 'RV')
  assert.equal(shown.length, 2)
})

test('a screen with after goes on by itself, unless the person moves on first', () => {
  const shown = []
  const waiting = []
  const later = (milliseconds, then) => {
    const wait = { milliseconds, then, cancelled: false }
    waiting.push(wait)
    return () => { wait.cancelled = true }
  }
  const journey = runJourney({ prototype: prototype({
    one: { components: [{ type: 'button', text: 'Ask', action: { go: 'thinking' } }] },
    thinking: { after: { seconds: 1.5, go: 'answer', history: 'replace' }, components: [{ type: 'text-field', name: 'a', attributes: { label: 'A' } }, { type: 'text', text: '{{ a }}', when: { present: 'a' } }] },
    answer: { components: [{ type: 'text', text: 'Answer' }] },
  }) }, { show: screen => shown.push(screen), later })
  journey.press({ go: 'thinking' })
  assert.equal(waiting.length, 1)
  assert.equal(waiting[0].milliseconds, 1500)
  journey.change('a', 'typing')
  assert.equal(waiting.length, 1, 'drawing the same screen again does not start its time again')
  waiting[0].then()
  assert.equal(shown.at(-1).screen, 'answer')
  journey.back()
  assert.equal(shown.at(-1).screen, 'one', 'replace left thinking behind')

  journey.press({ go: 'thinking' })
  journey.back()
  assert.equal(waiting[1].cancelled, true)
})

test('a new version of the prototype is shown in place, keeping what was typed and where it is', () => {
  const { journey, shown } = run()
  journey.press({ go: 'two' })
  journey.change('a', 'typed')
  journey.load({ prototype: prototype({ ...screens, two: { components: [{ type: 'heading', text: 'Two, changed' }, { type: 'text-field', name: 'a' }] } }) })
  assert.equal(journey.showing(), 'two')
  assert.equal(shown.at(-1).components[0].text, 'Two, changed')
  assert.equal(shown.at(-1).components[1].value, 'typed')
  assert.equal(shown.at(-1).canGoBack, true)
})

test('a new version is shown again even if it looks the same, and can open on a screen', () => {
  const { journey, shown } = run()
  journey.load({ prototype: prototype(screens) })
  assert.equal(shown.length, 2)
  journey.load({ prototype: prototype(screens), screen: 'two' })
  assert.equal(journey.showing(), 'two')
  assert.equal(shown.at(-1).screen, 'two')
})

test('a new version\'s `after` starts its time again on the screen on show', () => {
  const waits = []
  const later = (milliseconds, then) => { const wait = { milliseconds, then, stopped: false }; waits.push(wait); return () => { wait.stopped = true } }
  const timed = { one: { after: { seconds: 2, go: 'two' }, components: [] }, two: { components: [] } }
  const journey = runJourney({ prototype: prototype(timed) }, { show: () => {}, later })
  journey.load({ prototype: prototype({ ...timed, one: { after: { seconds: 5, go: 'two' }, components: [] } }) })
  assert.equal(waits[0].stopped, true)
  assert.equal(waits[1].milliseconds, 5000)
  waits[1].then()
  assert.equal(journey.showing(), 'two')
})

test('after can return to a screen, whose own after starts its time again', () => {
  const shown = []
  const waits = []
  const later = (milliseconds, then) => { const wait = { milliseconds, then, stopped: false }; waits.push(wait); return () => { wait.stopped = true } }
  const text = [{ type: 'text', text: 'x' }]
  const journey = runJourney({ prototype: prototype({
    home: { components: text },
    vehicle: { after: { seconds: 9, go: 'home', history: 'return' }, components: text },
    edit: { components: text },
    saving: { after: { seconds: 1, go: 'vehicle', history: 'return' }, components: text },
  }) }, { show: screen => shown.push(screen.screen), later })
  for (const go of ['vehicle', 'edit', 'saving']) journey.press({ go })
  assert.equal(waits[0].stopped, true)
  waits[1].then()
  assert.equal(waits[2].milliseconds, 9000)
  waits[2].then()
  assert.deepEqual(shown, ['home', 'vehicle', 'edit', 'saving', 'vehicle', 'home'])
  journey.back()
  assert.equal(shown.length, 6, 'home is the first screen')
})

test('after that returns to its own screen stays there, and doesn\'t go round again', () => {
  const waits = []
  const shown = []
  const journey = runJourney({ prototype: prototype({
    one: { after: { seconds: 1, go: 'one', history: 'return' }, components: [{ type: 'text', text: 'x' }] },
  }) }, { show: screen => shown.push(screen), later: (milliseconds, then) => { waits.push(then); return () => {} } })
  waits[0]()
  assert.equal(journey.showing(), 'one')
  assert.equal(waits.length, 1)
  assert.equal(shown.length, 1)
})
