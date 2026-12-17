import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

import { createValidator } from '../src/domain/validate.js'
import { outputs } from '../tools/build.js'

// The prototype schema, with its components made from the component library's
// own definitions, checked against real prototypes and against mistakes.

const schemas = readdirSync('schema/0').map(file => JSON.parse(readFileSync(`schema/0/${file}`, 'utf8')))
const validate = createValidator(schemas)
const PROTOTYPE = 'https://prototype-kit.invalid/schema/0/prototype.schema.json'

/** A prototype with one screen of `components`. */
const prototype = components => ({ version: '0', id: 't', title: 'T', start: 'one', screens: { one: { components } } })

/** The keywords of every error `components` has, and where. */
const errors = components => validate(PROTOTYPE, prototype(components)).map(error => `${error.at} ${error.keyword}`)

test('what\'s generated is what the library builds: run `npm run build`', () => {
  for (const [path, contents] of Object.entries(outputs())) assert.equal(readFileSync(path, 'utf8'), contents, path)
})

test('every prototype is valid', () => {
  for (const file of readdirSync('prototypes')) {
    assert.deepEqual(validate(PROTOTYPE, JSON.parse(readFileSync(`prototypes/${file}`, 'utf8'))), [], file)
  }
})

test('a component and what goes inside it, as the library defines them, are valid', () => {
  assert.deepEqual(errors([
    { type: 'nav-bar', attributes: { title: 'Settings', 'large-title': true } },
    { type: 'grouped-list', attributes: { title: 'Privacy' }, children: [
      { type: 'grouped-list-row', attributes: { type: 'link', href: 'https://www.gov.uk' }, text: 'Privacy notice' },
      { type: 'grouped-list-row', text: 'Face ID', action: { go: 'one' } },
    ] },
    { type: 'text-field', name: 'postcode', attributes: { label: 'Postcode', hint: 'For example {{ example }}' }, validation: [{ rule: 'required' }] },
    { type: 'button-stack', slot: 'footer', children: [{ type: 'button', text: 'Continue', action: 'submit' }] },
  ]), [])
})

test('only the library\'s components may be used', () => {
  assert.deepEqual(errors([{ type: 'carousel' }]), ['/screens/one/components/0/type enum'])
})

// The engine draws a screen, a sheet (history: present) and a full-screen
// cover (history: cover) itself, directly in <govuk-app>, as the library
// says, so none is a component on a screen, where it would draw nothing.
test('a screen, a sheet, a full-screen cover and a story aren\'t components', () => {
  for (const type of ['screen', 'sheet', 'full-screen-cover', 'story']) {
    assert.deepEqual(errors([{ type, children: [{ type: 'text', text: 'Inside' }] }]), ['/screens/one/components/0/type enum'], type)
  }
})

// A story is a screen with `story`, whose components are its story screens,
// which go nowhere else. The screen it comes up over is the engine's to put
// behind it, so a screen can't go in one.
const story = (components, attributes = {}) => validate(PROTOTYPE, { version: '0', id: 't', title: 'T', start: 'one', screens: { one: { story: attributes, components } } })
  .map(error => `${error.at} ${error.keyword}`)
const storyScreen = { type: 'story-screen', attributes: { background: 'green' }, children: [{ type: 'heading', attributes: { level: '1' }, text: 'Turning 16' }] }

test('a story\'s components are its story screens, and a story screen goes nowhere else', () => {
  assert.deepEqual(story([storyScreen, { type: 'group', children: [storyScreen] }], { label: 'Turning 16', autoplay: true, duration: '6' }), [])
  assert.deepEqual(story([{ type: 'text', text: 'Not a story screen' }]), ['/screens/one/components/0/type enum'])
  assert.deepEqual(story([{ type: 'screen', slot: 'behind', children: [] }]), ['/screens/one/components/0/type enum'])
  assert.deepEqual(errors([storyScreen]), ['/screens/one/components/0/type enum'])
})

