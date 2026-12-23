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
  'more wrong than is listed': { ...app, screens: { ...app.screens, [app.start]: { components: Array(3000).fill(7) } } },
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

test('a component that isn\'t an object is told so once', () => {
  // Not once for each kind of component there is.
  assert.deepEqual(check(small({ components: [7, { type: 'text', text: 'One' }, 'text'] })), [
    '/screens/one/components/0: expected object, got number',
    '/screens/one/components/2: expected object, got string',
  ])
  assert.deepEqual(check(small({ components: [{ type: 'text', text: ['One ', 7] }] })).length, 1)
})

test('lists the first hundred things wrong, and says there are more', () => {
  const errors = check(small({ components: Array(3000).fill(7) }))
  assert.equal(errors.length, 101)
  assert.equal(errors[0], '/screens/one/components/0: expected object, got number')
  assert.equal(errors[99], '/screens/one/components/99: expected object, got number')
  assert.equal(errors[100], '/: has more than 100 errors: these are the first 100')
})

test('5MB of anything is checked, never thrown at, and answered in a few lines', () => {
  // The most the server in govuk-mobile-prototype-system takes. Each of
  // these is small to write and was a great deal of work, or a crash, to
  // check. That each is quick is held by what's counted in
  // tests/validate.test.js, not by a clock here.
  const size = 5 * 1024 * 1024
  const fill = item => Array(Math.floor(size / (JSON.stringify(item).length + 1))).fill(item)
  const deep = () => JSON.parse('['.repeat(size / 2) + ']'.repeat(size / 2))
  const many = (key, value) => Object.fromEntries(Array.from({ length: 300_000 }, (_, index) => [key(index), value]))
  const hostile = {
    'numbers for components': small({ components: fill(7) }),
    'components with no type': small({ components: fill({}) }),
    'components of no known type': small({ components: fill({ type: 'x' }) }),
    'text that isn\'t': small({ components: fill({ type: 'text', text: [7] }) }),
    'keys nothing reads': { ...small({}), ...many(index => `k${index}`, 7) },
    'screens that aren\'t': { ...small({}), screens: many(index => `K${index}`, 7) },
    'a list of anything': fill(7),
    'a list of lists': fill([]),
    'nothing but depth': deep(),
    'depth where a title goes': { ...small({}), title: deep() },
    'a very long title': { ...small({}), title: 'a'.repeat(size) },
    'a very long name': { ...small({}), id: 'a'.repeat(size) },
    'a very long path': small({ components: [{ type: 'text', text: 'One', when: { present: `${'a.'.repeat(size / 2)}a` } }] }),
    'actions with a history there isn\'t': small({ components: fill(button({ go: 'one', history: 'returned' })) }),
    'returns to a screen it hasn\'t got': small({ components: fill(button({ go: 'nowhere', history: 'return' })) }),
    'lookups that aren\'t': { ...small({}), derived: many(index => `d${index}`, { lookup: { table: 'dates' } }) },
    'very long text': small({ components: [{ type: 'text', text: '{{ a '.repeat(size / 5) }] }),
  }
  for (const [what, prototype] of Object.entries(hostile)) {
    const errors = check(prototype)
    assert.ok(errors.length <= 101, what)
    assert.ok(errors.join('\n').length < 100_000, what)
  }
})

// The longest a name may be, in schema/0/common.schema.json and
// prototype.schema.json.
const LONGEST = 100
const text = { type: 'text', text: 'One' }
const using = extra => ({ ...small({ components: [{ type: 'custom', component: 'a', ...extra }] }), 'custom-components': { a: { html: 'x' } } })
const png = 'data:image/png;base64,AAAA'

// Every kind of name, and anything else an error repeats or says where by,
// each in a prototype with nothing else wrong.
const named = {
  'a prototype\'s id': name => ({ ...small({}), id: name }),
  'a screen': name => ({ ...small({}), start: name, screens: { [name]: { components: [text] } } }),
  'a screen gone to': name => ({ ...small({ components: [button({ go: name })] }), screens: { one: { components: [button({ go: name })] }, [name]: { components: [text] } } }),
  'a persona': name => ({ ...small({}), personas: [name] }),
  'a derived value': name => ({ ...small({}), derived: { [name]: { condition: { present: 'a' } } } }),
  'a custom component': name => ({ ...small({ components: [{ type: 'custom', component: name }] }), 'custom-components': { [name]: { html: 'x' } } }),
  'a custom component\'s attribute': name => using({ attributes: { [name]: 'x' } }),
  'a custom component\'s value\'s key': name => using({ values: { [name]: 'x' } }),
  'what a custom component\'s value is kept as': name => using({ values: { x: name } }),
  'an image\'s file': name => ({ ...small({}), 'custom-components': { a: { html: 'x', images: { [`${name.slice(4)}.png`]: png } } } }),
  'a field': name => small({ components: [{ type: 'text-field', attributes: { label: 'A' }, name }] }),
  'a slot': name => small({ components: [{ ...text, slot: name }] }),
  'a value set by an action': name => small({ components: [button({ set: { [name]: true } })] }),
  'a value set by next': name => small({ next: [{ set: { [name]: 'a' }, go: 'two' }] }),
  'the field an error is for': name => small({ next: [{ error: { field: name, message: 'x' } }] }),
  'a path': name => small({ components: [{ ...text, when: { present: name } }] }),
  'a path with a dot in it': name => small({ components: [{ type: 'group', each: `a.${name.slice(2)}`, children: [text] }] }),
  'a path that\'s a key': name => small({ components: [{ ...text, when: { is: { [name]: 'x' } } }] }),
}

