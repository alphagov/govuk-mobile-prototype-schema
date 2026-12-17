/**
 * Draws the journey engine's description of a screen with the component
 * library's elements, inside a <govuk-app>, and turns what the person does
 * there into calls to the journey.
 *
 * It decides nothing about the prototype. Every component is drawn the same
 * way, whatever its type:
 *
 * - its `type` names its element: `grouped-list` is <govuk-app-grouped-list>
 * - its `attributes` are its element's attributes: a string as it is, true as
 *   an attribute with no value, and false or nothing left off
 * - `text` is what goes between its tags, set as text, never as markup
 * - `children` go between its tags, each drawn the same way
 * - its `slot`, the slot of its parent it goes in, is an attribute too, as is
 *   a field's `name`, `value` and `error`, and `disabled` on anything that can
 *   be pressed, which the engine gives it
 *
 * The library's elements send no events of their own: they draw real links,
 * buttons and fields, whose events bubble up to here.
 *
 * A screen is a <govuk-app-screen>, with its own `attributes`. One in a sheet
 * is drawn in a <govuk-app-sheet>, with the screen it was presented from
 * behind it, which can't be used. One in a full-screen cover is drawn in a
 * <govuk-app-full-screen-cover> the same way, covering the screen behind once
 * it's up. Each goes directly in <govuk-app>, in place of a screen, as the
 * library says. Either comes up from the bottom when it opens, and is
 * already there for the screens after its first. A story is drawn in a
 * <govuk-app-story> the same way, with its story screens in it, and moves
 * between them itself: once it has closed itself, the journey closes it too.
 *
 * Anything the prototype makes pressable is marked `works`: a component with
 * an action, and a navigation bar with a back button. Inside a
 * <govuk-app highlight-actions>, the library rings what works when a tap goes
 * nowhere, so whoever is trying the prototype can see what does something.
 *
 * No link drawn goes anywhere. The library draws a real link to whatever
 * address it's given, and a prototype can give any: a link that looks like
 * GOV.UK's, to a site that isn't, is what phishing looks like. Stopping the
 * press isn't enough, as a browser has other ways to follow a link, such as
 * opening it in a new tab. So the library is never given a prototype's
 * address. It's given one that goes nowhere, `#link-1`, and the address is
 * kept here, for `leave` to say where the link would have gone. It's still a
 * link, to the keyboard and to a screen reader.
 */

/** A type, or an attribute's name, that can be part of an element's name. */
const NAME = /^[a-z][a-z0-9-]*$/

/**
 * Whether an attribute says where a link goes: the library calls each one
 * `href`, or something ending `-href`, such as a navigation bar's
 * `back-href`. tests/links.test.js fails if it ever calls one anything else.
 */
export const isAddress = attribute => attribute === 'href' || attribute.endsWith('-href')

/**
 * Shows screens in `root`, a <govuk-app>. `journey` receives what the person
 * does: `press(action)`, `back()`, `change(name, value)` and
 * `choose(name, value)`. `leave(url)` is
 * told of a link out of the prototype, which goes nowhere. `frame`, the
 * <govuk-prototype-frame> around the app, if there is one, is given the
 * status bar each screen asks for. `notes`, if given, is told the notes of
 * each screen shown, `{ screen, items }`: its own note, and each component's,
 * top to bottom, with the elements drawn for it, to be marked.
 * Returns `show(view)`, for the journey's display port.
 */
