import { test, describe } from 'node:test'
import assert from 'node:assert/strict'

import { start, resume, showing, view, change, press, back, hasNotes } from '../src/domain/journey.js'

// The journey engine: what a person sees on each screen of a prototype, and
// what pressing, typing and going back do. These tests use small prototypes
// written inline, each exercising one behaviour.

/** A journey over `screens`, starting at the first one. */
function journey(screens, extra = {}) {
  const prototype = { version: '0', id: 't', title: 'T', start: Object.keys(screens)[0], screens, ...extra }
  return { prototype, tables: extra.tables ?? {} }
}

/** The components on the current screen. */
function shown(j, state) {
  return view(j, state).components
}

const SUBMIT = { type: 'button', text: 'Continue', action: 'submit' }

describe('starting', () => {
  test('begins on the start screen, with nothing typed and nowhere to go back to', () => {
    const j = journey({ one: { components: [{ type: 'heading', text: 'One' }] } })
    assert.deepEqual(view(j, start(j.prototype)), {
      screen: 'one',
      canGoBack: false,
      cancel: false,
      exited: false,
      components: [{ type: 'heading', text: 'One' }],
    })
  })

  test('says whether the prototype is presented with a cancel button', () => {
    const j = journey({ one: { components: [{ type: 'text', text: 'x' }] } },
      { presentation: { style: 'modal', cancel: true } })
    assert.equal(view(j, start(j.prototype)).cancel, true)
  })
})

describe('what a screen shows', () => {
  test('a component is passed on as it is written, whatever its type', () => {
    const j = journey({ one: { components: [
      { type: 'heading', attributes: { level: '2' }, text: 'Two' },
      { type: 'anything-at-all', attributes: { variant: 'secondary', compact: true, count: 3 } },
    ] } })
    assert.deepEqual(shown(j, start(j.prototype)), [
      { type: 'heading', attributes: { level: '2' }, text: 'Two' },
      { type: 'anything-at-all', attributes: { variant: 'secondary', compact: true, count: 3 } },
    ])
  })

  test('what is shown, its text and its attributes, has its references filled in', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'a' },
      { type: 'card', text: 'Hello {{ a }}', attributes: { description: 'About {{ a }}', href: '/{{ a }}', open: true } },
    ] } })
    assert.deepEqual(shown(j, change(start(j.prototype), 'a', 'x'))[1], {
      type: 'card', text: 'Hello x', attributes: { description: 'About x', href: '/x', open: true },
    })
  })

  test('nothing else is filled in, as nothing else is shown', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'a' },
      { type: 'button', name: '{{ a }}', text: 'Go', action: 'exit' },
    ] } })
    assert.equal(shown(j, change(start(j.prototype), 'a', 'x'))[1].name, '{{ a }}')
  })

  test('an attribute named like the engine\'s own properties is only an attribute', () => {
    const j = journey({ one: { components: [
      { type: 'grouped-list-row', attributes: { type: 'link', action: 'Edit', value: 'v' }, text: 'Row' },
    ] } })
    assert.deepEqual(shown(j, start(j.prototype)), [
      { type: 'grouped-list-row', attributes: { type: 'link', action: 'Edit', value: 'v' }, text: 'Row' },
    ])
  })

  test('what the engine uses itself, when and validation, is left out', () => {
    const j = journey({ one: { components: [
      { type: 'text', when: { missing: 'a' }, text: 'x' },
      { type: 'text-field', name: 'a', validation: [{ rule: 'required', message: 'Enter a' }] },
    ] } })
    assert.deepEqual(shown(j, start(j.prototype)), [
      { type: 'text', text: 'x' },
      { type: 'text-field', name: 'a', value: '', error: undefined },
    ])
  })

  test('a named component with an action is pressed, not typed into, so it has no value or error', () => {
    const j = journey({ one: { components: [{ type: 'button', name: 'continue', text: 'Go', action: 'exit' }] } })
    assert.deepEqual(shown(j, start(j.prototype)), [
      { type: 'button', name: 'continue', text: 'Go', action: 'exit', disabled: false },
    ])
  })

  test('anything with an action can be pressed, unless it submits a blocked screen', () => {
    const j = journey({ one: { components: [
      { type: 'button', text: 'Go', action: 'exit' },
      { type: 'button', attributes: { variant: 'secondary' }, text: 'Other', action: { go: 'one' } },
    ] } })
    assert.deepEqual(shown(j, start(j.prototype)), [
      { type: 'button', text: 'Go', action: 'exit', disabled: false },
      { type: 'button', attributes: { variant: 'secondary' }, text: 'Other', action: { go: 'one' }, disabled: false },
    ])
  })

  test('a text input shows its label, hint, what has been typed, and no error yet', () => {
    const j = journey({ one: { components: [{ type: 'text-field', name: 'postcode', attributes: { label: 'Postcode', hint: 'For example SW1A 2AA' } }] } })
    let state = start(j.prototype)
    assert.deepEqual(shown(j, state), [
      { type: 'text-field', name: 'postcode', attributes: { label: 'Postcode', hint: 'For example SW1A 2AA' }, value: '', error: undefined },
    ])
    state = change(state, 'postcode', 'RV1 2AB')
    assert.equal(shown(j, state)[0].value, 'RV1 2AB')
  })

  test('a label and a hint can refer to values too', () => {
    const j = journey({ one: { components: [{ type: 'text-field', name: 'a', attributes: { label: 'A {{ a }}', hint: 'H {{ a }}' } }] } })
    const input = shown(j, change(start(j.prototype), 'a', 'x'))[0]
    assert.deepEqual([input.attributes.label, input.attributes.hint], ['A x', 'H x'])
  })

  test('a text input only ever shows text as its value', () => {
    const j = journey({ one: { components: [{ type: 'text-field', name: 'a' }] } })
    assert.equal(shown(j, change(start(j.prototype), 'a', 5))[0].value, '')
  })

  test('a reference in text shows the value it refers to', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'postcode' },
      { type: 'text', text: 'Your postcode {{ postcode }} and {{postcode}}' },
    ] } })
    const state = change(start(j.prototype), 'postcode', 'RV1 2AB')
    assert.equal(shown(j, state)[1].text, 'Your postcode RV1 2AB and RV1 2AB')
  })

  test('a number or a yes/no from the data reads as itself', () => {
    const j = journey({ one: { components: [{ type: 'text', text: '{{ found.count }} {{ found.open }}' }] } },
      { derived: { found: { lookup: { table: 't', key: 'k' } } }, tables: { t: { entries: { X: { count: 2, open: false } } } } })
    assert.equal(shown(j, change(start(j.prototype), 'k', 'X'))[0].text, '2 false')
  })

  test('a reference to nothing shows nothing, rather than the reference', () => {
    const j = journey({ one: { components: [{ type: 'text', text: 'Hello {{ council.name }}.' }] } })
    assert.equal(shown(j, start(j.prototype))[0].text, 'Hello .')
  })

  test('a reference to a list or an object shows nothing, rather than [object Object]', () => {
    const j = journey({ one: { components: [{ type: 'text', text: '[{{ match }}][{{ match.councils }}]' }] } },
      { derived: { match: { lookup: { table: 'councils', key: 'code' } } }, tables: { councils: { entries: { X: { councils: [] } } } } })
    const state = change(start(j.prototype), 'code', 'X')
    assert.equal(shown(j, state)[0].text, '[][]')
  })

  test('a reference is never read as markup: it is text, and stays text', () => {
    const j = journey({ one: { components: [{ type: 'text-field', name: 'n' }, { type: 'text', text: '{{ n }}' }] } })
    const state = change(start(j.prototype), 'n', '<img src=x onerror=alert(1)>')
    assert.equal(shown(j, state)[1].text, '<img src=x onerror=alert(1)>')
  })

  test('a component whose condition does not hold is not shown', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'a' },
      { type: 'text', when: { present: 'a' }, text: 'given' },
      { type: 'text', when: { missing: 'a' }, text: 'not given' },
    ] } })
    const before = start(j.prototype)
    assert.deepEqual(shown(j, before).slice(1), [{ type: 'text', text: 'not given' }])
    assert.deepEqual(shown(j, change(before, 'a', 'x')).slice(1), [{ type: 'text', text: 'given' }])
  })

  test('nothing typed is missing, not present', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'a' },
      { type: 'text', when: { missing: 'a' }, text: 'not given' },
    ] } })
    assert.equal(shown(j, change(start(j.prototype), 'a', '')).length, 2)
  })

  test('a group shows its children only while its condition holds', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'a' },
      { type: 'group', when: { present: 'a' }, children: [{ type: 'text', text: 'x' }, { type: 'text', text: 'y' }] },
    ] } })
    const state = start(j.prototype)
    assert.equal(shown(j, state).length, 1)
    assert.deepEqual(shown(j, change(state, 'a', '1'))[1], {
      type: 'group', children: [{ type: 'text', text: 'x' }, { type: 'text', text: 'y' }],
    })
  })

  test('any component\'s children are described in turn, each shown by its own condition', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'a' },
      { type: 'grouped-list', attributes: { title: 'List {{ a }}' }, children: [
        { type: 'grouped-list-row', text: 'Always' },
        { type: 'grouped-list-row', when: { present: 'a' }, text: 'Row {{ a }}' },
      ] },
    ] } })
    assert.deepEqual(shown(j, start(j.prototype))[1], {
      type: 'grouped-list', attributes: { title: 'List ' }, children: [{ type: 'grouped-list-row', text: 'Always' }],
    })
    assert.deepEqual(shown(j, change(start(j.prototype), 'a', 'x'))[1].children[1], { type: 'grouped-list-row', text: 'Row x' })
  })
})

