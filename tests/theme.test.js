import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import vm from "node:vm"
import { THEME_KEY } from "../src/config.js"

const path = new URL("../src/theme.js", import.meta.url)
const code = readFileSync(path, "utf8")

const run = (getItem) => {
  const attrs = {}
  const documentElement = {
    dataset: {},
    setAttribute: (k, v) => (attrs[k] = v),
  }
  const context = { document: { documentElement }, localStorage: { getItem } }
  vm.runInNewContext(code, context)
  return attrs["data-theme"] ?? documentElement.dataset.theme
}

test("theme.js sets a saved theme", () => {
  assert.equal(run(() => "dusk"), "dusk")
})

test("theme.js ignores a value that is not a lowercase word", () => {
  assert.equal(run(() => "A b"), undefined)
  assert.equal(run(() => null), undefined)
})

test("theme.js ignores a storage that throws", () => {
  assert.equal(run(() => { throw new Error("no") }), undefined)
})

test("theme.js is a classic script that holds THEME_KEY", () => {
  assert.ok(code.includes(THEME_KEY))
  assert.ok(!/^\s*(import|export)\b/m.test(code))
})
