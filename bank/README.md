# The data bank

Data that prototypes take instead of carrying their own. Every person and
place is made up, from ranges that can't belong to anyone where there are
such ranges, such as postcodes that don't exist.

| File | What it is |
|---|---|
| `councils.json` | Which council serves a postcode, shaped like the app's local authority service response |
| `dates.json` | How GOV.UK writes the day and the month of a date, from what was typed for each |

A prototype names the tables it `uses`, with the version of each it was
written against. The viewer loads them with it, and checks each against its
schema, `schema/0/<name>.schema.json`.

## Postcodes to try

| Postcode | What it finds |
|---|---|
| RV1 2AB | One council |
| NM3 5QT | A district council and its county council |
| WE7 9LP | Two councils sharing a postcode, chosen between by council or by address |

Any other postcode in the right format finds no council.

## Days and months

| Typed | As a day, `day` | As a month, `month` |
|---|---|---|
| `3` or `03` | 3 | March |
| `19` | 19 | Nothing |
| `November`, `NOV` or `nov` | Nothing | November |

September can be `Sept` too. Each is looked up apart, so the table can't say
that a date isn't real, such as 31 February.
