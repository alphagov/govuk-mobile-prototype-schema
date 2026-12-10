import { test } from 'node:test'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { SERVED } from '../tools/serve.js'
import { loads } from '../tools/build.js'
import { ENGINE_FILES } from '../src/files.js'

// A viewer keeps ENGINE_FILES (src/files.js), from `npm run build`, to work
// offline: the system's does. So every one must exist, and the bare page here
// must load nothing from the package that isn't one, besides its own files.

test('every file the engine lists exists', () => {
  for (const file of ENGINE_FILES) assert.ok(existsSync(file), file)
})

test('the bare page loads nothing of the engine\'s that the engine doesn\'t list', () => {
  const own = ['viewer/main.js', 'viewer/viewer.css', 'src/adapters/load.js']
  const engine = new Set(ENGINE_FILES)
  const unlisted = [...loads('viewer/main.js')].filter(file => !own.includes(file) && !engine.has(file))
  assert.deepEqual(unlisted, [])
  // What it fetches, rather than imports.
  for (const file of ['viewer/sandbox/runtime.js', 'node_modules/govuk-mobile-prototype-components/src/foundation/tokens.css', 'node_modules/govuk-mobile-prototype-components/src/foundation/base.css']) assert.ok(engine.has(file), file)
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

test('the viewer\'s policy lets the sandbox\'s runtime run inline, by its hash, and no other inline script', () => {
  const runtime = readFileSync('viewer/sandbox/runtime.js', 'utf8')
  const hash = `'sha256-${createHash('sha256').update(runtime).digest('base64')}'`
  const policy = readFileSync('viewer/index.html', 'utf8').match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1]
  const scripts = policy.split(';').map(directive => directive.trim()).find(directive => directive.startsWith('script-src ')).split(/\s+/).slice(1)
  assert.deepEqual(scripts, ["'self'", hash, 'blob:'], 'after changing runtime.js, put its new hash in viewer/index.html')
})

// A release is installed from GitHub at its tag, by the server in
// govuk-mobile-prototype-system, which serves its viewer with the engine, and
// the sandbox's runtime, from it. npm gives it
// only what `files` lists: every directory the viewer reads, and nothing for
// working on this repository, such as tests, tools and docs. The skills a
// designer's agent uses are govuk-mobile-prototype-system's, not this
// package's: see AGENTS.md.
test('a release installs every directory the viewer reads, and nothing else', () => {
  const { files } = JSON.parse(readFileSync('package.json', 'utf8'))
  const served = SERVED.filter(([top]) => top !== 'node_modules').map(path => path.join('/'))
  assert.deepEqual([...files].sort(), served.sort())
})

// npm runs these when it installs from GitHub, and they'd need the
// development dependencies. Installing a release runs nothing.
test('installing it runs nothing', () => {
  const { scripts = {} } = JSON.parse(readFileSync('package.json', 'utf8'))
  const run = ['preinstall', 'install', 'postinstall', 'prepare', 'prepack', 'postpack'].filter(name => scripts[name])
  assert.deepEqual(run, [])
})
