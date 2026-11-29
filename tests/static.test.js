import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { readCss } from "./helpers.js"

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
const sources = [
  ...readdirSync(new URL("../src/", import.meta.url)).map((f) => `src/${f}`),
  "index.html",
]
const html = read("index.html")

const BANNED = [
  /innerHTML/,
  /outerHTML/,
  /insertAdjacentHTML/,
  /document\.write/,
  /\beval\(/,
  /new Function/,
  /DOMParser/,
  /createContextualFragment/,
  /srcdoc/,
  /javascript:/,
  /setAttribute\("style"/,
  /setAttribute\("on/,
]

test("no source file or index.html uses an unsafe sink", () => {
  for (const file of sources) {
    const code = read(file)
    for (const re of BANNED) {
      assert.ok(!re.test(code), `${file} matches ${re}`)
    }
  }
})

test("index.html has no inline script, style, or on attribute", () => {
  assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/i.test(html))
  assert.ok(!/<script[^>]*>[^<]+<\/script>/i.test(html))
  assert.ok(!/\sstyle\s*=/i.test(html))
  assert.ok(!/\son[a-z]+\s*=/i.test(html))
})

test("the CSP meta tag is first in head with every directive", () => {
  const head = html.match(/<head>\s*(<[^>]*>)/i)[1]
  assert.match(head, /^<meta\b/i)
  assert.match(head, /http-equiv="Content-Security-Policy"/i)
  const csp = head.match(/content="([^"]*)"/i)[1]
  const wanted = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self'",
    "connect-src 'self' https://api.github.com " +
      "https://raw.githubusercontent.com",
    "base-uri 'none'",
    "form-action 'none'",
  ]
  const have = csp.split(";").map((d) => d.trim().replace(/\s+/g, " "))
  assert.deepEqual(have.filter(Boolean), wanted)
})

test("index.html loads src/main.js as a module", () => {
  assert.match(html, /<script type="module" src="src\/main\.js"><\/script>/)
})

test("index.html loads theme.js as a classic script before the CSS", () => {
  const tag = '<script src="src/theme.js"></script>'
  assert.ok(html.includes(tag))
  assert.ok(html.indexOf(tag) < html.indexOf('<link rel="stylesheet"'))
})

test("styles.css has no data URL", () => {
  assert.ok(!read("styles.css").includes("url(data:"))
})

test("index.html links styles.css, themes.css, then lists.css", () => {
  const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)]
  assert.deepEqual(
    links.map((m) => m[1]),
    ["styles.css", "themes.css", "lists.css"],
  )
})

test("themes.css has no url(", () => {
  assert.ok(!read("themes.css").includes("url("))
})