describe('derived values', () => {
  const tables = { councils: { entries: {
    RV12AB: { council: { name: 'Rivermouth' } },
  } } }
  const derived = { match: { lookup: { table: 'councils', key: 'postcode', normalise: ['uppercase', 'remove-spaces'] } } }

  test('a lookup finds the entry for the value, after normalising it', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'postcode' },
      { type: 'text', text: '{{ match.council.name }}' },
    ] } }, { derived, tables })
    const state = change(start(j.prototype), 'postcode', ' rv1  2ab')
    assert.equal(shown(j, state)[1].text, 'Rivermouth')
  })

  test('normalising leaves what was typed as it was', () => {
    const j = journey({ one: { components: [{ type: 'text-field', name: 'postcode' }] } }, { derived, tables })
    assert.equal(shown(j, change(start(j.prototype), 'postcode', 'rv1 2ab'))[0].value, 'rv1 2ab')
  })

  test('a lookup in a dataset the journey was not given is missing', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'postcode' },
      { type: 'text', when: { missing: 'match' }, text: 'none' },
    ] } }, { derived, tables: {} })
    assert.equal(shown(j, change(start(j.prototype), 'postcode', 'RV1 2AB'))[1].text, 'none')
  })

  test('a lookup with no entry is missing', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'postcode' },
      { type: 'text', when: { missing: 'match' }, text: 'none' },
    ] } }, { derived, tables })
    assert.equal(shown(j, change(start(j.prototype), 'postcode', 'NF1 1AA'))[1].text, 'none')
    assert.equal(shown(j, start(j.prototype))[1].text, 'none')
  })

  test('a lookup finds only entries, never something every JS object has', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'postcode' },
      { type: 'text', when: { missing: 'match' }, text: 'none' },
    ] } }, { derived: { match: { lookup: { table: 'councils', key: 'postcode' } } }, tables })
    for (const key of ['constructor', '__proto__', 'toString']) {
      assert.equal(shown(j, change(start(j.prototype), 'postcode', key))[1]?.text, 'none', key)
    }
  })

  test('a path never walks into something every JS object has', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'a' },
      { type: 'text', when: { present: 'a.constructor' }, text: 'walked' },
    ] } })
    assert.equal(shown(j, change(start(j.prototype), 'a', 'x')).length, 1)
  })
})

describe('submitting', () => {
  test('goes to the first next whose condition holds', () => {
    const j = journey({
      one: { components: [{ type: 'text-field', name: 'a' }, SUBMIT], next: [
        { when: { missing: 'a' }, go: 'none' },
        { when: { present: 'a' }, go: 'some' },
        { go: 'never' },
      ] },
      none: { components: [{ type: 'text', text: 'none' }] },
      some: { components: [{ type: 'text', text: 'some' }] },
      never: { components: [{ type: 'text', text: 'never' }] },
    })
    const state = press(j, change(start(j.prototype), 'a', 'x'), 'submit')
    assert.equal(view(j, state).screen, 'some')
    assert.equal(view(j, state).canGoBack, true)
  })

  test('a next with no condition always holds', () => {
    const j = journey({
      one: { components: [SUBMIT], next: [{ go: 'two' }] },
      two: { components: [{ type: 'text', text: 'two' }] },
    })
    assert.equal(view(j, press(j, start(j.prototype), 'submit')).screen, 'two')
  })

  test('set keeps a copy of a value, which stays as it was when the screen was submitted', () => {
    const j = journey({
      one: { components: [{ type: 'text-field', name: 'a' }, SUBMIT], next: [{ set: { kept: 'a' }, go: 'two' }] },
      two: { components: [{ type: 'text', text: '{{ kept }}' }] },
    })
    let state = press(j, change(start(j.prototype), 'a', 'first'), 'submit')
    state = change(state, 'a', 'second')
    assert.equal(shown(j, state)[0].text, 'first')
  })

  test('an error next stays on the screen and shows its message on the field', () => {
    const j = journey({
      one: { components: [{ type: 'text-field', name: 'a' }, SUBMIT], next: [
        { when: { present: 'a' }, error: { field: 'a', message: 'Not found: {{ a }}' } },
      ] },
    })
    const state = press(j, change(start(j.prototype), 'a', 'x'), 'submit')
    assert.equal(view(j, state).screen, 'one')
    assert.equal(shown(j, state)[0].error, 'Not found: x')
  })

  test('an error does not follow the person to another screen that asks for the same thing', () => {
    const j = journey({
      one: { components: [
        { type: 'text-field', name: 'a' }, SUBMIT,
        { type: 'button', text: 'Skip', action: { go: 'two' } },
      ], next: [{ go: 'two' }] },
      two: { components: [{ type: 'text-field', name: 'a' }, SUBMIT], next: [
        { error: { field: 'a', message: 'Wrong' } },
      ] },
    })
    const erred = press(j, press(j, start(j.prototype), 'submit'), 'submit')
    assert.equal(shown(j, erred)[0].error, 'Wrong')
    assert.equal(shown(j, back(erred))[0].error, undefined)

    const onOne = press(j, start(j.prototype), { go: 'one' })
    const erredOnOne = { ...onOne, errors: { a: 'Old' } }
    assert.equal(shown(j, press(j, erredOnOne, { go: 'two' }))[0].error, undefined)
  })

  test('an error goes once the inputs pass, even if nothing in next holds', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'a', validation: [{ rule: 'min-length', value: 2, message: 'Too short' }] }, SUBMIT,
    ], next: [{ when: { present: 'never' }, go: 'one' }] } })
    const erred = press(j, change(start(j.prototype), 'a', 'x'), 'submit')
    assert.equal(shown(j, erred)[0].error, 'Too short')
    assert.equal(shown(j, press(j, change(erred, 'a', 'xy'), 'submit'))[0].error, undefined)
  })

  test('the error goes when the screen is submitted again and passes', () => {
    const j = journey({
      one: { components: [{ type: 'text-field', name: 'a' }, SUBMIT], next: [
        { when: { missing: 'a' }, error: { field: 'a', message: 'Enter something' } },
        { go: 'two' },
      ] },
      two: { components: [{ type: 'text', text: 'two' }] },
    })
    let state = press(j, start(j.prototype), 'submit')
    state = press(j, change(state, 'a', 'x'), 'submit')
    assert.equal(view(j, state).screen, 'two')
    assert.equal(view(j, back(state)).components[0].error, undefined)
  })

  test('a screen with no next at all stays where it is', () => {
    const j = journey({ one: { components: [SUBMIT] } })
    assert.deepEqual(press(j, start(j.prototype), 'submit'), start(j.prototype))
  })

  test('a screen where nothing in next holds stays where it is', () => {
    const j = journey({ one: { components: [{ type: 'text-field', name: 'a' }, SUBMIT], next: [{ when: { present: 'a' }, go: 'one' }] } })
    const state = start(j.prototype)
    assert.deepEqual(press(j, state, 'submit'), state)
  })

  test('replace goes on without leaving a way back', () => {
    const j = journey({
      one: { components: [{ type: 'button', text: 'Go', action: { go: 'two', history: 'replace' } }] },
      two: { components: [{ type: 'button', text: 'Go', action: { go: 'three' } }] },
      three: { components: [{ type: 'text', text: '3' }] },
    })
    let state = press(j, start(j.prototype), { go: 'two', history: 'replace' })
    assert.equal(view(j, state).canGoBack, false)
    state = press(j, state, { go: 'three' })
    assert.equal(view(j, state).canGoBack, true)
    assert.equal(view(j, back(state)).screen, 'two')
  })

  test('exit leaves the prototype', () => {
    const j = journey({ one: { components: [{ type: 'button', text: 'Done', action: 'exit' }] } })
    assert.equal(view(j, press(j, start(j.prototype), 'exit')).exited, true)
  })

  test('going to a screen that does not exist is a broken prototype', () => {
    const j = journey({ one: { components: [{ type: 'text', text: 'x' }] } })
    assert.throws(() => press(j, start(j.prototype), { go: 'nowhere' }), { message: 'no screen called "nowhere"' })
  })
})

