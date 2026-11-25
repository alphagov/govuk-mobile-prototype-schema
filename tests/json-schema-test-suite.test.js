import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

import { createValidator } from '../src/domain/validate.js'

// The official JSON Schema test suite, for the keywords this validator
// supports. Our own tests say what we meant; these say what the specification
// means, written by people who were not us. See
// tests/json-schema-test-suite/README.md for where the files came from.
//
// A test case whose schema uses something we do not support cannot load, so it
// cannot run. Those are listed in not-run.json, and this file fails if that
// list changes, so a case can never quietly stop running. After a deliberate
// change, regenerate the list with UPDATE_NOT_RUN=1 and review the diff.

const DIRECTORY = 'tests/json-schema-test-suite'
const RELEASE = 2020
const DEFAULT_ID = 'https://test-suite.invalid/schema.json'

/**
 * Tests that load and run, and where we knowingly give a different answer
 * from the suite. Each must still differ: one that starts passing fails here,
 * so it gets taken off the list.
 */
const PRECISION = 'JSON.parse reads every number as a 64-bit float, so numbers that differ beyond about 16 significant digits arrive as the same number. Nothing in our schemas is near that.'
const KNOWN_DIFFERENCES = {
  'optional/bignum.json / const comparison with high precision / a slightly larger decimal is invalid': PRECISION,
  'optional/bignum.json / const comparison with high precision / a slightly smaller decimal is invalid': PRECISION,
  'optional/bignum.json / enum comparison with high precision / a slightly larger decimal is invalid': PRECISION,
  'optional/bignum.json / enum comparison with high precision / a slightly smaller decimal is invalid': PRECISION,
  'optional/bignum.json / maximum integer comparison / just above the maximum is invalid': PRECISION,
  'optional/bignum.json / minimum integer comparison / just below the minimum is invalid': PRECISION,
  'optional/bignum.json / uniqueItems comparison with high precision / arrays containing distinct decimals are unique': PRECISION,
  'optional/bignum.json / uniqueItems comparison with high precision / distinct high-precision decimals are unique': PRECISION,
  'optional/bignum.json / uniqueItems comparison with high precision / objects containing distinct decimals are unique': PRECISION,
}

const notRun = []

for (const file of suiteFiles(`${DIRECTORY}/tests`)) {
  for (const testCase of readJson(`${DIRECTORY}/tests/${file}`).tests) {
    if (!isCompatible(testCase.compatibility, RELEASE)) continue
    // This validator asserts formats, so tests that expect format to be only
    // a note do not apply to it.
    if (testCase.tags?.includes('format-annotation')) continue

    let validate
    try {
      validate = loadCase(testCase)
    } catch (error) {
      notRun.push({ file, case: testCase.description, reason: error.message })
      continue
    }

    for (const each of testCase.tests) {
      const name = `${file} / ${testCase.description} / ${each.description}`
      test(name, () => {
        const valid = validate(each.data).length === 0
        if (Object.hasOwn(KNOWN_DIFFERENCES, name)) {
          assert.notEqual(valid, each.valid, `no longer differs, so remove it from KNOWN_DIFFERENCES: ${name}`)
        } else {
          assert.equal(valid, each.valid)
        }
      })
    }
  }
}

test('the test cases that cannot run are exactly the ones listed in not-run.json', () => {
  const path = `${DIRECTORY}/not-run.json`
  if (process.env.UPDATE_NOT_RUN) writeFileSync(path, `${JSON.stringify(notRun, null, 2)}\n`)
  assert.deepEqual(notRun, readJson(path))
})

/** The schema of a test case, and its external schemas, loaded together. */
function loadCase(testCase) {
  const external = Object.entries(testCase.externalSchemas ?? {})
    .map(([uri, schema]) => withId(schema, uri))
  const root = withId(testCase.schema, DEFAULT_ID)
  const check = createValidator([root, ...external])
  return value => check(root.$id, value)
}

/**
 * A schema with an absolute `$id`, which our validator needs and the suite
 * leaves out. A boolean schema cannot carry one, so it is wrapped in a schema
 * that means the same thing.
 */
function withId(schema, uri) {
  if (typeof schema === 'boolean') return { $id: uri, allOf: [schema] }
  return { ...schema, $id: new URL(schema.$id ?? uri, uri).href }
}

/** The suite's compatibility rule, from its README. */
function isCompatible(compatibility, release) {
  if (compatibility === undefined) return true
  let valid = true
  for (const constraint of compatibility.split(',')) {
    const [, operator, version] = /^(<=|=)?(\d+)$/.exec(constraint)
    const number = Number(version)
    if (operator === '<=') valid = release <= number
    else if (operator === '=') valid = release === number
    else valid = release >= number
    if (release <= number) break
  }
  return valid
}

function suiteFiles(directory) {
  return readdirSync(directory, { recursive: true }).filter(name => name.endsWith('.json')).sort()
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}
