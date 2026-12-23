// A date typed as a day, a month and a year, shown as GOV.UK writes dates.
// The language needs nothing for it but the bank's dates table: what's typed
// for the day and the month are each looked up, as a postcode is.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { SCHEMA_FILES, TABLES, checkPrototype, checkTables, createChecker } from '../src/domain/check.js'
import { start, view, change, press } from '../src/domain/journey.js'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
const { validate, validateTable } = createChecker(SCHEMA_FILES.map(name => read(`schema/0/${name}.schema.json`)))
const tables = Object.fromEntries(TABLES.map(name => [name, read(`bank/${name}.json`)]))

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const typed = key => ({ lookup: { table: 'dates', key, normalise: ['uppercase', 'remove-spaces'] } })
const field = (name, label) => ({ type: 'text-field', attributes: { label }, name, validation: [{ rule: 'required', message: `Enter a ${name}` }] })
const prototype = {
  version: '0', id: 'renewal', title: 'Renewal', start: 'edit',
  uses: { dates: '0' },
  derived: { 'typed-day': typed('day'), 'typed-month': typed('month') },
  screens: {
    edit: {
      components: [field('day', 'Day'), field('month', 'Month'), field('year', 'Year'), { type: 'button', text: 'Save', action: 'submit' }],
      next: [
        { when: { missing: 'typed-day.day' }, error: { field: 'day', message: 'Date must be a real date' } },
        { when: { missing: 'typed-month.month' }, error: { field: 'month', message: 'Date must be a real date' } },
        { go: 'done' },
      ],
    },
    done: { components: [{ type: 'text', text: '{{ typed-day.day }} {{ typed-month.month }} {{ year }}' }] },
  },
}
const journey = { prototype, tables }

/** What's on the screen once a day, a month and a year have been typed and submitted. */
function submitted(day, month, year = '2027') {
  let state = start(prototype)
  for (const [name, value] of Object.entries({ day, month, year })) state = change(state, name, value)
  return view(journey, press(journey, state, 'submit'))
}
const shown = (...date) => submitted(...date).components[0].text
/** The fields with an error shown against them, which is the only one there is. */
const refused = (...date) => submitted(...date).components.filter(component => component.error === 'Date must be a real date').map(component => component.name)

test('the prototype, and the table, pass the checks', () => {
  assert.deepEqual(checkPrototype(prototype, validate), [])
  assert.deepEqual(checkTables(prototype, tables, validateTable), [])
})

test('a date typed in numbers is shown in words', () => {
  assert.equal(shown('19', '11', '2027'), '19 November 2027')
})

test('every day and month there is, with or without a 0 in front', () => {
  for (let day = 1; day <= 31; day++) {
    for (const written of [String(day), String(day).padStart(2, '0')]) assert.equal(shown(written, '1'), `${day} January 2027`, written)
  }
  for (const [index, month] of MONTHS.entries()) {
    for (const written of [String(index + 1), String(index + 1).padStart(2, '0')]) assert.equal(shown('14', written), `14 ${month} 2027`, written)
  }
})

test('a month can be a word, whole or shortened, in capitals or not', () => {
  for (const month of MONTHS) {
    for (const written of [month, month.slice(0, 3)]) {
      for (const cased of [written, written.toUpperCase(), written.toLowerCase(), ` ${written} `]) assert.equal(shown('3', cased), `3 ${month} 2027`, cased)
    }
  }
  assert.equal(shown('3', 'Sept'), '3 September 2027')
})

test('a day or a month there isn\'t can be refused, with an error against its field', () => {
  for (const day of ['0', '00', '32', '003', '-1', '1.5', 'first', 'May', 'constructor', '__proto__']) assert.deepEqual(refused(day, '11'), ['day'], day)
  for (const month of ['0', '13', '31', 'Movember', 'No', 'constructor', '__proto__']) assert.deepEqual(refused('19', month), ['month'], month)
})

test('a part that\'s missing, or isn\'t one, shows nothing, not what was typed', () => {
  const j = { ...journey, prototype: { ...prototype, start: 'done' } }
  const text = inputs => view(j, Object.entries(inputs).reduce((state, [name, value]) => change(state, name, value), start(j.prototype))).components[0].text
  assert.equal(text({}), '  ')
  assert.equal(text({ day: '19', year: '2027' }), '19  2027')
  assert.equal(text({ day: '19', month: 'Movember', year: '2027' }), '19  2027')
})

test('the day and the month are looked up apart, so a day its month hasn\'t got is shown as it was typed', () => {
  assert.equal(shown('31', '2'), '31 February 2027')
})
