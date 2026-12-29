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
