# Working on this repository

How the code is built, and the rules we've agreed while building it.

## What it is

A way to prototype journeys through the GOV.UK app by writing them as JSON,
to a schema. A PWA, the viewer, checks a prototype and runs it, drawing every
screen with the GOV.UK app component library,
[govuk-mobile-prototype-components](https://github.com/alphagov/govuk-mobile-prototype-components).
The app prototype, `prototypes/app.json`, recreates the library's own
examples (Home, Settings, Driving and Chat), and each screen must match its
hand-written example.

## Principles

- **Minimal dependencies.** The component library is the only one at runtime.
  Use the platform, and small code of our own, before adding a package. A new
  dependency is a decision for the owner, with the reason written down here.
  The only ones for development build the docs site: Eleventy and the GOV.UK
  Eleventy plugin, the same as the component library's site, so the two look
  and work alike. Nothing the viewer loads, and nothing the tests run, uses
  them.
- **Hexagonal.** A pure domain at the centre, use cases around it, adapters at
  the edges, and everything wired together in one place.
- **The schema is a small, general language.** It's for prototypes no one
  has thought of yet, so each construct is one most languages have:
  variables (paths), string templates, `if` (`when`), first match (`next`),
  loops (`each`), named values (`derived`), logic (`all`, `any`, `one`,
  `not`, and comparisons such as `is` and `contains`) and lists (`lookup`,
  `pick`, `filter`). Nothing in it is about one journey, such as Chat's
  topics: build that from the general constructs instead. What the app does,
  such as going to a screen or presenting a sheet, is the platform's, in
  actions. A construct earns its place when it's a standard language
  feature and more than one journey needs it. It stays declarative, with no
  functions, recursion or arithmetic, so a prototype always finishes, is
  checked by the schema, and is safe to open.
- **Code only in a sandbox.** What the schema can't describe, such as a new
  control or a game, is a custom component: HTML, CSS and JavaScript kept in
  the prototype's `custom-components`, as `html`, `css` and `js`, the three
  files a library component has. Its code runs only in a frame with
  `sandbox="allow-scripts"`, whose page the viewer writes as its `srcdoc`,
  with a policy that lets it load and fetch nothing
  (`src/adapters/sandbox.js`). It's given its attributes, and can send the
  prototype a value and press its action, and nothing else. Nothing it sends
  is ever run, or added to the viewer's page as markup. That keeps it from
  the viewer, not from the network: it can still send a little of what it's
  given to an address of its choosing, so it's code to trust as much as
  whoever wrote it. See "Custom code can still send a little out", below.
- **Hosted only under alphagov.** A page that looks like GOV.UK, with fields
  to fill in, on an address that isn't gov.uk, is what phishing looks like:
  Google Safe Browsing flagged an earlier copy of this site, on a domain of
  its own, as deceptive within hours. It's served from alphagov's GitHub
  Pages, as the component library's site is.
- **Vanilla client-side JavaScript.** ES modules the browser loads as they are:
  no framework, no bundler, no build step for the viewer.

## Layout

| Path | What it is |
|---|---|
| `src/domain/` | The prototype format, validation and the journey: what each screen shows, and what pressing, typing and going back do. Pure: no DOM, no `fetch`, no storage, so it runs in node and the browser alike |
| `src/use-cases/` | What the person can do: open a prototype, press, type, go back. They call the domain, and reach the outside only through the ports they're given |
| `src/adapters/` | The edges: drawing a screen with the library's elements, custom components in sandboxed frames (`sandbox.js`), loading a prototype, the notes beside the phone, with a marker on each component they're about, and the look the phone is drawn in (`look.js`) |
| `schema/0/` | The prototype schema. `components.schema.json` is **generated** by `npm run build` from `schema/components.base.json` (what every component may have: `when`, actions, validation, groups) and the component library's own definitions. Edit those, never the generated file |
| `prototypes/` | Prototypes, as JSON, each loaded by its id: `?prototype=app` |
| `components/` | Components proposed for the library, which prototypes can use before they join it, such as Chat's saved details. Written as the library's are, with the library's foundation, and a definition marked `proposed`, so the schema includes them and they could join it as they are |
| `bank/` | Synthetic data that prototypes take, such as which council serves a postcode, each table checked against its schema in `schema/0/` |
| `viewer/` | The PWA: the page, with the library's frame around the phone, the service worker and manifest. `main.js` is the composition root, where adapters are made and handed to the use cases |
| `viewer/sandbox/` | The runtime each custom component's frame runs first, written into its page inline: it draws the component's code and gives it the `component` object |
| `tools/serve.js` | A static file server for local use and the tests, from node's built-ins |
| `tools/build.js` | Builds what's generated: the components schema |
| `tools/compare.js` | Screenshots each prototype screen beside the library's hand-written example of it, and says where they differ |
| `tools/chrome.js` | Drives the installed Chrome over its DevTools protocol, for `compare.js` |
| `tools/firefox.js` | Drives the installed Firefox over WebDriver BiDi, with as much of the same page as `chrome.js`, so a test can run in both |
| `docs/` | The docs site, built with Eleventy as the component library's is. It documents the schema, not the components, which the library's own site does: its reference is drawn from the hand-written schema, and the viewer is copied into it as it is, so each prototype opens from its page |
| `tests/` | `node:test`, built into node |

## Commands

Run from the repository's root, with Node 22 or later.

```
npm install   # the component library, at its pinned tag
npm test      # everything
npm run build # after moving the library's pin: rebuilds the components schema
npm start     # the viewer at http://localhost:8000/
npm run compare # each screen against the library's example of it; see below
npm run docs  # the docs site at http://localhost:8001/, rebuilt as you edit
npm run docs:build # the docs site, to _site/
npm run deploy # the docs site, with the viewer, to GitHub Pages; see below
```

## Deploying

`npm run deploy` builds the docs site, which has the viewer in it, and
commits it to the `gh-pages` branch, which GitHub Pages serves as it is, at
<https://alphagov.github.io/govuk-mobile-prototype-schema/>, built with that
path as its prefix. It's built
on your machine, not by GitHub Actions. Run it from a clean checkout
of `main`: it refuses to deploy uncommitted changes, so what's live is always a
commit.

## Continuous integration

`.github/workflows/test.yml` runs the tests and builds the docs site on every
pull request, and on `main`, on the lowest Node `engines` allows. It installs
with `--ignore-scripts`, and its checkout keeps no token.

## Releasing

A release is a tag, `vX.Y.Z`, made by the Release workflow
(`.github/workflows/release.yml`), run by hand from Actions, as the
component library's are; the README says how. The server in
govuk-mobile-prototype-system installs it at its tag, and serves the viewer
from it. It installs only what `files` in `package.json` lists: every
directory the viewer reads, the same as `tools/serve.js` serves, and the
prototypes. A test fails if the two differ, or if `package.json` has a script
npm would run on install. `main`'s `package.json` says `0.0.0`: only a
release's commit, which is on no branch, has its version.

**No install scripts run.** `.npmrc` says `ignore-scripts=true`, and the
workflow passes `--ignore-scripts` too, so no package's install script runs
in a job that can push; its checkout keeps no token, which only the step
pushing the tag is given. The only packages with install scripts are the
docs server's optional file watchers, and it watches without them. A package
that needs one is a decision for the owner, like any dependency.

## The component library

- **It draws everything inside the phone.** A component of type `text-field`
  becomes `<govuk-app-text-field>`. Its `attributes` are its element's
  attributes, kept apart from the engine's own keys (`type`, `text`,
  `children`, `action`, `when`, `validation`, `name`), as some of the library's
  attributes have the same names, such as a row's `type`. Nothing here styles
  a library class. A screen that needs something the library doesn't have has
  found a gap in it: a prototype's custom component fills it for that
  prototype, and a proposed component, in `components/`, fills it for the
  library.
