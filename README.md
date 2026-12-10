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
npm start        # a bare page that draws a prototype, at http://localhost:8000/
npm test
npm run docs     # the docs site, at http://localhost:8001/
```

The docs site explains how to write a prototype, with a reference for every
part of the schema. It's published, with the viewer, at
<https://alphagov.github.io/govuk-mobile-prototype-schema/>.

[`AGENTS.md`](AGENTS.md) says how the code is built, and the rules for
working on it.

## Building a prototype with an agent

Designers build prototypes with an agent, such as Claude Code. The skills
their agents use, and the site that checks, saves and shares prototypes, are
[govuk-mobile-prototype-system](https://github.com/alphagov/govuk-mobile-prototype-system)'s.
This repository is the language they're written in: its guide, its checker
and its viewer.

## Releasing

A release is a tag, `vX.Y.Z`, made by the [Release workflow](.github/workflows/release.yml), which is installed from GitHub at its tag:

```sh
npm install github:alphagov/govuk-mobile-prototype-schema#v0.1.0
```

To make one:

1. Go to **Actions**, then **Release**, then **Run workflow**.
2. Enter the version, such as `0.1.0`, without the `v`. It must be greater than the latest release.
3. Run it.

It checks out `main`, installs, and runs `npm test`, so a failing test stops the release. Then it makes a commit on top of `main` with the new version in `package.json`, tags it `vX.Y.Z`, and pushes only the tag. Last, it makes a GitHub release, with notes listing the pull requests merged since the last one.

So a release's tag points to a commit that isn't on any branch. `main`'s `package.json` says `0.0.0`, because `main` isn't a release. Only a release's commit has its version. The tags are the list of versions.

A release installs only what `package.json`'s `files` lists: the engine and everything it reads (`viewer`, `src`, `schema/0`, `bank`, `components`), and the prototypes. Not the tests, tools or docs. govuk-mobile-prototype-system's viewer loads the engine from it: `src/adapters/components.js`, and the files in `src/files.js`.

## Licence

[MIT](LICENSE)
