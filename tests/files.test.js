import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, normalize, relative } from 'node:path'

// The service worker keeps FILES for use offline. Installing it fails outright
// if any one is missing, and the viewer breaks offline if any it loads isn't
// listed. So FILES must be exactly what the viewer loads.

const worker = readFileSync('viewer/sw.js', 'utf8')
const library = worker.match(/const LIBRARY = '([^']+)'/)[1]
const listed = [...worker.match(/const FILES = \[([^]*?)\]/)[1].matchAll(/['`]([^'`]+)['`]/g)]
  .map(match => match[1].replace('${LIBRARY}', library))
  .map(file => file === './' ? 'viewer/' : normalize(join('viewer', file)))

/**
 * Every file `file` loads, and those they load in turn: a script's imports and
 * the files it names with new URL(…, import.meta.url), and a stylesheet's
 * url(…)s. The prototypes and the schema are loaded by name, so they're
 * listed apart.
 */
function loads(file, found = new Set()) {
  if (found.has(file)) return found
  found.add(file)
  const source = readFileSync(file, 'utf8')
  const references = file.endsWith('.js')
    ? [...source.matchAll(/^\s*import\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/gm), ...source.matchAll(/new URL\(\s*['"]([^'"]+)['"],\s*import\.meta\.url\s*\)/g)]
    : file.endsWith('.css') ? [...source.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)] : []
  for (const [, reference] of references) {
    if (/^[a-z]+:/.test(reference)) continue
    loads(normalize(join(dirname(file), reference)), found)
  }
  return found
}

// The sandbox's page and runtime are loaded by the frames it makes, not imported.
const viewer = ['viewer/', 'viewer/index.html', 'viewer/viewer.css', 'viewer/manifest.webmanifest', 'viewer/icon.svg', 'viewer/sandbox/index.html', 'viewer/sandbox/runtime.js']
// Loaded by name, not by an import: every prototype, the bank's tables, and the schema's files.
const loadedByName = [
  ...readdirSync('prototypes').map(file => `prototypes/${file}`),
  ...readdirSync('bank').filter(file => file.endsWith('.json')).map(file => `bank/${file}`),
  ...readdirSync('schema/0').map(file => `schema/0/${file}`),
]

test('every file the service worker keeps exists', () => {
  for (const file of listed) assert.ok(existsSync(file === 'viewer/' ? 'viewer/index.html' : file), file)
})

test('the service worker keeps exactly what the viewer loads', () => {
  const expected = [...viewer, ...loadedByName, ...loads('viewer/main.js')].sort()
  assert.deepEqual([...listed].sort(), expected)
})

test('the component library is pinned to a tag', () => {
  const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'))
  assert.match(dependencies['govuk-mobile-prototype-components'], /^github:alphagov\/govuk-mobile-prototype-components#v\d+\.\d+\.\d+$/)
})

test('it is the only dependency, and the docs site\'s builder the only ones for development', () => {
  const { dependencies = {}, devDependencies = {} } = JSON.parse(readFileSync('package.json', 'utf8'))
  assert.deepEqual(Object.keys(dependencies), ['govuk-mobile-prototype-components'])
  assert.deepEqual(Object.keys(devDependencies).sort(), ['@11ty/eleventy', '@x-govuk/govuk-eleventy-plugin'])
})