- **No link it draws goes anywhere.** The library draws a real link to
  whatever address it's given, and a prototype can give any, so the adapter
  never gives it one: an `href`, or an attribute ending `-href`, is drawn as
  `#link-1`, and the address is kept for the viewer to say where the link
  would have gone. Stopping the press wouldn't be enough, as a browser can
  open a link in a new tab. It's still a link to the keyboard and a screen
  reader. A test fails if a template of the library's draws a link from an
  attribute of any other name.
- **Pinned to a tag,** installed from GitHub with npm, and recorded in the
  lockfile. The version moves only on purpose. A test fails if it isn't pinned
  to a tag, or if anything else is a dependency.
- **Served from `node_modules`, and nothing else is.** The server hands out the
  library's directory and the viewer's, nothing more.
- **Offline.** The service worker's `FILES` lists every library file the viewer
  loads. A test checks each exists.
- **The service worker keeps `FILES`, and nothing else,** so the prototypes
  the viewer comes with open offline, and one from anywhere else never
  does: a server that gives a prototype only to the people it has invited
  can withdraw it, and nothing on a phone still opens it. It keeps nothing
  from a query, such as an invitation's key, and no answer that says
  `no-store`. Anything else is the browser's to fetch, as if the worker
  weren't there.
- **Its caches are called `viewer-` and a number, and it touches no
  others:** a cache belongs to the whole site, which on alphagov.github.io
  is every alphagov Pages site. The number goes up when phones must drop
  what they kept before.

