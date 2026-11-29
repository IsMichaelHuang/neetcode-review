# Themes: a Theme menu in Settings

## Context

The page has one color theme, Pond mist, with a light and a dark form.
The system setting picks the form. Michael asked for more themes and
chose "a picker in Settings" (answer recorded 2026-11-29). This change
adds four palettes and a Theme menu. Pond mist stays the default.

## Goal and non-goals

Goal: the user picks one of five themes on the Settings page. The page
changes colors at once, and keeps the choice on the next visit.

Non-goals: a light or dark switch (the system setting still decides),
custom colors, the theme in the export file, a change to the layout.

## Acceptance criteria

1. Given the Settings page, then a "Theme" select shows five options:
   Pond mist, Sand, Dusk, Graphite, Rose. Pond mist is the default.
2. Given a theme choice, then `<html>` gets `data-theme="<id>"` at once,
   and the id is saved under `neetcode-review:theme`.
3. Given a saved theme, when the page loads, then `src/theme.js` sets
   `data-theme` before the first paint, so no Pond mist flash occurs.
4. Given each theme, then it has a light block and a dark block of the
   ten tokens, and both pass every check in `tests/contrast.test.js`.
5. Given a saved value that is not a known id, or a storage that
   throws, then the page uses Pond mist and shows no error.
6. The export file, `validate`, and the state object do not change.

## Design

Theme ids and labels, in `src/config.js`:

```js
export const THEMES = Object.freeze([
  ["mist", "Pond mist"], ["sand", "Sand"], ["dusk", "Dusk"],
  ["graphite", "Graphite"], ["rose", "Rose"],
])
export const DEFAULT_THEME = "mist"
export const THEME_KEY = "neetcode-review:theme"
```

CSS. A new file `themes.css` holds, for each new theme, a block
`:root[data-theme="sand"] { ...10 tokens }` and a block inside
`@media (prefers-color-scheme: dark)` with the dark values. The
attribute selector is more specific than `:root`, so file order against
`styles.css` does not matter. Pond mist stays in `styles.css` and needs
no block: `data-theme="mist"` matches no rule. `index.html` links
`styles.css`, `themes.css`, `lists.css` in that order. `styles.css` is
at 366 lines, so the themes cannot go there (400 line limit).

Values, all checked with a copy of the contrast rules:

Light:

| Token | Sand | Dusk | Graphite | Rose |
|-------|------|------|----------|------|
| paper | f3ede3 | eceaf4 | eceded | f4eaee |
| sheet | fdfaf5 | fbfaff | fcfcfc | fffafc |
| ink | 2e2720 | 24223a | 222426 | 34222b |
| ink-2 | 62574b | 57546f | 575b60 | 6b5560 |
| rule | e4dbcd | dcd9ea | dcdee0 | e8d8df |
| edge | 857868 | 77748f | 767a80 | 8a7380 |
| accent | 9a4a2a | 4b47a0 | 2f5f9e | 8e3563 |
| clean | 3c6b2f | 2b6a4d | 2a6a45 | 2f6a48 |
| struggled | 81560f | 7d5614 | 7d5612 | 7f5513 |
| failed | a63a33 | 993a4a | a53d3a | a53a36 |

Dark:

| Token | Sand | Dusk | Graphite | Rose |
|-------|------|------|----------|------|
| paper | 1c1814 | 16151f | 151617 | 1d1519 |
| sheet | 26201b | 1f1d2b | 1e2022 | 281e23 |
| ink | efe7dc | e8e6f3 | e8e9ea | f1e6eb |
| ink-2 | b8ab9b | aeabc4 | abafb4 | bfa9b4 |
| rule | 3a322a | 322f44 | 313437 | 3d2e35 |
| edge | 9a8d7c | 8c88a0 | 84888d | a08995 |
| accent | e59a72 | a9a6ef | 8db4ec | eb97c2 |
| clean | 9ccb84 | 7cc79f | 7cc89a | 82c79e |
| struggled | e3b566 | e1b366 | e0b164 | e2b264 |
| failed | ef9488 | ef93a1 | ec918b | f0938a |

Early paint. `src/theme.js` is a classic script in `<head>`, before the
stylesheets (CSP `script-src 'self'` allows it, no inline script). It
reads `THEME_KEY` in a try/catch and sets `data-theme` only when the
value matches `/^[a-z]+$/`. An unknown id matches no CSS rule, so the
page falls back to Pond mist. A test makes sure that the key string in
`theme.js` equals `THEME_KEY`.

Data flow, reusing the pattern of `loadExported` / `saveExported`:

- `src/store.js`: `loadTheme(storage)` returns a known id, or null for
  a missing, unknown, or unreadable value. It never throws.
  `saveTheme(storage, id)` returns false for an unknown id or a failed
  write.
- `src/app.js`: `let theme = loadTheme(storage) ?? DEFAULT_THEME` in
  `createApp`, so the first paint (before `init` ends) already has it.
  `refresh` changes `theme` only when `loadTheme` gives a non-null id,
  so a failed read never undoes a pick. `view()` adds `theme`.
  `setTheme(id)` ignores an unknown id, else sets and saves it.
- `src/render-settings.js`: a fourth `.setting` with
  `labelled(doc, "theme", "Theme", select(doc, "theme", THEMES, theme))`
  from `src/h.js`, `aria-describedby="theme-hint"`, and the hint "The
  colors of the page. Each theme has a light and a dark form, and the
  system setting picks one." A change calls `on.onTheme(value)`.
- `src/main.js`: `onTheme: (id) => (app.setTheme(id), paint())`.
  `paint` always sets `data-theme` on `document.documentElement` from
  the view, so a stray value from `theme.js` is replaced on the first
  paint. It uses `?.`, so a document without `documentElement` works.

