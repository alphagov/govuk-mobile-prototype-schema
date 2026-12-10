// The bare page's composition root: it loads a prototype, checks it, and runs
// it through the journey, drawn in the phone by the component library. No
// notes, looks or offline: the viewer people use is
// govuk-mobile-prototype-system's, which wires the same engine in its own
// page. This one is for this repository's tests, `npm run compare`, and the
// docs' examples.

import '../node_modules/govuk-mobile-prototype-components/src/frame/frame.js'
import '../src/adapters/components.js'

import { createChecker } from '../src/domain/check.js'
import { openPrototype } from '../src/use-cases/open-prototype.js'
import { runJourney } from '../src/use-cases/run-journey.js'
import { loadPrototype, loadSchemas, loadTable } from '../src/adapters/load.js'
import { createSandbox } from '../src/adapters/sandbox.js'
import { createDisplay } from '../src/adapters/dom.js'

const notice = document.getElementById('notice')
const query = new URLSearchParams(location.search)

/** Says something over the phone: a link that would have left, or why it can't be shown. */
function say(...lines) {
  notice.replaceChildren(...lines)
  notice.hidden = false
}

const { validate, validateTable } = createChecker(await loadSchemas(fetch))

const id = query.get('prototype') ?? 'app'
const { prototype, tables, errors } = await openPrototype(id, {
  load: id => loadPrototype(fetch, id),
  validate,
  loadTable: name => loadTable(fetch, name),
  validateTable,
})
if (errors) {
  say(`This prototype can't be shown:`, ...errors.map(error => {
    const line = document.createElement('code')
    line.className = 'viewer-notice__error'
    line.textContent = error
    return line
  }))
  throw new Error(`The prototype "${id}" can't be shown`)
}
document.title = `${prototype.title} – Prototype viewer`

// The prototype's custom components, each in a sandboxed frame, with the
// library's foundation so they look like the app.
const LIBRARY = '../node_modules/govuk-mobile-prototype-components/src/foundation/'
const text = url => fetch(url).then(response => response.text())
const sandbox = prototype['custom-components'] && createSandbox(document, {
  // Each is in the prototype, as text, which opening it has checked.
  load: component => prototype['custom-components'][component],
  runtime: await text('sandbox/runtime.js'),
  styles: await Promise.all(['tokens.css', 'base.css'].map(file => text(LIBRARY + file))),
  scheme: () => document.getElementById('app').getAttribute('colour-scheme') ?? undefined,
  stopped: (component, why) => say(`The component "${component}" was stopped: ${why}.`),
})

// The display hands what the person does to the journey, which only exists
// once it has a display to show its first screen on.
let journey
const show = createDisplay(document.getElementById('app'), {
  journey: {
    press: action => journey.press(action),
    back: () => journey.back(),
    change: (name, value) => journey.change(name, value),
    choose: (name, value) => journey.choose(name, value),
  },
  // A link out of the prototype goes nowhere: say where it would have gone.
  leave: url => say(`This would open ${url}`),
  frame: document.querySelector('govuk-prototype-frame'),
  sandbox,
})

// ?screen= opens it on that screen, such as one of several states of a
// screen, to look at.
const screen = query.get('screen') ?? undefined
if (screen !== undefined && !Object.hasOwn(prototype.screens, screen)) {
  say(`This prototype has no screen called "${screen}"`)
  throw new Error(`No screen called "${screen}"`)
}
journey = runJourney({ prototype, tables, screen }, { show })
