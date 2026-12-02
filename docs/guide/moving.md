---
layout: sub-navigation
title: Moving between screens
description: Buttons, the back button, sheets and tabs.
sectionKey: Guide
order: 2
---

## Actions

Anything that can be pressed, such as a button, a link row or a navigation bar’s button, takes an `action`:

| Action | What it does |
|---|---|
| `{ "go": "postcode" }` | Goes to another screen, without checking anything |
| `"submit"` | Checks the screen’s fields and, if they’re valid, follows its [`next`](#where-submitting-leads) |
| `"back"` | Goes back a screen. From a sheet’s first screen, it closes the sheet |
| `"dismiss"` | Closes the sheet the screen is in, however far into it, as Done at the end of a task does |
| `{ "tab": "chat" }` | Shows the tab that starts on that screen, where it was left |
| `{ "set": { "removed-address": true } }` | Keeps values, by name, and stays on the screen |
| `"exit"` | Leaves the prototype |

A navigation bar with `"back": true` has a back button of its own, which goes back.

## History

`go` takes a `history`, which says what going back does afterwards:

- `push`, the default, lets the person go back.
- `present` shows the screen in a sheet over the one it came from, as the app presents a task to finish or cancel. The screens it goes on to are in the sheet too, until going back from its first screen closes it.
- `replace` swaps the current screen out, so they can’t go back to it.
- `reset` leaves nothing to go back to, in any tab, and closes any sheet, as signing out does.

```json
{ "type": "section-heading", "attributes": { "action": "Edit" }, "text": "Your local services", "action": { "go": "local-services", "history": "present" } }
```

## Tabs

A tab bar’s items each show a tab, named by the screen it starts on. Each tab keeps its own history: going to Chat and back to Home finds Home where it was left. Choosing the tab already on show goes back to its first screen.

```json
{
  "type": "tab-bar",
  "children": [
    { "type": "tab-bar-item", "attributes": { "icon": "home", "selected": true }, "text": "Home", "action": { "tab": "home" } },
    { "type": "tab-bar-item", "attributes": { "icon": "chat_bubble" }, "text": "Chat", "action": { "tab": "chat" } }
  ]
}
```

## Where submitting leads

A screen’s `next` says where `submit` leads, once its fields are valid. Each is tried in order, and the first whose `when` holds, or that has none, is followed. One can stay on the screen and show an `error` against a field instead, or `set` values to keep before going on:

```json
"next": [
  { "when": { "missing": "match" }, "error": { "field": "postcode", "message": "We could not find a council for this postcode." } },
  { "when": { "present": "match.council" }, "set": { "council": "match.council" }, "go": "confirmation" },
  { "when": { "present": "match.addresses" }, "go": "choose-council" }
]
```

## Changing an answer

A “Check your answers” screen lists each answer, and pressing one goes to its question to change it. Submitting that question should come back, not carry on to the questions after it. No new part of the language is needed: a row says an answer is being changed, and each question’s `next` tests for it.

Each answer’s row is [a button that gives a value](/guide/values/#a-button-that-gives-a-value): pressing it sets `changing` to `yes`, then goes to its question:

```json
{ "type": "grouped-list-row", "name": "changing", "attributes": { "type": "detail", "value": "yes", "detail": "{{ height }} metres" }, "text": "Height", "action": { "go": "height" } }
```

Each question’s `next` tries that first, and otherwise carries on as it did:

```json
"next": [
  { "when": { "is": { "changing": "yes" } }, "go": "check" },
  { "when": { "is": { "kind": "Hedge" } }, "go": "hedge-length" },
  { "go": "postcode" }
]
```

An answer that others depend on asks for what’s now missing before it comes back. Changing the kind of shrub to a hedge asks how long the hedge will be, if that hasn’t been given:

```json
"next": [
  { "when": { "all": [{ "is": { "changing": "yes" } }, { "is": { "kind": "Hedge" } }, { "missing": "length" }] }, "go": "hedge-length" },
  { "when": { "is": { "changing": "yes" } }, "go": "check" },
  { "go": "height" }
]
```

The button that starts the journey sets `changing` to `no`, so someone who starts again is asked every question in turn:

```json
{ "type": "button", "name": "changing", "attributes": { "value": "no" }, "text": "Start", "action": { "go": "kind" } }
```

Going back from “Check your answers” after a change goes to the question that was changed, as a browser’s back button does on GOV.UK.