describe('validation', () => {
  function withRules(validation, next = [{ go: 'two' }]) {
    return journey({
      one: { components: [{ type: 'text-field', name: 'a', validation }, SUBMIT], next },
      two: { components: [{ type: 'text', text: 'two' }] },
    })
  }

  test('the first failing rule shows its message, and the screen stays', () => {
    const j = withRules([
      { rule: 'min-length', value: 3, message: 'Too short' },
      { rule: 'pattern', value: '^[0-9]+$', message: 'Numbers only' },
    ])
    const state = press(j, change(start(j.prototype), 'a', 'x'), 'submit')
    assert.equal(view(j, state).screen, 'one')
    assert.equal(shown(j, state)[0].error, 'Too short')
  })

  test('passing every rule goes on to next', () => {
    const j = withRules([{ rule: 'pattern', value: '^[0-9]+$', message: 'Numbers only' }])
    assert.equal(view(j, press(j, change(start(j.prototype), 'a', '42'), 'submit')).screen, 'two')
  })

  test('the length rules count characters, as the person sees them', () => {
    const j = withRules([{ rule: 'max-length', value: 1, message: 'Too long' }])
    assert.equal(view(j, press(j, change(start(j.prototype), 'a', '💩'), 'submit')).screen, 'two')
    assert.equal(shown(j, press(j, change(start(j.prototype), 'a', 'ab'), 'submit'))[0].error, 'Too long')
    const k = withRules([{ rule: 'min-length', value: 2, message: 'Too short' }])
    assert.equal(shown(k, press(k, change(start(k.prototype), 'a', '💩'), 'submit'))[0].error, 'Too short')
  })

  test('a pattern is JavaScript, with the same flags the validator checks it with', () => {
    const j = withRules([{ rule: 'pattern', value: '^.$', message: 'One character' }])
    assert.equal(view(j, press(j, change(start(j.prototype), 'a', '💩'), 'submit')).screen, 'two')
  })

  test('rules other than required let an empty field through', () => {
    // As in the app: a format check is about what was typed, not whether
    // something was. `required` is the rule for that.
    const j = withRules([
      { rule: 'pattern', value: '^[0-9]+$', message: 'Numbers only' },
      { rule: 'min-length', value: 2, message: 'Too short' },
    ])
    assert.equal(view(j, press(j, start(j.prototype), 'submit')).screen, 'two')
    assert.equal(view(j, press(j, change(start(j.prototype), 'a', ''), 'submit')).screen, 'two')
  })

  test('required with a message shows the message when nothing was given', () => {
    const j = withRules([{ rule: 'required', message: 'Enter something' }])
    assert.equal(shown(j, press(j, start(j.prototype), 'submit'))[0].error, 'Enter something')
  })

  test('required without a message disables the submit button until something is given', () => {
    // How the app behaves: "Confirm postcode" and "Confirm local council"
    // are disabled until there is something to confirm.
    const j = withRules([{ rule: 'required' }])
    const state = start(j.prototype)
    assert.equal(shown(j, state)[1].disabled, true)
    assert.deepEqual(press(j, state, 'submit'), state)
    assert.equal(shown(j, change(state, 'a', 'x'))[1].disabled, false)
  })

  test('a choice that is required without a message disables the submit button until one is chosen', () => {
    // The only way to require a choice yet: the library's lists take no
    // error, so a choice is given none, and a message would never be seen.
    const row = value => ({ type: 'grouped-list-row', name: 'kind', attributes: { type: 'selectable', value }, chosen: { icon: 'check' }, text: value })
    const j = journey({ one: { components: [
      { type: 'grouped-list', children: [{ ...row('Hedge'), validation: [{ rule: 'required' }] }, row('Topiary')] },
      SUBMIT,
    ], next: [{ go: 'one' }] } })
    const state = start(j.prototype)
    assert.equal(shown(j, state)[1].disabled, true)
    assert.equal(shown(j, change(state, 'kind', 'Topiary'))[1].disabled, false)
    assert.equal('error' in shown(j, state)[0].children[0], false)
  })

  test('a disabled submit button leaves other buttons alone', () => {
    const j = journey({ one: { components: [
      { type: 'text-field', name: 'a', validation: [{ rule: 'required' }] },
      SUBMIT,
      { type: 'button', text: 'Leave', action: 'exit' },
    ], next: [{ go: 'one' }] } })
    assert.deepEqual(shown(j, start(j.prototype)).map(c => c.disabled), [undefined, true, false])
  })

  test('every invalid input on the screen gets its error, not just the first', () => {
    const j = journey({
      one: { components: [
        { type: 'text-field', name: 'a', validation: [{ rule: 'required', message: 'Enter a' }] },
        { type: 'text-field', name: 'b', validation: [{ rule: 'required', message: 'Enter b' }] },
        SUBMIT,
      ], next: [{ go: 'one' }] },
    })
    assert.deepEqual(shown(j, press(j, start(j.prototype), 'submit')).slice(0, 2).map(c => c.error), ['Enter a', 'Enter b'])
  })

  test('an input inside a group that is shown is checked', () => {
    const j = journey({ one: { components: [
      { type: 'group', children: [{ type: 'text-field', name: 'a', validation: [{ rule: 'required', message: 'Enter a' }] }] },
      SUBMIT,
    ], next: [{ go: 'one' }] } })
    assert.equal(shown(j, press(j, start(j.prototype), 'submit'))[0].children[0].error, 'Enter a')
  })

  test('a field inside any component\'s children is checked', () => {
    const j = journey({ one: { components: [
      { type: 'grouped-list', children: [{ type: 'text-field', name: 'a', validation: [{ rule: 'required', message: 'Enter a' }] }] },
      SUBMIT,
    ], next: [{ go: 'one' }] } })
    assert.equal(shown(j, press(j, start(j.prototype), 'submit'))[0].children[0].error, 'Enter a')
  })

  test('an input that is not shown is not checked', () => {
    const j = journey({
      one: { components: [
        { type: 'group', when: { present: 'never' }, children: [
          { type: 'text-field', name: 'a', validation: [{ rule: 'required', message: 'Enter a' }] },
        ] },
        SUBMIT,
      ], next: [{ go: 'two' }] },
      two: { components: [{ type: 'text', text: 'two' }] },
    })
    assert.equal(view(j, press(j, start(j.prototype), 'submit')).screen, 'two')
  })
})