## The schema

- **A prototype can only use what the library has,** as the library defines
  it. Each of the library's elements becomes a schema: its attributes, with
  their types and allowed values; `text` if it takes text; `children`, of the
  elements it says may go inside it; `action` if it can be pressed (it reads
  `href` or `name`); and `name` and `validation` if it can hold a value (it
  reads `name`). A part, such as a grouped list's row, goes only inside its
  component.
- **A screen's own `attributes` are the library's screen's,** such as
  `background`, checked against its definition like any component's.
- **How a screen is reached is the engine's:** `history` on a button's
  action pushes it, presents it in a sheet, replaces the current one or
  resets everything behind it. `{ "tab": … }` shows the tab that starts on
  that screen, each tab with its own history. A screen's `status-bar` is
  given to the library's frame. The adapter draws a sheet as the library's
  `<govuk-app-sheet>`, with the screen it was presented from behind it.
- **A choice is a field with a `value` of its own,** such as a segment of a
  segmented control: several share a `name`, and choosing one sets it to that
  value. Its `chosen` attributes, such as `{ "selected": true }` or
  `{ "icon": "check" }`, are among its attributes only while it's the one
  chosen. The one written that way is where it starts. `when: { "is": { "topics": "all" } }` shows what goes
  with a choice. Choosing one draws the screen again, keeping its place and
  focus.
- **A `name` is the engine's only on a control,** an element that also reads
  a `value` or an `href`. On anything else, such as an address, `name` is an
  attribute like any other: the person's name.
- **Text can have the library's inline elements in it,** where the library
  allows them: `"text": [{ "type": "strong", "text": "Expired" }, " 28 March 2026"]`.
- **A group with `each`** shows its children once for each item of a list,
  such as the councils a postcode finds, with `item` and `index`. A group can
  go wherever its children could. A derived `pick` turns the `index` chosen
  back into its item.
- **`contains` finds words in text,** at the start of a word, whatever its
  case. **A derived `condition`** names one, as true or false, and **a
  derived `filter`** keeps the items of a list a condition holds for. Chat
  names a condition for each topic, and `one` of them holding is a question
  it understood. It keeps what was asked with `set`, so typing the next
  question doesn't change the one on show. A derived value is worked out
  without a group's `item`, so it's the same wherever it's used, and one
  that refers to itself is missing.
