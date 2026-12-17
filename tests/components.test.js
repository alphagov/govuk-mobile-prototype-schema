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
import { DRAWN_BY_THE_ENGINE, SCHEMA_KEPT } from '../tools/build.js'

const SCHEMA = JSON.parse(readFileSync('schema/0/components.schema.json', 'utf8'))
const imported = [...readFileSync('src/adapters/components.js', 'utf8').matchAll(/^import '([^']+)'$/gm)]
  .map(([, path]) => normalize(join('src/adapters', path)))

/** Every element the schema allows: each component, and each part, such as a grouped list's row. */
function elements() {
  const { $defs } = SCHEMA
  // A group and a custom component are the engine's, drawn as no element of
  // their own; a screen's schema is there for a screen's attributes, and a
  // story's for a story screen's.
  const engine = ['group', 'custom', ...DRAWN_BY_THE_ENGINE]
  const components = $defs.component.properties.type.enum.filter(type => !engine.includes(type))
  // A part is a definition whose `type` is its own name, and that isn't a component.
  const parts = Object.entries($defs)
    .filter(([name, schema]) => schema.properties?.type?.const === name && !components.includes(name) && !engine.includes(name))
    .map(([name]) => name)
  return { components, parts }
}

/** What each imported script's definition says it defines: its element, and its parts. */
const definitions = imported.map(path => JSON.parse(readFileSync(path.replace(/\.js$/, '.json'), 'utf8')))
const typeOf = element => element.replace(/^govuk-app-/, '')

// And the elements the engine draws itself, a screen, a sheet, a
// full-screen cover and a story, which aren't components on a screen.
test('it imports the script of every component the schema allows, and of what the engine draws itself, and nothing else', () => {
  const defined = imported.map(path => {
    assert.ok(existsSync(path), path)
    const definition = JSON.parse(readFileSync(path.replace(/\.js$/, '.json'), 'utf8'))
    return definition.element.replace(/^govuk-app-/, '')
  })
  assert.deepEqual([...defined].sort(), [...elements().components, ...DRAWN_BY_THE_ENGINE].sort())
})

// A story's story screen is a part too, which goes in a story's
// components.
test('every part the schema allows is defined by the script of a component it imports', () => {
  const definedParts = definitions
    .filter(definition => !DRAWN_BY_THE_ENGINE.includes(typeOf(definition.element)) || SCHEMA_KEPT.includes(typeOf(definition.element)))
    .flatMap(definition => Object.keys(definition.inputs.parts ?? {}).map(typeOf))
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
    const undefinedOnes = await page.evaluate(`${JSON.stringify([...components, ...parts, ...DRAWN_BY_THE_ENGINE])}.filter(type => !customElements.get('govuk-app-' + type))`)
    assert.deepEqual(undefinedOnes, [])
  } finally {
    await close()
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  }
})
