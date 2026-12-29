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
    const title = String(fm.title ?? h1?.[1].trim() ?? path.posix.basename(rel, ".md"))
    const clean = Object.fromEntries(KEEP.filter((k) => fm[k] != null).map((k) => [k, fm[k]]))
    // 網站顯示的日期用 date（業務日期），不受檔案建立或修改時間影響
    const published = fm.date ?? fm.created
    if (published != null) clean.published = published
    return { rel, data: `---\n${YAML.stringify({ ...clean, title })}---\n${text}` }
  })

  // 全部檢查通過才動到輸出資料夾
  fs.rmSync(out, { recursive: true, force: true })
  const dest = (rel) => {
    const f = path.join(out, rel)
    fs.mkdirSync(path.dirname(f), { recursive: true })
    return f
  }
  for (const o of outputs) fs.writeFileSync(dest(o.rel), o.data)
  for (const [rel, real] of copies) fs.copyFileSync(real, dest(rel))
  return { notes: outputs.map((o) => o.rel), attachments: [...copies.keys()], skipped, warnings }
}
