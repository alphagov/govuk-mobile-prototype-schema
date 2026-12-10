// src/adapters/components.js imports every component the schema allows, so
// a page that draws prototypes defines every element a prototype can use. A
// component the schema allows and no page imports passes the checks and is
// drawn as an unknown element, as full-screen-cover once was.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join, normalize } from 'node:path'
import { CHROME, launch } from '../tools/chrome.js'
import { viewerServer } from '../tools/serve.js'

const SCHEMA = JSON.parse(readFileSync('schema/0/components.schema.json', 'utf8'))
const imported = [...readFileSync('src/adapters/components.js', 'utf8').matchAll(/^import '([^']+)'$/gm)]
  .map(([, path]) => normalize(join('src/adapters', path)))

/** Every element the schema allows: each component, and each part, such as a grouped list's row. */
function elements() {
  const { $defs } = SCHEMA
  // A group and a custom component are the engine's, drawn as no element of their own.
  const engine = ['group', 'custom']
  const components = $defs.component.properties.type.enum.filter(type => !engine.includes(type))
  // A part is a definition whose `type` is its own name, and that isn't a component.
  const parts = Object.entries($defs)
    .filter(([name, schema]) => schema.properties?.type?.const === name && !components.includes(name) && !engine.includes(name))
    .map(([name]) => name)
  return { components, parts }
}

test('it imports the script of every component the schema allows, and nothing else', () => {
  const defined = imported.map(path => {
    assert.ok(existsSync(path), path)
    const definition = JSON.parse(readFileSync(path.replace(/\.js$/, '.json'), 'utf8'))
    return definition.element.replace(/^govuk-app-/, '')
  })
  assert.deepEqual([...defined].sort(), [...elements().components].sort())
})

test('every part the schema allows is defined by the script of a component it imports', () => {
  const definedParts = imported.flatMap(path =>
    Object.keys(JSON.parse(readFileSync(path.replace(/\.js$/, '.json'), 'utf8')).inputs.parts ?? {}).map(element => element.replace(/^govuk-app-/, '')))
  assert.deepEqual([...definedParts].sort(), [...elements().parts].sort())
})

// In a browser, on the bare page, which imports it: each element is one the
// browser knows, not an unknown element.
test('in a browser, every element the schema allows is defined', { skip: !existsSync(CHROME) && 'Chrome isn\'t installed' }, async () => {
  const server = viewerServer()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const { page, close } = await launch()
  try {
    await page.open(`http://127.0.0.1:${server.address().port}/viewer/?prototype=app`)
    const { components, parts } = elements()
    const undefinedOnes = await page.evaluate(`${JSON.stringify([...components, ...parts])}.filter(type => !customElements.get('govuk-app-' + type))`)
    assert.deepEqual(undefinedOnes, [])
  } finally {
    await close()
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  }
})
