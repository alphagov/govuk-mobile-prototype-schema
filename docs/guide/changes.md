---
layout: sub-navigation
title: Changes
description: What each version of the language changed, and what to change in a prototype to match.
sectionKey: Guide
order: 9
---

## v0.8.0

### Stories

A screen with `story` is a story, which takes over the whole screen to tell the person something in a few short screens they tap through, drawn with the component library’s story, new in its v1.2.0. Its components are its `story-screen`s. Going to it brings it up over the screen it came from, and closing it goes back there. See [stories](/guide/moving/#stories).

```json
"turning-16": {
  "story": { "label": "Turning 16" },
  "components": [
    { "type": "story-screen", "attributes": { "background": "green" }, "children": [{ "type": "heading", "attributes": { "level": "1" }, "text": "You’re turning 16" }] }
  ]
}
```

A `story-card` opens one, with an action that goes to it. Its close button, and a banner’s, now only closes it, and never presses its action.

## v0.7.0

### Full-screen covers

An action’s `history` can be `cover`, which shows the screen it goes to in a full-screen cover, as the app does when adding a driver and vehicles account. It works as `present` does: the screens it goes on to are in the cover too, `back` from its first screen closes it, and `dismiss` closes it from any of them. It can’t be pulled down to close, so give its first screen a way out. See [history](/guide/moving/#history).

```json
{ "type": "button", "text": "Add account", "action": { "go": "add-account", "history": "cover" } }
```

### A screen, a sheet and a full-screen cover aren’t components

A screen may no longer contain a `screen`, `sheet` or `full-screen-cover` component. Each was drawn with nothing to give it a size, so a cover was 0px tall, and a prototype that has one is no longer valid.

To show a screen in a sheet, go to it with `"history": "present"`; to cover the whole screen, with `"history": "cover"`. Move what was inside the component to a screen of its own, and give that screen the attributes the inner screen had, such as `"background": "green"`.
