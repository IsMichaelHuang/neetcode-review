// A classic script, so it runs before the first paint and needs no module.
try {
  const id = localStorage.getItem("neetcode-review:theme")
  if (/^[a-z]+$/.test(id ?? "")) {
    document.documentElement.setAttribute("data-theme", id)
  }
} catch {
  // No storage: the page keeps the default theme.
}