test("lists.css has no :root block, no hex color, and no url(", () => {
  const c = read("lists.css").replace(/\/\*[\s\S]*?\*\//g, "")
  assert.ok(c.length > 0)
  assert.ok(!/:root/.test(c))
  assert.ok(!/#[0-9a-f]{3,8}\b/i.test(c))
  assert.ok(!/url\(/.test(c))
})

test("the Topic index and Table rules are in the joined styles", () => {
  const c = css()
  for (const re of [
    /\.topics, \.problems\s*\{/,
    /\.index\s*\{/,
    /\.index li\s*\{/,
    /\.legend\s*\{/,
    /\.table-wrap\s*\{/,
    /\ntable\s*\{/,
    /\nth, td\s*\{/,
    /td\.title\s*\{/,
    /tr\.empty td\s*\{/,
    /td \.word\s*\{/,
    /th, td:not\(\.title\), td \.name\s*\{/,
  ]) {
    assert.match(c, re)
  }
})

// The lists.css phone block, not the one in styles.css.
const phone = () => {
  const c = read("lists.css").replace(/\/\*[\s\S]*?\*\//g, "")
  const at = c.indexOf("@media (max-width: 719.98px) {")
  assert.ok(at >= 0, "no phone block in lists.css")
  let depth = 0
  for (let i = c.indexOf("{", at); i < c.length; i++) {
    if (c[i] === "{") depth++
    if (c[i] === "}" && --depth === 0) {
      return c.slice(c.indexOf("{", at) + 1, i)
    }
  }
  return assert.fail("unclosed phone block")
}

// The declarations of the rule with this exact selector.
const rule = (block, sel) => {
  const all = [...block.matchAll(/([^{}]+)\{([^}]*)\}/g)]
  const m = all.find((x) => x[1].trim() === sel)
  assert.ok(m, `no rule for ${sel}`)
  return m[2]
}

test("the phone block of lists.css lets the table shrink", () => {
  assert.match(rule(phone(), "table"), /min-width:\s*0/)
})

test("the phone block hides thead without display: none", () => {
  const head = rule(phone(), "thead")
  assert.match(head, /position:\s*absolute/)
  assert.match(head, /clip-path:\s*inset\(50%\)/)
  assert.doesNotMatch(head, /display:\s*none/)
})

test("the phone block shows a cell label from data-label", () => {
  const label = rule(phone(), "td[data-label]::before")
  assert.match(label, /content:\s*attr\(data-label\)/)
})

test("the Topic index and Table rules are not in styles.css", () => {
  const c = read("styles.css")
  assert.ok(!/\.table-wrap|\.index li\s*\{|td\.title/.test(c))
})

const css = readCss

test("each border radius is one of the four allowed values", () => {
  const ok = ["999px", "50%", "1.25rem", "0.75rem"]
  const all = [...css().matchAll(/radius\s*:\s*([^;}]+)/g)]
  assert.ok(all.length > 0)
  for (const m of all) {
    assert.ok(ok.includes(m[1].trim()), `radius ${m[1]}`)
  }
})

test("the word serif appears only as part of sans-serif", () => {
  assert.ok(!/(?<!sans-)serif/.test(css()))
})

test("styles.css turns off forced color adjust for the dot", () => {
  assert.match(css(), /forced-color-adjust:\s*none/)
})

for (const [name, re] of [
  ["box-shadow", /box-shadow/],
  ["a gradient", /gradient\(/],
  ["@import", /@import/],
  ["url()", /url\(/],
  ["@font-face", /@font-face/],
  ["@keyframes", /@keyframes/],
  ["!important", /!\s*important/i],
]) {
  test(`styles.css has no ${name}`, () => {
    assert.ok(!re.test(css()))
  })
}

test("styles.css uses only the sizes of the type scale", () => {
  const ok = ["0.75rem", "0.8125rem", "0.875rem", "1rem", "1.1875rem",
    "1.375rem", "1.5rem", "inherit"]
  const sizes = [...css().matchAll(/font-size:\s*([^;}]+)/g)]
  assert.ok(sizes.length > 0)
  for (const m of sizes) {
    assert.ok(ok.includes(m[1].trim()), `font-size ${m[1]}`)
  }
})

test("styles.css uses the font shorthand only as font: inherit", () => {
  for (const m of css().matchAll(/(?<![\w-])font:\s*([^;}]+)/g)) {
    assert.equal(m[1].trim(), "inherit")
  }
})

test("styles.css has a transition and turns it off for reduced motion", () => {
  const c = css()
  assert.match(c, /transition:/)
  const block = c.match(
    /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\}\s*\}/,
  )
  assert.ok(block, "no reduced-motion block")
  assert.match(block[0], /transition:\s*none/)
})

test("styles.css keeps its scheme and focus guards", () => {
  const c = css()
  assert.match(c, /color-scheme:\s*light dark/)
  assert.match(c, /prefers-color-scheme:\s*dark/)
  assert.match(c, /:focus-visible/)
})

test("styles.css has a forced-colors rule", () => {
  assert.match(css(), /forced-colors:\s*active/)
})

// The text of an @media block, found by matching braces.
const mediaBlock = (c, query) => {
  const at = c.indexOf(`@media (${query}) {`)
  assert.ok(at >= 0, `no media block for ${query}`)
  let depth = 0
  for (let i = c.indexOf("{", at); i < c.length; i++) {
    if (c[i] === "{") depth++
    if (c[i] === "}" && --depth === 0) return c.slice(at, i + 1)
  }
  return assert.fail("unclosed media block")
}

test("at 1200 pixels each entry spans all tracks of the subgrid", () => {
  const block = mediaBlock(css(), "min-width: 1200px")
  const rules = [...block.matchAll(/([^{}]+)\{([^}]*)\}/g)]
  const hit = rules.some(
    (m) => /\.entry\b/.test(m[1]) && /grid-column:\s*1 \/ -1/.test(m[2]),
  )
  assert.ok(hit, "no rule gives .entry grid-column: 1 / -1")
})

test("a zero weak count is hidden with opacity", () => {
  assert.match(css(), /\.weak\.nil\s*\{\s*opacity:\s*0;\s*\}/)
})

test("styles.css has a media query for 720 to 1199.98 pixels", () => {
  const q = "(min-width: 720px) and (max-width: 1199.98px)"
  assert.ok(css().includes(`@media ${q} {`))
})

test("the --wide variable is gone", () => {
  assert.ok(!css().includes("--wide"))
})

test("the page bottom space is on main, not on sections", () => {
  const c = css()
  assert.ok(!/margin-bottom:\s*3rem/.test(c))
  assert.match(c, /\nmain\s*\{[^}]*padding-bottom:\s*3rem/)
})

test("at 1200 pixels a shown solution spans all tracks", () => {
  const block = mediaBlock(css(), "min-width: 1200px")
  const hit = [...block.matchAll(/([^{}]+)\{([^}]*)\}/g)].some(
    (m) =>
      /\.solution(?![\w-])/.test(m[1]) &&
      /grid-column:\s*1 \/ -1/.test(m[2]),
  )
  assert.ok(hit, "no rule gives .solution grid-column: 1 / -1")
})

// In a browser, children is an HTMLCollection. It has no array methods.
test("the source calls no array method on children", () => {
  const bad = /\.children\.(forEach|map|filter|every|some|find|reduce)\b/
  for (const name of readdirSync(new URL("../src", import.meta.url))) {
    assert.doesNotMatch(read(`src/${name}`), bad, name)
  }
})

test("a head with one child keeps the child at the left", () => {
  assert.match(css(), /\.head > :last-child:not\(:first-child\)\s*\{/)
})

// The table page has a scrollbar. The other pages must not jump sideways.
test("the page keeps room for the scrollbar", () => {
  assert.match(css(), /\nhtml\s*\{[^}]*scrollbar-gutter:\s*stable/)
})

// The script moves the focus to a page heading. A heading is no control.
test("a page heading shows no focus ring", () => {
  assert.match(css(), /h2:focus-visible\s*\{\s*outline:\s*0;?\s*\}/)
})

test("a wrapped menu starts at the left, under the name", () => {
  const menu = css().match(/\.menu\s*\{([^}]*)\}/)[1]
  assert.doesNotMatch(menu, /margin-left/)
})

test("the Settings heading has space below it", () => {
  assert.match(css(), /\.settings \.head\s*\{\s*padding-bottom:\s*1rem/)
})

test("the target range comes from MIN_TARGET and MAX_TARGET", () => {
  for (const file of ["src/render-settings.js", "src/store.js"]) {
    const code = read(file)
    assert.doesNotMatch(code, /\b10\b/, file)
    assert.match(code, /import[^;]*\bMAX_TARGET\b[^;]*from/, file)
  }
})

test("a done title is Quiet Ink at weight 400", () => {
  const m = css().match(/\.done \.title a\s*\{([^}]*)\}/)
  assert.ok(m, "no .done .title a rule")
  assert.match(m[1], /color:\s*var\(--ink-2\)/)
  assert.match(m[1], /font-weight:\s*400/)
})
