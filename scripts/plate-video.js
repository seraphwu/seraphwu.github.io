// 左頁影片：靜音自動播放一次，停在最後一格；中間的按鈕開聲音重播，再按一次靜音。
// 由 finish.mjs 放進每頁的 <head>。沒有 JavaScript 時，影片保留瀏覽器原生的播放列。
;(() => {
  const PLATE = '.center .callout[data-callout="plate"]'
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  const label = (v, button) => {
    const on = !v.muted && !v.paused
    button.setAttribute("aria-pressed", on)
    button.setAttribute("aria-label", on ? "關閉影片聲音" : "開聲音重播影片")
  }
  const setup = () => {
    const v = document.querySelector(`${PLATE} video`)
    if (!v || v.dataset.ready) return
    v.dataset.ready = ""
    v.controls = false
    v.muted = v.playsInline = true
    const plate = v.closest(".callout")
    plate.querySelectorAll(".sound").forEach((el) => el.remove())
    const button = document.createElement("button")
    button.className = "sound"
    button.type = "button"
    button.onclick = () => {
      if (!v.muted && !v.paused) v.muted = true
      else {
        v.muted = false
        v.currentTime = 0
        v.play().catch(() => {})
      }
    }
    plate.append(button)
    for (const type of ["play", "pause", "ended", "volumechange"]) v.addEventListener(type, () => label(v, button))
    label(v, button)
    if (!reduced.matches) v.play().catch(() => {})
    else {
      const last = () => (v.currentTime = v.duration - 0.05)
      v.readyState ? last() : v.addEventListener("loadedmetadata", last, { once: true })
    }
  }
  document.addEventListener("nav", setup)
  document.addEventListener("DOMContentLoaded", setup)
})()
