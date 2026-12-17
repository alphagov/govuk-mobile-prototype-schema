/**
 * The journey engine: what a prototype shows on each screen, and what pressing,
 * typing and going back do to it.
 *
 * It interprets a prototype that has already passed the validator. It touches
 * no page: it turns a prototype and a state into a description of a screen,
 * which an adapter draws, and turns what the person did into a new state. So
 * the whole of a journey can be walked and tested without a browser, and the
 * browser and anything else that reads prototypes get the same answers.
 *
 * State is never changed in place. Every function returns a new one, so any
 * earlier state can still be shown.
 *
 * A journey is `{ prototype, tables }`. `tables` holds the bank datasets the
 * prototype `uses`, by name, each as its bank file: `{ entries: {...} }`.
 */

/**
 * The state of a journey before anything has happened: on its start screen,
 * or on `screen`, such as one of several states of a screen to look at.
 */
export function start(prototype, screen = prototype.start) {
  if (!Object.hasOwn(prototype.screens, screen)) throw new Error(`no screen called "${screen}"`)
  return {
    // Each tab's screens, by the screen it starts on: the screens behind the
    // one it shows, then that one. A screen `presented` began a sheet, over
    // the one before it, or a full-screen cover, if it's also `cover`. A journey without tabs has one, its start.
    tabs: { [screen]: [{ screen, presented: false }] },
    tab: screen,              // the tab on show
    inputs: startingChoices(prototype), // what has been typed or chosen, by input name
    kept: {},                 // values copied by `set` when a screen was submitted
    errors: {},               // messages to show against inputs, by input name
    exited: false,
  }
}

/**
 * What each choice starts as: the value of the one written as it is when
 * chosen, with every attribute of its `chosen` already among its attributes,
 * such as a segmented control's first segment, until another is chosen.
 */
function startingChoices(prototype) {
  const chosen = {}
  const visit = components => {
    for (const component of components) {
      const writtenChosen = isChoice(component) && component.chosen !== undefined &&
        Object.entries(component.chosen).every(([attribute, value]) => component.attributes[attribute] === value)
      if (writtenChosen) chosen[component.name] = component.attributes.value
      if (Array.isArray(component.children)) visit(component.children)
    }
  }
  for (const screen of Object.values(prototype.screens)) visit(screen.components)
  return chosen
}

/**
 * Whether anything in the prototype has a note: a screen, or a component on
 * one, however deep. Not an attribute called note, which is the app's.
 */
export function hasNotes(prototype) {
  const noted = components => components.some(component =>
    typeof component.note === 'string' || (Array.isArray(component.children) && noted(component.children)))
  return Object.values(prototype.screens).some(screen => typeof screen.note === 'string' || noted(screen.components))
}

/**
 * The state of a journey through `prototype`, a new version of the one
 * `previous` was a state of, such as one its designer has just saved: as
 * like `previous` as it can be. What's been typed, chosen and kept is kept.
 * So are the screens behind the one on show, in each tab, as long as every
 * one is still in the prototype; otherwise it's on the screen that was on
 * show, if that's still there, or the prototype's start. With `screen`, it's
 * on that screen instead, as `start` would be, keeping what's been typed,
 * chosen and kept.
 */
export function resume(prototype, previous, screen) {
  const kept = { inputs: { ...startingChoices(prototype), ...previous.inputs }, kept: previous.kept }
  const showing = stackOf(previous).at(-1).screen
  if (screen !== undefined) return { ...start(prototype, screen), ...kept }
  const stillThere = Object.values(previous.tabs).every(stack => stack.every(entry => Object.hasOwn(prototype.screens, entry.screen)))
  if (stillThere) return { ...previous, ...kept, errors: {}, exited: false }
  return { ...start(prototype, Object.hasOwn(prototype.screens, showing) ? showing : prototype.start), ...kept }
}

/** The screen on show in `state`. */
export function showing(state) {
  return stackOf(state).at(-1).screen
}

/** The person typed into, or chose from, the input called `name`. */
export function change(state, name, value) {
  return { ...state, inputs: { ...state.inputs, [name]: value } }
}

/**
 * The person went back a screen: from a sheet's first screen, closing it. On
 * the first screen there is nowhere to go.
 */
export function back(state) {
  const stack = stackOf(state)
  if (stack.length < 2) return state
  return { ...withStack(state, stack.slice(0, -1)), errors: {} }
}

/** Closes the sheet or cover the screen on show is in, however far into it. Outside one, nothing. */
function dismiss(state) {
  const stack = stackOf(state)
  const sheet = stack.findLastIndex(entry => entry.presented)
  if (sheet < 1) return state
  return { ...withStack(state, stack.slice(0, sheet)), errors: {} }
}