test('a story takes only the attributes that aren\'t the engine\'s', () => {
  for (const attribute of ['open', 'present', 'once', 'close-href']) {
    assert.deepEqual(story([storyScreen], { [attribute]: attribute === 'close-href' ? '/' : true }), ['/screens/one/story additionalProperties'], attribute)
  }
})

test('a story card opens its story with an action', () => {
  assert.deepEqual(errors([{ type: 'story-card', attributes: { href: '#turning-16', title: 'Turning 16', dismissible: true }, name: 'turning-16', action: { go: 'one' } }]), [])
})

test('a part goes only inside the component it belongs to', () => {
  assert.deepEqual(errors([{ type: 'grouped-list-row', text: 'Loose' }]), ['/screens/one/components/0/type enum'])
  assert.deepEqual(errors([{ type: 'grouped-list', children: [{ type: 'tab-bar-item', text: 'Home' }] }]),
    ['/screens/one/components/0/children/0/type enum'])
})

test('only the attributes the library defines, with the values it allows', () => {
  assert.deepEqual(errors([{ type: 'heading', attributes: { colour: 'red' }, text: 'x' }]),
    ['/screens/one/components/0/attributes additionalProperties'])
  assert.deepEqual(errors([{ type: 'grouped-list-row', attributes: { type: 'sideways' } }].map(row => ({ type: 'grouped-list', children: [row] }))),
    ['/screens/one/components/0/children/0/attributes/type enum'])
  assert.deepEqual(errors([{ type: 'grouped-list', children: [{ type: 'grouped-list-row', attributes: { unread: 'yes' } }] }]),
    ['/screens/one/components/0/children/0/attributes/unread type'])
})

test('an attribute the library requires must be given', () => {
  assert.deepEqual(errors([{ type: 'tab-bar', children: [{ type: 'tab-bar-item', text: 'Home' }] }]),
    ['/screens/one/components/0/children/0 required'])
})

test('text only where the library takes it, and only text with values in it, never code', () => {
  assert.deepEqual(errors([{ type: 'search-field', text: 'x' }]), ['/screens/one/components/0 additionalProperties'])
  assert.deepEqual(errors([{ type: 'heading', text: '{{ 1 + 1 }}' }]), ['/screens/one/components/0/text pattern'])
})

test('nothing inside a component that takes nothing', () => {
  assert.deepEqual(errors([{ type: 'heading', children: [{ type: 'text', text: 'x' }] }]),
    ['/screens/one/components/0 additionalProperties'])
})

test('an action only on what can be pressed, and a name only on what holds a value', () => {
  assert.deepEqual(errors([{ type: 'heading', text: 'x', action: 'exit' }]), ['/screens/one/components/0 additionalProperties'])
  assert.deepEqual(errors([{ type: 'heading', text: 'x', name: 'a' }]), ['/screens/one/components/0 additionalProperties'])
})

test('a field\'s name is the engine\'s, not an attribute', () => {
  assert.deepEqual(errors([{ type: 'text-field', attributes: { label: 'Postcode', name: 'postcode' } }]),
    ['/screens/one/components/0/attributes additionalProperties'])
})

test('a screen\'s own attributes are those the library defines for its screen', () => {
  const screen = attributes => validate(PROTOTYPE, { ...prototype([{ type: 'text', text: 'x' }]), screens: { one: { attributes, components: [{ type: 'text', text: 'x' }] } } })
    .map(error => `${error.at} ${error.keyword}`)
  assert.deepEqual(screen({ background: 'modal' }), [])
  assert.deepEqual(screen({ background: 'purple' }), ['/screens/one/attributes/background enum'])
  assert.deepEqual(screen({ colour: 'red' }), ['/screens/one/attributes additionalProperties'])
})