describe('going back', () => {
  const j = journey({
    one: { components: [{ type: 'text-field', name: 'a' }, SUBMIT], next: [{ go: 'two' }] },
    two: { components: [{ type: 'text', text: '{{ a }}' }] },
  })

  test('returns to the screen before, with what was typed still there', () => {
    const state = back(press(j, change(start(j.prototype), 'a', 'x'), 'submit'))
    assert.equal(view(j, state).screen, 'one')
    assert.equal(shown(j, state)[0].value, 'x')
    assert.equal(view(j, state).canGoBack, false)
  })

  test('does nothing on the first screen', () => {
    const state = start(j.prototype)
    assert.deepEqual(back(state), state)
  })
})

describe('the screen itself', () => {
  test('has its attributes, filled in, for the element that draws it', () => {
    const j = journey({ one: { attributes: { background: 'modal', label: '{{ a }}' }, components: [{ type: 'text', text: 'x' }] } })
    const state = change(start(j.prototype), 'a', 'Hello')
    assert.deepEqual(view(j, state).attributes, { background: 'modal', label: 'Hello' })
  })

  test('has none to give when the prototype gives none', () => {
    const j = journey({ one: { components: [{ type: 'text', text: 'x' }] } })
    assert.equal('attributes' in view(j, start(j.prototype)), false)
  })
})

describe('sheets', () => {
  const j = journey({
    settings: { components: [{ type: 'text', text: 'Settings' }] },
    'sign-out': { attributes: { background: 'modal' }, components: [{ type: 'text', text: 'Sure?' }] },
    more: { components: [{ type: 'text', text: 'More' }] },
    'signed-out': { components: [{ type: 'text', text: 'Bye' }] },
  })
  const presented = () => press(j, start(j.prototype), { go: 'sign-out', history: 'present' })

  test('present shows a screen in a sheet, over the one it came from', () => {
    const shownNow = view(j, presented())
    assert.equal(shownNow.screen, 'sign-out')
    assert.deepEqual(shownNow.sheet, { behind: { screen: 'settings', components: [{ type: 'text', text: 'Settings' }] } })
  })

  test('a screen that isn\'t in a sheet has none', () => {
    assert.equal('sheet' in view(j, start(j.prototype)), false)
    assert.equal('sheet' in view(j, press(j, start(j.prototype), { go: 'sign-out' })), false)
  })

  test('the screens after a sheet\'s first are in it too, over the same screen', () => {
    const state = press(j, presented(), { go: 'more' })
    assert.equal(view(j, state).screen, 'more')
    assert.equal(view(j, state).sheet.behind.screen, 'settings')
  })

  test('replace in a sheet stays in it', () => {
    const state = press(j, presented(), { go: 'more', history: 'replace' })
    assert.equal(view(j, state).sheet.behind.screen, 'settings')
    assert.equal(view(j, back(state)).screen, 'settings')
  })

  test('going back from its first screen closes it', () => {
    const state = back(presented())
    assert.equal(view(j, state).screen, 'settings')
    assert.equal('sheet' in view(j, state), false)
  })

  test('the back action goes back, as the navigation bar\'s back button does', () => {
    assert.deepEqual(press(j, presented(), 'back'), back(presented()))
    assert.deepEqual(press(j, start(j.prototype), 'back'), start(j.prototype))
  })

  test('reset leaves nothing behind, and closes any sheet', () => {
    const state = press(j, presented(), { go: 'signed-out', history: 'reset' })
    assert.equal(view(j, state).screen, 'signed-out')
    assert.equal(view(j, state).canGoBack, false)
    assert.equal('sheet' in view(j, state), false)
  })
})

describe('full-screen covers', () => {
  const j = journey({
    driving: { components: [{ type: 'text', text: 'Driving' }] },
    add: { attributes: { background: 'green' }, components: [{ type: 'button', text: 'Close', action: 'dismiss' }] },
    consent: { components: [{ type: 'text', text: 'Consent' }] },
    sure: { components: [{ type: 'text', text: 'Sure?' }] },
    done: { components: [{ type: 'text', text: 'Done' }] },
  })
  const covered = () => press(j, start(j.prototype), { go: 'add', history: 'cover' })

  test('cover shows a screen covering the one it came from, which is drawn behind it, not as a sheet', () => {
    const shownNow = view(j, covered())
    assert.equal(shownNow.screen, 'add')
    assert.deepEqual(shownNow.cover, { behind: { screen: 'driving', components: [{ type: 'text', text: 'Driving' }] } })
    assert.equal('sheet' in shownNow, false)
    assert.equal(shownNow.canGoBack, true)
  })

  test('the screens after a cover\'s first are in it too, and replace stays in it', () => {
    const state = press(j, covered(), { go: 'consent' })
    assert.equal(view(j, state).cover.behind.screen, 'driving')
    const replaced = press(j, covered(), { go: 'consent', history: 'replace' })
    assert.equal(view(j, replaced).cover.behind.screen, 'driving')
    assert.equal(view(j, back(replaced)).screen, 'driving')
  })

  test('dismiss closes it, however far into it, and so does going back from its first screen', () => {
    const state = press(j, press(j, covered(), { go: 'consent' }), 'dismiss')
    assert.equal(view(j, state).screen, 'driving')
    assert.equal('cover' in view(j, state), false)
    assert.equal(view(j, back(covered())).screen, 'driving')
    assert.equal('cover' in view(j, back(covered())), false)
  })

  test('a sheet presented from inside a cover is a sheet, over the cover\'s screen', () => {
    const state = press(j, press(j, covered(), { go: 'consent' }), { go: 'sure', history: 'present' })
    assert.equal(view(j, state).sheet.behind.screen, 'consent')
    assert.equal('cover' in view(j, state), false)
    assert.equal(view(j, press(j, state, 'dismiss')).cover.behind.screen, 'driving')
  })

  test('reset closes it', () => {
    const state = press(j, covered(), { go: 'done', history: 'reset' })
    assert.equal('cover' in view(j, state), false)
    assert.equal(view(j, state).canGoBack, false)
  })
})

