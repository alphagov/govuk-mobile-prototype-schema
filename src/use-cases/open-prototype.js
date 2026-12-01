import { checkPrototype, checkTables } from '../domain/check.js'

/**
 * Opening a prototype: loading it, and checking it against the schema before
 * anything runs it, with the bank's tables it `uses`. A prototype, or a table,
 * that doesn't fit its schema isn't run, as the engine trusts what it's
 * given, so the person is told what's wrong with it.
 *
 * `load(id)`, `validate(prototype)`, `loadTable(name)` and
 * `validateTable(name, table)` are ports: the browser's fetch and the
 * schema's validator, or fakes in a test.
 *
 * The checks are src/domain/check.js's, which anything else that takes
 * prototypes uses too, so there's one of each.
 *
 * Returns `{ prototype, tables }`, or `{ errors }`, each a line saying where
 * and what is wrong.
 */
export async function openPrototype(id, { load, validate, loadTable, validateTable }) {
  let prototype
  try {
    prototype = await load(id)
  } catch (error) {
    return { errors: [error.message] }
  }
  const errors = checkPrototype(prototype, validate)
  if (errors.length > 0) return { errors }

  const tables = {}
  for (const name of Object.keys(prototype.uses ?? {})) {
    try {
      tables[name] = await loadTable(name)
    } catch (error) {
      return { errors: [error.message] }
    }
  }
  const tableErrors = checkTables(prototype, tables, validateTable)
  if (tableErrors.length > 0) return { errors: tableErrors }
  return { prototype, tables }
}
