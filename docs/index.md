---
homepage: true
layout: product
title: GOV.UK app prototype schema
description: Prototype a journey through the GOV.UK app by writing it down as JSON. The viewer draws it with the app’s own components, and you can tap through it in a browser.
startButton:
  href: /get-started/
  text: Get started
---

## What this is

A way to prototype the GOV.UK app without writing code. A prototype is one JSON file: its screens, what is on each, and where each button goes. The viewer checks it against a schema, then runs it, drawing every screen with the [GOV.UK app prototype components](https://alphagov.github.io/govuk-mobile-prototype-components/), so it looks and behaves like the app.

```json
{
  "version": "0",
  "id": "hello",
  "title": "Hello",
  "start": "hello",
  "screens": {
    "hello": {
      "components": [
        { "type": "nav-bar", "attributes": { "title": "Hello", "large-title": true } },
        { "type": "text", "text": "This screen is drawn by the component library." }
      ]
    }
  }
}
```

## How it works

- **Built from the library.** A prototype uses the library’s components, as the library defines them. The schema is made from the library’s own definitions, so it can’t drift from it. New UI the library doesn’t have yet can be [proposed](/guide/proposed/) alongside it, and a way to compose new UI inside a prototype itself is being designed.
- **Data, with code kept apart.** Screens, values and where each button goes are data. A prototype can have [custom components](/guide/custom/) of its own, in HTML, CSS and JavaScript, for what the library can’t do, but each runs in a sandboxed frame that can’t reach the viewer or other prototypes. It’s still code, to [trust as much as whoever wrote it](/guide/custom/#the-sandbox).
- **Synthetic data.** A prototype takes facts, such as which council serves a postcode, from a bank of made-up data, so it behaves like the real thing without anyone’s details.

## Find out more

- [Get started](/get-started/): run the viewer and write a first prototype.
- [Guide](/guide/): screens and their components, moving between them, values, lists and timing.
- [Reference](/reference/): every part of the schema.
- [Examples](/examples/): open the example prototypes in the viewer.
