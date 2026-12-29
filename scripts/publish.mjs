// 一鍵發布（macOS／Windows 共用）。
//   node scripts/publish.mjs            同步 → commit content/ → push，由 GitHub Actions 部署
//   node scripts/publish.mjs --preview  同步 → 本機建置 → http://localhost:8080，不碰 Git
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import http from "node:http"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import { sync } from "./sync.mjs"

const root = path.resolve(import.meta.dirname, "..")
const vault = process.env.VAULT_DIR ?? path.join(os.homedir(), "dev", "Vault")
const quartz = process.env.QUARTZ_DIR ?? path.join(os.homedir(), "dev", "quartz")
const preview = process.argv.includes("--preview")
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim()

function runSync() {
  const r = sync({
    source: path.join(vault, "50_Publish"),
    attachments: path.join(vault, "90_Meta", "attachments"),
    out: path.join(root, "content"),
  })
  console.log(`已同步 ${r.notes.length} 篇筆記、${r.attachments.length} 個附件`)
  for (const s of r.skipped) console.log(`⛔ 已擋下 ${s.rel}：${s.reason}`)
  for (const w of r.warnings) console.log(`⚠️ ${w}`)
}

try {
  if (preview) {
    runSync()
    const out = path.join(root, "public")
    // 與 GitHub Action 相同：以本儲存庫的樣式覆蓋 Quartz 預設檔
    fs.cpSync(path.join(root, "quartz"), path.join(quartz, "quartz"), { recursive: true })
    execFileSync(
      process.execPath,
      ["quartz/bootstrap-cli.mjs", "build", "-d", path.join(root, "content"), "-C", path.join(root, "quartz.config.yaml"), "-o", out],
      { cwd: quartz, stdio: "inherit" },
    )
    execFileSync(process.execPath, [path.join(root, "scripts", "finish.mjs"), out], { stdio: "inherit" })
    const handler = createRequire(path.join(quartz, "package.json"))("serve-handler")
    http
      .createServer((req, res) => handler(req, res, { public: out }))
      .listen(8080, "127.0.0.1", () => console.log("預覽：http://localhost:8080（Ctrl+C 結束）"))
  } else {
    if (git("branch", "--show-current") !== "master") throw new Error("網站儲存庫不在 master 分支，已中止")
    git("pull", "--ff-only", "--quiet")
    runSync()
    git("add", "--all", "--", "content")
    if (git("status", "--porcelain", "--", "content")) {
      git("commit", "--quiet", "-m", "docs: 更新網站筆記內容", "--", "content")
    } else if (git("rev-list", "--count", "@{u}..HEAD") === "0") {
      console.log("內容沒有變更，不需發布")
      process.exit(0)
    }
    git("push", "--quiet")
    console.log("已推送，GitHub Actions 部署後就會更新")
  }
} catch (e) {
  console.error(`發布失敗：${e.stderr?.toString().trim() || e.message}`)
  process.exitCode = 1
}
