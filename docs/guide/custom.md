---
layout: sub-navigation
title: Custom components
description: A prototype’s own components, in HTML, CSS and JavaScript, run in a sandbox.
sectionKey: Guide
order: 7
---

## When to write one

A custom component is for what the library’s components can’t do: a new kind of picture, a control that behaves in a new way, or a game. It’s written in HTML, CSS and JavaScript, kept inside the prototype, and run in a sandbox, which keeps it apart from the viewer and from other prototypes. It’s still code: [trust it as much as whoever wrote it](#the-sandbox).

The [Sky hopper example](/examples/arcade/) has one: a game that takes the player’s name and sends back their score.

## Writing one

A prototype keeps its custom components in `custom-components`, by name. Each is in three parts, as a component in the library is in three files: its `html`, its `css` and its `js`. Only `html` is needed.

```json
{
  "version": "0",
  "id": "counter",
  "title": "A counter",
  "start": "count",
  "screens": {
    "count": {
      "components": [
        {
          "type": "custom",
          "component": "counter",
          "attributes": {
            "label": "Taps"
          },
          "name": "taps"
        }
      ]
    }
  },
  "custom-components": {
    "counter": {
      "html": "<button class=\"counter\" type=\"button\"></button>",
      "css": ".counter { margin: 0 16px; padding: 12px 16px; border-radius: 12px; background: var(--app-surface-list); }",
      "js": "const button = document.querySelector('.counter')\nlet taps = 0\nconst show = () => button.textContent = `${component.attributes.label}: ${taps}`\nbutton.addEventListener('click', () => { taps += 1; show(); component.send(taps) })\nshow()"
    }
  }
}
```

Its CSS is added, then its HTML is drawn, then its JavaScript is run, as a module. It’s drawn inside a `<govuk-app>`, with the library’s tokens, so its styles can use the app’s colours, type and spacing, such as `var(--app-surface-list)`, and it follows light and dark mode.

Its scripts talk to the prototype through one object, `component`:

| | What it does |
|---|---|
| `component.attributes` | What the prototype gives it, with `{{ }}` filled in |
| `component.onAttributes(fn)` | Calls `fn` with them again whenever they change |
| `component.send(value)` | Keeps a value, text or a number, under its `name`, as a field’s is |
| `component.send(value, key)` | Keeps another, under what its `values` says that key is kept as |
| `component.press()` | Does its `action`, as pressing a button does |
| `component.images` | Its [images](#images), by file name, as data URLs, such as for drawing on a canvas |

## Images

A custom component can carry its own pictures, in `images`, by file name, each as a data URL, so the prototype is still one file and the pictures work offline:

```json
"images": {
  "plane.svg": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4="
}
```

Its HTML and CSS refer to one by its name, as if it were a file beside them, and its JavaScript finds it in `component.images`:

- `<img src="plane.svg" alt="">`, and in a `<source>`’s `srcset`, a `<video>`’s `poster` or an SVG `<image href>`
- `background: url(plane.svg)`
- `plane.src = component.images['plane.svg']`, to draw it on a canvas, as Sky hopper draws its plane

A name can be a PNG, JPEG, GIF, WebP or SVG, and must say which: `plane.png` must be a PNG. It can have up to 100 characters. Each can be up to about 1MB. An agent can write the data for you from the picture’s file.

## Using one

A screen uses a custom component like any other, with `"type": "custom"` and its name:

```json
{ "type": "custom", "component": "sky-hopper", "attributes": { "player": "{{ player }}", "best": "{{ high-score }}" }, "name": "score", "values": { "best": "high-score" }, "action": { "go": "result" } }
```

- `attributes` are text, and can show values, as text can.
- `name` is what it sends is kept as, so other screens can show it, as `{{ score }}`, or test it, with a condition.
- `values` lets it send more than one: each key it sends with, and what that’s kept as. Sky hopper sends a new high score with the key `best`, kept as `high-score`, which the first screen shows. It can set only the values named here, never another, such as the player’s name.
- A value it holds between visits to its screen, such as a high score, is the prototype’s: give it to the component as an attribute, and have the component send it back when it changes. The component itself can keep nothing.
- `action` is what `component.press()` does. It’s always the one written here: the component can’t choose another.
- `when` and `note` work as they do on any component.

## The sandbox

Each custom component runs in a frame of its own, with `sandbox="allow-scripts"` and a policy that lets it load and fetch nothing. So its code can’t:

- reach the viewer, its storage, or any other prototype
- fetch or load anything from elsewhere, or open other pages
- submit forms, open windows or show dialogs
- do anything to the prototype except send a value and press its action

Code that tries is stopped. A component that tries to leave its frame is removed, and the viewer says so.

### What the sandbox doesn’t stop

The sandbox doesn’t cut a component off from the network completely. A browser will still look up, and connect to, an address a component names, without loading anything from it. The address’s name can carry a little of what the component knows: the attributes it was given, and what’s typed into it. This was shown in Chrome. Nothing in the viewer can fully stop it, as a component’s code runs its own frame.

So treat a custom component as code from whoever wrote the prototype, and trust it as much as you trust them:

- **Give it only what it needs.** Don’t pass a value to a custom component, as an attribute, that you wouldn’t give its author.
- **Type nothing real into one,** such as a password or your own details. That’s so for any prototype: they’re for trying, with made-up details.
- **Read the code** of a prototype you didn’t write before sharing it with other people.

## What it can’t do yet

- **Draw outside its box.** It’s as wide as the screen and as tall as it needs, but nothing it draws can go over the rest of the screen.
- **Keep its state when its screen is drawn again,** as it is when something else on it changes. Sending a value doesn’t draw the screen again, unless something on it shows that value, as Sky hopper’s own `best` attribute does: so it sends a new high score only as it goes on to the next screen. What a component does at once, such as sending a value then pressing, is done together, so nothing is lost when its screen is drawn again.
- **Run scripts or styles in its HTML,** in a `<script>`, an `onclick=""`, a `<style>` or a `style=""`. Its JavaScript goes in `js`, and its CSS in `css`. A script can still set styles, as `element.style.color = …`.