describe('returning to a screen', () => {
  const j = journey(Object.fromEntries(['home', 'vehicle', 'edit', 'sure', 'other'].map(name => [name, { components: [{ type: 'text', text: name }] }])))
  /** The state after going to each screen in turn, with `history` if it's given: `['edit', 'present']`. */
  const been = (...steps) => steps.reduce((state, [go, history]) => press(j, state, { go, ...(history && { history }) }), start(j.prototype))
  const returned = (state, go) => press(j, state, { go, history: 'return' })
  /** The screen on show, then each one that going back shows, to the first. */
  const goingBack = state => {
    const screens = [showing(state)]
    while (view(j, state).canGoBack) screens.push(showing(state = back(state)))
    return screens
  }

  test('goes back to it where it is, and leaves nothing after it to go back to', () => {
    const state = returned(been(['vehicle'], ['edit'], ['sure']), 'vehicle')
    assert.deepEqual(goingBack(state), ['vehicle', 'home'])
    assert.deepEqual(state, been(['vehicle']), 'as if it had never been left')
  })

  test('push and replace each leave a second one, as they always have', () => {
    assert.deepEqual(goingBack(been(['vehicle'], ['edit'], ['vehicle'])), ['vehicle', 'edit', 'vehicle', 'home'])
    assert.deepEqual(goingBack(been(['vehicle'], ['edit'], ['vehicle', 'replace'])), ['vehicle', 'vehicle', 'home'])
  })

  test('to the last one, if it\'s there more than once, as pressing back would come to it first', () => {
    assert.deepEqual(goingBack(returned(been(['vehicle'], ['other'], ['vehicle'], ['edit']), 'vehicle')), ['vehicle', 'other', 'vehicle', 'home'])
  })

  test('to the screen on show, stays on it', () => {
    const state = been(['vehicle'], ['other'], ['vehicle'])
    assert.deepEqual(returned(state, 'vehicle'), state)
    assert.deepEqual(returned(start(j.prototype), 'home'), start(j.prototype))
  })

  test('to one that isn\'t there, takes the place of the screen on show, as replace does', () => {
    const state = returned(been(['edit']), 'vehicle')
    assert.deepEqual(goingBack(state), ['vehicle', 'home'])
    assert.deepEqual(state, been(['edit'], ['vehicle', 'replace']))
  })

  test('to one that isn\'t there, from a tab\'s first screen, keeps that to go back to', () => {
    // Such as a prototype opened on its form, with ?screen=. In its place,
    // there'd be nothing to go back to, and the tab would have lost its start.
    assert.deepEqual(goingBack(returned(start(j.prototype, 'edit'), 'vehicle')), ['vehicle', 'edit'])
  })

  test('closes a sheet or a cover it\'s below, and any inside it', () => {
    for (const how of ['present', 'cover']) {
      const state = returned(been(['vehicle'], ['edit', how], ['sure'], ['other', 'present']), 'vehicle')
      assert.deepEqual(state, been(['vehicle']))
      assert.equal('sheet' in view(j, state) || 'cover' in view(j, state), false)
    }
  })

  test('stays in the sheet or cover it\'s in', () => {
    for (const [how, drawn] of [['present', 'sheet'], ['cover', 'cover']]) {
      const state = returned(been(['vehicle'], ['edit', how], ['sure']), 'edit')
      assert.equal(view(j, state)[drawn].behind.screen, 'vehicle')
      assert.deepEqual(goingBack(state), ['edit', 'vehicle', 'home'])
    }
  })

  test('to one that isn\'t there, from a sheet\'s first screen, is still in the sheet', () => {
    const state = returned(been(['edit', 'present']), 'vehicle')
    assert.equal(view(j, state).sheet.behind.screen, 'home')
    assert.deepEqual(goingBack(state), ['vehicle', 'home'])
  })

  test('looks only in the tab on show', () => {
    let state = press(j, been(['vehicle']), { tab: 'other' })
    state = returned(press(j, state, { go: 'edit' }), 'vehicle')
    assert.deepEqual(goingBack(state), ['vehicle', 'other'])
    assert.deepEqual(goingBack(press(j, state, { tab: 'home' })), ['vehicle', 'home'])
  })

  test('a screen that does not exist is a broken prototype', () => {
    assert.throws(() => returned(been(['edit']), 'nowhere'), { message: 'no screen called "nowhere"' })
  })

  test('submitting can, keeping what was typed and set, with no error left', () => {
    const form = journey({
      vehicle: { components: [{ type: 'text', text: '{{ colour }}, was {{ before }}' }] },
      edit: {
        components: [{ type: 'text-field', name: 'colour', validation: [{ rule: 'required', message: 'Enter a colour' }] }, SUBMIT],
        next: [{ set: { before: 'colour' }, go: 'vehicle', history: 'return' }],
      },
    })
    let state = press(form, press(form, start(form.prototype), { go: 'edit' }), 'submit')
    assert.equal(shown(form, state)[0].error, 'Enter a colour')
    state = press(form, change(state, 'colour', 'Blue'), 'submit')
    assert.equal(shown(form, state)[0].text, 'Blue, was Blue')
    assert.equal(view(form, state).canGoBack, false)
  })
})

describe('changing an answer, as the guide does', () => {
  const question = (name, ...next) => ({ components: [{ type: 'text-field', name }, SUBMIT], next })
  const changing = { is: { changing: 'yes' } }
  const j = journey({
    start: { components: [{ type: 'text', text: 'Start' }] },
    kind: question('kind',
      { when: { all: [changing, { is: { kind: 'Hedge' } }, { missing: 'length' }] }, go: 'length' },
      { when: changing, go: 'check', history: 'return' },
      { when: { is: { kind: 'Hedge' } }, go: 'length' },
      { go: 'height' }),
    length: question('length', { when: changing, go: 'check', history: 'return' }, { go: 'height' }),
    height: question('height', { when: changing, go: 'check', history: 'return' }, { go: 'check' }),
    check: { components: [{ type: 'text', text: 'Check your answers' }] },
  })
  const answer = (state, name, value) => press(j, change(state, name, value), 'submit')
  /** At "Check your answers", having answered every question. */
  const checking = () => {
    let state = press(j, change(start(j.prototype), 'changing', 'no'), { go: 'kind' })
    return answer(answer(state, 'kind', 'Topiary'), 'height', '2')
  }
  const changed = (state, question) => press(j, change(state, 'changing', 'yes'), { go: question })
  const stack = state => state.tabs.start.map(entry => entry.screen)

  test('comes back to the answers, with the questions behind them as they were', () => {
    const before = checking()
    assert.deepEqual(stack(before), ['start', 'kind', 'height', 'check'])
    const after = answer(changed(before, 'height'), 'height', '3')
    assert.deepEqual(stack(after), stack(before))
    assert.equal(after.inputs.height, '3')
    assert.deepEqual(stack(answer(changed(after, 'kind'), 'kind', 'Bush')), stack(before), 'however many are changed')
  })

  test('so does one that asks for another answer first', () => {
    const asked = answer(changed(checking(), 'kind'), 'kind', 'Hedge')
    assert.equal(showing(asked), 'length')
    assert.deepEqual(stack(answer(asked, 'length', '12')), stack(checking()))
  })

  test('going back from the answers to a question, and submitting it, has the answers in its place', () => {
    const after = answer(changed(checking(), 'kind'), 'kind', 'Bush')
    assert.equal(showing(back(after)), 'height')
    assert.deepEqual(stack(press(j, back(after), 'submit')), ['start', 'kind', 'check'])
  })
})

describe('tabs', () => {
  const j = journey({
    home: { components: [{ type: 'text', text: 'Home' }] },
    topic: { components: [{ type: 'text', text: 'Topic' }] },
    settings: { components: [{ type: 'text', text: 'Settings' }] },
    'face-id': { components: [{ type: 'text', text: 'Face ID' }] },
    'sign-out': { components: [{ type: 'text', text: 'Sure?' }] },
    'signed-out': { components: [{ type: 'text', text: 'Bye' }] },
  })
  const on = state => view(j, state).screen

  test('a tab starts on the screen it names', () => {
    const state = press(j, start(j.prototype), { tab: 'settings' })
    assert.equal(on(state), 'settings')
    assert.equal(view(j, state).canGoBack, false)
  })

  test('each tab keeps its place', () => {
    let state = press(j, start(j.prototype), { go: 'topic' })
    state = press(j, state, { tab: 'settings' })
    state = press(j, state, { go: 'face-id' })
    state = press(j, state, { tab: 'home' })
    assert.equal(on(state), 'topic')
    state = press(j, state, { tab: 'settings' })
    assert.equal(on(state), 'face-id')
    assert.equal(on(back(state)), 'settings')
  })

  test('going back stays in the tab', () => {
    const state = press(j, start(j.prototype), { tab: 'settings' })
    assert.deepEqual(back(state), state)
  })

  test('choosing the tab on show goes back to its first screen', () => {
    let state = press(j, start(j.prototype), { tab: 'settings' })
    state = press(j, press(j, state, { go: 'face-id' }), { tab: 'settings' })
    assert.equal(on(state), 'settings')
    assert.equal(view(j, state).canGoBack, false)
  })

  test('a sheet is in the tab it was presented in', () => {
    let state = press(j, start(j.prototype), { tab: 'settings' })
    state = press(j, state, { go: 'sign-out', history: 'present' })
    state = press(j, press(j, state, { tab: 'home' }), { tab: 'settings' })
    assert.equal(on(state), 'sign-out')
    assert.equal(view(j, state).sheet.behind.screen, 'settings')
  })

  test('reset forgets every tab', () => {
    let state = press(j, start(j.prototype), { go: 'topic' })
    state = press(j, state, { tab: 'settings' })
    state = press(j, state, { go: 'signed-out', history: 'reset' })
    state = press(j, state, { go: 'settings', history: 'reset' })
    assert.equal(on(press(j, state, { tab: 'home' })), 'home')
  })

  test('a tab that does not exist is a broken prototype', () => {
    assert.throws(() => press(j, start(j.prototype), { tab: 'nowhere' }), { message: 'no screen called "nowhere"' })
  })
})

