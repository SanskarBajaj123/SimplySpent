const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')

// The web and mobile apps carry copies of the same logic; edit both together.
for (const file of ['core.js', 'parser.js', 'report.js', 'api.js']) {
  test(`${file} matches the web copy`, () => {
    const read = (path) => readFileSync(join(__dirname, path), 'utf8').replace(/\r\n/g, '\n')
    assert.equal(read(`../src/lib/${file}`), read(`../../simply-spent-web/src/lib/${file}`))
  })
}
