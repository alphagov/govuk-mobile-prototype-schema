import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { createValidator } from '../src/domain/validate.js'

// The docs' examples are JSON a designer copies into a prototype, so each must
// be what the schema allows. An example is often a piece of a prototype, such
// as one screen or one component: each is checked as what it is.

const schemas = readdirSync('schema/0').map(file => JSON.parse(readFileSync(join('schema/0', file), 'utf8')))
const validate = createValidator(schemas)
const SCHEMA = 'https://prototype-kit.invalid/schema/0/'
const prototype = `${SCHEMA}prototype.schema.json`
// A component by its type, as a part, such as a segment, can't go just anywhere.
const component = part => [`${SCHEMA}components.schema.json#/$defs/${part.type}`, part]

/** Every ```json block in the docs' Markdown, by the page it's on. */
function examples() {
  return readdirSync('docs', { recursive: true })
    .filter(file => file.endsWith('.md'))
    .flatMap(file => [...readFileSync(join('docs', file), 'utf8').matchAll(/```json\n([^]*?)```/g)].map(([, source]) => ({ file, source })))
}

/** The example as JSON: as it is, or as the inside of an object or a list. Undefined if it leaves something out, with "…". */
function parse(source) {
  for (const wrapped of [source, `{${source}}`, `[${source}]`]) {
    try { return JSON.parse(wrapped) } catch {}
  }
}

/** Each part of an example, with the schema it's written to. */
function parts(example) {
  if (Array.isArray(example)) return example.map(component)
  if (example.version) return [[prototype, example]]
  if (example.type) return [component(example)]
  return Object.entries(example).flatMap(([key, value]) => {
    if (key === 'next') return value.map(each => [`${prototype}#/$defs/transition`, each])
    if (key === 'derived') return Object.values(value).map(each => [`${prototype}#/$defs/derivation`, each])
    if (key === 'uses') return [[`${prototype}#/properties/uses`, value]]
    if (key === 'images') return [[`${prototype}#/properties/custom-components/additionalProperties/properties/images`, value]]
    if (value.components) return [[`${prototype}#/$defs/screen`, value]]
    // A derivation on its own, by its name.
    if (value.lookup || value.pick || value.condition || value.filter) return [[`${prototype}#/$defs/derivation`, value]]
    throw new Error(`Don't know what ${key} is`)
  })
}

test('every complete example in the docs is what the schema allows', () => {
  let checked = 0
  for (const { file, source } of examples()) {
    const example = parse(source)
    // Settings for an editor, not a prototype.
    if (example === undefined || example['json.schemas']) continue
    for (const [id, part] of parts(example)) {
      assert.deepEqual(validate(id, part), [], `docs/${file}:\n${source}`)
      checked++
    }
  }
  assert.ok(checked >= 15, `only ${checked} examples checked`)
})
