// 換頁：左頁的箭頭、鍵盤 ← →、手機在左頁滑動，都會切換上下篇；換頁時播放轉場動畫。
// 先抓好下一頁，再用站內切換（SPA），避免整頁重載造成停頓。
// 由 finish.mjs 放進每頁的 <head>，要比 Quartz 的點擊處理先註冊。不支援轉場的瀏覽器照原本方式換頁。
;(() => {
  const root = document.documentElement
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  const spread = matchMedia("(width > 800px)") // 左右頁並排
  const siteName = () =>
    document
      .querySelector(document.body.dataset.slug === "index" ? ".article-title" : ".page-title a")
      ?.getBoundingClientRect()
  const plate = () => {
    const el = document.querySelector('.center .callout[data-callout="plate"]')
    return el && el.innerText + getComputedStyle(el).backgroundColor
  }
  let busy = false

  addEventListener("click", async (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = e.target.closest?.("a[href]")
    if (!a || a.target === "_blank" || a.hasAttribute("download") || "routerIgnore" in a.dataset) return
    const url = new URL(a.href)
    if (!document.startViewTransition || reduced.matches || !window.spaNavigate) return
    if (url.origin !== location.origin || url.pathname === location.pathname) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (busy) return
    busy = true
    try {
      await window.quartzPrefetch?.load(url)
      const from = siteName()
      const before = plate()
      let to
      // 上下篇：左右頁並排且兩篇都有左頁時，沿摺線翻頁；否則左頁往左或往右滑。動畫寫在 custom.scss
      if (/^(prev|next)$/.test(a.rel)) root.dataset.turn = a.rel
      else delete root.dataset.turn
      root.toggleAttribute("data-paper", !!(root.dataset.turn && before && spread.matches))
      const turn = document.startViewTransition(async () => {
        await window.spaNavigate(url)
        to = siteName()
        // 首頁借用同一篇的左頁時，內容一樣就不滑動
        const after = plate()
        if (after === before) delete root.dataset.turn
        if (!after || after === before) root.removeAttribute("data-paper")
      })
      turn.ready
        .then(() => {
          if (root.hasAttribute("data-paper") || !from || !to || Math.abs(from.width - to.width) < 1) return
          // 只動 transform，不逐格重算寬高
          root.animate(
            { transform: [`translate(${from.x}px, ${from.y}px) scale(${from.width / to.width})`, `translate(${to.x}px, ${to.y}px)`] },
            { duration: 500, easing: "cubic-bezier(0.65, 0, 0.15, 1)", fill: "both", pseudoElement: "::view-transition-group(site-name)" },
          )
        })
        .catch(() => {})
      await turn.updateCallbackDone
    } finally {
      busy = false
    }
  })

  const flip = (rel) => document.querySelector(`:is(.turn, .flip) a[rel="${rel}"]`)?.click()

  addEventListener("keydown", (e) => {
    const rel = { ArrowLeft: "prev", ArrowRight: "next" }[e.key]
    if (!rel || e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    // 打字、搜尋中，或正在捲動表格與程式碼時不換篇
    if (e.target.closest?.("input, textarea, select, [contenteditable], pre, .table-container")) return
    if (document.querySelector(".search-container.active")) return
    flip(rel)
  })

  // 從螢幕邊緣開始的滑動留給手機的「返回」手勢
  let start
  addEventListener(
    "touchstart",
    (e) => {
      const { clientX: x, clientY: y } = e.touches[0]
      const inside = e.touches.length === 1 && x > 30 && x < innerWidth - 30
      start = inside && e.target.closest?.('.callout[data-callout="plate"]') ? { x, y } : undefined
    },
    { passive: true },
  )
  addEventListener(
    "touchend",
    (e) => {
      if (!start) return
      const dx = e.changedTouches[0].clientX - start.x
      const dy = e.changedTouches[0].clientY - start.y
      start = undefined
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) flip(dx < 0 ? "next" : "prev")
    },
    { passive: true },
  )
  addEventListener("touchcancel", () => (start = undefined), { passive: true })
})()