/** The person pressed a button whose action is `action`. */
export function press(journey, state, action) {
  if (action === 'exit') return { ...state, exited: true }
  if (action === 'back') return back(state)
  if (action === 'dismiss') return dismiss(state)
  if (action === 'submit') return submit(journey, state)
  if (action.tab !== undefined) return tab(journey, state, action.tab)
  // Values to keep, staying on the screen, such as what's been removed.
  if (action.set !== undefined) return { ...state, inputs: { ...state.inputs, ...action.set } }
  return go(journey, state, action.go, action.history)
}

/**
 * What the current screen shows: each visible component, with its text
 * filled in, its defaults applied, and what the person has typed or chosen.
 * In a sheet, `sheet.behind` is the screen it was presented from, described
 * the same way, to draw behind it; in a full-screen cover, `cover.behind`.
 * A story's is `story`: its own `attributes`, and `behind`, the screen it
 * came up over, if there is one. Its components are its story screens.
 */
export function view(journey, state) {
  const stack = stackOf(state)
  const top = stack.at(-1).screen
  if (isStory(journey, top)) {
    return {
      ...describeScreen(journey, state, top),
      canGoBack: stack.length > 1,
      cancel: journey.prototype.presentation?.cancel === true,
      exited: state.exited,
      story: {
        attributes: fillAttributes(journey, state, journey.prototype.screens[top].story),
        ...(stack.length > 1 && { behind: describeScreen(journey, state, stack.at(-2).screen) }),
      },
    }
  }
  const presented = stack.findLastIndex(entry => entry.presented)
  const how = presented > 0 && (stack[presented].cover ? 'cover' : 'sheet')
  return {
    ...describeScreen(journey, state, stack.at(-1).screen),
    canGoBack: stack.length > 1,
    cancel: journey.prototype.presentation?.cancel === true,
    exited: state.exited,
    ...(how && { [how]: { behind: describeScreen(journey, state, stack[presented - 1].screen) } }),
  }
}

/**
 * The screen called `name`: its own attributes and the status bar it asks
 * for, if any, and its components.
 */
function describeScreen(journey, state, name) {
  const screen = journey.prototype.screens[name]
  return {
    screen: name,
    ...(screen.attributes && { attributes: fillAttributes(journey, state, screen.attributes) }),
    ...(screen['status-bar'] && { statusBar: screen['status-bar'] }),
    ...(screen.after && { after: screen.after }),
    ...(screen.scroll && { scroll: screen.scroll }),
    ...(screen.note && { note: fillIn(journey, state, screen.note) }),
    components: describe(journey, state, screen.components, isBlocked(journey, state, screen), `/screens/${name}/components`),
  }
}

// Showing a screen

/**
 * The visible components, each described for drawing, whatever its type:
 *
 * - every property is passed on as it is written, except `when` and
 *   `validation`, which are the engine's own
 * - what's shown, its `text` and the strings among its `attributes`, has its
 *   `{{ }}` references filled in. Text can be a list of text and elements
 *   around some of its words, such as strong, each described in turn
 * - `children` are described in turn, so a component inside another is shown
 *   or hidden by its own `when`
 * - a field, a component with a `name` and no `action`, is given what has
 *   been typed in it as its `value`, and its `error`. One that holds true or
 *   false, a checkbox such as a toggle, is given `checked` among its
 *   attributes instead
 * - a choice, a field with a `value` of its own among its attributes, such
 *   as a segment of a segmented control, is one of several with the same
 *   `name`. It keeps its value. Its `chosen` attributes, such as
 *   `{ "selected": true }`, are among its attributes when it's the one
 *   chosen, and not when it isn't
 * - a group with `each`, a path to a list, has its children once for each
 *   item of the list, which they can refer to as `item`, and its position,
 *   from 0, as `index`
 * - anything with an `action` is given `disabled`, true only for a submit
 *   button while the screen is blocked
 * - a `note`, for the people looking at the prototype, has its references
 *   filled in, as text does. It's shown only with its component
 *
 * A `group` is described the same way: it arranges its children and is drawn
 * as nothing of its own.
 */