export function createDisplay(root, { journey, leave, frame, notes = () => {}, sandbox }) {
  // A prototype's custom component, drawn in a sandboxed frame, if the viewer
  // can draw them (src/adapters/sandbox.js).
  const sandboxed = component => sandbox ? [sandbox(component, { change: journey.change, press: journey.press })] : []
  // The action of each element drawn with one, for a press to find.
  let actions = new WeakMap()
  // Where each link drawn would go, by the address it was drawn with instead.
  let links = new Map()

  root.addEventListener('click', event => {
    const pressed = event.target.closest?.('a, button')
    if (!pressed || !root.contains(pressed)) return

    // Only the component that drew it, the nearest around it, so a row
    // inside a list with an action of its own is never taken for the list.
    const component = nearestComponent(pressed)
    // A button with the name and value of the component that drew it.
    const ownValue = pressed.matches('button[name][value]') && component?.getAttribute('name') === pressed.name && component.getAttribute('value') === pressed.value
    // The close button of a component that can be closed, such as a banner
    // or a story card, closes it, which the library does, and never presses
    // the component's action.
    if (pressed.matches('button[name="dismiss"]') && component?.hasAttribute('dismissible')) return
    if (actions.has(component)) {
      event.preventDefault()
      // It gives its value before it's pressed, as a form's submit button
      // sends its own, such as a Chat example question asking itself.
      if (ownValue) journey.change(pressed.name, pressed.value)
      journey.press(actions.get(component))
      return
    }
    // One of several choices, such as a segment.
    if (ownValue) {
      journey.choose(pressed.name, pressed.value)
      return
    }
    // The navigation bar's back button, which the library names back.
    if (pressed.matches('button[name="back"]') && pressed.closest('govuk-app-nav-bar')) {
      journey.back()
      return
    }
    // A link out of the prototype goes nowhere, but the viewer says where.
    if (pressed.matches('a[href]')) {
      event.preventDefault()
      const url = links.get(pressed.getAttribute('href'))
      if (url !== undefined) leave(url)
    }
  })

  // A form never submits: the prototype never leaves the page. Submitting
  // one, such as a search box's, presses the action of the component that
  // drew it, if it has one. A submit button with an action has already been
  // pressed, above.
  root.addEventListener('submit', event => {
    event.preventDefault()
    const component = nearestComponent(event.target)
    if (actions.has(component)) journey.press(actions.get(component))
  })

  for (const type of ['input', 'change']) {
    root.addEventListener(type, event => {
      const field = event.target
      if (!field.name) return
      journey.change(field.name, field.type === 'checkbox' ? field.checked : field.value)
    })
  }

  // What the sheet or cover on show is, and the screen it was presented
  // from, if there is one: a new one comes up from the bottom.
  let over

  // The screen on show, so showing it again keeps its place.
  let showing

  // Watches the story on show, if there is one, to close it in the journey
  // once it has closed itself.
  let watching

  return function show(view) {
    const again = view.screen === showing
    showing = view.screen
    watching?.disconnect()
    watching = undefined
    if (view.story) {
      showStory(view, again)
      return
    }
    const place = again ? whereAt(root) : undefined
    actions = new WeakMap()
    links = new Map()
    const document = root.ownerDocument
    // Only the screen on top's: nothing behind a sheet can be looked at.
    const noted = []
    const screen = drawScreen(document, view, actions, links, noted, sandboxed)
    notes({ screen: view.note, items: noted })
    if (view.statusBar) frame?.setAttribute('status-bar', view.statusBar)
    else frame?.removeAttribute('status-bar')
    const how = view.sheet ? 'sheet' : view.cover ? 'full-screen-cover' : undefined
    if (!how) {
      over = undefined
      root.replaceChildren(screen)
      if (place) place.restore()
      else if (view.scroll === 'end') toEnd(screen)
      return
    }
    const presented = view.sheet ?? view.cover
    const holder = document.createElement(`govuk-app-${how}`)
    const which = `${how} ${presented.behind.screen}`
    if (which !== over) holder.setAttribute('present', '')
    over = which
    // Its actions are kept apart, as nothing behind it can be pressed.
    const behind = drawScreen(document, presented.behind, new WeakMap(), links, [], sandboxed)
    behind.setAttribute('slot', 'behind')
    holder.append(behind, screen)
    root.replaceChildren(holder)
    if (place) place.restore()
    else if (view.scroll === 'end') toEnd(screen)
    if (presented.behind.scroll === 'end') toEnd(behind)
  }

  /**
   * A story: the library's <govuk-app-story>, in place of a screen, with the
   * screen it came up over behind it, and its story screens in it. It comes
   * up from the bottom when it opens. Drawn again, it stays on the story
   * screen it was on, which it keeps in itself, not in its attributes.
   */
  function showStory(view, again) {
    const document = root.ownerDocument
    actions = new WeakMap()
    links = new Map()
    const noted = []
    const story = document.createElement('govuk-app-story')
    setAttributes(story, Object.entries(view.story.attributes), links)
    const was = again ? [...root.querySelectorAll('govuk-app-story-screen')].findIndex(screen => screen.dataset.state === 'current') : -1
    if (was >= 0) story.setAttribute('current', String(was + 1))
    const which = `story ${view.screen}`
    story.setAttribute(which !== over && view.story.behind ? 'present' : 'open', '')
    over = which
    if (view.story.behind) {
      // Its actions are kept apart, as nothing behind it can be pressed.
      const behind = drawScreen(document, view.story.behind, new WeakMap(), links, [], sandboxed)
      behind.setAttribute('slot', 'behind')
      story.append(behind)
    }
    story.append(...view.components.flatMap(component => draw(document, component, actions, links, noted, sandboxed)))
    notes({ screen: view.note, items: noted })
    if (view.statusBar) frame?.setAttribute('status-bar', view.statusBar)
    else frame?.removeAttribute('status-bar')
    root.replaceChildren(story)
    // Closed, by its close button, a button on a story screen or the escape
    // key, it goes down off the screen behind, then is no longer open: the
    // journey goes back to that screen.
    const closing = new MutationObserver(() => {
      const body = story.querySelector('.govuk-app-story__body')
      if (!body || body.hasAttribute('data-open') || !root.contains(story)) return
      closing.disconnect()
      journey.press('dismiss')
    })
    closing.observe(story, { attributes: true, attributeFilter: ['data-open'], subtree: true })
    watching = closing
  }
}

/**
 * Scrolls what scrolls in `screen` to its end, now and once what's in it has
 * drawn, as its components' templates and fonts can make it taller.
 */
function toEnd(screen) {
  const scroll = () => {
    for (const element of screen.querySelectorAll('*')) {
      if (/auto|scroll/.test(getComputedStyle(element).overflowY)) element.scrollTop = element.scrollHeight
    }
  }
  scroll()
  requestAnimationFrame(scroll)
  screen.ownerDocument.fonts.ready.then(() => requestAnimationFrame(scroll))
}