- **A component is named by where it's written,** as a JSON pointer, such
  as `/screens/home/components/1/children/1`: the checks name it so in
  their errors, and the engine gives each component it describes its
  pointer, as `at`, so whatever shows a prototype can point at one. It's
  not enumerable, so it's not part of what's compared to see whether a
  screen has changed. One hidden by its `when` leaves the others' pointers
  as they are, and an `each` group's children have the same pointer each
  time. The language has no ids of its own.
- **A new version of a prototype resumes the journey so far** (`resume` in
  the domain, `load` on a running journey), such as one its designer has
  just saved: what's been typed, chosen and kept stays, and so do the
  screens on show and behind it, while every one is still there;
  otherwise it's on the screen that was on show, or the start.
- **An empty list is missing,** as a search that found nothing is.
- **A `note` is a comment,** for the people looking at the prototype, never
  its user: on a component, a group or a screen. The engine passes it on with
  its values filled in, and only with a component that's shown. It's apart
  from a component's attributes, some of which are called `note`, such as a
  Chat answer's. The display hands each screen's notes, with the elements
  drawn for each, to the viewer's notes, which lists them beside the phone
  and marks each component with a numbered flag beside the phone, or a dot
  on it where the app fills the window, on a layer of its own, so nothing
  styles the library's. They're off until switched on: with their button, by shaking the phone
  where the app fills the window (`src/adapters/shake.js`, as the library's
  examples tell a shake), or with `?notes=on`. A prototype with notes says
  to shake when it opens on a phone. Where motion isn't coming and the
  browser asks first, as an iPhone's does, it asks from a button on that
  card, as iOS asks only in answer to a tap: never on whatever is tapped
  first in the journey.
- **The phone fills the viewer's stage, not the window.** The library's frame
  is fixed to the window; the stage contains its layout, so the frame fits
  the phone to the room the notes leave, without the viewer styling the
  frame's classes.
- **A button with a name and value of its own gives its value when it's
  pressed,** before its action, as a form's submit button sends its own: a
  Chat example question asks itself, with `submit`.
- **`dismiss`** closes the sheet the screen is in, however far into it.
- **`set`** keeps values and stays, such as that something has been removed.
- **`when` can combine conditions** with `all` and `any`, and `is` can ask
  whether a checkbox is true or false. A field holding true or false is drawn
  `checked` from what's kept, so a toggle keeps its state when its screen is
  drawn again.
- **A screen's `after`** goes on by itself after a while, as Chat's replies
  arrive, unless the person moves on first. **Its `scroll: "end"`** opens it
  at its end, as a conversation does.
- **Typing draws the screen again only when something else on it changes,**
  such as a submit button no longer disabled, keeping focus and the cursor.
- **`?screen=` opens a prototype on any screen,** such as one of several
  states of a screen, to look at.
- **The viewer checks a prototype before running it,** and says what's wrong
  instead. The engine trusts what it's given.
- **A screen a prototype names must be one it has:** where it starts, and
  wherever a `go` or a `tab` names one, in an action, a `next` or an
  `after`. The checks say where each is that isn't.
- **The checks are `src/domain/check.js`, and nowhere else.** The viewer
  makes them through `openPrototype`, and the server in
  govuk-mobile-prototype-system makes them on every prototype saved to it,
  reading the schema's files and the bank's tables from a release. So it stays
  pure and importable in node, and `SCHEMA_FILES` and `TABLES` say what to
  read. `tests/check.test.js` is that contract: it checks as a node caller
  does, and that the viewer's errors are the same.
- **The checks finish, whatever they're given,** and never throw: the
  server makes them on its one thread, on up to 5MB from anyone with a
  token. They list the first 100 errors, say there are more, and stop
  looking. Nothing compares every item of a list with every other, and
  something that isn't a component is told so once, not once for each kind
  of component. `tests/validate.test.js` holds each by counting the work
  done, not by a clock.
