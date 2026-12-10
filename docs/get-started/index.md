---
layout: sub-navigation
title: Get started
description: Run the viewer, and write a first prototype.
sectionKey: Get started
order: 1
---

## Run the viewer

You need Node 22 or later, and access to the component library’s repository on GitHub, as npm installs the library from there.

```sh
cd govuk-mobile-prototype-schema
npm install
npm start
```

The viewer is then at <http://localhost:8000/>. It opens the app prototype, `prototypes/app.json`. Open another with `?prototype=`, by its file name, and on any of its screens with `?screen=`:

```
http://localhost:8000/viewer/?prototype=app&screen=postcode
```

This page draws the prototype inside the library’s iPhone, and nothing else. On a window as narrow as a phone, the prototype fills it instead. Tap anywhere that does nothing and everything that does something is highlighted for a moment. The viewer people use, with [notes](/guide/notes/) beside the phone and rougher looks, is [govuk-mobile-prototype-system](https://github.com/alphagov/govuk-mobile-prototype-system)’s, which runs the same engine.

## Write a prototype

A prototype is a JSON file in `prototypes/`, named after its `id`. This one has two screens: a button on the first goes to the second, which the navigation bar’s back button leaves.

```json
{
  "version": "0",
  "id": "first",
  "title": "My first prototype",
  "start": "welcome",
  "screens": {
    "welcome": {
      "components": [
        { "type": "nav-bar", "attributes": { "title": "Welcome", "large-title": true } },
        { "type": "text", "text": "Tap the button to go on." },
        {
          "type": "button-stack",
          "slot": "footer",
          "children": [
            { "type": "button", "text": "Continue", "action": { "go": "done" } }
          ]
        }
      ]
    },
    "done": {
      "components": [
        { "type": "nav-bar", "attributes": { "back": true } },
        { "type": "heading", "attributes": { "level": "1", "size": "large-title" }, "text": "You’re done" }
      ]
    }
  }
}
```

Save it as `prototypes/first.json` and open <http://localhost:8000/viewer/?prototype=first>.

- `version` is the version of the schema it’s written to. There is only `"0"`.
- `start` is the screen it opens on.
- Each screen’s `components` are what is on it, top to bottom. Each is one of the [component library’s](https://alphagov.github.io/govuk-mobile-prototype-components/components/), written as JSON: see [components](/guide/screens/#components).
- `slot` puts a component in a slot of the screen, such as its `footer`, which stays at the bottom.

## When something’s wrong

The viewer checks a prototype against the schema before running it, and that every screen it names, such as where it starts or where a button goes, is one it has. If anything’s wrong, the viewer lists what, and where, instead of running it.

An editor that knows JSON Schema can check it as you type, too. Tell it that files in `prototypes/` follow `schema/0/prototype.schema.json`, as VS Code’s `json.schemas` setting does:

```json
"json.schemas": [
  { "fileMatch": ["prototypes/*.json"], "url": "./schema/0/prototype.schema.json" }
]
```

## The tests

```sh
npm test
```

runs everything, including checking every prototype against the schema. See [`AGENTS.md`](https://github.com/alphagov/govuk-mobile-prototype-schema/blob/main/AGENTS.md) for how the code is built.
