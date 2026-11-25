/**
 * A validator for the subset of JSON Schema 2020-12 this project's schemas use.
 *
 * Written rather than installed. Every JSON Schema validator on npm either
 * brings a dependency tree or compiles schemas into code with `new Function`,
 * which a strict Content Security Policy forbids. The subset actually needed
 * here is small enough to read in one sitting, which is the point: the schema
 * is the contract for every consumer, so the thing that decides whether a
 * prototype honours it has to be auditable.
 *
 * There is exactly one of these. The browser imports this file as an ES
 * module and the agent path runs it under node, so a prototype is never judged
 * by two implementations that have to be kept in step.
 *
 * It refuses, when loading, any schema that uses a keyword it does not
 * implement. A validator that skipped unknown keywords would report a schema
 * as checking something it never checks, and a misspelt keyword would pass
 * the same way.
 *
 * Checked against the official JSON Schema test suite as well as its own
 * tests: see tests/json-schema-test-suite/.
 */

/** How deeply a value may nest before it is rejected rather than followed. */
const MAX_DEPTH = 64

/** Keywords that describe or organise a schema, and check nothing. */
const ANNOTATIONS = new Set(['$schema', '$id', '$defs', 'title', 'description', 'default'])

/** The names `type` may take. JSON Schema's integer is a number with no fraction. */
const TYPES = new Set(['null', 'boolean', 'object', 'array', 'number', 'integer', 'string'])

/** Where keywords hold schemas, so loading can check every schema inside a schema. */
const HOLDS_ONE_SCHEMA = new Set(['additionalProperties', 'propertyNames', 'items', 'if', 'then'])
const HOLDS_NAMED_SCHEMAS = new Set(['properties', '$defs'])
const HOLDS_LIST_OF_SCHEMAS = new Set(['allOf', 'oneOf'])

/**
 * Formats this validator asserts. In 2020-12 `format` is only a note unless a
 * validator chooses to check it. This one checks, because a format it ignored
 * would be a check the schema appears to make and doesn't, so an unknown
 * format is refused when loading like an unknown keyword.
 */
const FORMATS = {
  date: isDate,
  regex: isRegex,
}

/**
 * Load a set of schema documents, and return a function that validates a
 * value against one of them.
 *
 * Each document needs an `$id`, which is how the others refer to it and how
 * the caller names it. Loading checks every schema in every document and every
 * `$ref` between them, and throws on the first problem: a broken schema is a
 * mistake in this project, not in the prototype being checked.
 */
export function createValidator(documents) {
  const registry = new Map()
  for (const document of documents) {
    if (jsonType(document) !== 'object' || typeof document.$id !== 'string') {
      throw new Error('a schema document needs an $id')
    }
    registry.set(withoutFragment(document.$id), document)
  }
  for (const [id, document] of registry) checkSchema(document, id, '', registry)

  /**
   * Every way `value` fails the schema at `id`, as `{at, keyword, message}`.
   *
   * Returns all of them rather than stopping at the first, because the
   * callers are an editor showing a designer what is wrong and an agent being
   * told why its output was rejected. Both need the whole list. An empty list
   * means valid.
   *
   * `at` is a JSON Pointer into the value, so '' is the value itself.
   * `keyword` is the check that failed. An error from `oneOf` carries the
   * errors of each option as `causes`.
   */
  return function validate(id, value) {
    const found = resolve(registry, id, id)
    if (found === undefined) throw new Error(`no schema at ${id}`)
    return evaluate(found.schema, value, { at: '', depth: 0, base: found.base, registry, refs: new Set() })
  }
}

/**
 * Throw if `schema`, or any schema inside it, is one this validator cannot
 * evaluate faithfully. `base` is the id of the document it sits in and
 * `pointer` is where in that document, so a problem can be found.
 */