- **A custom component is `{ "type": "custom", "component": name }`,** one
  of the prototype's `custom-components`, each `{ html, css, js }`. Opening
  a prototype checks that every one a screen uses is there. It takes
  `attributes`, all text, with values filled in. Its `images` are data URLs,
  by file name, which its HTML and CSS refer to by name and its JavaScript
  finds in `component.images`: the runtime swaps each name for its data, so
  nothing is fetched. The schema checks each is a picture, of up to about
  1MB, and opening a prototype that it's the kind its name says. A use
  takes `name`, what the value it sends is kept as; `values`, the others it may send, by key, and what each
  is kept as, and it can set no others; and `action`, what pressing it does,
  always as written, never one it chooses. What it does at once comes to the
  viewer as one message, done in order, as a value it sends can draw its
  screen again and take its frame away. A value that outlives its screen,
  such as a high score, is the prototype's, given as an attribute and sent
  back. It's drawn in a sandboxed frame that sizes itself to
  what it draws. A frame that loads a second page has tried to leave, and is
  removed. WebRTC is taken away before its code runs, as no policy can stop
  it sending to any address.
- **Custom code can still send a little out.** A browser doesn't apply a
  policy to everything a page can ask of it. A component that adds
  `<link rel="preconnect" href="https://anything.example">` to its frame
  makes Chrome look that name up and connect to it, and the name can carry
  a little of what the component was given as attributes, or what was typed
  into it: a code review showed it in Chrome 158, on 2 December 2026. Other
  browsers, and other hints such as `dns-prefetch`, weren't tried. Fetching,
  sockets, pictures, other pages and windows were all stopped. The runtime
  doesn't try to stop this one: the component's code runs its own frame, so
  anything the runtime took away, it could put back. So nothing here says
  custom code can't reach the network, a prototype should give a custom
  component nothing it wouldn't give its author, and a person should type
  nothing real into one.
- **A custom component's frame fetches nothing,** so it works offline: a
  frame with an origin of its own is no page of the viewer's, and the
  service worker would never answer for it. The viewer writes its page, as
  its `srcdoc`, from the runtime it fetched once. That page keeps the
  viewer's policy, as a page written this way does, and adds its own, which
  lets it load and fetch nothing. The viewer's policy lets the
  runtime run inline by its hash, and `blob:` scripts, which the runtime
  runs the component's `js` from; no other inline script, and no inline
  style, so the runtime constructs its stylesheets. A test fails if the hash
  isn't the runtime's.
- **A test fails if the generated schema is stale,** so it can't drift from the
  pinned library.

## Lower-fidelity looks

- **A prototype can be drawn rougher,** so people looking at an early idea
  comment on the idea, not the polish: `?look=grayscale`, `?look=crayon` or
  `?look=sketch`, as `?notes=on` works, or the Look control in the viewer's
  corner. With no look, or one it doesn't know, nothing changes. Only how
  the phone's screen is drawn changes: every press, field, choice and
  journey works as without one. A test holds that, in each look.
- **It's the viewer's, not the language's, for now.** Whether a designer
  sets it in a prototype, per invitation, or both, is David's decision.
- **`viewer/looks.css` is the one stylesheet that reaches inside
  `<govuk-app>`,** so it's out of the viewer's cascade layer: on `#app`,
  and the phone that holds `#app`, by where it is, never a class of the
  library's: a filter, a clip-path, a font, and some of the library's
  colour tokens. The tokens aren't the library's public API, so moving its
  pin can change a look: check them by eye.
- **Grayscale is a CSS filter,** which keeps each colour's lightness, so text
  keeps its contrast. The focus ring, GOV.UK yellow, would go nearly white,
  so the tokens draw it in ink.
