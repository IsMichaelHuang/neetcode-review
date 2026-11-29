import { test } from "node:test"
import assert from "node:assert/strict"
import { THEME_KEY } from "../src/config.js"
import { createApp } from "../src/app.js"
import { treeUrl } from "../src/github.js"
import { fakeFetch, fakeStorage, loadJson } from "./helpers.js"

const known = loadJson("data/problems.json")
const tree = loadJson("tests/fixtures/tree.json")
const routes = { [treeUrl()]: { status: 200, body: { tree } } }

const make = (storage) =>
  createApp({
    fetchFn: fakeFetch(routes).fetchFn,
    storage,
    known,
    now: () => new Date(2026, 10, 20, 12),
  })

test("view().theme is the saved theme before init ends", () => {
  const storage = fakeStorage()
  storage.setItem(THEME_KEY, "dusk")
  assert.equal(make(storage).view().theme, "dusk")
})

test("the theme is mist with no saved value or an unknown one", () => {
  const storage = fakeStorage()
  assert.equal(make(storage).view().theme, "mist")
  storage.setItem(THEME_KEY, "neon")
  assert.equal(make(storage).view().theme, "mist")
})

test("setTheme ignores an unknown id", () => {
  const storage = fakeStorage()
  const app = make(storage)
  app.setTheme("x")
  assert.equal(app.view().theme, "mist")
  assert.equal(storage.getItem(THEME_KEY), null)
})

test("setTheme sets and saves a known id", () => {
  const storage = fakeStorage()
  const app = make(storage)
  app.setTheme("dusk")
  assert.equal(app.view().theme, "dusk")
  assert.equal(storage.getItem(THEME_KEY), "dusk")
})

test("refresh picks up a theme that another app saved", () => {
  const storage = fakeStorage()
  const app = make(storage)
  storage.setItem(THEME_KEY, "rose")
  app.refresh()
  assert.equal(app.view().theme, "rose")
})

test("a read that throws in refresh keeps the current theme", () => {
  const storage = fakeStorage()
  const app = make(storage)
  app.setTheme("sand")
  storage.failReads = true
  app.refresh()
  assert.equal(app.view().theme, "sand")
})

test("a theme change does not change the export text", async () => {
  const app = make(fakeStorage())
  await app.init()
  const before = app.exportText()
  app.setTheme("graphite")
  assert.equal(app.exportText(), before)
})
