---
layout: sub-navigation
title: Changes
description: What each version of the language changed, and what to change in a prototype to match.
sectionKey: Guide
order: 9
---

## v0.8.0

### Names can have up to 100 characters

A name, such as a screen’s, a field’s or a custom component’s, can have up to 100 characters. So can a path, with its dots, an image’s file name, with its extension, and the version of a table in `uses`. Before, there was no limit, so a prototype with a longer one is no longer valid, and has to be changed before it can be opened.

The checks say where each is, showing the first 100 characters of a name that’s too long. For one inside an action, such as a name it sets, they say only that the action matches none of its options. Give it a shorter name, and use the new one everywhere the old one was, such as each `go` to a screen.

### The checks list no more than 100 things wrong

They stop at the first 100 screens or custom components a prototype names and hasn’t got, or images that aren’t the kind their names say, and say there are more, as they already did for anything that doesn’t fit the schema. Fix those, and check again to see the rest.

## v0.7.0

### Full-screen covers

An action’s `history` can be `cover`, which shows the screen it goes to in a full-screen cover, as the app does when adding a driver and vehicles account. It works as `present` does: the screens it goes on to are in the cover too, `back` from its first screen closes it, and `dismiss` closes it from any of them. It can’t be pulled down to close, so give its first screen a way out. See [history](/guide/moving/#history).

```json
{ "type": "button", "text": "Add account", "action": { "go": "add-account", "history": "cover" } }
```

### A screen, a sheet and a full-screen cover aren’t components

A screen may no longer contain a `screen`, `sheet` or `full-screen-cover` component. Each was drawn with nothing to give it a size, so a cover was 0px tall, and a prototype that has one is no longer valid.

To show a screen in a sheet, go to it with `"history": "present"`; to cover the whole screen, with `"history": "cover"`. Move what was inside the component to a screen of its own, and give that screen the attributes the inner screen had, such as `"background": "green"`.