test('a button can present a screen in a sheet or a full-screen cover, go back, close either, leave nothing behind, or choose a tab', () => {
  const pressing = action => errors([{ type: 'button', text: 'Go', action }])
  assert.deepEqual(pressing('back'), [])
  assert.deepEqual(pressing({ go: 'one', history: 'present' }), [])
  assert.deepEqual(pressing({ go: 'one', history: 'cover' }), [])
  assert.deepEqual(pressing({ go: 'one', history: 'reset' }), [])
  assert.deepEqual(pressing({ tab: 'one' }), [])
  assert.notDeepEqual(pressing({ tab: 'one', go: 'one' }), [])
  assert.deepEqual(pressing('dismiss'), [])
  assert.notDeepEqual(pressing('vanish'), [])
  assert.notDeepEqual(pressing({ go: 'one', history: 'sideways' }), [])
})

test('a screen can ask for a light status bar, and nothing else', () => {
  const screen = extra => validate(PROTOTYPE, { ...prototype([]), screens: { one: { ...extra, components: [{ type: 'text', text: 'x' }] } } })
    .map(error => `${error.at} ${error.keyword}`)
  assert.deepEqual(screen({ 'status-bar': 'light' }), [])
  assert.deepEqual(screen({ 'status-bar': 'dark' }), ['/screens/one/status-bar const'])
})

test('a component can be shown when a value is exactly something', () => {
  assert.deepEqual(errors([{ type: 'text', text: 'All', when: { is: { topics: 'all' } } }]), [])
  assert.notDeepEqual(errors([{ type: 'text', text: 'All', when: { is: { topics: 'all', other: 'x' } } }]), [])
  assert.deepEqual(errors([{ type: 'text', text: 'Used', when: { is: { 'use-name': true } } }]), [])
  assert.notDeepEqual(errors([{ type: 'text', text: 'All', when: { is: { topics: 1 } } }]), [])
  assert.deepEqual(errors([{ type: 'text', text: 'Any', when: { any: [{ is: { a: true } }, { all: [{ present: 'b' }, { missing: 'c' }] }] } }]), [])
})

test('a name is the engine\'s only on a control, one that also reads a value or a link', () => {
  assert.deepEqual(errors([{ type: 'address', attributes: { name: 'Ms Anna Ornella Arenö' }, text: '29 Orchard Drive' }]), [])
  assert.notDeepEqual(errors([{ type: 'address', name: 'anna', text: '29 Orchard Drive' }]), [])
  assert.notDeepEqual(errors([{ type: 'button', attributes: { name: 'go' }, text: 'Go' }]), [])
})

test('text can have the library\'s inline elements in it, and no others', () => {
  assert.deepEqual(errors([{ type: 'text', text: [{ type: 'strong', text: 'Expired' }, ' 28 March 2026'] }]), [])
  assert.notDeepEqual(errors([{ type: 'text', text: [{ type: 'button', text: 'No' }] }]), [])
  assert.notDeepEqual(errors([{ type: 'heading', text: [{ type: 'strong', text: 'No' }] }]), [])
})

test('a group can repeat its children for each item of a list', () => {
  assert.deepEqual(errors([{ type: 'group', each: 'match.councils', children: [{ type: 'text', text: '{{ item.name }}' }] }]), [])
})

test('a choice can say what it has when chosen, from its own attributes', () => {
  const row = chosen => errors([{ type: 'grouped-list', children: [{ type: 'grouped-list-row', name: 'c', attributes: { type: 'selectable', value: '0' }, chosen, text: 'x' }] }])
  assert.deepEqual(row({ icon: 'check' }), [])
  assert.notDeepEqual(row({ colour: 'red' }), [])
  assert.notDeepEqual(errors([{ type: 'text', chosen: { align: 'center' }, text: 'x' }]), [])
})

test('a component, a group and a screen can have a note', () => {
  assert.deepEqual(errors([{ type: 'text', text: 'x', note: 'Why: {{ reason }}' }]), [])
  assert.deepEqual(errors([{ type: 'grouped-list', children: [{ type: 'group', note: 'A section', children: [{ type: 'grouped-list-row', text: 'x' }] }] }]), [])
  assert.deepEqual(validate(PROTOTYPE, { ...prototype([{ type: 'text', text: 'x' }]), screens: { one: { note: 'About it', components: [{ type: 'text', text: 'x' }] } } }), [])
  assert.notDeepEqual(errors([{ type: 'text', text: 'x', note: 3 }]), [], 'a note that is not text')
  assert.notDeepEqual(errors([{ type: 'text', text: 'x', note: '{{ not a path }}' }]), [], 'a note with an expression in it')
})

