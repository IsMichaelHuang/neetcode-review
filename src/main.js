// Starts the page: joins the controller to the screen.
import { createApp } from "./app.js"
import { render } from "./render.js"
import { pageOf, titleOf } from "./pages.js"

const EXPORT_NAME = "neetcode-review-ratings.json"

const loadKnown = async (fetchFn) => {
  try {
    const res = await fetchFn("data/problems.json")
    const list = res.ok ? await res.json() : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

const download = (document, text) => {
  const blob = new Blob([text], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.setAttribute("href", url)
  a.setAttribute("download", EXPORT_NAME)
  document.body.append(a)
  a.click()
  a.remove()
  // A short wait, so Firefox and Safari can start the download first.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const start = async ({
  document,
  fetchFn,
  storage,
  now,
  confirmFn,
  win,
}) => {
  const known = await loadKnown(fetchFn)
  const app = createApp({ fetchFn, storage, now, known })
  const root = document.getElementById("app")
  const pageNow = () => pageOf(win?.location.hash ?? "")
  let shown = null
  // A render keeps the keyboard focus on the same control. A new page
  // scrolls up and gets the focus on its heading.
  const paint = () => {
    const page = pageNow()
    const moved = shown !== null && page !== shown
    const id = moved ? `${page}-h` : document.activeElement?.id
    shown = page
    const view = app.view()
    document.documentElement?.setAttribute("data-theme", view.theme)
    render(root, view, handlers, page)
    document.title = titleOf(page)
    if (moved) win.scrollTo(0, 0)
    if (id) document.getElementById(id)?.focus?.()
  }
  // Ask the browser one time to keep the storage. A user action starts
  // it, so a browser prompt is never a surprise. A refusal shows nothing.
  let asked = false
  const askPersist = () => {
    if (asked) return
    asked = true
    try {
      const p = win?.navigator?.storage?.persist?.()
      Promise.resolve(p).catch(() => {})
    } catch {
      // The request is only a request, so a failure changes nothing.
    }
  }
  const handlers = {
    onRate: (id, rating) => (askPersist(), app.rate(id, rating), paint()),
    onReveal: async (id) => (await app.reveal(id), paint()),
    // Paint after the focus move ends, so focus lands on the new node.
    onTarget: (n) => (app.setTarget(n), setTimeout(paint, 0)),
    onTheme: (id) => (app.setTheme(id), paint()),
    onFilter: (f) => (app.setFilter(f), paint()),
    onExport: () => {
      download(document, app.exportText())
      askPersist()
      app.markExported()
      paint()
    },
    onImport: (text) => (app.importText(text, confirmFn), paint()),
  }
  win?.addEventListener("hashchange", () => {
    if (pageNow() !== shown) paint()
  })
  document.addEventListener("visibilitychange", () => {
    app.refresh()
    paint()
  })
  // Start the load first, so the first paint shows the saved ratings.
  const ready = app.init()
  paint()
  await ready
  paint()
  return app
}

const safeStorage = () => {
  try {
    return window.localStorage
  } catch {
    const fail = () => {
      throw new Error("storage is not available")
    }
    return { getItem: fail, setItem: fail }
  }
}

if (typeof window !== "undefined") {
  start({
    document: window.document,
    fetchFn: window.fetch.bind(window),
    storage: safeStorage(),
    win: window,
    now: () => new Date(),
    confirmFn: () =>
      window.confirm(
        "Replace your current ratings with the ratings in this file?",
      ),
  })
}