function describe(journey, state, components, blocked, at) {
  return components.flatMap((component, index) =>
    component.when === undefined || holds(journey, state, component.when) ? [[component, at && `${at}/${index}`]] : []
  ).map(([component, here]) => {
    if (component.each !== undefined) return located(describeEach(journey, state, component, blocked, here), here)
    const described = {}
    for (const [key, value] of Object.entries(component)) {
      if (key === 'when' || key === 'validation' || key === 'chosen') continue
      if (key === 'children') described.children = describe(journey, state, value, blocked, here && `${here}/children`)
      else if (key === 'text') described.text = typeof value === 'string'
        ? fillIn(journey, state, value)
        // Text with elements around some of its words, such as strong.
        : value.flatMap(part => typeof part === 'string' ? [fillIn(journey, state, part)] : describe(journey, state, [part], blocked))
      else if (key === 'attributes') described.attributes = fillAttributes(journey, state, value)
      else if (key === 'note') described.note = fillIn(journey, state, value)
      else described[key] = value
    }
    if (isChoice(component)) {
      const isChosen = ownValue(state.inputs, component.name) === described.attributes.value
      const attributes = { ...described.attributes }
      for (const [attribute, value] of Object.entries(component.chosen ?? {})) {
        if (isChosen) attributes[attribute] = value
        else delete attributes[attribute]
      }
      described.attributes = attributes
    } else if (isField(component)) {
      const value = ownValue(state.inputs, component.name)
      described.value = typeof value === 'string' ? value : ''
      // A checkbox, such as a toggle, holds true or false: whether it's checked.
      if (typeof value === 'boolean') described.attributes = { ...described.attributes, checked: value }
      described.error = ownValue(state.errors, component.name)
    }
    if (component.action !== undefined) described.disabled = component.action === 'submit' && blocked
    return located(described, here)
  })
}

/**
 * A group with `each`: its children for each item of the list at its path,
 * with `item` and `index` referring to the item, as a group of them all.
 */
function describeEach(journey, state, group, blocked, at) {
  const list = resolve(journey, state, group.each)
  const items = Array.isArray(list) ? list : []
  return {
    type: 'group',
    ...(group.note && { note: fillIn(journey, state, group.note) }),
    // Each item's children are where they're written, once for each item.
    children: items.flatMap((item, index) =>
      describe(journey, { ...state, locals: { ...state.locals, item, index: String(index) } }, group.children, blocked, at && `${at}/children`)),
  }
}

/**
 * `described`, with where it's written in the prototype, `at`, a JSON
 * pointer such as `/screens/home/components/2/children/0`, as the checks
 * name a component: so a page showing the prototype can point at it. It's
 * not enumerable, so it's not part of what the screen shows, which is
 * compared, as JSON, to see whether it has changed.
 */
function located(described, at) {
  if (at !== undefined) Object.defineProperty(described, 'at', { value: at, enumerable: false })
  return described
}

/** A component's attributes, with every string filled in. */
function fillAttributes(journey, state, attributes) {
  return Object.fromEntries(Object.entries(attributes).map(([name, value]) =>
    [name, typeof value === 'string' ? fillIn(journey, state, value) : value]))
}

/** Whether a component takes what the person types or chooses. */
function isField(component) {
  return component.name !== undefined && component.action === undefined
}

/** Whether a component is one of several that set its `name` to its own value. */
function isChoice(component) {
  return isField(component) && typeof component.attributes?.value === 'string'
}

/** The components whose `when` holds, or that have none. */
function visible(journey, state, components) {
  return components.filter(component => component.when === undefined || holds(journey, state, component.when))
}

/** Every field shown on the screen, including those inside visible components. */
function visibleInputs(journey, state, components) {
  return visible(journey, state, components).flatMap(component => [
    ...(isField(component) ? [component] : []),
    ...(Array.isArray(component.children) ? visibleInputs(journey, state, component.children) : []),
  ])
}

/**
 * Whether the screen's submit buttons are disabled: an input shown on it is
 * `required` with no message, and nothing has been given. This is how the app
 * behaves, so there is nothing to say; the button simply cannot be pressed.
 */
function isBlocked(journey, state, screen) {
  return visibleInputs(journey, state, screen.components).some(input =>
    (input.validation ?? []).some(rule =>
      rule.rule === 'required' && rule.message === undefined && !isPresent(resolve(journey, state, input.name))))
}

// Submitting a screen

function submit(journey, state) {
  const screen = currentScreen(journey, state)
  if (isBlocked(journey, state, screen)) return state

  const errors = {}
  for (const input of visibleInputs(journey, state, screen.components)) {
    const failed = (input.validation ?? []).find(rule => fails(rule, resolve(journey, state, input.name)))
    if (failed !== undefined) errors[input.name] = fillIn(journey, state, failed.message)
  }
  if (Object.keys(errors).length > 0) return { ...state, errors }

  const next = (screen.next ?? []).find(each => each.when === undefined || holds(journey, state, each.when))
  // Nothing holds: stay, but the inputs passed, so no error from before still applies.
  if (next === undefined) return { ...state, errors: {} }
  if (next.error !== undefined) {
    return { ...state, errors: { [next.error.field]: fillIn(journey, state, next.error.message) } }
  }

  const kept = { ...state.kept }
  for (const [name, path] of Object.entries(next.set ?? {})) kept[name] = resolve(journey, state, path)
  return go(journey, { ...state, kept }, next.go, next.history)
}