describe('the status bar', () => {
  test('is as the screen asks', () => {
    const j = journey({
      home: { 'status-bar': 'light', components: [{ type: 'text', text: 'Home' }] },
      settings: { components: [{ type: 'text', text: 'Settings' }] },
    })
    assert.equal(view(j, start(j.prototype)).statusBar, 'light')
    assert.equal('statusBar' in view(j, press(j, start(j.prototype), { tab: 'settings' })), false)
  })
})

describe('choices', () => {
  const segment = (value, extra = {}) => ({ type: 'segmented-control-item', name: 'topics', attributes: { value, ...extra }, chosen: { selected: true }, text: value })
  const selected = items => items.map(item => item.attributes.selected === true)
  const j = journey({
    home: { components: [
      { type: 'segmented-control', children: [segment('yours', { selected: true }), segment('all')] },
      { type: 'text', text: 'Yours', when: { is: { topics: 'yours' } } },
      { type: 'text', text: 'All', when: { is: { topics: 'all' } } },
    ] },
  })
  const segments = state => shown(j, state)[0].children

  test('start as the one written as it is when chosen', () => {
    const state = start(j.prototype)
    assert.deepEqual(selected(segments(state)), [true, false])
    assert.deepEqual(shown(j, state).slice(1).map(text => text.text), ['Yours'])
  })

  test('keep their own value, and have their chosen attributes only when they are the one chosen', () => {
    const state = change(start(j.prototype), 'topics', 'all')
    assert.deepEqual(segments(state)[1], { type: 'segmented-control-item', name: 'topics', attributes: { value: 'all', selected: true }, text: 'all' })
    assert.deepEqual(segments(state)[0].attributes, { value: 'yours' })
  })

  test('show what goes with the one chosen', () => {
    assert.deepEqual(shown(j, change(start(j.prototype), 'topics', 'all')).slice(1).map(text => text.text), ['All'])
  })

  test('start with nothing chosen if none is written as it is when chosen', () => {
    const none = journey({ home: { components: [{ type: 'segmented-control', children: [segment('yours'), segment('all')] }] } })
    assert.deepEqual(selected(shown(none, start(none.prototype))[0].children), [false, false])
  })
})

describe('starting on a screen', () => {
  const j = journey({ one: { components: [{ type: 'text', text: '1' }] }, two: { components: [{ type: 'text', text: '2' }] } })

  test('starts there, with nowhere to go back to', () => {
    assert.equal(view(j, start(j.prototype, 'two')).screen, 'two')
    assert.equal(view(j, start(j.prototype, 'two')).canGoBack, false)
  })

  test('a screen that does not exist is a mistake', () => {
    assert.throws(() => start(j.prototype, 'nowhere'), { message: 'no screen called "nowhere"' })
  })
})

describe('text with elements in it', () => {
  test('has its text filled in, and each element described', () => {
    const j = journey({ one: { components: [
      { type: 'text', text: [{ type: 'strong', text: '{{ a }}' }, ' remaining', { type: 'strong', text: 'hidden', when: { present: 'b' } }] },
    ] } })
    assert.deepEqual(shown(j, change(start(j.prototype), 'a', '1 year'))[0].text, [{ type: 'strong', text: '1 year' }, ' remaining'])
  })
})

describe('lists from data', () => {
  const j = journey({
    choose: { components: [
      { type: 'group', each: 'councils', children: [
        { type: 'grouped-list-row', name: 'chosen', attributes: { type: 'selectable', value: '{{ index }}' }, chosen: { icon: 'check' }, text: '{{ item.name }}' },
      ] },
    ] },
  }, { derived: { council: { pick: { from: 'councils', at: 'chosen' } } } })
  const withCouncils = () => ({ ...start(j.prototype), kept: { councils: [{ name: 'Westfield' }, { name: 'Eastvale' }] } })

  test('a group with each has its children once for each item', () => {
    const [group] = shown(j, withCouncils())
    assert.deepEqual(group.children.map(row => [row.text, row.attributes.value]), [['Westfield', '0'], ['Eastvale', '1']])
  })

  test('nothing, without a list', () => {
    assert.deepEqual(shown(j, start(j.prototype))[0].children, [])
  })

  test('choosing one gives it its chosen attributes, and picks its item', () => {
    const state = change(withCouncils(), 'chosen', '1')
    assert.deepEqual(shown(j, state)[0].children.map(row => row.attributes.icon), [undefined, 'check'])
    const confirm = journey({ ...j.prototype.screens, done: { components: [{ type: 'text', text: '{{ council.name }}' }] } }, { derived: j.prototype.derived })
    assert.equal(shown(confirm, { ...state, tabs: { choose: [{ screen: 'done', presented: false }] } })[0].text, 'Eastvale')
  })
})

describe('notes', () => {
  const j = journey({ one: {
    note: 'About the screen, for {{ name }}',
    components: [
      { type: 'text', text: 'Shown', note: 'Typed: {{ name }}' },
      { type: 'text', text: 'Hidden', note: 'Never seen', when: { present: 'nothing' } },
      { type: 'group', each: 'names', note: 'One for each', children: [{ type: 'text', text: '{{ item }}' }] },
    ],
  } })
  const state = () => ({ ...change(start(j.prototype), 'name', 'Ayo'), kept: { names: ['a'] } })

  test('a component has its note, with its values filled in', () => {
    assert.equal(shown(j, state())[0].note, 'Typed: Ayo')
  })

  test('a hidden component has no note to show', () => {
    assert.deepEqual(shown(j, state()).map(component => component.note), ['Typed: Ayo', 'One for each'])
  })

  test('a screen has its own note', () => {
    assert.equal(view(j, state()).note, 'About the screen, for Ayo')
  })

  test('a screen without one has none', () => {
    const plain = journey({ one: { components: [{ type: 'text', text: 'x' }] } })
    assert.equal('note' in view(plain, start(plain.prototype)), false)
  })
})

describe('whether a prototype has notes', () => {
  test('on a screen, or a component however deep, but not an attribute called note', () => {
    const plain = { type: 'chat-answer', attributes: { note: 'Messages will be saved for 90 days.' }, children: [{ type: 'text', text: 'x' }] }
    assert.equal(hasNotes(journey({ one: { components: [plain] } }).prototype), false)
    assert.equal(hasNotes(journey({ one: { note: 'About it', components: [plain] } }).prototype), true)
    assert.equal(hasNotes(journey({ one: { components: [{ ...plain, children: [{ type: 'group', children: [{ type: 'text', text: 'x', note: 'Deep' }] }] }] } }).prototype), true)
  })
})

describe('dismiss', () => {
  const j = journey({
    home: { components: [{ type: 'text', text: 'Home' }] },
    explainer: { components: [{ type: 'text', text: 'Explainer' }] },
    postcode: { components: [{ type: 'text', text: 'Postcode' }] },
  })

  test('closes the sheet, however far into it', () => {
    let state = press(j, start(j.prototype), { go: 'explainer', history: 'present' })
    state = press(j, state, { go: 'postcode' })
    state = press(j, state, 'dismiss')
    assert.equal(view(j, state).screen, 'home')
    assert.equal('sheet' in view(j, state), false)
  })

  test('does nothing outside a sheet', () => {
    const state = press(j, start(j.prototype), { go: 'postcode' })
    assert.deepEqual(press(j, state, 'dismiss'), state)
  })
})

