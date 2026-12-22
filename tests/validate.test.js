import { test, describe } from 'node:test'
import assert from 'node:assert/strict'

import { createValidator } from '../src/domain/validate.js'

// The validator interprets a JSON Schema document. These tests give it tiny
// hand-written schemas rather than the real prototype schema, so that a failure
// here means the interpreter is wrong and never that the prototype schema is.
// The real schema is tested separately, against real journeys, in schema.test.js.

const ID = 'https://example.invalid/test'

/** Every error `value` has against `schema`, which is given the id above. */
function check(schema, value) {
  return createValidator([{ $id: ID, ...schema }])(ID, value)
}

describe('type', () => {
  test('a value of the declared type is valid', () => {
    assert.deepEqual(check({ type: 'object' }, {}), [])
  })

  test('a value of the wrong type is reported with where, which check, and both types', () => {
    assert.deepEqual(check({ type: 'object' }, []), [
      { at: '', keyword: 'type', message: 'expected object, got array' },
    ])
  })

  test('null is its own type, not an object', () => {
    assert.deepEqual(check({ type: 'object' }, null), [
      { at: '', keyword: 'type', message: 'expected object, got null' },
    ])
  })

  test('an integer is a number with no fractional part', () => {
    assert.deepEqual(check({ type: 'integer' }, 7), [])
    assert.deepEqual(check({ type: 'integer' }, 7.5), [
      { at: '', keyword: 'type', message: 'expected integer, got number' },
    ])
  })

  test('an integer is also a number', () => {
    assert.deepEqual(check({ type: 'number' }, 7), [])
  })
})

describe('loading schemas', () => {
  test('refuses a keyword it does not implement, rather than ignoring it', () => {
    // An ignored keyword is a check that silently never happens. A misspelt
    // one — `requried` — is the same thing, so it is refused the same way.
    assert.throws(
      () => check({ properties: { a: { requried: ['b'] } } }, {}),
      { message: `unsupported keyword "requried" at ${ID}#/properties/a` },
    )
  })

  test('looks for unsupported keywords in every schema inside a schema', () => {
    for (const [schema, where] of [
      [{ items: { requried: [] } }, '/items'],
      [{ allOf: [true, { requried: [] }] }, '/allOf/1'],
      [{ $defs: { a: { if: { requried: [] } } } }, '/$defs/a/if'],
    ]) {
      assert.throws(() => check(schema, {}), { message: `unsupported keyword "requried" at ${ID}#${where}` })
    }
  })

  test('refuses something that is neither an object nor true or false where a schema should be', () => {
    assert.throws(() => check({ properties: { a: 1 } }, {}), { message: `not a schema at ${ID}#/properties/a` })
  })

  test('refuses an anchor, which is not supported, rather than reading it as the whole document', () => {
    assert.throws(() => check({ $ref: '#name' }, {}), { message: `$ref "#name" at ${ID}# does not resolve` })
  })

  test('accepts the keywords that describe a schema rather than check anything', () => {
    const schema = {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      title: 't', description: 'd', default: 1, $defs: {},
    }
    assert.deepEqual(check(schema, 'anything'), [])
  })

  test('refuses a type that is not one of the seven, including a list of types', () => {
    // Lists of types are valid JSON Schema, but none of our schemas use one.
    assert.throws(() => check({ type: 'int' }, 1), { message: `unsupported type "int" at ${ID}#` })
    assert.throws(() => check({ type: ['string', 'null'] }, 1), { message: `unsupported type ["string","null"] at ${ID}#` })
  })

  test('refuses a schema document with no $id, because nothing could refer to it', () => {
    assert.throws(() => createValidator([{ type: 'object' }]), { message: 'a schema document needs an $id' })
  })

  test('refuses an $id anywhere but the top of a document', () => {
    assert.throws(
      () => check({ properties: { a: { $id: 'https://example.invalid/other' } } }, {}),
      { message: `$id is only supported at the top of a document, found at ${ID}#/properties/a` },
    )
  })

  test('refuses a $ref that leads nowhere when loading, not when validating', () => {
    assert.throws(
      () => check({ properties: { a: { $ref: '#/$defs/missing' } } }, {}),
      { message: `$ref "#/$defs/missing" at ${ID}#/properties/a does not resolve` },
    )
  })

  test('refuses to validate against a schema it was not given', () => {
    assert.throws(
      () => createValidator([{ $id: ID }])('https://example.invalid/other', {}),
      { message: 'no schema at https://example.invalid/other' },
    )
  })
})

