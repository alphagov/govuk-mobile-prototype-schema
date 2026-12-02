// The checks, as a node program that takes prototypes makes them: the
// schema's files and the bank's tables read from disk, as they are in a
// release, and nothing fetched. The server in govuk-mobile-prototype-system
// checks every prototype saved to it this way, so this is the contract it
// depends on: keep src/domain/check.js pure, and importable in node.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { SCHEMA_FILES, TABLES, checkPrototype, checkTables, createChecker } from '../src/domain/check.js'
import { openPrototype } from '../src/use-cases/open-prototype.js'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
const { validate, validateTable } = createChecker(SCHEMA_FILES.map(name => read(`schema/0/${name}.schema.json`)))
const bank = Object.fromEntries(TABLES.map(name => [name, read(`bank/${name}.json`)]))

/** Every check, as a node caller makes them. */
function check(prototype) {
  const errors = checkPrototype(prototype, validate)
  return errors.length > 0 ? errors : checkTables(prototype, bank, validateTable)
}

test('it names every schema file and table there is', () => {
  assert.deepEqual([...SCHEMA_FILES].sort(), readdirSync('schema/0').map(name => name.replace('.schema.json', '')).sort())
  assert.deepEqual([...TABLES].sort(), readdirSync('bank').filter(name => name.endsWith('.json')).map(name => name.replace('.json', '')).sort())
})

test('every prototype in prototypes/ passes', () => {
  for (const file of readdirSync('prototypes')) assert.deepEqual(check(read(`prototypes/${file}`)), [], file)
})

const app = read('prototypes/app.json')
const arcade = read('prototypes/arcade.json')
const custom = Object.keys(arcade['custom-components'])[0]

const broken = {
  'against the schema': { ...app, start: 7 },
  'not an object': [],
  'a start that\'s no screen': { ...app, start: 'nowhere' },
  'a custom component it hasn\'t got': { ...arcade, 'custom-components': {} },
  'an image that isn\'t what its name says': {
    ...arcade,
    'custom-components': { [custom]: { ...arcade['custom-components'][custom], images: { 'bird.png': 'data:image/svg+xml;base64,PHN2Zy8+' } } },
  },
  'a table the bank hasn\'t got': { ...app, uses: { ...app.uses, weather: '0' } },
  'a table at another version': { ...app, uses: { ...app.uses, councils: '9' } },
}

test('finds what\'s wrong, in the same words the viewer shows', async () => {
  for (const [what, prototype] of Object.entries(broken)) {
    const errors = check(prototype)
    assert.ok(errors.length > 0, what)
    assert.ok(errors.every(error => typeof error === 'string'), what)

    // As the viewer opens it, with its loaders given the same files.
    const opened = await openPrototype('broken', {
      load: async () => prototype,
      validate,
      loadTable: async name => {
        if (!Object.hasOwn(bank, name)) throw new Error(`There's no table called "${name}" in the bank`)
        return bank[name]
      },
      validateTable,
    })
    assert.deepEqual(opened.errors, errors, what)
  }
})

test('says where each thing is wrong', () => {
  assert.match(check(broken['against the schema'])[0], /^\/start: /)
  assert.match(check(broken['a table at another version'])[0], /^bank\/councils\.json: the prototype uses version 9, but the bank has version /)
  assert.deepEqual(check(broken['a table the bank hasn\'t got']), ['There\'s no table called "weather" in the bank'])
})

/** A prototype of two screens, `one` and `two`, with `one` changed. */
const small = one => ({
  version: '0', id: 'small', title: 'Small', start: 'one',
  screens: { one: { components: [{ type: 'text', text: 'One' }], ...one }, two: { components: [{ type: 'text', text: 'Two' }] } },
})
const button = action => ({ type: 'button', text: 'Go', action })

test('every screen a prototype names must be one it has, wherever it names it', () => {
  const none = 'the prototype has no screen called "nowhere"'
  const named = {
    '/start': { ...small({}), start: 'nowhere' },
    '/screens/one/components/0/action/go': small({ components: [button({ go: 'nowhere' })] }),
    '/screens/one/components/0/action/tab': small({ components: [button({ tab: 'nowhere' })] }),
    '/screens/one/components/0/children/1/action/go': small({ components: [{ type: 'group', children: [button({ go: 'two' }), button({ go: 'nowhere', history: 'present' })] }] }),
    '/screens/one/components/0/children/0/children/0/action/tab': small({ components: [{ type: 'tab-bar', children: [{ type: 'group', each: 'tabs', children: [{ type: 'tab-bar-item', attributes: { icon: 'home' }, text: 'Home', action: { tab: 'nowhere' } }] }] }] }),
    '/screens/one/components/0/text/1/action/go': small({ components: [{ type: 'text', text: ['See ', { type: 'link', attributes: { href: '#' }, text: 'more', action: { go: 'nowhere' } }] }] }),
    '/screens/one/next/1/go': small({ next: [{ when: { present: 'a' }, go: 'two' }, { go: 'nowhere' }] }),
    '/screens/one/after/go': small({ after: { seconds: 1, go: 'nowhere' } }),
  }
  for (const [at, prototype] of Object.entries(named)) assert.deepEqual(check(prototype), [`${at}: ${none}`], at)
})

test('names every screen that\'s missing, not only the first', () => {
  const prototype = { ...small({ components: [button({ go: 'there' })] }), start: 'here' }
  assert.deepEqual(check(prototype), [
    '/start: the prototype has no screen called "here"',
    '/screens/one/components/0/action/go: the prototype has no screen called "there"',
  ])
})

test('a screen named for something else is no screen to find', () => {
  // An attribute called action is the library's, and an error's field is a field.
  assert.deepEqual(check(small({
    components: [
      { type: 'section-heading', attributes: { action: 'Edit' }, text: 'Services', action: { go: 'two' } },
      { type: 'text-field', attributes: { label: 'A' }, name: 'a' },
      button({ set: { go: 'nowhere' } }),
      button('submit'),
    ],
    next: [{ when: { missing: 'a' }, error: { field: 'a', message: 'Enter it' } }, { go: 'one', history: 'replace' }],
  })), [])
})
