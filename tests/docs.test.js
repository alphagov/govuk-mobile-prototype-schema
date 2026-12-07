import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { createValidator } from '../src/domain/validate.js'
import { examples, parse, parts } from './examples.js'

// The docs' examples are JSON a designer copies into a prototype, so each must
// be what the schema allows. An example is often a piece of a prototype, such
// as one screen or one component: each is checked as what it is.

const schemas = readdirSync('schema/0').map(file => JSON.parse(readFileSync(join('schema/0', file), 'utf8')))
const validate = createValidator(schemas)

/** What's wrong with the examples given, each `{ file, source }`: an empty list if nothing. */
function wrong(given) {
  const errors = []
  for (const { file, source } of given) {
    const example = parse(source)
    if (example === undefined) {
      // One that leaves something out says so, with "…". Any other is a mistake.
      if (!source.includes('…')) errors.push(`${file}: isn't JSON, or a piece of it:\n${source}`)
      continue
    }
    // Settings for an editor, not a prototype.
    if (example['json.schemas']) continue
    for (const [id, part] of parts(example)) {
      const found = validate(id, part)
      if (found.length > 0) errors.push(`${file}: ${JSON.stringify(found)}\n${source}`)
    }
  }
  return errors
}

test('every example in the docs is what the schema allows', () => {
  const all = examples('docs')
  assert.deepEqual(wrong(all), [])
  const checked = all.filter(({ source }) => parse(source) !== undefined).length
  assert.ok(checked >= 15, `only ${checked} examples checked`)
})

test('an example that isn\'t JSON fails, unless it says it leaves something out', () => {
  const file = 'docs/guide/example.md'
  assert.match(wrong([{ file, source: '{ "type": "text" "text": "Hello" }\n' }])[0], /^docs\/guide\/example\.md: isn't JSON/)
  assert.deepEqual(wrong([{ file, source: '"home": { "components": [ … ] }\n' }]), [])
  assert.match(wrong([{ file, source: '{ "type": "text", "words": "Hello" }\n' }])[0], /^docs\/guide\/example\.md: /)
})
