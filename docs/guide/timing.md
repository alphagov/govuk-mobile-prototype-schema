---
layout: sub-navigation
title: Timing
description: Screens that go on by themselves, as Chat’s replies arrive.
sectionKey: Guide
order: 5
---

## Going on by itself

A screen’s `after` goes on to another screen after a while, unless the person moves on first. Chat uses it for a question being sent, then the answer being generated, then the answer:

```json
"register-sending": {
  "attributes": { "background": "chat" },
  "after": { "seconds": 0.6, "go": "register-generating", "history": "replace" },
  "scroll": "end",
  "components": [ … ]
}
```

`replace` keeps each step out of the history, so going back skips them. One that goes back to a screen the person has been on, such as after saying “Saving”, takes [`return`](/guide/moving/#returning-to-a-screen) instead.

## Opening at the end

`"scroll": "end"` opens a screen scrolled to its end, as a conversation opens at its newest message.
