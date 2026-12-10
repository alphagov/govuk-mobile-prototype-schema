/**
 * Running a prototype: what the person can do, and what they see after.
 *
 * It holds the journey's state, asks the domain what each press, Back or
 * change does to it, and hands the screen to show to its `show` port. It
 * knows nothing about how a screen is drawn.
 */

import { start, resume, showing, view, press, back, change } from '../domain/journey.js'

/** Calls `then` after `milliseconds`, unless the function it returns is called first. */
function wait(milliseconds, then) {
  const timer = setTimeout(then, milliseconds)
  return () => clearTimeout(timer)
}

/**
 * Starts `prototype`, with the bank's `tables` it uses, and shows its first
 * screen, or `screen` if it's given. A screen with `after` goes on by itself
 * once its time is up: `later(milliseconds, then)` waits, the browser's
 * setTimeout or a fake in a test, and returns a way to stop waiting.
 * `show(screen)` receives the engine's description of each screen.
 */
export function runJourney({ prototype, tables = {}, screen }, { show, later = wait }) {
  const journey = { prototype, tables }
  let state = start(prototype, screen)
  // What a screen with `after` goes on to, once its time is up, unless the
  // person has moved on first. Drawing the same screen again, as typing can,
  // doesn't start its time again.
  let cancel = () => {}
  let timed
  display(view(journey, state))

  function display(screen) {
    show(screen)
    if (screen.screen === timed) return
    cancel()
    cancel = () => {}
    timed = screen.screen
    if (screen.after) {
      const { seconds, ...action } = screen.after
      cancel = later(seconds * 1000, () => update(press(journey, state, action)))
    }
  }

  /** Moves to `next`, and shows it if the screen it describes has changed. */
  function update(next) {
    const before = view(journey, state)
    state = next
    const after = view(journey, state)
    if (JSON.stringify(after) !== JSON.stringify(before)) display(after)
  }

  return {
    /**
     * Runs a new version of the prototype, `prototype`, with its `tables`,
     * such as one its designer has just saved, in place of this one: as
     * like the journey so far as it can be (`resume`, in the domain), and on
     * `screen` if it's given, which must be one of its screens. Its screen
     * is shown again, even if it looks the same, as what's drawn for it
     * may have changed, such as a custom component's code.
     */
    load: ({ prototype, tables = {}, screen }) => {
      state = resume(prototype, state, screen)
      journey.prototype = prototype
      journey.tables = tables
      timed = undefined
      display(view(journey, state))
    },
    /** The screen on show, by its name. */
    showing: () => showing(state),
    press: action => update(press(journey, state, action)),
    back: () => update(back(state)),
    /**
     * The person typed or chose something. It's kept, and the screen is shown
     * again only if something on it other than the field's own value has
     * changed, such as a button no longer disabled, as drawing it again
     * replaces the field being typed in.
     */
    change: (name, value) => {
      const before = withoutValueOf(name, view(journey, state))
      state = change(state, name, value)
      const after = view(journey, state)
      if (JSON.stringify(withoutValueOf(name, after)) !== JSON.stringify(before)) display(after)
    },
    /**
     * The person chose one of several, such as a segment. Unlike typing, it
     * can change what the screen shows, so the screen is shown again.
     */
    choose: (name, value) => update(change(state, name, value)),
  }
}

/** `screen`, without the value of the field called `name`, wherever it is. */
function withoutValueOf(name, screen) {
  return JSON.parse(JSON.stringify(screen), (key, value) =>
    value && typeof value === 'object' && !Array.isArray(value) && value.name === name && 'value' in value
      ? { ...value, value: undefined }
      : value)
}
