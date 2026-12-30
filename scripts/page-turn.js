// 換頁動畫：先抓好下一頁，再用站內切換（SPA）播放轉場，避免整頁重載造成停頓。
// 由 finish.mjs 放進每頁的 <head>，要比 Quartz 的點擊處理先註冊。不支援轉場的瀏覽器照原本方式換頁。
;(() => {
  if (!document.startViewTransition) return
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  const siteName = () =>
    document
      .querySelector(document.body.dataset.slug === "index" ? ".article-title" : ".page-title a")
      ?.getBoundingClientRect()

  addEventListener("click", async (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = e.target.closest?.("a[href]")
    if (!a || a.target === "_blank" || a.hasAttribute("download") || "routerIgnore" in a.dataset) return
    const url = new URL(a.href)
    if (reduced.matches || !window.spaNavigate || url.origin !== location.origin || url.pathname === location.pathname) return
    e.preventDefault()
    e.stopImmediatePropagation()
    await window.quartzPrefetch?.load(url)

    const from = siteName()
    let to
    const turn = document.startViewTransition(async () => {
      await window.spaNavigate(url)
      to = siteName()
    })
    turn.ready
      .then(() => {
        if (!from || !to || Math.abs(from.width - to.width) < 1) return
        // 只動 transform，不逐格重算寬高
        document.documentElement.animate(
          { transform: [`translate(${from.x}px, ${from.y}px) scale(${from.width / to.width})`, `translate(${to.x}px, ${to.y}px)`] },
          { duration: 500, easing: "cubic-bezier(0.65, 0, 0.15, 1)", fill: "both", pseudoElement: "::view-transition-group(site-name)" },
        )
      })
      .catch(() => {})
  })
})()