function checkSchema(schema, base, pointer, registry) {
  const where = `${base}#${pointer}`
  if (typeof schema === 'boolean') return
  if (jsonType(schema) !== 'object') throw new Error(`not a schema at ${where}`)

  for (const [keyword, argument] of Object.entries(schema)) {
    if (!ANNOTATIONS.has(keyword) && !Object.hasOwn(CHECKS, keyword)) {
      throw new Error(`unsupported keyword "${keyword}" at ${where}`)
    }
    if (keyword === '$id' && pointer !== '') {
      throw new Error(`$id is only supported at the top of a document, found at ${where}`)
    }
    if (keyword === 'type' && !TYPES.has(argument)) {
      throw new Error(`unsupported type ${JSON.stringify(argument)} at ${where}`)
    }
    if (keyword === 'format' && !Object.hasOwn(FORMATS, argument)) {
      throw new Error(`unsupported format "${argument}" at ${where}`)
    }
    if (keyword === '$ref' && resolve(registry, argument, base) === undefined) {
      throw new Error(`$ref "${argument}" at ${where} does not resolve`)
    }

    const inner = `${pointer}/${escape(keyword)}`
    if (HOLDS_ONE_SCHEMA.has(keyword)) {
      checkSchema(argument, base, inner, registry)
    }
    if (HOLDS_NAMED_SCHEMAS.has(keyword)) {
      for (const [name, each] of Object.entries(argument)) checkSchema(each, base, `${inner}/${escape(name)}`, registry)
    }
    if (HOLDS_LIST_OF_SCHEMAS.has(keyword)) {
      argument.forEach((each, index) => checkSchema(each, base, `${inner}/${index}`, registry))
    }
  }
}

/**
 * Every error `value` has against `schema`.
 *
 * `place` says where we are: `at`, the pointer into the value; `depth`, how
 * many levels into it; `base`, the id of the document `schema` came from, so
 * a relative `$ref` resolves; and `refs`, the references being followed right
 * now, to catch a loop.
 */
function evaluate(schema, value, place) {
  if (place.depth > MAX_DEPTH) {
    return [{ at: place.at, keyword: 'depth', message: `is nested more than ${MAX_DEPTH} levels deep` }]
  }
  if (schema === true) return []
  if (schema === false) return [{ at: place.at, keyword: 'false', message: 'is not allowed' }]

  const errors = []
  for (const [keyword, argument] of Object.entries(schema)) {
    if (Object.hasOwn(CHECKS, keyword)) errors.push(...CHECKS[keyword](argument, value, schema, place))
  }
  return errors
}

/** The place one level into the value, under `key`. */
function inside(place, key) {
  return { ...place, at: `${place.at}/${escape(String(key))}`, depth: place.depth + 1 }
}

/** An error at `place`. */
function error(place, keyword, message) {
  return { at: place.at, keyword, message }
}

/**
 * One function per keyword. Each takes the keyword's argument, the value,
 * the schema the keyword sits in (for keywords that read their neighbours),
 * and the place, and returns a list of errors. A keyword that does not apply
 * to the value's type returns none: `minLength` says nothing about a number.
 */
