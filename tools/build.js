// Builds what's generated from the component library:
//
//   schema/0/components.schema.json   schema/components.base.json, plus a
//                                     schema for each of the library's elements,
//                                     and of the proposed ones in components/,
//                                     made from its own definition
//
// `npm run build` after moving the library's pin. tests/schema.test.js fails if
// what's committed isn't what this builds.

import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const LIBRARY = 'node_modules/govuk-mobile-prototype-components/src/components'
// Components proposed for the library, which prototypes can use before they
// join it: written as the library's are, with a definition marked proposed.
const PROPOSED = 'components'
const OUTPUT = 'schema/0/components.schema.json'

const json = path => JSON.parse(readFileSync(path, 'utf8'))

/** Every component's definition in the installed library, by folder. */
export function libraryDefinitions(directory = LIBRARY) {
  return readdirSync(directory)
    .filter(folder => existsSync(join(directory, folder, `${folder}.json`)))
    .sort()
    .map(folder => json(join(directory, folder, `${folder}.json`)))
}

/** The name a prototype writes for an element: grouped-list-row for <govuk-app-grouped-list-row>. */
const typeOf = element => element.replace(/^govuk-app-/, '')

/**
 * The schema a prototype is checked against: the base, with a schema for each
 * of the library's elements, made from its definition, and `component`, any of
 * the library's components or a group. A part, such as a grouped list's row,
 * goes only where a definition says it may.
 */
export function componentSchema(base, definitions) {
  const elements = new Map()
  for (const definition of definitions) {
    elements.set(typeOf(definition.element), { description: definition.purpose, inputs: definition.inputs })
    for (const [element, part] of Object.entries(definition.inputs.parts ?? {})) {
      elements.set(typeOf(element), { description: part.description, inputs: part })
    }
  }
  for (const type of elements.keys()) {
    if (Object.hasOwn(base.$defs, type)) throw new Error(`The library's ${type} has the same name as the base schema's own`)
  }
  const named = definitions.map(definition => definition.element)
  const twice = named.find((element, index) => named.indexOf(element) !== index)
  if (twice) throw new Error(`${twice} is defined twice: a proposed component has the same name as one in the library`)
  const components = [...definitions.map(definition => typeOf(definition.element)), 'group', 'custom']

  // What may go inside each element that takes only some, with a group of
  // the same, so a group, such as one with `each`, can go wherever its
  // children could.
  const contents = {}
  const generated = Object.fromEntries([...elements].map(([type, element]) => [type, elementSchema(type, element, base.$defs.group, contents)]))
  return {
    ...base,
    $defs: { component: choice('One building block on a screen, from the component library. `type` says which.', components), ...generated, ...contents, ...base.$defs },
  }
}

/**
 * A component of one of `types`, checked as the one its `type` names, by the
 * definition of that name, or of the name `refs` gives it instead.
 *
 * Each `if` holds only for an object. Without that, something that isn't
 * one, such as a number, would have no `type` to rule any definition out, be
 * checked against them all, and be told it isn't an object once for each.
 */
function choice(description, types, refs = {}) {
  return {
    description,
    type: 'object',
    required: ['type'],
    properties: { type: { enum: types } },
    allOf: types.map(type => ({
      if: { type: 'object', required: ['type'], properties: { type: { const: type } } },
      then: { $ref: `#/$defs/${refs[type] ?? type}` },
    })),
  }
}

/**
 * Adds to `contents` what may go inside `type`: one of `types`, or a group of
 * the same. Returns the name it's defined under.
 */
function contentsOf(type, types, group, contents) {
  const name = `inside-${type}`
  const groupName = `group-inside-${type}`
  contents[name] = choice(`One of what may go inside ${type}, or a group of them.`, [...types, 'group'], { group: groupName })
  contents[groupName] = {
    ...group,
    description: `${group.description} Inside ${type}, it holds only what ${type} may.`,
    properties: { ...group.properties, children: { ...group.properties.children, items: { $ref: `#/$defs/${name}` } } },
  }
  return name
}

