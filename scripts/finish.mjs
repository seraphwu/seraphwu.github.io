// 建置後的收尾，本機預覽與 GitHub Actions 共用：node scripts/finish.mjs <網站輸出資料夾>
import fs from "node:fs"
import path from "node:path"

const out = path.resolve(process.argv[2])
const root = path.resolve(import.meta.dirname, "..")

// 舊 Hugo 站的頁面沿用原網址；同名時以 Quartz 產生的為準
fs.cpSync(path.join(root, "legacy"), out, { recursive: true, force: false })

// 宙黑體：鎖定版本，避免字型更新後外觀突然改變。@import 必須在樣式表最前面
const cdn = "https://cdn.jsdelivr.net/npm/@chiron-fonts/zev-hei-tc-webfont@0.0.11/css"
const sheets = fs.readdirSync(out).filter((f) => /^index(-\w+)?\.css$/.test(f))
if (sheets.length !== 1) throw new Error(`應該只有一個 index 樣式檔，實際：${sheets.join("、") || "無"}`)
const css = path.join(out, sheets[0])
const imports = ["n", "f"].map((v) => `@import url("${cdn}/zevheitc_${v}.css");\n`).join("")
fs.writeFileSync(css, imports + fs.readFileSync(css, "utf8"))

// 左頁自訂色碼：寫成行內樣式，文字取對比較高的深色或淺色
const luminance = (hex) =>
  [0, 2, 4]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)
const [dark, light] = ["14110f", "f3f1e7"]
const ink = (hex) => {
  const [bg, d, l] = [hex, dark, light].map((h) => luminance(h) + 0.05)
  return bg / d >= l / bg ? dark : light
}
const scripts = ["page-turn.js", "plate-video.js"].map((f) => fs.readFileSync(path.join(import.meta.dirname, f), "utf8")).join("\n")
for (const f of fs.readdirSync(out, { recursive: true }).filter((f) => f.endsWith(".html"))) {
  const file = path.join(out, f)
  const html = fs.readFileSync(file, "utf8")
  const styled = html.replace(
    /(<div[^>]*data-callout="plate"[^>]*data-callout-metadata="([\da-f]{6})")/g,
    (_, tag, hex) => `${tag} style="--plate:#${hex};--plate-ink:#${ink(hex)}"`,
  )
    // 換頁動畫與左頁影片只放進 Quartz 產生的頁面；data-persist 讓站內切換時不重複執行
    .replace(/<\/head>/, (end) => (/<meta name="generator" content="Quartz"/.test(html) ? `<script data-persist>${scripts}</script>${end}` : end))
  if (styled !== html) fs.writeFileSync(file, styled)
}