- **Crayon is coloured pencil:** the app's own colours, a little softened
  (`saturate(0.8)`), so GOV.UK is still recognisable, then an SVG filter,
  `#viewer-crayon`, in `viewer/index.html`, as Chrome only follows a filter
  in the same document: two displacement maps, long waves and a fine
  roughness, so every line is a little wobbly. It's on the phone, `#app`'s
  parent, so the library's phone around the screen, its bezel, status bar
  and home indicator, is sketched too. **Not on the viewer's stage,** which
  fills the window: an SVG filter is worked out over the whole element
  it's on, every frame anything in it moves, and there Firefox scrolled
  crayon at 17 frames a second, and sketch at 9. On the phone, with one
  octave of each noise and nothing laid under them, both scroll at about
  50 in Firefox 162. A test holds that the stage has no filter. The grain
  is what makes it pencil, not a warped screen: keep it. It was grey in
  v0.5.0; David decided on 9 December 2026 that it should keep its colour.
  A test holds that it does, from what's drawn.
- **Sketch is crayon in pencil:** the same wobble and handwriting, with no
  colour, as v0.5.0's crayon was, and grayscale's focus ring in ink. David
  asked for it on 9 December 2026, beside crayon. A test holds that it has
  no colour, from what's drawn.
- **Crayon and sketch are handwritten, in Patrick Hand,** under the SIL Open
  Font License 1.1, with the licence beside it in `viewer/fonts/`: 32KB,
  cut down to Latin. David decided this on 9 December 2026. Its small
  letters are smaller than the app's font's at the same size, so its
  `@font-face` draws it 112% bigger, and a test holds that its x is as tall
  as the app's. Lines are then as long as the app's, near enough, and wrap
  in much the same places. Only these looks fetch it, and a test holds that.
- **A custom component isn't sketched.** Chrome draws its frame, from
  another origin, with none of the filters around it once one is an SVG
  filter, so it's drawn as it is: not wobbly, and not handwritten, as the
  frame keeps the viewer's policy, which lets a font load only from the
  viewer's origin, and the frame's isn't that. In crayon it keeps its
  colours. In sketch, the viewer gives its frame a stylesheet that makes it
  grey (`frameStyles`, in `look.js`).
- **Crayon and sketch clip the screen themselves.** Firefox draws an SVG
  filter as if nothing inside the element it's on clipped what overflows
  it, except a clip-path: in v0.5.0 and v0.5.1 the screen ran on past the
  bottom of the phone, and the tab bar's glass went clear, as Firefox
  draws no blur behind glass inside one (Mozilla bug 1961378). v0.5.2 drew
  Firefox no wobble; David decided the wobble is essential. So, in every
  browser, `#app` is clipped to the phone's corners, and the glass is all
  but solid. The phone's own corners Firefox still rounds, as the filter
  is on the phone itself. A test holds the clip is there, in Chrome and
  Firefox, as headless Firefox draws filters as it should and can't show
  it's needed: whether Firefox draws it right, and how fast it scrolls, is
  checked by eye, in a window.
- **The screen stays inside the phone in every look.** A filter around an
  element that scrolls can, in some browsers, draw what's scrolled out of
  sight. A test holds, from what's drawn, that nothing is below the phone
  and the tab bar is along its bottom, in each look and colour scheme.

## What's this repository's, and what's the system's

- **This repository owns the language:** the schema, the guide that teaches
  it, the checker (`src/domain/check.js`), the viewer, and the bank. A
  release is those, and the prototypes.
- **govuk-mobile-prototype-system owns everything a designer's agent uses:**
  its skills, such as the one that builds prototypes, the site's API, the
  link a designer gives their agent, and `/agents.md`. The skills are there
  because they use those. David decided this on 8 December 2026, after a
  first skill was added here, then moved there.
- **So add no skill here,** and nothing else written for a designer's agent.
  Change the language, and the system's skills may need changing to match:
  say so in the pull request, for whoever moves the system's pin.
- The system's skills' examples are checked as the docs' are:
  `tests/examples.js` is copied to its `tests/helpers/examples.js`.

## Testing

- **The domain and use cases carry the logic,** so they're tested directly, in
  node, against small prototypes written in the test. Use fake ports, not a
  mocking library.
- **The adapters stay thin,** so there's little in them a node test can't reach
  through the use cases.
