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
  const errors = validate(prototype)
  if (errors.length > 0) return { errors: errors.map(error => `${error.at || '/'}: ${error.message}`) }

  const tables = {}
  for (const [name, version] of Object.entries(prototype.uses ?? {})) {
    const file = `bank/${name}.json`
    let table
    try {
      table = await loadTable(name)
    } catch (error) {
      return { errors: [error.message] }
    }
    const tableErrors = validateTable(name, table)
    if (tableErrors.length > 0) return { errors: tableErrors.map(error => `${file}${error.at || '/'}: ${error.message}`) }
    if (table.version !== version) return { errors: [`${file}: the prototype uses version ${version}, but the bank has version ${table.version}`] }
    tables[name] = table
  }
  return { prototype, tables }
}