describe('boolean schemas', () => {
  test('true accepts anything and false accepts nothing', () => {
    assert.deepEqual(check({ properties: { a: true } }, { a: 1 }), [])
    assert.deepEqual(check({ properties: { a: false } }, { a: 1 }), [
      { at: '/a', keyword: 'false', message: 'is not allowed' },
    ])
  })
})

describe('objects', () => {
  test('each property is checked against its own schema, at its own location', () => {
    assert.deepEqual(check({ properties: { a: { type: 'string' } } }, { a: 1 }), [
      { at: '/a', keyword: 'type', message: 'expected string, got number' },
    ])
  })

  test('a location escapes / and ~ in keys, as JSON Pointer requires', () => {
    const schema = { properties: { 'a/b': { type: 'string' }, 'c~d': { type: 'string' } } }
    assert.deepEqual(check(schema, { 'a/b': 1, 'c~d': 1 }).map(e => e.at), ['/a~1b', '/c~0d'])
  })

  test('object keywords ignore values that are not objects', () => {
    assert.deepEqual(check({ properties: { a: false }, required: ['a'], minProperties: 1 }, [1]), [])
  })

  test('a missing required property is reported at the object, by name', () => {
    assert.deepEqual(check({ required: ['a', 'b'] }, { a: 1 }), [
      { at: '', keyword: 'required', message: 'missing required property "b"' },
    ])
  })

  test('additionalProperties: false reports each unexpected property by name', () => {
    const schema = { properties: { a: true }, additionalProperties: false }
    assert.deepEqual(check(schema, { a: 1, b: 2, c: 3 }), [
      { at: '', keyword: 'additionalProperties', message: 'unexpected property "b"' },
      { at: '', keyword: 'additionalProperties', message: 'unexpected property "c"' },
    ])
  })

  test('additionalProperties as a schema checks every property not listed', () => {
    const schema = { properties: { a: true }, additionalProperties: { type: 'string' } }
    assert.deepEqual(check(schema, { a: 1, b: 2 }), [
      { at: '/b', keyword: 'type', message: 'expected string, got number' },
    ])
  })

  test('a property named after something on every JS object is still just a property', () => {
    // JSON.parse makes "__proto__" and "constructor" ordinary keys. Looking them
    // up carelessly finds Object.prototype instead, and treats them as listed.
    const value = JSON.parse('{"__proto__": 1, "constructor": 2}')
    assert.deepEqual(check({ properties: {}, additionalProperties: false }, value), [
      { at: '', keyword: 'additionalProperties', message: 'unexpected property "__proto__"' },
      { at: '', keyword: 'additionalProperties', message: 'unexpected property "constructor"' },
    ])
    assert.deepEqual(check({ required: ['toString'] }, {}), [
      { at: '', keyword: 'required', message: 'missing required property "toString"' },
    ])
  })

  test('propertyNames checks each key, and reports at the object which key failed', () => {
    const schema = { propertyNames: { pattern: '^[a-z]+$' } }
    assert.deepEqual(check(schema, { good: 1, Bad: 2 }), [
      { at: '', keyword: 'pattern', message: 'property name "Bad" does not match the pattern ^[a-z]+$' },
    ])
  })

  test('minProperties and maxProperties count the keys', () => {
    assert.deepEqual(check({ minProperties: 1 }, {}), [
      { at: '', keyword: 'minProperties', message: 'has fewer than 1 properties' },
    ])
    assert.deepEqual(check({ maxProperties: 1 }, { a: 1, b: 2 }), [
      { at: '', keyword: 'maxProperties', message: 'has more than 1 properties' },
    ])
    assert.deepEqual(check({ minProperties: 1, maxProperties: 1 }, { a: 1 }), [])
  })

  test('dependentRequired: having one property means needing others', () => {
    const schema = { dependentRequired: { set: ['go'] } }
    assert.deepEqual(check(schema, {}), [])
    assert.deepEqual(check(schema, { go: 'x' }), [])
    assert.deepEqual(check(schema, { set: {}, go: 'x' }), [])
    assert.deepEqual(check(schema, { set: {} }), [
      { at: '', keyword: 'dependentRequired', message: 'has "set", so needs "go"' },
    ])
  })
})