describe('conditions', () => {
  const j = journey({ one: { components: [
    { type: 'text', text: 'all', when: { all: [{ is: { a: true } }, { present: 'b' }] } },
    { type: 'text', text: 'any', when: { any: [{ is: { a: true } }, { present: 'b' }] } },
  ] } })
  const texts = state => shown(j, state).map(text => text.text)

  test('all holds when every one does, any when one does', () => {
    assert.deepEqual(texts(start(j.prototype)), [])
    assert.deepEqual(texts(change(start(j.prototype), 'b', 'x')), ['any'])
    assert.deepEqual(texts(change(change(start(j.prototype), 'b', 'x'), 'a', true)), ['all', 'any'])
    assert.deepEqual(texts(change(start(j.prototype), 'a', false)), [])
  })

  test('one holds when exactly one does, not when its condition does not', () => {
    const j = journey({ one: { components: [
      { type: 'text', text: 'one', when: { one: [{ present: 'a' }, { present: 'b' }] } },
      { type: 'text', text: 'not', when: { not: { present: 'a' } } },
    ] } })
    const texts = state => shown(j, state).map(text => text.text)
    assert.deepEqual(texts(start(j.prototype)), ['not'])
    assert.deepEqual(texts(change(start(j.prototype), 'a', 'x')), ['one'])
    assert.deepEqual(texts(change(change(start(j.prototype), 'a', 'x'), 'b', 'y')), [])
  })
})

describe('contains', () => {
  const j = journey({ one: { components: [
    { type: 'text', text: 'yes', when: { contains: { text: 'asked', words: ['passport', 'council tax'] } } },
  ] } })
  const found = asked => shown(j, change(start(j.prototype), 'asked', asked)).length === 1

  test('holds when any of the words is in the text', () => {
    assert.equal(found('How do I renew my passport?'), true)
    assert.equal(found('When is my council tax due?'), true)
    assert.equal(found('What is the weather like?'), false)
    assert.equal(shown(j, start(j.prototype)).length, 0)
  })

  test('whatever its case, and the punctuation around it', () => {
    assert.equal(found('PASSPORTS!'), true)
    assert.equal(found('council\ntax, please'), true)
  })

  test('only at the start of a word', () => {
    assert.equal(found('Is a nonpassport thing'), false)
  })

  test('several words only as those words in that order', () => {
    assert.equal(found('Tax on the council'), false)
  })

  test('takes its words from a path: a list, or one', () => {
    const j = journey({ one: { components: [
      { type: 'text', text: 'yes', when: { contains: { text: 'asked', words: 'words' } } },
    ] } })
    const found = (asked, words) => shown(j, change(change(start(j.prototype), 'asked', asked), 'words', words)).length === 1
    assert.equal(found('renew a passport', ['visa', 'passport']), true)
    assert.equal(found('renew a passport', 'passport'), true)
    assert.equal(found('renew a passport', ['visa']), false)
  })
})

describe('derived conditions and lists', () => {
  const pages = [{ title: 'Renew a passport', keywords: ['passport'] }, { title: 'Pay council tax', keywords: ['council tax'] }]

  test('holds is whether a condition holds, true or false', () => {
    const j = journey({ one: { components: [
      { type: 'text', text: 'about it', when: { is: { 'about-passport': true } } },
      { type: 'text', text: 'not about it', when: { is: { 'about-passport': false } } },
    ] } }, { derived: { 'about-passport': { condition: { contains: { text: 'asked', words: ['passport'] } } } } })
    assert.deepEqual(shown(j, change(start(j.prototype), 'asked', 'my passport')).map(text => text.text), ['about it'])
    assert.deepEqual(shown(j, start(j.prototype)).map(text => text.text), ['not about it'])
  })

  test('filter is the items a condition holds for, with item and index', () => {
    const j = journey({ one: { components: [
      { type: 'group', each: 'results', children: [{ type: 'text', text: '{{ item.title }}' }] },
      { type: 'text', text: 'No results', when: { missing: 'results' } },
    ] } }, { derived: {
      results: { filter: { from: 'pages', where: { contains: { text: 'query', words: 'item.keywords' } } } },
      second: { filter: { from: 'pages', where: { is: { index: '1' } } } },
    } })
    const state = query => ({ ...change(start(j.prototype), 'query', query), kept: { pages } })
    assert.deepEqual(shown(j, state('renew my passport'))[0].children.map(text => text.text), ['Renew a passport'])
    assert.deepEqual(shown(j, state('passport or council tax'))[0].children.map(text => text.text), ['Renew a passport', 'Pay council tax'])
    assert.deepEqual(shown(j, state('fishing licence')).map(text => text.text), [undefined, 'No results'])
    const second = journey({ one: { components: [{ type: 'group', each: 'second', children: [{ type: 'text', text: '{{ item.title }}' }] }] } }, { derived: j.prototype.derived })
    assert.deepEqual(shown(second, state(''))[0].children.map(text => text.text), ['Pay council tax'])
  })

  test('a derived value is the same inside a group with each', () => {
    const j = journey({ one: { components: [
      { type: 'group', each: 'pages', children: [{ type: 'text', text: '{{ item.title }}', when: { is: { first: true } } }] },
    ] } }, { derived: { first: { condition: { is: { 'item.title': 'Renew a passport' } } } } })
    // Without each's item, it never holds, for any item.
    assert.deepEqual(shown(j, { ...start(j.prototype), kept: { pages } })[0].children, [])
  })

  test('one that refers to itself is missing, not endless', () => {
    const j = journey({ one: { components: [{ type: 'text', text: 'loop', when: { is: { loop: true } } }] } },
      { derived: { loop: { condition: { is: { loop: true } } } } })
    assert.deepEqual(shown(j, start(j.prototype)), [])
  })
})

describe('checkboxes', () => {
  test('are drawn as they were left, not as they were written', () => {
    const j = journey({ one: { components: [{ type: 'grouped-list', children: [
      { type: 'grouped-list-row', name: 'statistics', attributes: { type: 'toggle', checked: true }, text: 'Share' },
    ] }] } })
    assert.equal(shown(j, start(j.prototype))[0].children[0].attributes.checked, true)
    assert.equal(shown(j, change(start(j.prototype), 'statistics', false))[0].children[0].attributes.checked, false)
  })
})

describe('set', () => {
  test('keeps its values and stays on the screen', () => {
    const j = journey({ one: { components: [{ type: 'text', text: 'Gone', when: { is: { removed: true } } }] } })
    const state = press(j, start(j.prototype), { set: { removed: true } })
    assert.equal(view(j, state).screen, 'one')
    assert.deepEqual(shown(j, state).map(text => text.text), ['Gone'])
  })
})

describe('state', () => {
  test('is never changed in place, so any earlier state can be shown again', () => {
    const j = journey({
      one: { components: [{ type: 'text-field', name: 'a' }, SUBMIT], next: [{ set: { k: 'a' }, go: 'two' }] },
      two: { components: [{ type: 'text', text: 'two' }] },
    })
    const first = start(j.prototype)
    const snapshot = structuredClone(first)
    const typed = change(first, 'a', 'x')
    press(j, typed, 'submit')
    back(press(j, typed, 'submit'))
    assert.deepEqual(first, snapshot)
    assert.equal(shown(j, typed)[0].value, 'x')
  })
})

