/**
 * Checking a prototype: everything the viewer checks before it runs one, so
 * anything else that takes prototypes, such as the server in
 * govuk-mobile-prototype-system, which checks each one saved to it, makes
 * exactly the same checks, in the same words. There's one of each.
 *
 * Pure: it's given the schema's files and the bank's tables, and fetches
 * nothing, so it runs in node and the browser alike. A node caller reads the
 * files named by SCHEMA_FILES from schema/0/, and the tables from bank/.
 *
 * Each error is a line saying where and what is wrong.
 */
import { createValidator } from './validate.js'

/**
 * The schema's files, each `schema/0/<name>.schema.json`: a prototype's, and
 * one for each of the bank's tables, named after it.
 */
export const SCHEMA_FILES = ['common', 'components', 'prototype', 'councils']

/** The bank's tables, each `bank/<name>.json`, which have a schema of their own. */
export const TABLES = ['councils']

const SCHEMAS = 'https://prototype-kit.invalid/schema/0/'

/**
 * The schema's validators, from its files, parsed, in SCHEMA_FILES' order:
 * `validate(prototype)` and `validateTable(name, table)`, each returning its
 * errors as `{ at, message }`.
 */
export function createChecker(documents) {
  const check = createValidator(documents)
  return {
    validate: prototype => check(`${SCHEMAS}prototype.schema.json`, prototype),
    validateTable: (name, table) => TABLES.includes(name)
      ? check(`${SCHEMAS}${name}.schema.json`, table)
      : [{ at: '', message: `the bank has no schema for "${name}"` }],
  }
}

/**
 * What's wrong with a prototype itself: against the schema, then that each
 * screen it names is one it has, that each custom component it uses is one
 * it has, and that each image is the kind its name says. Stops at the first
 * of those that finds anything.
 */
export function checkPrototype(prototype, validate) {
  const errors = validate(prototype)
  if (errors.length > 0) return errors.map(error => `${error.at || '/'}: ${error.message}`)
  const missing = screensNamed(prototype).filter(({ screen }) => !Object.hasOwn(prototype.screens, screen))
  if (missing.length > 0) return missing.map(({ at, screen }) => `${at}: the prototype has no screen called "${screen}"`)
  const unknown = customUses(prototype).filter(({ component }) => !Object.hasOwn(prototype['custom-components'] ?? {}, component))
  if (unknown.length > 0) return unknown.map(({ at, component }) => `${at}/component: the prototype has no custom component called "${component}"`)
  return Object.entries(prototype['custom-components'] ?? {}).flatMap(([name, { images = {} }]) =>
    Object.entries(images).filter(([file, data]) => !data.startsWith(`data:${imageType(file)};`)).map(([file]) => `/custom-components/${name}/images/${file}: isn't the kind of image its name says`))
}

/**
 * What's wrong with the bank's tables a prototype `uses`, given as
 * `{ [name]: table }`: each against its schema, and the version the prototype
 * asks for. Only for a prototype checkPrototype has passed. Stops at the
 * first table with anything wrong.
 */
export function checkTables(prototype, tables, validateTable) {
  for (const [name, version] of Object.entries(prototype.uses ?? {})) {
    const file = `bank/${name}.json`
    const table = tables[name]
    if (table === undefined) return [`There's no table called "${name}" in the bank`]
    const errors = validateTable(name, table)
    if (errors.length > 0) return errors.map(error => `${file}${error.at || '/'}: ${error.message}`)
    if (table.version !== version) return [`${file}: the prototype uses version ${version}, but the bank has version ${table.version}`]
  }
  return []
}

/** The type of image a file's name says it is. */
function imageType(file) {
  const extension = file.slice(file.lastIndexOf('.') + 1)
  return { jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' }[extension] ?? `image/${extension}`
}

/**
 * Where each screen is named, and which: where the prototype starts, and
 * wherever a screen's `next` or `after`, or a component's action, goes to
 * one or shows its tab.
 */
function screensNamed(prototype) {
  const named = [{ at: '/start', screen: prototype.start }]
  for (const [name, screen] of Object.entries(prototype.screens)) {
    const at = `/screens/${name}`
    ;(screen.next ?? []).forEach((next, index) => {
      if (next.go !== undefined) named.push({ at: `${at}/next/${index}/go`, screen: next.go })
    })
    if (screen.after) named.push({ at: `${at}/after/go`, screen: screen.after.go })
  }
  for (const { at, component: { action } } of components(prototype)) {
    for (const key of ['go', 'tab']) {
      if (typeof action?.[key] === 'string') named.push({ at: `${at}/action/${key}`, screen: action[key] })
    }
  }
  return named
}

/** Where each custom component is used, and which. */
function customUses(prototype) {
  return components(prototype).filter(({ component }) => component.type === 'custom')
    .map(({ at, component }) => ({ at, component: component.component }))
}

/**
 * Every component, with where it is: on any screen, however deep, among
 * another's children or in its text, which can hold components too.
 */
function components(prototype) {
  const found = []
  const visit = (list, at) => list.forEach((component, index) => {
    if (typeof component !== 'object') return
    found.push({ at: `${at}/${index}`, component })
    for (const key of ['children', 'text']) {
      if (Array.isArray(component[key])) visit(component[key], `${at}/${index}/${key}`)
    }
  })
  for (const [name, screen] of Object.entries(prototype.screens)) visit(screen.components, `/screens/${name}/components`)
  return found
}