- **In the browser,** there are three tests: in `tests/offline.test.js`, a
  prototype that's withdrawn can't be opened offline, in
  `tests/links.test.js`, no link the app prototype draws goes anywhere,
  and in `tests/look.test.js`, each look draws and works as it should.
  `tests/look.test.js` also runs in Firefox, with `tools/firefox.js`, as
  Firefox draws filters its own way.
  `tools/chrome.js` drives the
  installed Chrome over its DevTools protocol, with node's own `WebSocket`,
  rather than a package. They're skipped where Chrome isn't installed, as it
  isn't where pull requests are tested, so each has tests beside it that
  hold the same rules everywhere, with fakes: of the browser's caches and
  network in `tests/service-worker.test.js`, and of a page in
  `tests/links.test.js`.
- **Each prototype screen matches the library's example of it.** `npm run
  compare` screenshots both, in light and dark, with the glass turned off,
  and writes the two beside where they differ to `.compare/`. It needs the
  viewer running, and the library's docs site from its own checkout, as the
  examples aren't in its package. A screen is listed in `SCREENS` once its
  prototype exists. A difference already known, such as a picture the
  package doesn't have, is taken out of the example by a script that says
  why, so the rest still shows. Chrome smooths a few edges differently
  depending on where they fall, so a pixel only counts as different when its
  colour is well apart, and a pixel next to it is too.
- **The docs' JSON examples are checked against the schema,** each as what
  it is: a prototype, a screen, a component of its type, or a `next`. An
  example that leaves something out says so with "…", and isn't checked. Any
  other that isn't JSON fails, naming its file.
- **Break a test on purpose, and see it fail,** before trusting it.

## Known differences from the library's examples

- **The One Login picture.** Settings' example shows the app's own image,
  which isn't in the library's package, so the comparison takes it out of the
  example.
- **What shows behind a sheet.** The viewer draws the whole screen a sheet
  was presented from, set back behind it. The example draws only its top,
  which is all that shows. They match within the comparison's tolerance.
- **Tabs keep their place, but it can't be seen yet.** Each tab has its own
  history, but the app hides the tab bar on any screen pushed on top of a
  tab's first, so there's no way to leave a tab partway through.
- **Universal Credit's reply.** The example names the details chosen ("Use my
  name and income"); the prototype says "Use my saved info", as the schema
  can't make a sentence from a list.
- **A new chat starts empty,** without the example's questions to try, which
  it offers once it can't answer what's asked. The comparison takes them out
  of the example.
- **Custom components restart when their screen is drawn again,** as a frame
  reloads when it's put back into the page.

## Gaps found in the library

- **A choice has nowhere to show an error.** Only `text-field` takes an
  `error`. A grouped list, its selectable rows and a segmented control take
  none, so the engine gives a choice no error, and a message on its
  `required` is never seen: the person is kept on the screen and not told
  why. Until the library has somewhere, a choice's `required` goes without a
  message, which disables the submit button, as the app does. What it would
  need: an `error` on `govuk-app-grouped-list` and
  `govuk-app-segmented-control`, drawn above the choices as a text field's
  is above its field, and read out with them. The engine would then give a
  choice's error to the component its choices are in.

## Open questions

- Should a designer set a prototype's look in the prototype, per
  invitation, or both? Should one component be able to have a look of its
  own, such as a new feature sketched among the app's finished screens?
  And should the library have a rough look of its
  own, so icons and pictures can be drawn as crossed boxes, and fills as
  outlines?

- Should a prototype's vocabulary be exactly the library's, or a layer over
  it?
- Who decides when the library's pinned version moves, and what checks it?
- Once a prototype matches its hand-written example, should the library's
  examples be generated from prototypes, so there's one of each, not two?
- Custom code can send a little of what it's given to any address. Who may
  give a prototype with custom code to the people invited to see it?
- Custom components can't leave their frame for anywhere outside the
  viewer's own site, as the viewer's policy allows frames only from there.
  On alphagov.github.io, that's every alphagov Pages site: should the viewer
  have a domain of its own?