/**
 * What a prototype may write for one element, from what its definition says
 * it reads and holds.
 *
 * Its `name` is the engine's, which a field's value is kept under, when it's
 * a control's: when the element also reads a `value` or an `href`, as a
 * field, a button or a link does. Otherwise it's an attribute like any other,
 * such as an address's person's name.
 */
function elementSchema(type, { description, inputs }, group, contents) {
  const reads = Object.keys(inputs.attributes)
  const control = reads.includes('name') && (reads.includes('value') || reads.includes('href'))
  const attributes = Object.entries(inputs.attributes).filter(([name]) => !(control && name === 'name'))
  const properties = {
    type: { const: type },
    when: { $ref: '#/$defs/when' },
    note: { $ref: '#/$defs/note' },
    slot: { description: 'The slot of the component it\'s inside that it goes in, such as footer.', $ref: 'common.schema.json#/$defs/identifier' },
  }
  const required = ['type']

  if (attributes.length > 0) {
    properties.attributes = {
      description: 'Its attributes, as the component library defines them.',
      type: 'object',
      properties: Object.fromEntries(attributes.map(([name, attribute]) => [name, attributeSchema(attribute)])),
      additionalProperties: false,
    }
    const needed = attributes.filter(([, attribute]) => attribute.required).map(([name]) => name)
    if (needed.length > 0) {
      properties.attributes.required = needed
      required.push('attributes')
    }
  }

  const { text, inline, elements, slots } = inputs.contains
  if (text && !inline) properties.text = { description: 'What goes between its tags.', $ref: 'common.schema.json#/$defs/text' }
  if (text && inline) {
    properties.text = {
      description: 'What goes between its tags: text, or a list of text and the elements that can go around a few words of it, such as strong.',
      oneOf: [
        { $ref: 'common.schema.json#/$defs/text' },
        { type: 'array', items: { oneOf: [{ $ref: 'common.schema.json#/$defs/text' }, choice(`Inline in ${type}'s text.`, inline.map(typeOf))] }, minItems: 1 },
      ],
    }
  }

  const children = [elements, ...Object.values(slots ?? {})].filter(Boolean)
  if (children.length > 0) {
    properties.children = {
      description: 'What goes inside it, in order.',
      type: 'array',
      items: children.includes('any')
        ? { $ref: '#/$defs/component' }
        : { $ref: `#/$defs/${contentsOf(type, [...new Set(children.flat().map(typeOf))], group, contents)}` },
      minItems: 1,
    }
  }

  if (reads.includes('href') || control) properties.action = { $ref: '#/$defs/action' }
  if (control && attributes.length > 0) {
    properties.chosen = {
      description: 'For one of several choices with the same name, each with its own value: the attributes it has when it is the one chosen, such as selected, and not otherwise.',
      type: 'object',
      properties: properties.attributes.properties,
      additionalProperties: false,
      minProperties: 1,
    }
  }
  if (control) {
    properties.name = { description: 'What it holds is kept under this name, for the rest of the journey to use.', $ref: 'common.schema.json#/$defs/identifier' }
    properties.validation = { $ref: '#/$defs/validation' }
  }

  return { description, type: 'object', properties, required, additionalProperties: false }
}

/** What an attribute may be: text that can include values, true or false, or one of its values. */
function attributeSchema({ type, values, description }) {
  if (type === 'boolean') return { description, type: 'boolean' }
  if (type === 'enum') return { description, enum: values }
  return { description, $ref: 'common.schema.json#/$defs/text' }
}

/** What `npm run build` writes. */
export function outputs() {
  const schema = componentSchema(json('schema/components.base.json'), [...libraryDefinitions(), ...libraryDefinitions(PROPOSED)])
  return { [OUTPUT]: `${JSON.stringify(schema, null, 2)}\n` }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [path, contents] of Object.entries(outputs())) writeFileSync(path, contents)
}
