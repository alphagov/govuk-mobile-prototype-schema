---
layout: sub-navigation
title: Proposed components
description: Using a component the library doesn’t have yet.
sectionKey: Guide
order: 6
---

## When the library doesn’t have it

A prototype uses the component library’s components. A screen that needs something the library doesn’t have has found a gap in it, and designing what isn’t there yet is often the point of a prototype.

For something one prototype needs, give it a [custom component](/guide/custom/) of its own. Propose one here when it should join the library.

While the library catches up, a component can be proposed here, in `components/`. It’s written as the library’s own are: a folder with its HTML, CSS, script and definition, using the library’s foundation, with a definition marked `proposed`. The schema includes it, so a prototype can use it like any other, and it can move into the library as it is.

Chat’s saved details are one:

```json
{
  "type": "chat-saved-details",
  "attributes": { "action": "Continue" },
  "name": "saved-details",
  "action": "submit",
  "children": [
    { "type": "chat-saved-detail", "attributes": { "label": "Date of birth", "source": "From your GOV.UK One Login" }, "name": "use-date-of-birth", "text": "8 March 1993" },
    { "type": "chat-saved-detail", "attributes": { "label": "Monthly rent", "source": "You told Chat on 2 October 2026" }, "name": "use-rent", "text": "£730" }
  ]
}
```

## Adding one

1. Add the component’s folder to `components/`, written as the library’s are. The library’s [build a component](https://alphagov.github.io/govuk-mobile-prototype-components/get-started/building-a-component/) says how.
2. Mark its definition `proposed`, with the design it comes from.
3. Run `npm run build`, which adds it to the schema, imports its script in `src/adapters/components.js`, and lists its files in `src/files.js`, for a viewer to keep offline. Then `npm test`.