describe('changing an answer from a check your answers screen', () => {
  // Nothing of the engine's own: a row that gives a value when it's pressed,
  // and a `next` that tests it, as the guide's Moving between screens says.
  const changing = { is: { changing: 'yes' } }
  const question = (name, next) => ({ next, components: [{ type: 'text-field', name }, SUBMIT] })
  const answer = name => ({ type: 'grouped-list-row', name: 'changing', attributes: { type: 'detail', value: 'yes', detail: `{{ ${name} }}` }, text: name, action: { go: name } })
  const j = journey({
    begin: { components: [{ type: 'button', name: 'changing', attributes: { value: 'no' }, text: 'Start', action: { go: 'kind' } }] },
    kind: question('kind', [
      { when: { all: [changing, { is: { kind: 'Hedge' } }, { missing: 'length' }] }, go: 'length' },
      { when: changing, go: 'check' },
      { go: 'height' },
    ]),
    height: question('height', [{ when: changing, go: 'check' }, { when: { is: { kind: 'Hedge' } }, go: 'length' }, { go: 'check' }]),
    length: question('length', [{ go: 'check' }]),
    check: { components: [{ type: 'grouped-list', children: [answer('kind'), answer('height')] }] },
  })
  const at = state => view(j, state).screen
  /** Presses a button on the screen, which gives its own value first, as the display does. */
  const pressed = (state, { name, attributes, action }) => press(j, change(state, name, attributes.value), action)
  const answered = (state, name, value) => press(j, change(state, name, value), 'submit')
  const row = (state, index) => shown(j, state)[0].children[index]

  const started = pressed(start(j.prototype), shown(j, start(j.prototype))[0])
  const checking = answered(answered(started, 'kind', 'Topiary'), 'height', '2')

  test('the questions are asked in turn the first time', () => {
    assert.equal(at(answered(started, 'kind', 'Topiary')), 'height')
    assert.equal(at(checking), 'check')
  })

  test('a question reached from its answer comes back when it is submitted', () => {
    const question = pressed(checking, row(checking, 1))
    assert.equal(at(question), 'height')
    const changed = answered(question, 'height', '3')
    assert.equal(at(changed), 'check')
    assert.equal(row(changed, 1).attributes.detail, '3')
  })

  test('an answer others depend on asks what is now missing before it comes back', () => {
    const hedge = answered(pressed(checking, row(checking, 0)), 'kind', 'Hedge')
    assert.equal(at(hedge), 'length')
    assert.equal(at(answered(hedge, 'length', '12')), 'check')
  })

  test('going back after a change goes to the question changed', () => {
    assert.equal(at(back(answered(pressed(checking, row(checking, 1)), 'height', '3'))), 'height')
  })

  test('starting again asks every question in turn', () => {
    const changed = answered(pressed(checking, row(checking, 1)), 'height', '3')
    const again = pressed(press(j, changed, { go: 'begin', history: 'reset' }), shown(j, start(j.prototype))[0])
    assert.equal(at(answered(again, 'kind', 'Topiary')), 'height')
  })
})

describe('where each component is written', () => {
  /** Each component shown, however deep, as its type and where it's written. */
  const pointers = components => components.flatMap(component => [
    [component.type, component.at],
    ...pointers(component.children ?? []),
  ])

  test('each is named by a JSON pointer into the prototype, as the checks name it', () => {
    const j = journey({
      home: { components: [
        { type: 'heading', text: 'Home' },
        { type: 'stack', children: [{ type: 'text', text: 'a' }, { type: 'link-card', text: 'b' }] },
      ] },
    })
    assert.deepEqual(pointers(shown(j, start(j.prototype))), [
      ['heading', '/screens/home/components/0'],
      ['stack', '/screens/home/components/1'],
      ['text', '/screens/home/components/1/children/0'],
      ['link-card', '/screens/home/components/1/children/1'],
    ])
  })

  test('one hidden by its `when` keeps the others where they\'re written', () => {
    const j = journey({
      home: { components: [
        { type: 'text', text: 'hidden', when: { is: { shown: 'yes' } } },
        { type: 'text', text: 'shown' },
      ] },
    })
    assert.deepEqual(pointers(shown(j, start(j.prototype))), [['text', '/screens/home/components/1']])
  })

  test('a group with `each` draws its children, each time, as written once', () => {
    const j = journey({
      home: { components: [
        { type: 'group', each: 'items', children: [{ type: 'text', text: '{{ item }}' }] },
      ] },
    })
    const state = { ...start(j.prototype), kept: { items: ['a', 'b'] } }
    assert.deepEqual(pointers(shown(j, state)), [
      ['group', '/screens/home/components/0'],
      ['text', '/screens/home/components/0/children/0'],
      ['text', '/screens/home/components/0/children/0'],
    ])
  })

  test('the screen behind a sheet is named as its own screen', () => {
    const j = journey({
      one: { components: [{ type: 'button', text: 'Open', action: { go: 'two', history: 'present' } }] },
      two: { components: [{ type: 'text', text: 'In the sheet' }] },
    })
    const described = view(j, press(j, start(j.prototype), { go: 'two', history: 'present' }))
    assert.equal(described.components[0].at, '/screens/two/components/0')
    assert.equal(described.sheet.behind.components[0].at, '/screens/one/components/0')
  })

  test('it isn\'t part of what\'s shown, which is compared as JSON', () => {
    const j = journey({ home: { components: [{ type: 'heading', text: 'Home' }] } })
    assert.equal(JSON.stringify(shown(j, start(j.prototype))), '[{"type":"heading","text":"Home"}]')
  })
})

describe('resuming on a new version of the prototype', () => {
  const screens = {
    one: { components: [{ type: 'text-field', name: 'postcode' }, { type: 'button', text: 'Go', action: { go: 'two' } }] },
    two: { components: [{ type: 'text', text: 'Postcode: {{ postcode }}' }, { type: 'button', text: 'Go', action: { go: 'three' } }] },
    three: { components: [{ type: 'text', text: 'Three' }] },
  }

  /** A state that's typed a postcode, kept a value, and gone on two screens. */
  function onThree(j) {
    let state = change(start(j.prototype), 'postcode', 'RV1 2AB')
    state = { ...state, kept: { asked: 'yes' } }
    state = press(j, state, { go: 'two' })
    return press(j, state, { go: 'three' })
  }

  test('keeps what was typed, chosen and kept, the screen on show and those behind it', () => {
    const j = journey(screens)
    const before = onThree(j)
    const changed = journey({ ...screens, three: { components: [{ type: 'text', text: 'Three, now longer' }] } })
    const after = resume(changed.prototype, before)
    assert.equal(showing(after), 'three')
    assert.deepEqual(after.inputs, { postcode: 'RV1 2AB' })
    assert.deepEqual(after.kept, { asked: 'yes' })
    assert.equal(shown(changed, after)[0].text, 'Three, now longer')
    assert.equal(showing(back(after)), 'two')
    assert.equal(shown(changed, back(after))[0].text, 'Postcode: RV1 2AB')
  })

  test('a screen behind the one on show that\'s gone leaves it on that screen, with nothing behind it', () => {
    const j = journey(screens)
    const { two, ...rest } = screens
    const changed = journey(rest)
    const after = resume(changed.prototype, onThree(j))
    assert.equal(showing(after), 'three')
    assert.equal(view(changed, after).canGoBack, false)
    assert.deepEqual(after.inputs, { postcode: 'RV1 2AB' })
  })

  test('if the screen on show is gone, it\'s on the prototype\'s start', () => {
    const j = journey(screens)
    const { three, ...rest } = screens
    const changed = journey(rest)
    const after = resume(changed.prototype, onThree(j))
    assert.equal(showing(after), 'one')
    assert.deepEqual(after.inputs, { postcode: 'RV1 2AB' })
  })

  test('given a screen, it\'s on that one, keeping what\'s been typed', () => {
    const j = journey(screens)
    const after = resume(j.prototype, onThree(j), 'two')
    assert.equal(showing(after), 'two')
    assert.equal(view(j, after).canGoBack, false)
    assert.equal(shown(j, after)[0].text, 'Postcode: RV1 2AB')
  })

  test('a choice new to the prototype starts as it\'s written; one already made is kept', () => {
    const segment = (value, selected) => ({ type: 'segmented-control-segment', name: 'topics', attributes: { value, ...(selected && { selected: true }) }, chosen: { selected: true } })
    const j = journey({ one: { components: [segment('yours', true), segment('all')] } })
    const chosen = change(start(j.prototype), 'topics', 'all')
    const added = journey({ one: { components: [segment('yours', true), segment('all'), { ...segment('on', true), name: 'alerts' }] } })
    assert.deepEqual(resume(added.prototype, chosen).inputs, { topics: 'all', alerts: 'on' })
  })

  test('errors are cleared, and a journey that had left is back', () => {
    const j = journey(screens)
    const state = { ...onThree(j), errors: { postcode: 'Enter a postcode' }, exited: true }
    const after = resume(j.prototype, state)
    assert.deepEqual(after.errors, {})
    assert.equal(after.exited, false)
  })
})