describe('arrays', () => {
  test('items checks every item, at its index', () => {
    assert.deepEqual(check({ items: { type: 'string' } }, ['a', 1, 'b', 2]), [
      { at: '/1', keyword: 'type', message: 'expected string, got number' },
      { at: '/3', keyword: 'type', message: 'expected string, got number' },
    ])
  })

  test('minItems counts the items', () => {
    assert.deepEqual(check({ minItems: 1 }, []), [
      { at: '', keyword: 'minItems', message: 'has fewer than 1 items' },
    ])
    assert.deepEqual(check({ minItems: 1 }, [1]), [])
  })

  test('uniqueItems compares by value, ignoring the order of keys', () => {
    assert.deepEqual(check({ uniqueItems: true }, [{ a: 1, b: 2 }, 'x', { b: 2, a: 1 }]), [
      { at: '', keyword: 'uniqueItems', message: 'items 0 and 2 are equal' },
    ])
    assert.deepEqual(check({ uniqueItems: true }, [[1, 2], [2, 1], { a: 1 }, { a: 1, b: 1 }]), [])
  })

  test('uniqueItems tells 1 from "1", and an array from an object', () => {
    assert.deepEqual(check({ uniqueItems: true }, [1, '1', [], {}, null, false, 0]), [])
  })

  test('array keywords ignore values that are not arrays', () => {
    assert.deepEqual(check({ items: false, minItems: 1, uniqueItems: true }, 'x'), [])
  })
})

describe('strings', () => {
  test('minLength and maxLength count characters, not UTF-16 code units', () => {
    // "💩" is one character but two code units, so .length says 2.
    assert.deepEqual(check({ maxLength: 1 }, '💩'), [])
    assert.deepEqual(check({ minLength: 2 }, '💩'), [
      { at: '', keyword: 'minLength', message: 'is shorter than 2 characters' },
    ])
    assert.deepEqual(check({ maxLength: 2 }, 'abc'), [
      { at: '', keyword: 'maxLength', message: 'is longer than 2 characters' },
    ])
  })

  test('pattern matches anywhere in the string unless the pattern is anchored', () => {
    assert.deepEqual(check({ pattern: 'b' }, 'abc'), [])
    assert.deepEqual(check({ pattern: '^b' }, 'abc'), [
      { at: '', keyword: 'pattern', message: 'does not match the pattern ^b' },
    ])
  })

  test('pattern understands characters outside the basic plane', () => {
    assert.deepEqual(check({ pattern: '^.$' }, '💩'), [])
  })

  test('one that\'s too long is only said to be, its pattern not tried', () => {
    const schema = { maxLength: 3, pattern: '^(a\\.)*a$' }
    const long = [{ at: '', keyword: 'maxLength', message: 'is longer than 3 characters' }]
    assert.deepEqual(check(schema, 'a.a'), [])
    assert.deepEqual(check(schema, 'a.b').map(error => error.keyword), ['pattern'])
    assert.deepEqual(check(schema, 'a.bb'), long)
    // However long it is, it's an answer, not a crash.
    assert.deepEqual(check(schema, `${'a.'.repeat(2_500_000)}a`), long)
    // Counted in characters, as maxLength does.
    assert.deepEqual(check(schema, '💩💩💩').map(error => error.keyword), ['pattern'])
  })

  test('string keywords ignore values that are not strings', () => {
    assert.deepEqual(check({ minLength: 5, pattern: '^a$', format: 'date' }, 1), [])
  })

  test('format date accepts real calendar dates only', () => {
    for (const ok of ['2026-11-12', '2024-02-29', '2000-02-29']) {
      assert.deepEqual(check({ format: 'date' }, ok), [], ok)
    }
    for (const bad of ['2026-02-29', '1900-02-29', '2026-13-01', '2026-04-31', '2026-1-1', '12/11/2026', '2026-11-12T00:00:00Z', '２０２６-11-12']) {
      assert.deepEqual(check({ format: 'date' }, bad), [
        { at: '', keyword: 'format', message: 'is not a valid date' },
      ], bad)
    }
  })

  test('format regex accepts what the browser could compile, and nothing else', () => {
    // A prototype's validation rules carry patterns the viewer will run, so one
    // that cannot compile is caught here rather than when someone types.
    assert.deepEqual(check({ format: 'regex' }, '^[A-Z]{2}[0-9]+$'), [])
    assert.deepEqual(check({ format: 'regex' }, '^[A-Z'), [
      { at: '', keyword: 'format', message: 'is not a valid regex' },
    ])
  })

  test('refuses a format it cannot check, rather than letting anything through', () => {
    assert.throws(() => check({ format: 'email' }, 'x'), {
      message: `unsupported format "email" at ${ID}#`,
    })
  })
})

