// Returning to a screen, drawn by src/adapters/dom.js: a date is changed, and
// the vehicle it's for comes back with it in words, with only the first
// screen behind it, and with no sheet left over it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { CHROME, launch } from '../tools/chrome.js'
import { serving } from './serving.js'

const typed = key => ({ lookup: { table: 'dates', key, normalise: ['uppercase', 'remove-spaces'] } })
const field = (name, label) => ({ type: 'text-field', attributes: { label }, name, validation: [{ rule: 'required', message: `Enter a ${name}` }] })
const back = title => ({ type: 'nav-bar', attributes: { title, back: true } })

// Served for this test only, beside the prototypes the bare page is served.
const PROTOTYPE = {
  version: '0',
  id: 'return-test',
  title: 'Returning to a screen',
  start: 'home',
  uses: { dates: '0' },
  derived: { 'typed-day': typed('day'), 'typed-month': typed('month') },
  screens: {
    home: {
      components: [
        { type: 'nav-bar', attributes: { title: 'Home' } },
        { type: 'button', text: 'Your vehicle', action: { go: 'vehicle' } },
      ],
    },
    vehicle: {
      components: [
        back('Vehicle'),
        { type: 'text', text: 'MOT due 14 June 2026', when: { missing: 'mot-day' } },
        { type: 'text', text: 'MOT due {{ mot-day }} {{ mot-month }} {{ mot-year }}', when: { present: 'mot-day' } },
        // Enough to scroll, with the buttons at the end.
        ...Array.from({ length: 30 }, (_, index) => ({ type: 'text', text: `Fact ${index + 1}` })),
        { type: 'button', text: 'Change the date', action: { go: 'edit' } },
        { type: 'button', text: 'Change it in a sheet', action: { go: 'edit', history: 'present' } },
      ],
    },
    edit: {
      components: [
        back('Edit'), field('day', 'Day'), field('month', 'Month'), field('year', 'Year'),
        { type: 'button', text: 'Continue', action: 'submit' },
      ],
      next: [
        { when: { missing: 'typed-month.month' }, error: { field: 'month', message: 'MOT date must be a real date' } },
        { set: { 'mot-day': 'typed-day.day', 'mot-month': 'typed-month.month', 'mot-year': 'year' }, go: 'sure' },
      ],
    },
    sure: {
      components: [back('Check'), { type: 'button', text: 'Save', action: { go: 'vehicle', history: 'return' } }],
    },
  },
}

const SEEN = `(() => {
  const app = document.getElementById('app')
  return {
    title: app.querySelector('govuk-app-screen:not([slot="behind"]) govuk-app-nav-bar').getAttribute('title'),
    due: app.innerText.match(/MOT due .*/)?.[0],
    error: app.innerText.includes('MOT date must be a real date'),
    sheet: app.querySelector('govuk-app-sheet') !== null,
    scrolled: Math.max(...[...app.querySelectorAll('*')].map(element => element.scrollTop)),
    focus: document.activeElement === document.body,
  }
})()`

test('in a browser, returning to a screen shows it from its top, with what\'s changed, and going back leaves it', { skip: !existsSync(CHROME) && 'Chrome isn\'t installed' }, async () => {
  const served = await serving(PROTOTYPE)
  const { page, close } = await launch()
  const seen = () => page.evaluate(SEEN)
  const type = values => page.evaluate(`for (const [name, value] of Object.entries(${JSON.stringify(values)})) {
    const field = document.querySelector('#app input[name="' + name + '"]')
    field.value = value
    field.dispatchEvent(new Event('input', { bubbles: true }))
  }`)
  const goBack = async () => {
    await page.evaluate(`document.querySelector('govuk-app-screen:not([slot="behind"]) govuk-app-nav-bar button[name="back"]').click()`)
    await page.settle()
  }
  try {
    await page.open(served.url)
    await page.tap('Your vehicle')
    assert.equal((await seen()).due, 'MOT due 14 June 2026')

    await page.tap('Change the date')
    await type({ day: '03', month: 'Movember', year: '2027' })
    await page.tap('Continue')
    assert.equal((await seen()).error, true)
    await type({ month: 'nov' })
    await page.tap('Continue')
    await page.tap('Save')
    assert.deepEqual(await seen(), { title: 'Vehicle', due: 'MOT due 3 November 2027', error: false, sheet: false, scrolled: 0, focus: true })
    await goBack()
    assert.equal((await seen()).title, 'Home', 'one back from the vehicle is the first screen')

    // From a sheet over it, which closes.
    await page.tap('Your vehicle')
    await page.tap('Change it in a sheet')
    assert.equal((await seen()).sheet, true)
    await type({ day: '19', month: '11', year: '2027' })
    await page.tap('Continue')
    assert.equal((await seen()).sheet, true)
    await page.tap('Save')
    assert.deepEqual(await seen(), { title: 'Vehicle', due: 'MOT due 19 November 2027', error: false, sheet: false, scrolled: 0, focus: true })
    await goBack()
    assert.equal((await seen()).title, 'Home')
  } finally {
    await close()
    await served.close()
  }
})