test('a derived value can be whether a condition holds, or a list filtered by one', () => {
  const derived = derivation => validate(PROTOTYPE, { ...prototype([{ type: 'text', text: 'x' }]), derived: { value: derivation } })
  assert.deepEqual(derived({ condition: { contains: { text: 'asked', words: ['passport'] } } }), [])
  assert.deepEqual(derived({ filter: { from: 'pages', where: { contains: { text: 'query', words: 'item.keywords' } } } }), [])
  assert.notDeepEqual(derived({ condition: {} }), [], 'a condition of nothing')
  assert.notDeepEqual(derived({ filter: { from: 'pages' } }), [], 'a filter without where')
})

test('a condition can be one, not, or contains', () => {
  const when = condition => errors([{ type: 'text', text: 'x', when: condition }])
  assert.deepEqual(when({ one: [{ present: 'a' }, { present: 'b' }] }), [])
  assert.deepEqual(when({ not: { present: 'a' } }), [])
  assert.deepEqual(when({ contains: { text: 'asked', words: ['council tax'] } }), [])
  assert.notDeepEqual(when({ contains: { text: 'asked', words: [] } }), [], 'no words')
  assert.notDeepEqual(when({ contains: { text: 'asked', words: ['?!'] } }), [], 'a word without a letter or digit')
  assert.notDeepEqual(when({ contains: { text: 'asked' } }), [], 'no words at all')
  assert.notDeepEqual(when({ not: [{ present: 'a' }] }), [], 'not of a list')
})

test('a derived value can pick an item of a list', () => {
  const derived = derivation => validate(PROTOTYPE, { ...prototype([{ type: 'text', text: 'x' }]), derived: { council: derivation } }).map(error => `${error.at} ${error.keyword}`)
  assert.deepEqual(derived({ pick: { from: 'match.councils', at: 'chosen-council' } }), [])
  assert.notDeepEqual(derived({ pick: { from: 'match.councils' } }), [])
})

test('a group goes wherever its children could, holding only what may go there', () => {
  const row = { type: 'grouped-list-row', text: '{{ item.name }}' }
  assert.deepEqual(errors([{ type: 'grouped-list', children: [{ type: 'group', each: 'councils', children: [row] }] }]), [])
  assert.notDeepEqual(errors([{ type: 'grouped-list', children: [{ type: 'group', children: [{ type: 'text', text: 'x' }] }] }]), [])
  assert.notDeepEqual(errors([{ type: 'group', children: [row] }]), [])
})

test('every table in the bank fits its schema', () => {
  for (const file of readdirSync('bank').filter(name => name.endsWith('.json'))) {
    const name = file.replace('.json', '')
    assert.deepEqual(validate(`https://prototype-kit.invalid/schema/0/${name}.schema.json`, JSON.parse(readFileSync(`bank/${file}`, 'utf8'))), [], file)
  }
})

test('a button can keep values and stay', () => {
  assert.deepEqual(errors([{ type: 'button', text: 'Remove', action: { set: { 'removed-address': true } } }]), [])
  assert.notDeepEqual(errors([{ type: 'button', text: 'Remove', action: { set: {} } }]), [])
})

test('a screen can go on by itself after a while', () => {
  const after = value => validate(PROTOTYPE, { ...prototype([]), screens: { one: { after: value, components: [{ type: 'text', text: 'x' }] } } }).map(error => `${error.at} ${error.keyword}`)
  assert.deepEqual(after({ seconds: 2, go: 'one', history: 'replace' }), [])
  assert.notDeepEqual(after({ seconds: 0, go: 'one' }), [])
  assert.notDeepEqual(after({ go: 'one' }), [])
})