describe('numbers', () => {
  test('minimum and maximum are inclusive', () => {
    const schema = { minimum: 1, maximum: 6 }
    assert.deepEqual(check(schema, 1), [])
    assert.deepEqual(check(schema, 6), [])
    assert.deepEqual(check(schema, 0), [{ at: '', keyword: 'minimum', message: 'is less than 1' }])
    assert.deepEqual(check(schema, 7), [{ at: '', keyword: 'maximum', message: 'is greater than 6' }])
  })

  test('number keywords ignore values that are not numbers', () => {
    assert.deepEqual(check({ minimum: 1 }, '0'), [])
  })
})

describe('const and enum', () => {
  test('const compares by value', () => {
    assert.deepEqual(check({ const: { a: [1] } }, { a: [1] }), [])
    assert.deepEqual(check({ const: '0' }, 0), [
      { at: '', keyword: 'const', message: 'must be "0"' },
    ])
  })

  test('enum lists what was allowed', () => {
    assert.deepEqual(check({ enum: ['a', 'b'] }, 'b'), [])
    assert.deepEqual(check({ enum: ['a', 'b'] }, 'c'), [
      { at: '', keyword: 'enum', message: 'must be one of "a", "b"' },
    ])
  })
})

describe('combining schemas', () => {
  test('allOf reports what each part found, where it found it', () => {
    const schema = { allOf: [{ required: ['a'] }, { properties: { b: { type: 'string' } } }] }
    assert.deepEqual(check(schema, { b: 1 }), [
      { at: '', keyword: 'required', message: 'missing required property "a"' },
      { at: '/b', keyword: 'type', message: 'expected string, got number' },
    ])
  })

  test('if/then applies then only when if matches, and never reports what if found', () => {
    const schema = {
      if: { required: ['type'], properties: { type: { const: 'heading' } } },
      then: { required: ['text'] },
    }
    assert.deepEqual(check(schema, { type: 'body' }), [])
    assert.deepEqual(check(schema, {}), [])
    assert.deepEqual(check(schema, { type: 'heading' }), [
      { at: '', keyword: 'required', message: 'missing required property "text"' },
    ])
  })

  test('oneOf is valid when exactly one option matches', () => {
    assert.deepEqual(check({ oneOf: [{ type: 'string' }, { type: 'number' }] }, 1), [])
  })

  test('oneOf matching nothing reports why each option failed, as causes', () => {
    // The causes are what tell an author which part of a nested value is
    // wrong: "matches none" alone points at the whole action, not the typo.
    const schema = { oneOf: [{ const: 'submit' }, { properties: { history: { enum: ['back'] } }, required: ['history'] }] }
    assert.deepEqual(check(schema, { history: 'forward' }), [
      {
        at: '', keyword: 'oneOf', message: 'matches none of the 2 options',
        causes: [
          { at: '', keyword: 'const', message: 'must be "submit"' },
          { at: '/history', keyword: 'enum', message: 'must be one of "back"' },
        ],
      },
    ])
  })

  test('oneOf matching more than one says which', () => {
    const schema = { oneOf: [{ type: 'number' }, { minimum: 0 }, { type: 'string' }] }
    assert.deepEqual(check(schema, 1), [
      { at: '', keyword: 'oneOf', message: 'matches more than one option: 0 and 1' },
    ])
    assert.deepEqual(check({ oneOf: [true, true, true] }, 1), [
      { at: '', keyword: 'oneOf', message: 'matches more than one option: 0, 1 and 2' },
    ])
  })
})

