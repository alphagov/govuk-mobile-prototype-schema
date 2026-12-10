/**
 * Draws a prototype's custom components, written in HTML, CSS and JavaScript,
 * each in a sandboxed frame, so their code can't reach the viewer, its
 * storage or other prototypes, and can't fetch or load anything.
 *
 * That isn't being cut off from the network. A browser doesn't apply a
 * policy to everything a page can ask of it: a component that adds
 * <link rel="preconnect"> to its frame makes Chrome look up, and connect to,
 * an address of its choosing, whose name can carry a little of what the
 * component was given. Nothing here tries to stop that, as the component's
 * code runs its own frame, and could undo whatever was done. So custom code
 * is trusted as much as whoever wrote it, and no more is promised.
 *
 * A frame is made with sandbox="allow-scripts" and nothing else: no
 * allow-same-origin, so it has an empty origin of its own; no forms, popups,
 * dialogs, downloads or navigating the viewer.
 *
 * Its page is written here, as its srcdoc, so it fetches nothing and works
 * offline: a frame with an origin of its own is no page of the viewer's, so
 * the viewer's service worker would never answer for it. The page has two
 * policies. It keeps the viewer's, as a page written this way does, which
 * lets no script run inline but the runtime, by its hash, and no style
 * inline at all. And it has its own, before any of the component's code
 * runs, which lets it fetch nothing and load nothing from anywhere. Each
 * can only make the other stricter.
 *
 * What a frame may say to the viewer is checked here, and nothing it says is
 * ever run or added to the page as markup:
 *
 *   { type: 'ready' }            it can be sent its code
 *   { type: 'size', height }     a number, clamped, which the frame is sized to
 *   { type: 'steps', steps }     what it did at once, done in order, each one:
 *     { value }                  text or a number, cut short, set under its `name`
 *     { value, key }             the same, set under what its `values` says that
 *                                key is kept as, and ignored if it says nothing
 *     { press: true }            presses its `action`, as written in the prototype
 *
 * What it did at once comes as one message, as a value it sends can draw its
 * screen again, which takes its frame away, and anything still coming from
 * it with it: a high score, then a press, would lose the press.
 *
 * A frame that loads a second page has navigated itself, which is the one
 * way left to send something out. It's removed at once, and `stopped` is
 * told, though by then that one request has gone.
 */

const MAX_HEIGHT = 2000
const MAX_VALUE = 1000
const MAX_STEPS = 50

/** The frame's own policy, on top of the viewer's. */
const POLICY = "default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; frame-src 'none'; worker-src 'none'; manifest-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"

/**
 * The page a frame is given: its policy, then the runtime
 * (viewer/sandbox/runtime.js), inline, exactly as the viewer's policy has its
 * hash.
 */
const page = runtime => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta name="referrer" content="no-referrer"><title>Custom component</title><script>${runtime}</script></head><body></body></html>`

/**
 * `load(component)` is a component's `{ html, css, js }`, or a promise of it.
 * `runtime` is the text of viewer/sandbox/runtime.js. `styles` is the
 * library's foundation CSS, as text, given to every frame so a component
 * looks like the app. `scheme()` is the app's colour scheme, if it has one.
 * `look()` is any more CSS, as text, for the viewer's look: what a filter
 * from outside can't do, such as the system's viewer's sketch look, which
 * makes a frame grey from inside it.
 * `stopped(component, why)` is told when a frame is removed.
 * Returns `draw(component, { change, press })`, which makes the element for
 * one component: `change(name, value)` and `press(action)` are the journey's.
 */
export function createSandbox(document, { load, runtime, styles, scheme = () => undefined, look = () => [], stopped = () => {} }) {
  const frames = new Map()

  const window = document.defaultView
  window.addEventListener('message', event => {
    const frame = frames.get(event.source)
    if (!frame) return
    const message = event.data
    if (typeof message !== 'object' || message === null) return
    frame.handle(message)
  })

  return function draw(component, { change, press }) {
    const element = document.createElement('iframe')
    element.setAttribute('sandbox', 'allow-scripts')
    element.setAttribute('referrerpolicy', 'no-referrer')
    element.setAttribute('title', component.attributes?.label ?? component.component)
    element.style.setProperty('display', 'block')
    element.style.setProperty('width', '100%')
    element.style.setProperty('border', '0')
    element.style.setProperty('height', '0')
    element.srcdoc = page(runtime)

    let loads = 0
    element.addEventListener('load', () => {
      loads += 1
      if (loads > 1) stop('it tried to load another page')
    })

    const stop = why => {
      frames.delete(element.contentWindow)
      const notice = document.createElement('p')
      notice.textContent = `This component was stopped: ${why}.`
      notice.className = 'viewer-sandbox-stopped'
      element.replaceWith(notice)
      stopped(component.component, why)
    }

    const frame = {
      async handle(message) {
        if (message.type === 'ready') {
          const [source, css] = await Promise.all([load(component.component), styles])
          element.contentWindow?.postMessage({ type: 'start', source, styles: [...css, ...look()], attributes: component.attributes ?? {}, scheme: scheme() }, '*')
        } else if (message.type === 'size' && Number.isFinite(message.height)) {
          element.style.setProperty('height', `${Math.min(Math.max(0, Math.ceil(message.height)), MAX_HEIGHT)}px`)
        } else if (message.type === 'steps' && Array.isArray(message.steps)) {
          for (const step of message.steps.slice(0, MAX_STEPS)) {
            if (typeof step !== 'object' || step === null) continue
            if (step.press === true) {
              if (component.action !== undefined) press(component.action)
              continue
            }
            const { value, key } = step
            // Only names the prototype gave it: its own, or one of its values'.
            const name = key === undefined ? component.name
              : typeof key === 'string' && Object.hasOwn(component.values ?? {}, key) ? component.values[key] : undefined
            if (name === undefined) continue
            if (typeof value === 'string') change(name, value.slice(0, MAX_VALUE))
            else if (typeof value === 'number' && Number.isFinite(value)) change(name, String(value))
          }
        }
      },
    }
    // Known by its window, which is the only thing a message can't fake.
    // The window exists once the frame is in the page.
    queueMicrotask(() => { if (element.contentWindow) frames.set(element.contentWindow, frame) })
    return element
  }
}
