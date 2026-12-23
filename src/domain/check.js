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
import { createValidator, limited } from './validate.js'

/**
 * The schema's files, each `schema/0/<name>.schema.json`: a prototype's, and
 * one for each of the bank's tables, named after it.
 */
export const SCHEMA_FILES = ['common', 'components', 'prototype', 'councils', 'dates']

/** The bank's tables, each `bank/<name>.json`, which have a schema of their own. */
export const TABLES = ['councils', 'dates']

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
 * of those that finds anything, and lists no more of what it finds than the
 * validator would, saying if there's more.
 */
export function checkPrototype(prototype, validate) {
  const errors = validate(prototype)
  if (errors.length > 0) return lines(errors)
  for (const wrong of [missingScreens(prototype), missingCustomComponents(prototype), mistakenImages(prototype)]) {
    const errors = limited(wrong)
    if (errors.length > 0) return lines(errors)
  }
  return []
}

/** Errors as lines, each saying where, in `file` if it's given, and what is wrong. */
function lines(errors, file = '') {
  return errors.map(({ at, message }) => `${file}${at || '/'}: ${message}`)
}

// Each of these finds errors as `{ at, message }`, as the validator does, one
// at a time, so no more are looked for than are listed.

/** Each screen a prototype names that it hasn't got. */
function* missingScreens(prototype) {
  for (const { at, screen } of screensNamed(prototype)) {
    if (!Object.hasOwn(prototype.screens, screen)) yield { at, message: `the prototype has no screen called "${screen}"` }
  }
}

/** Each custom component a prototype uses that it hasn't got. */
function* missingCustomComponents(prototype) {
  const has = prototype['custom-components'] ?? {}
  for (const { at, component: { type, component } } of components(prototype)) {
    if (type === 'custom' && !Object.hasOwn(has, component)) {
      yield { at: `${at}/component`, message: `the prototype has no custom component called "${component}"` }
    }
  }
}

/** Each image that isn't the kind its name says. */
function* mistakenImages(prototype) {
  for (const [name, { images = {} }] of Object.entries(prototype['custom-components'] ?? {})) {
    for (const [file, data] of Object.entries(images)) {
      if (!data.startsWith(`data:${imageType(file)};`)) {
        yield { at: `/custom-components/${name}/images/${file}`, message: 'isn\'t the kind of image its name says' }
      }
    }
  }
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
    if (errors.length > 0) return lines(errors, file)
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
function* screensNamed(prototype) {
  yield { at: '/start', screen: prototype.start }
  for (const [name, screen] of Object.entries(prototype.screens)) {
    const at = `/screens/${name}`
    for (const [index, next] of (screen.next ?? []).entries()) {
      if (next.go !== undefined) yield { at: `${at}/next/${index}/go`, screen: next.go }
    }
    if (screen.after) yield { at: `${at}/after/go`, screen: screen.after.go }
  }
  for (const { at, component: { action } } of components(prototype)) {
    for (const key of ['go', 'tab']) {
      if (typeof action?.[key] === 'string') yield { at: `${at}/action/${key}`, screen: action[key] }
    }
  }
}

/**
 * Every component, with where it is: on any screen, however deep, among
 * another's children or in its text, which can hold components too.
 */
function* components(prototype) {
  for (const [name, screen] of Object.entries(prototype.screens)) yield* componentsIn(screen.components, `/screens/${name}/components`)
}

function* componentsIn(list, at) {
  for (const [index, component] of list.entries()) {
    if (typeof component !== 'object') continue
    yield { at: `${at}/${index}`, component }
    for (const key of ['children', 'text']) {
      if (Array.isArray(component[key])) yield* componentsIn(component[key], `${at}/${index}/${key}`)
    }
  }
}