describe('$ref', () => {
  test('refers within the same document', () => {
    const schema = { $defs: { name: { type: 'string' } }, properties: { a: { $ref: '#/$defs/name' } } }
    assert.deepEqual(check(schema, { a: 1 }), [
      { at: '/a', keyword: 'type', message: 'expected string, got number' },
    ])
  })

  test('refers to another document, relative to this one', () => {
    const validate = createValidator([
      { $id: 'https://example.invalid/0/a.json', properties: { b: { $ref: 'b.json#/$defs/n' } } },
      { $id: 'https://example.invalid/0/b.json', $defs: { n: { type: 'number' } } },
    ])
    assert.deepEqual(validate('https://example.invalid/0/a.json', { b: 'x' }), [
      { at: '/b', keyword: 'type', message: 'expected number, got string' },
    ])
  })

  test('resolves a $ref relative to the document it is written in, not the one that led there', () => {
    const validate = createValidator([
      { $id: 'https://example.invalid/0/a.json', $ref: 'b.json#/$defs/n', $defs: {} },
      { $id: 'https://example.invalid/0/b.json', $defs: { n: { $ref: '#/$defs/m' }, m: { type: 'number' } } },
    ])
    assert.deepEqual(validate('https://example.invalid/0/a.json', 'x'), [
      { at: '', keyword: 'type', message: 'expected number, got string' },
    ])
  })

  test('is checked alongside the keywords next to it', () => {
    const schema = { $defs: { s: { type: 'string' } }, $ref: '#/$defs/s', minLength: 2 }
    assert.deepEqual(check(schema, 'a'), [
      { at: '', keyword: 'minLength', message: 'is shorter than 2 characters' },
    ])
  })

  test('follows pointer escapes in the fragment', () => {
    const schema = { $defs: { 'a/b': { type: 'string' }, 'c d': { type: 'number' } },
      properties: { x: { $ref: '#/$defs/a~1b' }, y: { $ref: '#/$defs/c%20d' } } }
    assert.deepEqual(check(schema, { x: 1, y: 'z' }).map(e => e.message), [
      'expected string, got number', 'expected number, got string',
    ])
  })

  test('can recurse, as a group of components does, as deep as the value goes', () => {
    const schema = { properties: { children: { items: { $ref: '#' } } }, required: ['name'] }
    const value = { name: 'a', children: [{ name: 'b', children: [{}] }] }
    assert.deepEqual(check(schema, value), [
      { at: '/children/0/children/0', keyword: 'required', message: 'missing required property "name"' },
    ])
  })

  test('a $ref that loops without going deeper into the value is a broken schema', () => {
    assert.throws(() => check({ $defs: { a: { $ref: '#/$defs/b' }, b: { $ref: '#/$defs/a' } }, $ref: '#/$defs/a' }, 1),
      { message: `$ref loop: ${ID}#/$defs/a at /` })
  })
})

