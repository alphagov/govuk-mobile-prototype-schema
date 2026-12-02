import { test } from 'node:test'
import assert from 'node:assert/strict'

import { openPrototype } from '../src/use-cases/open-prototype.js'

// As much of a prototype as the checks after the schema's read.
const one = { start: 'one', screens: { one: { components: [] } } }
const settings = { id: 'settings', ...one }
const load = async id => {
  if (id !== 'settings') throw new Error(`There's no prototype called "${id}"`)
  return settings
}

test('a prototype that fits the schema is opened', async () => {
  assert.deepEqual(await openPrototype('settings', { load, validate: () => [] }), { prototype: settings, tables: {} })
})

test('one that doesn\'t is not, and says where and what is wrong', async () => {
  const validate = () => [{ at: '/screens/one/components/0/type', keyword: 'enum', message: 'expected one of …' }, { at: '', keyword: 'required', message: 'missing start' }]
  assert.deepEqual(await openPrototype('settings', { load, validate }), {
    errors: ['/screens/one/components/0/type: expected one of …', '/: missing start'],
  })
})

test('one that can\'t be loaded says so', async () => {
  assert.deepEqual(await openPrototype('nothing', { load, validate: () => [] }), { errors: ['There\'s no prototype called "nothing"'] })
})

const lookup = { id: 'lookup', ...one, uses: { councils: '0' } }
const councils = { version: '0', entries: {} }
const loadLookup = async () => lookup
const loadTable = async name => {
  if (name !== 'councils') throw new Error(`There's no table called "${name}" in the bank`)
  return councils
}

test('the bank\'s tables a prototype uses are loaded with it', async () => {
  assert.deepEqual(await openPrototype('lookup', { load: loadLookup, validate: () => [], loadTable, validateTable: () => [] }),
    { prototype: lookup, tables: { councils } })
})

test('a table that doesn\'t fit its schema says where and what is wrong', async () => {
  const validateTable = () => [{ at: '/entries/X', message: 'not a postcode' }]
  assert.deepEqual(await openPrototype('lookup', { load: loadLookup, validate: () => [], loadTable, validateTable }),
    { errors: ['bank/councils.json/entries/X: not a postcode'] })
})

test('a table of another version than the prototype uses says so', async () => {
  const load = async () => ({ ...lookup, uses: { councils: '1' } })
  assert.deepEqual(await openPrototype('lookup', { load, validate: () => [], loadTable, validateTable: () => [] }),
    { errors: ['bank/councils.json: the prototype uses version 1, but the bank has version 0'] })
})

test('a table that isn\'t in the bank says so', async () => {
  const load = async () => ({ ...lookup, uses: { weather: '0' } })
  assert.deepEqual(await openPrototype('lookup', { load, validate: () => [], loadTable, validateTable: () => [] }),
    { errors: ['There\'s no table called "weather" in the bank'] })
})

test('a custom component a screen uses must be among the prototype\'s own', async () => {
  const game = {
    id: 'game',
    start: 'play',
    'custom-components': { hopper: { html: '<p>Hop</p>' } },
    screens: {
      play: { components: [
        { type: 'custom', component: 'hopper' },
        { type: 'group', children: [{ type: 'custom', component: 'missing' }] },
      ] },
    },
  }
  assert.deepEqual(await openPrototype('game', { load: async () => game, validate: () => [] }), {
    errors: ['/screens/play/components/1/children/0/component: the prototype has no custom component called "missing"'],
  })
  const fixed = { ...game, 'custom-components': { ...game['custom-components'], missing: { html: '<p>Here</p>' } } }
  assert.deepEqual(await openPrototype('game', { load: async () => fixed, validate: () => [] }), { prototype: fixed, tables: {} })
})

test('a custom component\'s image must be the kind its name says', async () => {
  const pictured = {
    id: 'pictured',
    start: 'one',
    screens: { one: { components: [{ type: 'custom', component: 'card' }] } },
    'custom-components': { card: { html: '<img src="plane.png">', images: { 'plane.png': 'data:image/svg+xml;base64,PHN2Zy8+', 'cloud.svg': 'data:image/svg+xml;base64,PHN2Zy8+' } } },
  }
  assert.deepEqual(await openPrototype('pictured', { load: async () => pictured, validate: () => [] }), {
    errors: ['/custom-components/card/images/plane.png: isn\'t the kind of image its name says'],
  })
})

test('a screen it names must be among its screens', async () => {
  const lost = {
    id: 'lost',
    start: 'one',
    screens: { one: { components: [{ type: 'button', text: 'Go', action: { go: 'nowhere' } }] } },
  }
  assert.deepEqual(await openPrototype('lost', { load: async () => lost, validate: () => [] }), {
    errors: ['/screens/one/components/0/action/go: the prototype has no screen called "nowhere"'],
  })
})