## Tasks (one PR, two sequential Sonnet dev agents, same branch)

Branch: `feature/themes`, cut from the current branch (at `feeb689`,
the tip of `main`). The PR targets `main`.

Task 1, the palettes. Files: `themes.css`, `index.html` (link only),
`src/config.js` (`THEMES` only), `tests/contrast.test.js`,
`tests/static.test.js`, `tests/helpers.js`. Write all four palettes in
one step, since the contrast tests stay red until all exist. Tests
first:
- contrast: every theme id in `THEMES` other than mist has a light
  block outside `@media` and a dark block inside a
  `prefers-color-scheme: dark` media block, each with all ten tokens,
  and the dark block comes after the light block. Every `:root` in a
  media block of `themes.css` is `:root[data-theme="…"]`. Every pair,
  mix, and 3 to 1 check runs for every theme and scheme. `themes.css`
  has no theme block that is not in `THEMES`. Every `THEMES` id
  matches `/^[a-z]+$/`. The Pond mist design-file check stays.
- the hex and color-function guards strip blocks with
  `/:root(\[data-theme="[a-z]+"\])?\s*\{[^}]*\}/g`. `readCss` reads
  `themes.css`, so `styles.test.js` and the CSS checks of
  `static.test.js` run on it. `themes.css` has no `url(`.
- static: links are `styles.css`, `themes.css`, `lists.css`.

Task 2, the menu. Files: `src/config.js` (`DEFAULT_THEME`,
`THEME_KEY`), `src/store.js`, `src/app.js`, `src/render-settings.js`,
`src/main.js`, `src/theme.js`, `index.html` (script tag),
`tests/store.test.js`, a new `tests/app.theme.test.js`,
`tests/render.settings.test.js`, `tests/render.fixtures.js`,
`tests/main.test.js`, `tests/dom.js`, `tests/static.test.js`.
First add a `documentElement` element to `fakeDocument` in `dom.js`
(no test goes red from that). Then tests first:
- store: load of a missing, unknown, or throwing value gives null;
  save of an unknown id is false and writes nothing; a save writes
  under `THEME_KEY`; a round trip works.
- app (`app.theme.test.js`): `view().theme` is the saved theme before
  `init` ends; `setTheme("x")` is ignored; `setTheme("dusk")` saves;
  `refresh` picks up an id that another app saved; a read that throws
  in `refresh` keeps the current theme; the export text does not
  change.
- render: Settings has four settings (title and count change);
  `HINTS` gets the theme hint; the select has five options in order
  and the current value, and calls `onTheme`. `view()` in
  `render.fixtures.js` gets `theme: "mist"`, and `handlers()` gets
  `onTheme`.
- main: a start with a saved theme sets `data-theme` on the first
  paint (while the tree still loads); a theme change sets it and
  saves it.
- theme.js, run in `node:vm` with a fake `localStorage` and
  `document`: a saved "dusk" sets it; "A b" sets nothing; a throwing
  storage sets nothing. The file has no `import` or `export`, and it
  holds the `THEME_KEY` value.
- static: `index.html` loads `src/theme.js` as a classic script before
  the first stylesheet.

Then the main agent updates docs: `DESIGN.md` (Colors: a Themes
subsection that also says forced colors replace every theme, and the
Hex Home Rule names `themes.css`), `README.md` (the Settings line), and
saves this plan as `docs/plans/themes.md`.

## Risks and rollback

- An existing test asserts three settings and two stylesheet links.
  These tests change because the behavior changes on purpose.
- Dark media blocks must follow their light block in `themes.css`, or a
  light block wins in dark mode. The contrast test reads both blocks,
  and the browser check covers the cascade.
- Rollback: revert the PR. A saved theme id left in storage is ignored.

## Verification

- `npm test` (all green) and `npm run limits` (empty output).
- Browser pane (`preview_start` "neetcode-review"): pick each theme on
  `#/settings`, read the computed `--paper` and `--accent` in light and
  dark (`resize_window` colorScheme), reload and make sure that the
  theme stays, and take one screenshot.

## Review log

Two Sonnet reviewers read the plan (correctness, and tests with file
limits). All findings are taken:

- Blocker: an async `init` let the first paint reset the theme to
  mist. The theme now loads in `createApp`.
- Blocker: `fakeDocument` had no `documentElement`, so every main test
  would throw. `dom.js` gets one first, and `paint` uses `?.`.
- Major: a failed read in `refresh` reverted a pick. `loadTheme` now
  gives null, and `refresh` keeps the current theme on null.
- Major: `theme.js` had only a text check. It now runs in `node:vm`.
- Major: the guard regex and block parse are now exact, with an order
  check for dark after light.
- Minor: the named test changes, the new `app.theme.test.js` (since
  `app.rate.test.js` is at 342 lines), the id pattern test, and the
  forced-colors note in `DESIGN.md`.

## Four questions

1. Regressions. None found. A user with no saved theme gets Pond mist,
   so the page looks the same. The export file and `validate` do not
   change. Settings now has four settings, and `index.html` loads one
   more style sheet and one more script. The tests for both changed on
   purpose. `paint` built the view twice after the build. It now builds
   it once.
2. Security. None found. The only new input is the saved theme value.
   `theme.js` accepts only `/^[a-z]+$/` and sets it with
   `setAttribute`. `app.js` accepts only an id in `THEMES`. The
   content security policy does not change, and no inline script
   exists.
3. Efficiency. None found. `themes.css` is about 2 KB, and `theme.js`
   is 9 lines from the same site. One file for all themes is the
   smallest shape that keeps `styles.css` under 400 lines.
4. More tests. None needed. The repository has no browser test runner,
   so the cascade was checked in the browser pane: each theme in light
   and dark, and a reload that keeps the choice. The unit tests cover
   the rest of the criteria.