/**
 * Whether `value` fails `rule`. Only `required` cares whether anything was
 * given; the others check what was typed, so an empty field passes them, as
 * in the app.
 */
function fails(rule, value) {
  if (rule.rule === 'required') return !isPresent(value)
  if (typeof value !== 'string' || value === '') return false
  switch (rule.rule) {
    case 'pattern': return !new RegExp(rule.value, 'u').test(value)
    case 'min-length': return characters(value) < rule.value
    case 'max-length': return characters(value) > rule.value
  }
}

/**
 * Goes to `screen`. `history` says what's left behind it:
 *
 * - push: the screen it came from, to go back to
 * - present: the same, with `screen` in a sheet over it, until it's closed
 * - cover: the same, with `screen` covering the whole of it, until it's closed
 * - replace: what was behind the screen it came from, in its place; in a
 *   sheet, it's still in the sheet
 * - reset: nothing, in any tab, as after signing out. `screen` starts the
 *   only tab there is, until another is chosen
 *
 * A story, a screen with `story`, comes up over the screen it came from
 * with any but reset, as present does, and going on from one closes it
 * first.
 */
function go(journey, state, screen, history = 'push') {
  mustExist(journey, screen)
  if (history === 'reset') return { ...state, tabs: { [screen]: [{ screen, presented: false }] }, tab: screen, errors: {} }
  let stack = stackOf(state)
  // Going on from a story closes it first: the screen goes on from the one
  // the story was over, as written, and replaces nothing, as the story has
  // already gone.
  if (isStory(journey, stack.at(-1).screen) && stack.length > 1) {
    stack = stack.slice(0, -1)
    if (history === 'replace') history = 'push'
  }
  // A story comes up over the screen it came from, however it's gone to,
  // until it's closed.
  if (isStory(journey, screen)) {
    const under = history === 'replace' ? stack.slice(0, -1) : stack
    return { ...withStack(state, [...under, { screen, presented: true }]), errors: {} }
  }
  const entry = { screen, presented: history === 'present' || history === 'cover', ...(history === 'cover' && { cover: true }) }
  // Replaced, it's still in the sheet or cover the screen it replaces began.
  const { presented, cover } = stack.at(-1)
  const next = history === 'replace'
    ? [...stack.slice(0, -1), { screen, presented, ...(cover && { cover }) }]
    : [...stack, entry]
  return { ...withStack(state, next), errors: {} }
}

/**
 * Shows the tab that starts on `first`, where it was left, as the app's tab
 * bar does. Choosing the tab already on show goes back to its first screen.
 */
function tab(journey, state, first) {
  mustExist(journey, first)
  if (first === state.tab) return { ...withStack(state, stackOf(state).slice(0, 1)), errors: {} }
  const tabs = Object.hasOwn(state.tabs, first) ? state.tabs : { ...state.tabs, [first]: [{ screen: first, presented: false }] }
  return { ...state, tabs, tab: first, errors: {} }
}

function mustExist(journey, screen) {
  if (!Object.hasOwn(journey.prototype.screens, screen)) throw new Error(`no screen called "${screen}"`)
}

/** The screens of the tab on show. */
/** Whether the screen called `name` is a story, drawn over the one before it. */
function isStory(journey, name) {
  return journey.prototype.screens[name]?.story !== undefined
}

function stackOf(state) {
  return state.tabs[state.tab]
}

/** `state`, with `stack` as the screens of the tab on show. */
function withStack(state, stack) {
  return { ...state, tabs: { ...state.tabs, [state.tab]: stack } }
}

function currentScreen(journey, state) {
  return journey.prototype.screens[stackOf(state).at(-1).screen]
}

// Values

/**
 * Whether a condition holds: `{present: path}`, `{missing: path}`,
 * `{is: {path: value}}`, when the value at `path` is exactly `value`,
 * `{contains: {text, words}}`, when the text at `text` has any of `words`,
 * or `{all: [...]}`, `{any: [...]}`, `{one: [...]}` and `{not: ...}` of other
 * conditions.
 */
