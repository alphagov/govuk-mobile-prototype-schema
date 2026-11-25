# The data bank

Synthetic data that prototypes take instead of carrying their own. Every
value is made up, from ranges that can't belong to anyone where there are
such ranges, such as postcodes that don't exist.

| File | What it is |
|---|---|
| `councils.json` | Which council serves a postcode, shaped like the app's local authority service response |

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
