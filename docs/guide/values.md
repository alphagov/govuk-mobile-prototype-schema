---
layout: sub-navigation
title: Values and conditions
description: What a person types and chooses, checking it, showing it, and the conditions that decide what happens next.
sectionKey: Guide
order: 3
---

## Fields

A component that holds a value, such as a text field or a toggle, takes a `name`, and what it holds is kept under that name for the rest of the journey:

```json
{
  "type": "text-field",
  "attributes": { "label": "Postcode", "hint": "For example SW1A 2AA", "type": "postcode" },
  "name": "postcode",
  "validation": [
    { "rule": "required" },
    { "rule": "pattern", "value": "^[A-Za-z]{1,2}[0-9][A-Za-z0-9]? *[0-9][A-Za-z]{2}$", "message": "Enter a postcode in the correct format" }
  ]
}
```

A toggle or checkbox holds `true` or `false`, and keeps its state when its screen is drawn again.

## Validation

`validation` is checked, in order, when the screen is submitted. The first rule that fails shows its message against the field, and the person stays on the screen. The rules are `required`, `pattern`, `min-length` and `max-length`. `required` without a `message` disables the screen’s submit button until something is given, as the app does when no council is chosen.

Only a text field shows a message. A [choice](#choices) has nowhere to show one yet, as the component library’s lists and segmented controls take no error. So write a choice’s `required` without a `message`, and the person can’t go on until they choose:

```json
{ "type": "grouped-list-row", "attributes": { "type": "selectable", "value": "Hedge" }, "text": "Hedge", "name": "kind", "chosen": { "icon": "check" }, "validation": [{ "rule": "required" }] }
```

The component library’s rule for a disabled button is: “Disable a button only while the screen is waiting for something the user has to give first, such as a postcode, and make it clear what that is.” So the screen’s heading or text must say what to choose. The GOV.UK Design System says to [avoid disabled buttons](https://design-system.service.gov.uk/components/button/#disabled-buttons) where you can, as they have poor contrast and can confuse people: use one only where it’s clear what’s missing.

A button waiting on something else, which no field requires, can be written twice, each with a `when`:

```json
{ "type": "button", "when": { "missing": "kind" }, "attributes": { "disabled": true }, "text": "Continue" },
{ "type": "button", "when": { "present": "kind" }, "attributes": { "type": "submit" }, "text": "Continue", "action": "submit" }
```

## Choices

A choice is one of several components with the same `name`, each with a `value` of its own, such as the segments of a segmented control or a list’s selectable rows. Choosing one sets the name to its value. Its `chosen` attributes are among its attributes only while it’s the one chosen. The one written with them already is where it starts:

```json
{ "type": "segmented-control-item", "name": "topics", "attributes": { "value": "yours", "selected": true }, "chosen": { "selected": true }, "text": "Your topics" },
{ "type": "segmented-control-item", "name": "topics", "attributes": { "value": "all" }, "chosen": { "selected": true }, "text": "All topics" }
```

## Conditions

A component’s `when`, and a `next`’s, is a condition. Exactly one of:

| Condition | Holds when |
|---|---|
| `{ "present": "council" }` | The path leads to a value |
| `{ "missing": "council" }` | It doesn’t |
| `{ "is": { "topics": "all" } }` | The value at the path is exactly that, text or `true` or `false` |
| `{ "contains": { "text": "asked", "words": ["caring", "carer"] } }` | The text at `text` has any of the words in it |
| `{ "all": [ … ] }` | All the conditions listed hold |
| `{ "any": [ … ] }` | Any of them does |
| `{ "one": [ … ] }` | Exactly one of them does |
| `{ "not": { … } }` | The condition doesn’t hold |

An empty list counts as missing, so `missing` holds for a search that found nothing.

```json
{ "type": "grouped-list-row", "attributes": { "type": "topic", "icon": "directions_car" }, "text": "Driving", "when": { "is": { "topics": "yours" } }, "action": { "go": "driving" } }
```

## Finding words in text

`contains` finds words in what someone typed:

- A word is found at the start of a word in the text, whatever its case and the punctuation around it, so `passport` is found in “Passports?”.
- Several words, such as `council tax`, are found as those words, in that order.
- `words` can be a path instead of a list, such as `item.keywords` when [filtering a list](/guide/lists/#filtering-a-list).

It matches words, it doesn’t understand them.

## Naming a condition

A derived `condition` is whether a condition holds, `true` or `false`, so it’s written once and used by name. Chat answers a question about one of three things, and offers questions to try for anything else:

```json
"derived": {
  "about-passport": { "condition": { "contains": { "text": "asked", "words": ["passport"] } } },
  "about-caring": { "condition": { "contains": { "text": "asked", "words": ["caring", "carer"] } } },
  "about-council-tax": { "condition": { "contains": { "text": "asked", "words": ["council tax"] } } },
  "understood": { "condition": { "one": [{ "is": { "about-passport": true } }, { "is": { "about-caring": true } }, { "is": { "about-council-tax": true } }] } }
}
```

Each answer is shown when the question was understood and is about its topic. The reply for anything else is shown when it wasn’t, so a question about two of them, such as “Can I pay council tax at the passport office?”, gets that reply too:

```json
{ "type": "chat-answer", "when": { "all": [{ "is": { "understood": true } }, { "is": { "about-passport": true } }] }, "children": [{ "type": "text", "text": "You can renew your adult passport online or with a paper form." }] },
{ "type": "chat-answer", "when": { "is": { "understood": false } }, "children": [{ "type": "text", "text": "Sorry, I can’t answer that in this prototype. I can tell you about passports, caring for someone or council tax." }] }
```

## Keeping what was sent

What a field holds changes as the person types. To keep what they sent, such as a question, copy it with `set` when the screen is submitted, and show the copy:

```json
"next": [{ "set": { "asked": "question" }, "go": "chat-generating", "history": "replace" }]
```

Chat shows `{{ asked }}`. Shown as `{{ question }}`, the question on screen would change as the person typed the next one.

## Showing a date someone typed

GOV.UK asks for a date in three fields, Day, Month and Year, and takes the month as a number or a word. To show it back as GOV.UK writes dates, such as “19 November 2027”, look up the day and the month in the [data bank](/guide/lists/#the-data-bank)’s `dates` table:

```json
"uses": { "dates": "0" },
"derived": {
  "typed-day": { "lookup": { "table": "dates", "key": "mot-day", "normalise": ["uppercase", "remove-spaces"] } },
  "typed-month": { "lookup": { "table": "dates", "key": "mot-month", "normalise": ["uppercase", "remove-spaces"] } }
}
```

`mot-day`, `mot-month` and `mot-year` are the fields. A derived value needs a name of its own, never its field’s. Then show the day found, the month found, and the year as it was typed:

```json
{ "type": "grouped-list-row", "attributes": { "type": "detail", "detail": "{{ typed-day.day }} {{ typed-month.month }} {{ mot-year }}" }, "text": "MOT due" }
```

| Typed | Shown |
|---|---|
| `19`, `11`, `2027` | 19 November 2027 |
| `03`, `03`, `2027` | 3 March 2027 |
| `3`, `NOVEMBER`, `nov` or `Nov` for the month, `2027` | 3 November 2027 |
| `19`, `13`, `2027` | 19 2027, as there’s no month to show |
| `31`, `2`, `2027` | 31 February 2027 |

A day or month that isn’t one is missing, as is one that hasn’t been typed. So refuse it on the screen that asks, with an [error](/guide/moving/#where-submitting-leads) against its field:

```json
"next": [
  { "when": { "missing": "typed-day.day" }, "error": { "field": "mot-day", "message": "MOT date must be a real date" } },
  { "when": { "missing": "typed-month.month" }, "error": { "field": "mot-month", "message": "MOT date must be a real date" } },
  { "go": "vehicle", "history": "return" }
]
```

The year is shown as it was typed, so check it with a `pattern`, such as `^[0-9]{4}$`. The day and the month are looked up apart, so nothing here refuses 31 February.

To show another date until the person has changed it, [keep what was sent](#keeping-what-was-sent), and show each with a `when`. `set` takes a path into what was found:

```json
"next": [{ "set": { "new-day": "typed-day.day", "new-month": "typed-month.month", "new-year": "mot-year" }, "go": "vehicle", "history": "return" }]
```

```json
{ "type": "text", "when": { "missing": "new-day" }, "text": "MOT due 14 June 2026" },
{ "type": "text", "when": { "present": "new-day" }, "text": "MOT due {{ new-day }} {{ new-month }} {{ new-year }}" }
```

## A button that gives a value

A button with a `name` and a `value` of its own gives that value when it’s pressed, before its `action`, as a form’s submit button sends its own. Chat’s questions to try ask themselves this way:

```json
{ "type": "chat-example-question", "name": "question", "attributes": { "value": "How do I renew my passport?" }, "text": "How do I renew my passport?", "action": "submit" }
```

## Paths

A path names a value, with a dot to step inside it: `council.parent.name`. It looks among values kept by `set`, what the person typed and chose, and [derived values](/guide/lists/). A path never computes anything: there’s no arithmetic, no function and no default. It can have up to 100 characters, with its dots.