function holds(journey, state, condition) {
  if (condition.all !== undefined) return condition.all.every(each => holds(journey, state, each))
  if (condition.any !== undefined) return condition.any.some(each => holds(journey, state, each))
  if (condition.one !== undefined) return condition.one.filter(each => holds(journey, state, each)).length === 1
  if (condition.not !== undefined) return !holds(journey, state, condition.not)
  if (condition.contains !== undefined) {
    const { text, words } = condition.contains
    return contains(resolve(journey, state, text), typeof words === 'string' ? resolve(journey, state, words) : words)
  }
  if (condition.present !== undefined) return isPresent(resolve(journey, state, condition.present))
  if (condition.is !== undefined) {
    const [[path, value]] = Object.entries(condition.is)
    return resolve(journey, state, path) === value
  }
  return !isPresent(resolve(journey, state, condition.missing))
}

/** Nothing typed counts as nothing given, and an empty list as nothing found. */
function isPresent(value) {
  return value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && value.length === 0)
}

/**
 * Whether `text` has any of `words`: a list of them, or one. A word is found
 * at the start of a word in the text, whatever its case and the punctuation
 * around it, so "passport" is in "Passports?". Several words, such as
 * "council tax", are found as those words, in that order.
 */
function contains(text, words) {
  if (typeof text !== 'string') return false
  const list = typeof words === 'string' ? [words] : Array.isArray(words) ? words.filter(word => typeof word === 'string') : []
  const spaced = string => ` ${string.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`
  return list.some(word => spaced(word).trim() !== '' && spaced(text).includes(spaced(word)))
}

/** `text` with each `{{ path }}` replaced by the value it refers to. */
function fillIn(journey, state, text) {
  return text.replace(/\{\{ *([a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*) *\}\}/g,
    (reference, path) => display(resolve(journey, state, path)))
}

/** How a value reads in text. A list or an object has no sensible reading, so it shows nothing. */
function display(value) {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return ''
}

/**
 * The value a path such as `match.council.name` leads to, or undefined.
 *
 * The first name is looked for, in order, among values kept by `set`,
 * derived values, and inputs. Each name after it is a property of the value before.
 */
function resolve(journey, state, path) {
  const [first, ...rest] = path.split('.')
  let value
  // `item` and `index` inside a group with `each`.
  if (state.locals && Object.hasOwn(state.locals, first)) value = state.locals[first]
  else if (Object.hasOwn(state.kept, first)) value = state.kept[first]
  else if (Object.hasOwn(journey.prototype.derived ?? {}, first)) value = derive(journey, state, journey.prototype.derived[first])
  else value = ownValue(state.inputs, first)

  for (const name of rest) value = isObject(value) ? ownValue(value, name) : undefined
  return value
}

/** The derived values being worked out, so one that refers to itself is missing, not endless. */
const deriving = new Set()

/**
 * A derived value: a lookup in a bank dataset, an item picked from a list,
 * whether a condition holds, or the items of a list that a condition holds
 * for, each as `item`, with its position as `index`.
 */
function derive(journey, state, derivation) {
  if (deriving.has(derivation)) return undefined
  deriving.add(derivation)
  try {
    // The same wherever it's used: not one item's, inside a group with each.
    return deriveValue(journey, { ...state, locals: undefined }, derivation)
  } finally {
    deriving.delete(derivation)
  }
}

function deriveValue(journey, state, { lookup, pick, condition, filter }) {
  if (condition !== undefined) return holds(journey, state, condition)
  if (filter !== undefined) {
    const list = resolve(journey, state, filter.from)
    if (!Array.isArray(list)) return undefined
    return list.filter((item, index) => holds(journey, { ...state, locals: { ...state.locals, item, index: String(index) } }, filter.where))
  }
  if (pick !== undefined) {
    // The item of a list at a position, such as the council at the position
    // of the one chosen.
    const list = resolve(journey, state, pick.from)
    const at = resolve(journey, state, pick.at)
    return Array.isArray(list) && typeof at === 'string' && /^(0|[1-9][0-9]*)$/.test(at) ? list[Number(at)] : undefined
  }
  let key = resolve(journey, state, lookup.key)
  if (typeof key !== 'string') return undefined
  for (const step of lookup.normalise ?? []) {
    if (step === 'uppercase') key = key.toUpperCase()
    if (step === 'remove-spaces') key = key.replace(/\s/g, '')
  }
  const entries = journey.tables[lookup.table]?.entries
  return isObject(entries) ? ownValue(entries, key) : undefined
}

/**
 * A property only if the object has it itself. `council.constructor` is a
 * valid path, and without this it would find something every JS object has.
 */
function ownValue(object, name) {
  return Object.hasOwn(object, name) ? object[name] : undefined
}

/** A JSON object: not null, and not a list. */
function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The length in characters, not UTF-16 code units, as the validator counts. */
function characters(string) {
  return [...string].length
}
