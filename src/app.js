// The controller. It joins the data modules and returns plain objects.
import {
  MIN_TARGET,
  MAX_TARGET,
  BACKUP_DAYS,
  NOTICES,
  DEFAULT_THEME,
  THEMES,
} from "./config.js"
import { parseTree, mergeCatalog } from "./catalog.js"
import { localDate, formatDay, daysBetween } from "./dates.js"
import { replay, rate as rateHistory, isWeak } from "./schedule.js"
import { buildToday, byLevel, cmp, historyOf, topicSummary } from "./queue.js"
import {
  emptyState,
  loadState,
  saveState,
  loadExported,
  saveExported,
  loadTheme,
  saveTheme,
  importText as parseImport,
  exportText as stringify,
} from "./store.js"
import { loadTree, rawUrl, problemUrl, folderUrl } from "./github.js"

const STATUSES = ["new", "due", "weak"]

export const createApp = ({ fetchFn, storage, now, known }) => {
  let state = emptyState()
  let loadNotice = null
  let treeNotice = null
  let unsaved = false
  // While the last read failed, the saved copy is unknown. Never write.
  let readFailed = false
  let importError = null
  // The date of the last export, or null. It never goes back in time.
  let exported = null
  // Load it here, so the first paint has it before init ends.
  let theme = loadTheme(storage) ?? DEFAULT_THEME
  let problems = mergeCatalog(null, known)
  let filters = { topic: "all", status: "all" }
  const solutions = new Map()
  const pending = new Map()

  // A failed read is always retried, even when a save failed before.
  const refresh = () => {
    const stored = loadExported(storage)
    if (stored && (!exported || stored > exported)) exported = stored
    // A failed read gives null, so it never undoes a pick.
    theme = loadTheme(storage) ?? theme
    if (unsaved && !readFailed) return
    const r = loadState(storage)
    readFailed = r.notice === NOTICES.cannotSave
    if (r.notice === NOTICES.damaged) loadNotice = r.notice
    if (r.notice !== null) return
    state = r.state
    loadNotice = null
    unsaved = false
  }

  const save = () => {
    if (!readFailed) unsaved = !saveState(storage, state)
  }

  const change = (next) => {
    refresh()
    state = next(state)
    save()
  }

  const rowFor = (p, today) => {
    const history = historyOf(state.ratings, p.id)
    const due = history.length > 0 ? replay(history).due : null
    let kind = "later"
    if (history.some((e) => e.date === today)) kind = "done"
    else if (due !== null && due <= today) kind = "due"
    else if (history.length === 0) kind = "new"
    return {
      id: p.id,
      title: p.title,
      topic: p.topic,
      difficulty: p.difficulty,
      kind,
      overdueDays: kind === "due" ? daysBetween(due, today) : 0,
      lastRating: history.at(-1)?.rating ?? null,
      due,
      problemUrl: problemUrl(p.id),
      folderUrl: folderUrl(p.folder, p.id),
      canReveal: p.latestPath !== null,
      solution: solutions.get(p.id) ?? null,
    }
  }

  const matches = (row, p) => {
    if (filters.topic !== "all" && row.topic !== filters.topic) return false
    if (filters.status === "weak") return isWeak(historyOf(state.ratings, p.id))
    return filters.status === "all" || row.kind === filters.status
  }

  // True when the last export (or, with none, the first rating) is
  // more than BACKUP_DAYS old, or in the future.
  const backupDue = (today) => {
    const dates = Object.values(state.ratings).flat().map((e) => e.date)
    if (readFailed || dates.length === 0) return false
    const since = exported ?? dates.sort()[0]
    return since > today || daysBetween(since, today) > BACKUP_DAYS
  }

  const markExported = () => {
    if (readFailed) return
    exported = localDate(now())
    saveExported(storage, exported)
  }

  const view = () => {
    const date = now()
    const today = localDate(date)
    const { done, queue, waiting } = buildToday({
      problems,
      ratings: state.ratings,
      target: state.target,
      today,
    })
    const all = [...problems].sort(
      (a, b) => cmp(a.title, b.title) || cmp(a.id, b.id),
    )
    const rows = all.map((p) => [rowFor(p, today), p])
    const lost = (readFailed || unsaved) && NOTICES.cannotSave
    const notices = [treeNotice, loadNotice, lost]
    return {
      today,
      todayLabel: formatDay(today),
      target: state.target,
      theme,
      doneCount: done.length,
      waiting,
      notices: [...new Set(notices.filter(Boolean))],
      backupDue: backupDue(today),
      importError,
      queue: byLevel(queue).map((p) => rowFor(p, today)),
      topics: topicSummary(problems, state.ratings),
      table: rows.filter(([r, p]) => matches(r, p)).map(([r]) => r),
      filters: { ...filters },
      topicOptions: [...new Set(problems.map((p) => p.topic))].sort(cmp),
    }
  }

  const init = async () => {
    const loaded = loadState(storage)
    state = loaded.state
    readFailed = loaded.notice === NOTICES.cannotSave
    exported = loadExported(storage)
    loadNotice = readFailed ? null : loaded.notice
    const { tree, stale } = await loadTree(fetchFn, storage, now().getTime())
    const folders = tree === null ? null : parseTree(tree)
    problems = mergeCatalog(folders?.length ? folders : null, known)
    treeNotice = tree === null ? NOTICES.noTree : stale ? NOTICES.stale : null
  }

  const fetchSolution = async (p) => {
    try {
      const res = await fetchFn(rawUrl(p.latestPath))
      if (!res.ok) throw new Error("bad status")
      solutions.set(p.id, { text: await res.text() })
    } catch {
      solutions.set(p.id, { error: NOTICES.revealFailed })
    }
  }

  const reveal = (id) => {
    const p = problems.find((x) => x.id === id)
    if (!p || p.latestPath === null) return Promise.resolve()
    if (solutions.get(id)?.text !== undefined) return Promise.resolve()
    if (!pending.has(id)) {
      const job = fetchSolution(p).finally(() => pending.delete(id))
      pending.set(id, job)
    }
    return pending.get(id)
  }

  return {
    init,
    view,
    refresh,
    reveal,
    markExported,
    rate(id, rating) {
      if (!problems.some((p) => p.id === id)) return
      const today = localDate(now())
      change((s) => {
        const next = rateHistory(historyOf(state.ratings, id), today, rating)
        return { ...s, ratings: { ...s.ratings, [id]: next } }
      })
    },
    setTarget(n) {
      if (!Number.isFinite(n)) return
      const target = Math.min(MAX_TARGET, Math.max(MIN_TARGET, Math.round(n)))
      change((s) => ({ ...s, target }))
    },
    setTheme(id) {
      if (!THEMES.some(([known]) => known === id)) return
      theme = id
      saveTheme(storage, id)
    },
    setFilter({ topic, status }) {
      filters = {
        topic: typeof topic === "string" ? topic : "all",
        status: STATUSES.includes(status) ? status : "all",
      }
    },
    exportText: () => stringify(state),
    importText(text, confirmFn) {
      const r = parseImport(text)
      if (!r.ok) {
        importError = r.error
        return { ok: false, error: r.error }
      }
      importError = null
      if (!confirmFn()) return { ok: false, cancelled: true }
      change(() => r.state)
      markExported()
      return { ok: true }
    },
  }
}