/** Every check that failed: an error in one of several options, such as an action's, is among its causes. */
const reasons = errors => errors.flatMap(({ keyword, causes = [] }) => [keyword, ...reasons(causes)])

for (const [what, prototype] of Object.entries(named)) {
  test(`${what} can have 100 characters, and no more`, () => {
    assert.deepEqual(check(prototype('a'.repeat(LONGEST))), [])
    assert.ok(reasons(validate(prototype('a'.repeat(LONGEST + 1)))).includes('maxLength'), 'one more was allowed')
  })
}

test('a table\'s name, and its version, can have 100 characters, and no more', () => {
  // Against the schema only, as the bank has no table so named, or at that version.
  for (const uses of [length => ({ ['a'.repeat(length)]: '0' }), length => ({ councils: '1'.repeat(length) })]) {
    assert.deepEqual(validate({ ...small({}), uses: uses(LONGEST) }), [])
    assert.deepEqual(validate({ ...small({}), uses: uses(LONGEST + 1) }).map(error => error.keyword), ['maxLength'])
  }
})

test('a name that\'s far too long is said to be, without all of it', () => {
  const name = 'a'.repeat(1_000_000)
  const errors = check({ ...small({}), screens: { one: { components: [text] }, [name]: { components: Array(3000).fill(7) } } })
  assert.equal(errors.length, 101)
  assert.equal(errors[0], `/screens: property name "${'a'.repeat(LONGEST)}…" is longer than 100 characters`)
  assert.equal(errors[1], `/screens/${'a'.repeat(LONGEST)}…/components/0: expected object, got number`)
  assert.ok(errors.join('\n').length < 30_000)
  for (const [what, prototype] of Object.entries(named)) assert.ok(check(prototype(name)).join('\n').length < 1000, what)
})

// The checks after the schema's, each with `count` things wrong.
const image = index => [`i${index}.png`, 'data:image/gif;base64,AAAA']
const wrong = {
  'screens it hasn\'t got': {
    prototype: count => small({ components: Array(count).fill(button({ go: 'nowhere' })) }),
    error: index => `/screens/one/components/${index}/action/go: the prototype has no screen called "nowhere"`,
  },
  'custom components it hasn\'t got': {
    prototype: count => small({ components: Array(count).fill({ type: 'custom', component: 'none' }) }),
    error: index => `/screens/one/components/${index}/component: the prototype has no custom component called "none"`,
  },
  'images that aren\'t what their names say': {
    prototype: count => ({ ...small({}), 'custom-components': { a: { html: 'x', images: Object.fromEntries(Array.from({ length: count }, (_, index) => image(index))) } } }),
    error: index => `/custom-components/a/images/i${index}.png: isn't the kind of image its name says`,
  },
}

for (const [what, { prototype, error }] of Object.entries(wrong)) {
  test(`lists the first hundred ${what}, and says there are more`, () => {
    const first = Array.from({ length: 100 }, (_, index) => error(index))
    assert.deepEqual(check(prototype(100)), first)
    assert.deepEqual(check(prototype(101)), [...first, '/: has more than 100 errors: these are the first 100'])
    assert.deepEqual(check(prototype(3000)), check(prototype(101)))
  })
}

test('a table lists the first hundred things wrong too', () => {
  for (const [name, key] of Object.entries({ councils: index => `SW${index % 10}A ${index}`, dates: index => `${index + 32}` })) {
    const entries = Object.fromEntries(Array.from({ length: 3000 }, (_, index) => [key(index), 7]))
    const errors = checkTables({ uses: { [name]: '0' } }, { [name]: { version: '0', entries } }, validateTable)
    assert.equal(errors.length, 101)
    assert.equal(errors[100], `bank/${name}.json/: has more than 100 errors: these are the first 100`)
  }
})

test('each check after the schema\'s stops looking once it has more errors than it returns', () => {
  // Counted, not timed, as in tests/validate.test.js. Each component, or
  // image, says when it's asked for what's wrong with it.
  let asked = 0
  const watched = (value, key) => Object.defineProperty({ ...value }, key, { enumerable: true, get() { asked++; return value[key] } })
  const looking = prototype => {
    asked = 0
    assert.equal(checkPrototype(prototype, () => []).length, 101)
    return asked
  }
  assert.ok(looking(small({ components: Array.from({ length: 3000 }, () => watched(button({ go: 'nowhere' }), 'action')) })) <= 101)
  // Read a few times each, by this check and the one before it, which finds nothing.
  assert.ok(looking(small({ components: Array.from({ length: 3000 }, () => watched({ type: 'custom', component: 'none' }, 'component')) })) <= 202)
})

test('a long name and many components are no slower than their size', () => {
  // The limit is many times what this takes, so a slow machine passes, and a
  // small part of what it takes if the name is written out for each component.
  const name = 'a'.repeat(1_600_000)
  const prototype = { ...small({}), start: name, screens: { [name]: { components: Array(1600).fill({ type: 'button', text: 'x', action: 'back' }) } } }
  const start = performance.now()
  const errors = check(prototype)
  const took = performance.now() - start
  assert.ok(took < 3000, `took ${Math.round(took)}ms`)
  assert.equal(errors.length, 2)
})
