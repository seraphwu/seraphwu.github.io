// 把 Vault/50_Publish 裡 publish: true 且 draft: false 的筆記與引用到的附件，單向同步到 content/。
// 文章引用的圖片若在 Vault 的附件資料夾（attachments），也會一併帶入；沒被引用的不會動。
// content/ 每次重建，請勿手動編輯。
import fs from "node:fs"
import path from "node:path"
import YAML from "yaml"

const KEEP = ["title", "aliases", "date", "created", "updated", "tags", "description"]
const ATTACHMENT = /\.(png|jpe?g|gif|svg|webp|avif|bmp|pdf|mp3|m4a|wav|mp4|webm|mov)$/i
const IMAGE = /\.(png|jpe?g|gif|svg|webp|avif|bmp)$/i
const SECRETS =
  /-----BEGIN [A-Z ]*PRIVATE KEY|\bgh[pousr]_\w{30,}|\bgithub_pat_\w{30,}|\bsk-[\w-]{20,}|\bAIza[\w-]{30,}|\bAKIA[A-Z0-9]{16}\b|\bxox[abprs]-[\w-]{10,}/
const PRIVATE_NAME =
  /credential|帳密|密碼|roster|(^|\/)000-(grade|log)|學生名單|分組名單|點名|成績/i

// 白名單資料夾之外的第二道防線：誤放進 50_Publish 的機密檔案
function blockReason(rel, fm, raw) {
  if (PRIVATE_NAME.test(rel)) return "檔名疑似帳密、名單或成績"
  const tags = [fm.tags ?? []].flat().flatMap((t) => String(t).split(/[,\s]+/))
  if (tags.some((t) => /^#?(security|secret)(\/|$)/i.test(t))) return "帶有 security／secret 標籤"
  if (["person", "daily", "journal"].includes(fm.type)) return `筆記類型為 ${fm.type}`
  if (SECRETS.test(raw)) return "內容疑似含金鑰或 token"
}

// 只處理程式碼區塊與行內程式碼以外的文字
const CODE = /(^[ \t>]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t>]*\2[^\n]*$|`[^`\n]+`)/gm
function outsideCode(text, fn) {
  let out = ""
  let last = 0
  for (const m of text.matchAll(CODE)) {
    out += fn(text.slice(last, m.index)) + m[0]
    last = m.index + m[0].length
  }
  return out + fn(text.slice(last))
}

function* walk(root, dir = "") {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue
    const rel = path.posix.join(dir, e.name)
    if (e.isDirectory()) yield* walk(root, rel)
    else if (e.isFile()) yield rel
  }
}

const nfc = (s) => s.normalize("NFC")
const decode = (s) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

// 雜誌版面：從筆記取出 callout 區塊（例如 [!plate]、[!feature]），給首頁重複使用
const callout = (type, text) =>
  text.match(new RegExp(`^> ?\\[!${type}[^\\n]*(?:\\n>[^\\n]*)*`, "mi"))?.[0]
// 左頁底色：custom.scss 裡的固定名稱，或色碼（#8a2b2b、#a33）。色碼去掉 # 再輸出，避免被當成標籤；顏色由 finish.mjs 套用
const PLATES = ["indigo", "forest", "ink"]
function plateColor(value) {
  const hex = value.match(/^#?([\da-f]{6}|[\da-f]{3})$/i)?.[1].toLowerCase()
  if (hex) return hex.length === 3 ? hex.replace(/./g, "$&$&") : hex
  if (PLATES.includes(value)) return value
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const arrow = (rel, label, to) =>
  `<a rel="${rel}" href="${href(to.rel)}" title="${label}：${esc(to.title)}" tabindex="-1"></a>`
const day = (d) => (d instanceof Date ? d.toISOString() : String(d ?? "")).slice(0, 10)
const href = (rel) => (rel === "index.md" ? "/" : esc("/" + encodeURI(rel.replace(/\.md$/i, ""))))

// 在左頁裡加上連結（標籤內的文字由樣式產生，搜尋才不會收錄）
const inPlate = (plate, links) => `${plate}\n>\n> <nav class="flip" aria-hidden="true">${links}</nav>`

// 首頁：左頁大字＋自動目錄，放在第一個 ## 之前。index.md 有自己的 [!plate] 就用它，否則用主打文章的。
// 主打預設為最新一篇有 [!plate] 的文章
function homepage(text, posts, wanted) {
  const lead = posts.find((p) => wanted && p.rel === `${wanted}.md`) ?? posts.find((p) => callout("plate", p.text))
  const rows = [...new Set([lead, ...posts])].filter(Boolean).map((p) => {
    const image = p === lead && callout("feature", p.text)?.match(/!\[([^\]]*)\]\(<?([^)\s>]+)|!\[\[([^\]|]+)/)
    const src = image && (image[2] ?? "/" + encodeURI(image[3]))
    const img = image ? `<img src="${esc(src)}" alt="${esc(image[1] ?? "")}">` : ""
    const time = p.date ? `<time datetime="${p.date}">${p.date.replaceAll("-", ".")}</time>` : ""
    return `<li${p === lead ? ' class="lead"' : ""}><a href="${href(p.rel)}"><span>${esc(p.title)}</span>${img}${time}</a></li>`
  })
  const own = callout("plate", text)
  if (own) text = text.replace(own, () => "")
  const plate = own ?? (lead && callout("plate", lead.text))
  const cut = text.search(/^## /m)
  const [intro, rest] = cut < 0 ? [text, ""] : [text.slice(0, cut), text.slice(cut)]
  // 左頁借用主打文章時，點一下就進入那篇；右箭頭到第一篇。目錄已有相同連結，不讓螢幕報讀與 Tab 鍵重複經過
  const open = own ? "" : `<a href="${lead && href(lead.rel)}" tabindex="-1"></a>`
  const cover = plate && inPlate(plate, open + (posts[0] ? arrow("next", "下一篇", posts[0]) : ""))
  return `${cover ? cover + "\n\n" : ""}${intro.trim()}\n\n<ul class="contents">${rows.join("")}</ul>\n\n${rest}`
}

export function sync({ source, out, attachments }) {
  const files = [...walk(source)].map((real) => ({ real, rel: nfc(real) }))
  const shared = attachments
    ? [...walk(attachments)]
        .map((real) => ({ real, rel: nfc(real) }))
        .filter((f) => IMAGE.test(f.rel) && !PRIVATE_NAME.test(f.rel))
    : []
  const skipped = []
  const warnings = []
  const notes = []

  for (const { real, rel } of files.filter((f) => /\.md$/i.test(f.rel))) {
    const raw = fs.readFileSync(path.join(source, real), "utf8").replace(/^\uFEFF/, "")
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/)
    let fm
    try {
      fm = (m && YAML.parse(m[1])) || {}
    } catch {
      skipped.push({ rel, reason: "frontmatter 格式錯誤" })
      continue
    }
    if (fm.publish !== true || fm.draft !== false) continue

    // 公開儲存庫看得到 Markdown 原始檔，所以註解要在這裡移除
    const body = outsideCode(raw.slice(m[0].length), (t) =>
      t.replace(/%%[\s\S]*?%%/g, "").replace(/<!--[\s\S]*?-->/g, ""),
    )
    let leftover = false
    outsideCode(body, (t) => ((leftover ||= /%%|<!--/.test(t)), t))
    const reason =
      blockReason(rel, fm, raw) || (leftover && "註解未關閉或包住程式碼，無法安全移除")
    if (reason) skipped.push({ rel, reason })
    else notes.push({ rel, fm, body })
  }

  if (!notes.some((n) => n.rel === "index.md"))
    throw new Error("首頁 index.md 不存在、未標記發布或被擋下，已中止（網站內容未變動）")

  const copies = new Map()
  const outputs = notes.map(({ rel, fm, body }) => {
    // 連結目標：完整路徑、相對路徑或只有檔名；找不到或同名多份時回傳 undefined
    const resolve = (target, pool) => {
      const t = nfc(target).replace(/^\/?50_Publish\//, "")
      const near = path.posix.join(path.posix.dirname(rel), t)
      const hits = pool.filter((r) => r === t || r === near || r.endsWith(`/${t}`))
      return hits.find((r) => r === near) ?? hits.find((r) => r === t) ?? (hits.length === 1 ? hits[0] : undefined)
    }
    const notePool = notes.map((n) => n.rel)
    const filePool = files.map((f) => f.rel).filter((r) => ATTACHMENT.test(r) && !PRIVATE_NAME.test(r))
    const find = (target) => {
      if (!ATTACHMENT.test(target)) return resolve(target.replace(/\.md$/i, "") + ".md", notePool)
      const hit = resolve(target, filePool)
      if (hit) {
        copies.set(hit, path.join(source, files.find((f) => f.rel === hit).real))
        return hit
      }
      // 只接受純檔名，或明確指向 90_Meta/attachments/ 的路徑
      const t = nfc(target).replace(/^(\.\.\/|\/)*90_Meta\/attachments\//, "")
      const exact = shared.filter((f) => f.rel === t)
      const hits = exact.length || t.includes("/") ? exact : shared.filter((f) => f.rel.endsWith(`/${t}`))
      if (hits.length !== 1) return
      const rel = `attachments/${hits[0].rel}`
      copies.set(rel, path.join(attachments, hits[0].real))
      return rel
    }
    const missing = (target) =>
      warnings.push(`${rel}：「${target}」找不到、尚未發布或同名多份，已移除`)

    let text = outsideCode(body, (t) =>
      t
        .replace(/(!?)\[\[([^\]|#\n]*)(#[^\]|\n]*)?(?:\|([^\]\n]*))?\]\]/g, (all, bang, target, hash = "", alias) => {
          target = target.trim().replace(/\\$/, "")
          if (!target) return all
          const hit = find(target)
          if (hit) {
            const label = alias === undefined ? "" : `|${alias}`
            const esc = /\\\|/.test(all) ? "\\" : "" // 表格內的 \| 要保留
            return `${bang}[[${hit.replace(/\.md$/i, "")}${hash.replace(/\\$/, "")}${esc}${label}]]`
          }
          missing(target)
          return bang ? "" : (alias ?? path.posix.basename(target))
        })
        .replace(
          /(!?)\[([^\]\n]*)\]\(<?((?![a-z][a-z\d+.-]*:|#|\/)[^)>\n]+?)>?(?:\s+"[^"\n]*")?\)/gi,
          (all, bang, label, target) => {
            const [file, hash] = decode(target).split("#")
            const hit = find(file)
            if (hit) return `${bang}[${label}](/${encodeURI(hit.replace(/\.md$/i, ""))}${hash ? `#${hash}` : ""})`
            missing(file)
            return bang ? "" : label
          },
        ),
    )
    if (/^[ \t>]*(```|~~~)dataview/m.test(text)) warnings.push(`${rel}：含 Dataview，網站上只會顯示程式碼`)

    // 網站會用 title 顯示大標，移除內文開頭的 H1 以免出現兩次
    const h1 = text.match(/^\s*# +([^\n]+)\n?/)
    if (h1) text = text.slice(h1[0].length)
    // 「（按：……）」在寬螢幕會排到欄外
    text = outsideCode(text, (t) =>
      t
        .replace(/（按：[^（）\n]*）/g, '<span class="note">$&</span>')
        .replace(/^(> ?\[!plate)\|([^\]\n]*)\]/gim, (_, head, value) => {
          const color = plateColor(value.trim())
          if (!color) warnings.push(`${rel}：左頁底色「${value}」不是固定名稱或色碼，已改用預設色`)
          return color ? `${head}|${color}]` : `${head}]`
        }),
    )
    const title = String(fm.title ?? h1?.[1].trim() ?? path.posix.basename(rel, ".md"))
    const clean = Object.fromEntries(KEEP.filter((k) => fm[k] != null).map((k) => [k, fm[k]]))
    // 網站顯示的日期用 date（業務日期），不受檔案建立或修改時間影響
    const published = fm.date ?? fm.created
    if (published != null) clean.published = published
    return { rel, title, text, lead: fm.lead, date: day(published), meta: { ...clean, title } }
  })

  const posts = outputs
    .filter((o) => o.rel !== "index.md")
    .sort((a, b) => b.date.localeCompare(a.date) || a.rel.localeCompare(b.rel))
  posts.forEach((p, i) => {
    // 首頁當作封面，排在第一篇之前
    const prev = i ? ["prev", "上一篇", posts[i - 1]] : ["prev", "回到", { rel: "index.md", title: "首頁" }]
    p.near = [prev, ["next", "下一篇", posts[i + 1]]].filter(([, , to]) => to)
    const links = p.near.map(([rel, label, to]) => `<a rel="${rel}" href="${href(to.rel)}"><small>${label}</small>${esc(to.title)}</a>`)
    if (links.length) p.end = `\n\n<nav class="turn" aria-label="上下篇">${links.join("")}</nav>\n`
  })
  const home = outputs.find((o) => o.rel === "index.md")
  home.text = homepage(home.text, posts, home.lead)
  // 左頁的左右箭頭（首頁已取用過原文，所以放在後面）
  for (const p of posts) {
    const plate = p.near.length && callout("plate", p.text)
    if (plate) p.text = p.text.replace(plate, () => inPlate(plate, p.near.map((n) => arrow(...n)).join("")))
  }

  // 版面標記沒有標題時，Quartz 會補上「Plate」等字樣並出現在搜尋與分享摘要；改放看不見的零寬空格
  for (const o of outputs)
    o.text = outsideCode(o.text, (t) => t.replace(/^(> ?\[!(?:plate|deck|feature|pull)[^\]\n]*\])[ \t]*$/gim, "$1 &#8203;"))

  // 全部檢查通過才動到輸出資料夾
  fs.rmSync(out, { recursive: true, force: true })
  const dest = (rel) => {
    const f = path.join(out, rel)
    fs.mkdirSync(path.dirname(f), { recursive: true })
    return f
  }
  for (const o of outputs) fs.writeFileSync(dest(o.rel), `---\n${YAML.stringify(o.meta)}---\n${o.text}${o.end ?? ""}`)
  for (const [rel, real] of copies) fs.copyFileSync(real, dest(rel))
  return { notes: outputs.map((o) => o.rel), attachments: [...copies.keys()], skipped, warnings }
}
