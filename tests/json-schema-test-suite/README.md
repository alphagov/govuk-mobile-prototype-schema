# JSON Schema test suite (selected files)

Copied from the official [JSON-Schema-Test-Suite](https://github.com/json-schema-org/JSON-Schema-Test-Suite)
at commit `38dea932b02986f496345bf007108277777630bf` (11 Nov 2026), under its MIT
licence, which is in `LICENSE` here. These are test data, not code: nothing in
them runs.

`../json-schema-test-suite.test.js` runs every test case that applies to
2020-12 against our validator.

## Which files

Only the files for keywords our schemas use, from the suite's
`validation/tests/` directory:

- one file per keyword we support: `additionalProperties`, `allOf`, `const`,
  `dependentRequired`, `enum`, `format-date`, `format-regex`, `if-then-else`,
  `items`, `maxLength`, `maxProperties`, `maximum`, `minItems`, `minLength`,
  `minProperties`, `minimum`, `oneOf`, `pattern`, `properties`,
  `propertyNames`, `ref`, `required`, `type`, `uniqueItems`
- `boolean_schema`, because `additionalProperties: false` is one;
  `default`, because we accept it; `infinite-loop-detection`
- from `optional/`: `bignum`, `ecmascript-regex`, `float-overflow`,
  `format-regex`, `non-bmp-regex`, `zero-terminated-floats`. These are the ones
  that test how numbers and regular expressions behave, which is where a
  JavaScript implementation could differ.

Files for keywords we don't support aren't copied. Our validator would refuse
to load every case in them, so they would test nothing.

## What does not run

- **Cases that use a keyword we don't support** can't load. They're listed in
  `not-run.json` with the reason, and the test fails if that list changes.
  Usually the keyword (`prefixItems`, `else`, `multipleOf`…) sits beside one we
  do support.
- **Cases tagged `format-annotation`** expect `format` to be a note only. Ours
  checks it, so they don't apply.
- **Nine tests in `optional/bignum.json`** load and run, but give the
  other answer. They're listed in `KNOWN_DIFFERENCES` in the runner. JavaScript
  reads every number as a 64-bit float, so two numbers that differ beyond about
  16 significant digits arrive as the same number.

## Updating

Copy the same files from a newer commit, update the commit above, and run
`UPDATE_NOT_RUN=1 npm test`. Then read the diff to `not-run.json`.