const CHECKS = {
  type(expected, value, schema, place) {
    const matches = expected === 'integer' ? Number.isInteger(value) : jsonType(value) === expected
    if (matches) return []
    return [error(place, 'type', `expected ${expected}, got ${jsonType(value)}`)]
  },

  const(expected, value, schema, place) {
    if (equal(value, expected)) return []
    return [error(place, 'const', `must be ${JSON.stringify(expected)}`)]
  },

  enum(allowed, value, schema, place) {
    if (allowed.some(each => equal(value, each))) return []
    return [error(place, 'enum', `must be one of ${allowed.map(each => JSON.stringify(each)).join(', ')}`)]
  },

  // Objects

  properties(schemas, value, schema, place) {
    if (jsonType(value) !== 'object') return []
    return Object.keys(schemas)
      .filter(key => Object.hasOwn(value, key))
      .flatMap(key => evaluate(schemas[key], value[key], inside(place, key)))
  },

  additionalProperties(rule, value, schema, place) {
    if (jsonType(value) !== 'object') return []
    const listed = schema.properties ?? {}
    const extra = Object.keys(value).filter(key => !Object.hasOwn(listed, key))
    if (rule === false) {
      // Reported at the object, by name, rather than as `false` at each key:
      // "unexpected property" says what to do about it.
      return extra.map(key => error(place, 'additionalProperties', `unexpected property "${key}"`))
    }
    return extra.flatMap(key => evaluate(rule, value[key], inside(place, key)))
  },

  propertyNames(rule, value, schema, place) {
    if (jsonType(value) !== 'object') return []
    // A key has no location of its own in JSON Pointer, so its errors are
    // reported at the object, and the message says which key.
    return Object.keys(value).flatMap(key => evaluate(rule, key, place)
      .map(each => ({ ...each, message: `property name "${key}" ${each.message}` })))
  },

  required(names, value, schema, place) {
    if (jsonType(value) !== 'object') return []
    return names
      .filter(name => !Object.hasOwn(value, name))
      .map(name => error(place, 'required', `missing required property "${name}"`))
  },

  dependentRequired(dependencies, value, schema, place) {
    if (jsonType(value) !== 'object') return []
    return Object.entries(dependencies)
      .filter(([name]) => Object.hasOwn(value, name))
      .flatMap(([name, needs]) => needs
        .filter(need => !Object.hasOwn(value, need))
        .map(need => error(place, 'dependentRequired', `has "${name}", so needs "${need}"`)))
  },

  minProperties(minimum, value, schema, place) {
    if (jsonType(value) !== 'object' || Object.keys(value).length >= minimum) return []
    return [error(place, 'minProperties', `has fewer than ${minimum} properties`)]
  },

  maxProperties(maximum, value, schema, place) {
    if (jsonType(value) !== 'object' || Object.keys(value).length <= maximum) return []
    return [error(place, 'maxProperties', `has more than ${maximum} properties`)]
  },

  // Arrays

  items(rule, value, schema, place) {
    if (!Array.isArray(value)) return []
    return value.flatMap((item, index) => evaluate(rule, item, inside(place, index)))
  },

  minItems(minimum, value, schema, place) {
    if (!Array.isArray(value) || value.length >= minimum) return []
    return [error(place, 'minItems', `has fewer than ${minimum} items`)]
  },

  uniqueItems(unique, value, schema, place) {
    if (!unique || !Array.isArray(value)) return []
    // Reports the first pair found. Comparing every pair is quadratic, so the
    // size of what reaches here has to be capped before it is parsed.
    for (let i = 0; i < value.length; i++) {
      for (let j = i + 1; j < value.length; j++) {
        if (equal(value[i], value[j])) return [error(place, 'uniqueItems', `items ${i} and ${j} are equal`)]
      }
    }
    return []
  },

  // Strings

  minLength(minimum, value, schema, place) {
    if (typeof value !== 'string' || characters(value) >= minimum) return []
    return [error(place, 'minLength', `is shorter than ${minimum} characters`)]
  },

  maxLength(maximum, value, schema, place) {
    if (typeof value !== 'string' || characters(value) <= maximum) return []
    return [error(place, 'maxLength', `is longer than ${maximum} characters`)]
  },

  pattern(source, value, schema, place) {
    // These patterns are the schema's own, never a prototype's, so running
    // them here cannot be used to hang the validator.
    if (typeof value !== 'string' || new RegExp(source, 'u').test(value)) return []
    return [error(place, 'pattern', `does not match the pattern ${source}`)]
  },

  format(name, value, schema, place) {
    if (typeof value !== 'string' || FORMATS[name](value)) return []
    return [error(place, 'format', `is not a valid ${name}`)]
  },

  // Numbers

  minimum(minimum, value, schema, place) {
    if (typeof value !== 'number' || value >= minimum) return []
    return [error(place, 'minimum', `is less than ${minimum}`)]
  },

  maximum(maximum, value, schema, place) {
    if (typeof value !== 'number' || value <= maximum) return []
    return [error(place, 'maximum', `is greater than ${maximum}`)]
  },

  // Combining schemas

  allOf(schemas, value, schema, place) {
    return schemas.flatMap(each => evaluate(each, value, place))
  },

  if(condition, value, schema, place) {
    // What `if` itself found is never an error: it only decides whether
    // `then` applies.
    if (!Object.hasOwn(schema, 'then') || evaluate(condition, value, place).length > 0) return []
    return evaluate(schema.then, value, place)
  },

  then() {
    return [] // applied by `if`
  },

  oneOf(options, value, schema, place) {
    const results = options.map(each => evaluate(each, value, place))
    const passing = results.flatMap((errors, index) => errors.length === 0 ? [index] : [])
    if (passing.length === 1) return []
    if (passing.length === 0) {
      return [{ ...error(place, 'oneOf', `matches none of the ${options.length} options`), causes: results.flat() }]
    }
    return [error(place, 'oneOf', `matches more than one option: ${list(passing)}`)]
  },

  $ref(reference, value, schema, place) {
    const found = resolve(place.registry, reference, place.base)
    // Following the same reference at the same place in the value, while
    // already following it, can only go round forever.
    const visit = `${found.target} at ${place.at || '/'}`
    if (place.refs.has(visit)) throw new Error(`$ref loop: ${visit}`)
    place.refs.add(visit)
    try {
      return evaluate(found.schema, value, { ...place, base: found.base })
    } finally {
      place.refs.delete(visit)
    }
  },
}