/**
 * Where the person is on the screen on show: how far each part is scrolled,
 * and what has focus. Returns `restore()`, which puts them back there once
 * the same screen is drawn again, with what has changed on it.
 */
function whereAt(root) {
  const scrolled = [...root.querySelectorAll('*')].filter(element => element.scrollTop > 0).map(element => [path(root, element), element.scrollTop])
  const focused = root.contains(root.ownerDocument.activeElement) ? root.ownerDocument.activeElement : undefined
  // A control is found again by its name and value, if it has them, as what's
  // before it may have changed; otherwise by where it is.
  const key = focused && (focused.name ? `[name="${CSS.escape(focused.name)}"]${focused.value ? `[value="${CSS.escape(focused.value)}"]` : ''}` : undefined)
  const at = focused && path(root, focused)
  // Where the cursor was, in a field being typed in.
  const selection = focused && typeof focused.selectionStart === 'number' ? [focused.selectionStart, focused.selectionEnd] : undefined
  return {
    restore() {
      for (const [where, top] of scrolled) {
        const element = find(root, where)
        if (element) element.scrollTop = top
      }
      const again = (key && root.querySelector(`${focused.localName}${key}`)) || (at && find(root, at))
      again?.focus({ preventScroll: true })
      if (selection && typeof again?.setSelectionRange === 'function') again.setSelectionRange(...selection)
    },
  }
}

/** The position of `element` under `root`, child by child. */
function path(root, element) {
  const steps = []
  for (let at = element; at !== root; at = at.parentElement) steps.unshift([...at.parentElement.children].indexOf(at))
  return steps
}

function find(root, steps) {
  let at = root
  for (const step of steps) at = at?.children[step]
  return at
}

/** A <govuk-app-screen>, with its attributes, and its components in it. */
function drawScreen(document, { attributes = {}, components }, actions, links, notes = [], sandboxed = () => []) {
  const element = document.createElement('govuk-app-screen')
  setAttributes(element, Object.entries(attributes), links)
  element.append(...components.flatMap(component => draw(document, component, actions, links, notes, sandboxed)))
  return element
}

/**
 * Sets each attribute: a string or number as it is, true with no value, and
 * anything else left off. Where a link goes is never set: one that goes
 * nowhere is, and the address is added to `links` under it.
 */
function setAttributes(element, attributes, links) {
  for (const [attribute, given] of attributes) {
    if (!NAME.test(attribute)) continue
    if (given === true) element.setAttribute(attribute, '')
    else if (typeof given === 'string' || typeof given === 'number') {
      element.setAttribute(attribute, isAddress(attribute) ? nowhere(String(given), links) : String(given))
    }
  }
}

/** An address that goes nowhere, to draw a link to `url` with, which `links` keeps under it. */
function nowhere(url, links) {
  const address = `#link-${links.size + 1}`
  links.set(address, url)
  return address
}

/** The component that drew `element`: the nearest govuk-app-NAME around it. */
function nearestComponent(element) {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent.localName.startsWith('govuk-app-')) return parent
  }
  return null
}

/**
 * The elements for one component: none for a group, its children instead.
 * Its note, if it has one, is added to `notes` before those inside it, with
 * the elements drawn for it: a group's are its children's.
 */
function draw(document, component, actions, links, notes, sandboxed) {
  const note = typeof component.note === 'string' ? { text: component.note, elements: [] } : undefined
  if (note) notes.push(note)
  const children = (component.children ?? []).flatMap(child => draw(document, child, actions, links, notes, sandboxed))
  if (component.type === 'group') {
    if (note) note.elements = children
    return children
  }
  if (component.type === 'custom') {
    const drawn = sandboxed(component)
    if (note) note.elements = drawn
    return drawn
  }
  if (!NAME.test(component.type)) return []

  const element = document.createElement(`govuk-app-${component.type}`)
  // What the engine gives it is added only where it gives something, so a
  // button keeps its own value.
  const engine = Object.entries({ name: component.name, slot: component.slot, value: component.value, error: component.error, disabled: component.disabled })
    .filter(([, given]) => given !== undefined)
  setAttributes(element, Object.entries({ ...component.attributes, ...Object.fromEntries(engine) }), links)
  if (component.action !== undefined) {
    // Drawn as a button, not a link, so pressing it stays in the prototype.
    // One without a name of its own is named for the press to find it.
    element.removeAttribute('href')
    if (component.name === undefined) element.setAttribute('name', 'prototype-action')
    element.setAttribute('works', '')
    actions.set(element, component.action)
  }
  // Its back button, which the library names back, goes back.
  if (component.type === 'nav-bar' && component.attributes?.back === true) element.setAttribute('works', '')
  if (typeof component.text === 'string') element.append(component.text)
  // Text with elements around some of its words, such as strong.
  if (Array.isArray(component.text)) {
    element.append(...component.text.flatMap(part => typeof part === 'string' ? [part] : draw(document, part, actions, links, notes, sandboxed)))
  }
  element.append(...children)
  if (note) note.elements = [element]
  return [element]
}
