# GOV.UK app prototype schema

Prototype a journey through the GOV.UK app by writing it as JSON. The viewer
checks it against the schema, then runs it, drawing every screen with the
[GOV.UK app prototype components](https://github.com/alphagov/govuk-mobile-prototype-components),
so it looks and behaves like the app.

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

## Running it

You need Node 22 or later, and access to the component library's repository,
as npm installs it from GitHub.

```sh
npm install
npm start        # the viewer, at http://localhost:8000/
npm test
npm run docs     # the docs site, at http://localhost:8001/
```

The docs site explains how to write a prototype, with a reference for every
part of the schema. It's published, with the viewer, at
<https://turbo-adventure-1g15rnz.pages.github.io/>, for people with access to
this repository.

[`AGENTS.md`](AGENTS.md) says how the code is built, and the rules for
working on it.

## Licence

[MIT](LICENSE)
