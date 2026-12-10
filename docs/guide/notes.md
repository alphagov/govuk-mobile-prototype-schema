---
layout: sub-navigation
title: Notes
description: Notes for the people looking at a prototype, about what’s on it.
sectionKey: Guide
order: 8
---

## Writing a note

A `note` is for the people looking at a prototype, not for its user: why something is as it is, what research found, or what to try. The app never shows it. Notes are the language’s comments.

Any component can have one, and so can a group:

```json
{
  "type": "text-field",
  "attributes": { "label": "Postcode" },
  "name": "postcode",
  "note": "Try RV1 2AB for one council, NM3 5QT for a district and a county council, or WE7 9LP for a postcode two councils share."
}
```

A screen can have one about the whole screen:

```json
"choose-council": {
  "note": "Shown when two councils share the postcode, as WE7 9LP does.",
  "components": [{ "type": "heading", "attributes": { "level": "1", "size": "large-title" }, "text": "What is your local council?" }]
}
```

- A note is plain text. Like other text, it can show a value: `"You typed {{ postcode }}."`
- A component’s note goes with it: one hidden by its `when` has no note to show.
- It isn’t a component’s `note` attribute, which some components have for text the app shows, such as Chat’s “Messages will be saved for 90 days.”

## In the viewer

Notes are shown by the viewer people use, [govuk-mobile-prototype-system](https://github.com/alphagov/govuk-mobile-prototype-system)’s, beside the phone, for the screen on show, each marked on the component it’s about. How to switch them on, and on a phone how to shake for them, is its to say.

The page here that runs the examples only draws the prototype, so it shows no notes.

## What to write

- What to type or choose to take each path, such as the postcodes that find one council, two, or none.
- Why a screen is there, or what it’s testing.
- What’s known to be different from the app, or not built yet.

Keep each to a sentence or two, about the component it’s on.
