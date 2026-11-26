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
  const unknown = customUses(prototype).filter(({ component }) => !Object.hasOwn(prototype['custom-components'] ?? {}, component))
  if (unknown.length > 0) return { errors: unknown.map(({ at, component }) => `${at}/component: the prototype has no custom component called "${component}"`) }
  const mislabelled = Object.entries(prototype['custom-components'] ?? {}).flatMap(([name, { images = {} }]) =>
    Object.entries(images).filter(([file, data]) => !data.startsWith(`data:${imageType(file)};`)).map(([file]) => `/custom-components/${name}/images/${file}: isn't the kind of image its name says`))
  if (mislabelled.length > 0) return { errors: mislabelled }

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

/** The type of image a file's name says it is. */
function imageType(file) {
  const extension = file.slice(file.lastIndexOf('.') + 1)
  return { jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' }[extension] ?? `image/${extension}`
}

/**
 * Where each custom component is used, and which: on any screen, however
 * deep, as text can hold components too.
 */
function customUses(prototype) {
  const uses = []
  const visit = (value, at) => {
    if (Array.isArray(value)) value.forEach((item, index) => visit(item, `${at}/${index}`))
    else if (value && typeof value === 'object') {
      if (value.type === 'custom') uses.push({ at, component: value.component })
      for (const [key, inner] of Object.entries(value)) visit(inner, `${at}/${key}`)
    }
  }
  for (const [name, screen] of Object.entries(prototype.screens ?? {})) visit(screen.components, `/screens/${name}/components`)
  return uses
}