describe('size', () => {
  test('a value nested too deep is one error, not a crash', () => {
    // Untrusted input can nest arbitrarily deep, and following it would
    // overflow the stack. Real prototypes are nowhere near this deep.
    let value = []
    for (let i = 0; i < 10_000; i++) value = [value]
    const errors = check({ items: { $ref: '#' } }, value)
    assert.equal(errors.length, 1)
    assert.equal(errors[0].keyword, 'depth')
    assert.equal(errors[0].message, 'is nested more than 64 levels deep')
    assert.equal(errors[0].at.split('/').length - 1, 65)
  })

  // What these hold is how much work is done, not how long it takes, so they
  // pass or fail the same on any machine.

  /** `list`, counting each time one of its items is read. */
  function counted(list) {
    const reads = { count: 0 }
    const watched = new Proxy(list, {
      get(target, key) {
        if (typeof key === 'string' && /^\d+$/.test(key)) reads.count++
        return target[key]
      },
    })
    return { watched, reads }
  }

  test('no more than the first 100 errors are returned, with one more to say so', () => {
    const errors = check({ items: { type: 'string' } }, Array(150).fill(1))
    assert.equal(errors.length, 101)
    assert.deepEqual(errors[0], { at: '/0', keyword: 'type', message: 'expected string, got number' })
    assert.deepEqual(errors[99], { at: '/99', keyword: 'type', message: 'expected string, got number' })
    assert.deepEqual(errors[100], { at: '', keyword: 'errors', message: 'has more than 100 errors: these are the first 100' })
  })

  test('exactly 100 errors are all returned, and nothing more', () => {
    const errors = check({ items: { type: 'string' } }, Array(100).fill(1))
    assert.equal(errors.length, 100)
    assert.ok(errors.every(error => error.keyword === 'type'))
  })

  test('a great many errors are no crash', () => {
    // Gathering errors by spreading one list into another overflows the
    // stack once a list is long enough: this many did.
    for (const schema of [{ items: { type: 'string' } }, { items: { allOf: [{ type: 'string' }, { type: 'null' }] } }]) {
      assert.equal(check(schema, Array(200_000).fill(1)).length, 101)
    }
    const keys = Object.fromEntries(Array.from({ length: 200_000 }, (_, index) => [`k${index}`, 1]))
    assert.equal(check({ additionalProperties: false }, keys).length, 101)
    assert.equal(check({ additionalProperties: { type: 'string' } }, keys).length, 101)
    assert.equal(check({ propertyNames: { maxLength: 1 } }, keys).length, 101)
  })

  test('a key longer than 100 characters is cut short wherever an error shows it', () => {
    const long = 'k'.repeat(100_000)
    const cut = `${'k'.repeat(100)}…`
    assert.deepEqual(check({ additionalProperties: { type: 'string' } }, { [long]: 1 }), [
      { at: `/${cut}`, keyword: 'type', message: 'expected string, got number' },
    ])
    assert.deepEqual(check({ additionalProperties: false }, { [long]: 1 }), [
      { at: '', keyword: 'additionalProperties', message: `unexpected property "${cut}"` },
    ])
    assert.deepEqual(check({ propertyNames: { maxLength: 5 } }, { [long]: 1 }), [
      { at: '', keyword: 'maxLength', message: `property name "${cut}" is longer than 5 characters` },
    ])
    // One of 100 is shown whole, counted in characters, never half of one.
    const at = key => check({ additionalProperties: false }, { [key]: 1 })[0].message
    assert.equal(at('💩'.repeat(100)), `unexpected property "${'💩'.repeat(100)}"`)
    assert.equal(at('💩'.repeat(101)), `unexpected property "${'💩'.repeat(100)}…"`)
  })

  test('it stops looking once it has more errors than it returns', () => {
    const { watched, reads } = counted(Array(10_000).fill(1))
    assert.equal(check({ items: { type: 'string' } }, watched).length, 101)
    assert.equal(reads.count, 101)
  })

  test('stopping early changes no answer', () => {
    const wrong = Array(500).fill(1)
    // An option with more errors than are returned is still an option that failed…
    assert.deepEqual(check({ oneOf: [{ items: { type: 'string' } }, { type: 'array' }] }, wrong), [])
    assert.equal(check({ oneOf: [{ items: { type: 'string' } }, { type: 'object' }] }, wrong)[0].keyword, 'oneOf')
    // …and so is an `if`.
    assert.deepEqual(check({ if: { items: { type: 'string' } }, then: false }, wrong), [])
  })

  test('uniqueItems reads each item once, however many there are', () => {
    // Comparing every pair reads each item once for every other.
    const names = Array.from({ length: 2_000 }, (_, index) => `name-${index}`)
    const { watched, reads } = counted(names)
    assert.deepEqual(check({ uniqueItems: true }, watched), [])
    assert.equal(reads.count, 2_000)

    const twice = counted([...names, 'name-7'])
    assert.deepEqual(check({ uniqueItems: true }, twice.watched), [
      { at: '', keyword: 'uniqueItems', message: 'items 7 and 2000 are equal' },
    ])
  })

  test('uniqueItems reads compound items once too', () => {
    const { watched, reads } = counted(Array.from({ length: 2_000 }, (_, index) => ({ name: index, in: [index] })))
    assert.deepEqual(check({ uniqueItems: true }, watched), [])
    assert.equal(reads.count, 2_000)
  })

  test('uniqueItems rejects an item nested too deep, and doesn\'t follow it', () => {
    const deep = () => {
      let value = []
      for (let i = 0; i < 100_000; i++) value = [value]
      return value
    }
    assert.deepEqual(check({ uniqueItems: true }, [deep(), deep()]), [
      { at: '/0', keyword: 'depth', message: 'is nested more than 64 levels deep' },
    ])
  })
})
