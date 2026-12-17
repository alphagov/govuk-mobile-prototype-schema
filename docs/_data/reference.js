import { readFileSync } from 'node:fs'

// The schema a prototype is written to, as tables: each definition in the
// hand-written schemas, with what it's for and, for an object, each of its
// properties. The components' own definitions are generated, and have pages
// of their own.

const json = path => JSON.parse(readFileSync(path, 'utf8'))

// The prototype first, then what it's made of. components.base.json is what
// every component may have; build.js adds the library's elements to it.
const documents = [
  { file: 'prototype.schema.json', schema: json('schema/0/prototype.schema.json') },
  { file: 'components.schema.json', schema: json('schema/components.base.json') },
  { file: 'common.schema.json', schema: json('schema/0/common.schema.json') },
]

/** A short, readable account of what a schema allows, with links to the definitions it refers to. */
function summary(schema) {
  if (schema === true) return 'anything'
  if (schema.$ref) {
    const name = schema.$ref.split('/').at(-1)
    if (schema.$ref.endsWith('/attributes')) return 'the screen\'s attributes'
    if (name === 'component') return '<a class="govuk-link" href="/guide/screens/#components">a component</a>'
    return `<a class="govuk-link" href="#${name}">${name}</a>`
  }
  if ('const' in schema) return `<code>${JSON.stringify(schema.const)}</code>`
  if (schema.enum) return `one of ${schema.enum.map(value => `<code>${JSON.stringify(value)}</code>`).join(', ')}`
  if (schema.oneOf) return schema.oneOf.map(summary).join(', or ')
  // A list whose items depend on something else, such as a screen's
  // components on whether it's a story, says so in its description.
  if (schema.type === 'array') return schema.items ? `a list of ${summary(schema.items)}` : 'a list'
  if (schema.type === 'object' && schema.additionalProperties && typeof schema.additionalProperties === 'object') {
    return `names, each to ${summary(schema.additionalProperties)}`
  }
  if (schema.type === 'object' && schema.properties) {
    return `an object with ${Object.keys(schema.properties).map(name => `<code>${name}</code>`).join(', ')}`
  }
  if (schema.type === 'string') return 'text'
  if (schema.type) return schema.type
  return 'see the description'
}

function definition(name, schema) {
  const properties = Object.entries(schema.properties ?? {})
    .filter(([, property]) => property !== true)
    .map(([property, value]) => ({
      name: property,
      summary: summary(value),
      required: (schema.required ?? []).includes(property),
      description: value.description,
    }))
  return {
    name,
    description: schema.description,
    // An object's properties are its table; anything else is summed up in a line.
    properties,
    summary: properties.length ? undefined : summary(schema),
  }
}

export default function () {
  return documents.map(({ file, schema }) => ({
    file,
    title: schema.title,
    description: schema.description,
    definitions: [
      ...(schema.properties ? [definition(schema.title.toLowerCase(), schema)] : []),
      ...Object.entries(schema.$defs ?? {}).map(([name, value]) => definition(name, value)),
    ],
  }))
}
