import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { libraryDefinitions } from '../tools/build.js'

// Components proposed for the library, in components/, which prototypes can
// use before they join it. Each is written as the library's are, so it could
// join it as it is.

const proposed = libraryDefinitions('components')

/** The elements a script defines, each with the attributes it reads, as the library's build reads them. */
function definedByScript(folder) {
  const source = readFileSync(`components/${folder}/${folder}.js`, 'utf8')
  return new Map(source.split('defineComponent(').slice(1).map(call => {
    const options = call.slice(0, call.indexOf('})'))
    const name = options.match(/name:\s*'([a-z-]+)'/)[1]
    const list = options.match(/attributes:\s*\[([^\]]*)\]/)
    return [`govuk-app-${name}`, list ? [...list[1].matchAll(/'([a-z-]+)'/g)].map(match => match[1]).sort() : []]
  }))
}

test('there are proposed components', () => {
  assert.ok(proposed.length > 0)
})

test('each says it is proposed, and where its design comes from', () => {
  for (const definition of proposed) assert.ok(definition.proposed?.design, definition.element)
})

test('each defines exactly the elements, and reads exactly the attributes, its script does', () => {
  for (const definition of proposed) {
    const folder = definition.element.replace('govuk-app-', '')
    const defined = new Map([
      [definition.element, Object.keys(definition.inputs.attributes).sort()],
      ...Object.entries(definition.inputs.parts ?? {}).map(([element, part]) => [element, Object.keys(part.attributes).sort()]),
    ])
    assert.deepEqual(definedByScript(folder), defined, folder)
  }
})