/**
 * The schema a `$ref` points to, the id of the document it is in, and its
 * full address — or undefined if there is no such schema. `base` is the id of
 * the document the reference was written in, which a relative one is
 * resolved against. Only JSON Pointer fragments are supported, not anchors.
 */
function resolve(registry, reference, base) {
  const url = new URL(reference, base)
  const fragment = decodeURIComponent(url.hash.slice(1))
  const id = withoutFragment(url.href)
  if (!registry.has(id) || (fragment !== '' && !fragment.startsWith('/'))) return undefined

  let schema = registry.get(id)
  for (const token of fragment.split('/').slice(1)) {
    const key = token.replaceAll('~1', '/').replaceAll('~0', '~')
    if (schema === null || typeof schema !== 'object' || !Object.hasOwn(schema, key)) return undefined
    schema = schema[key]
  }
  return { schema, base: id, target: `${id}#${fragment}` }
}

function withoutFragment(id) {
  const url = new URL(id)
  url.hash = ''
  return url.href
}

/**
 * The JSON type of a value, as JSON Schema names them.
 *
 * `typeof` is no use on its own: it calls an array an object and it calls
 * null an object too, and both of those are distinct types in JSON Schema.
 */
function jsonType(value) {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

/**
 * Whether two JSON values are the same value. Objects are equal whatever the
 * order of their keys; 1 and "1" are not equal; nor are [] and {}.
 */
function equal(a, b) {
  const type = jsonType(a)
  if (type !== jsonType(b)) return false
  if (type === 'array') {
    return a.length === b.length && a.every((item, index) => equal(item, b[index]))
  }
  if (type === 'object') {
    const keys = Object.keys(a)
    return keys.length === Object.keys(b).length &&
      keys.every(key => Object.hasOwn(b, key) && equal(a[key], b[key]))
  }
  return a === b
}

/**
 * The length of a string in characters. `.length` counts UTF-16 code units,
 * so it calls an emoji two characters; spreading the string counts code points.
 */
function characters(string) {
  return [...string].length
}

/** A key escaped for use in a JSON Pointer: `~` and `/` are special there. */
function escape(key) {
  return key.replaceAll('~', '~0').replaceAll('/', '~1')
}

/** Two or more items as English: 0, 1 → "0 and 1"; 0, 1, 2 → "0, 1 and 2". */
function list(items) {
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

/** An RFC 3339 full-date: YYYY-MM-DD, and a day that month actually has. */
function isDate(string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(string)
  if (!match) return false
  const [year, month, day] = match.slice(1).map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return month >= 1 && month <= 12 && day >= 1 && day <= lengths[month - 1]
}

/** A regular expression the browser can compile, with the same flag `pattern` uses. */
function isRegex(string) {
  try {
    new RegExp(string, 'u')
    return true
  } catch {
    return false
  }
}
