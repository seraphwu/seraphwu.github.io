import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { sync } from "./sync.mjs"

const live = (body = "", fm = "") => `---\npublish: true\ndraft: false\n${fm}---\n${body}`
function setup(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "publish-"))
  const source = path.join(root, "50_Publish")
  for (const [name, data] of Object.entries({ "index.md": live("", "title: 首頁\n"), ...files })) {
    fs.mkdirSync(path.dirname(path.join(source, name)), { recursive: true })
    fs.writeFileSync(path.join(source, name), data)
  }
  const out = path.join(root, "content")
  const read = (f) => fs.readFileSync(path.join(out, f), "utf8")
  return { source, out, read, run: () => sync({ source, out }) }
}

test("只有 publish: true 且 draft: false 才發布", () => {
  const fm = (s) => `---\n${s}\n---\n`
  const { run } = setup({
    "ok.md": live(),
    "no-draft-field.md": fm("publish: true"),
    "draft.md": fm("publish: true\ndraft: true"),
    "private.md": fm("publish: false\ndraft: false"),
    "strings.md": fm('publish: "true"\ndraft: "false"'),
    "none.md": "內文\npublish: true\ndraft: false",
  })
  assert.deepEqual(run().notes.sort(), ["index.md", "ok.md"])
})

test("誤放進來的機密筆記會擋下", () => {
  const files = {
    "000-roster-114.md": live(),
    "某課學生名單.md": live(),
    "spec-x-credentials.md": live(),
    "t1.md": live("", "tags: [a, Security]\n"),
    "t2.md": live("", "tags: secret/api\n"),
    "t3.md": live("", "type: person\n"),
    "key.md": live("ghp_" + "a".repeat(36)),
    "comment.md": live("%% 開頭\n```\ncode\n```\n結尾 %%"),
    "badyaml.md": live("", "title: [壞掉\n"),
  }
  const r = setup(files).run()
  assert.deepEqual(r.notes, ["index.md"])
  assert.equal(r.skipped.length, Object.keys(files).length)
})

test("連結只保留已發布的筆記，私人欄位與註解不外流", () => {
  const { run, read } = setup({
    "posts/a.md": live(
      "# 大標\n\n[[b|乙]] [[50_Publish/posts/b#節]] [[草稿文]] [[王小明|某人]] [丙](b.md) [外](https://x.tw)\n" +
        "| [[b\\|表格]] |\n![[草稿文]]%%私人%%<!-- 私人 -->\n```\n%% 保留 [[王小明]]\n```\n",
      "title: 標題\nproject: 內部代號\ndate: 2024-07-28\ncreated: 2026-12-30T01:00:00\n",
    ),
    "posts/b.md": live(),
    "posts/草稿文.md": "---\npublish: true\ndraft: true\n---\n",
  })
  const r = run()
  const text = read("posts/a.md")
  assert.match(text, /\[\[posts\/b\|乙\]\] \[\[posts\/b#節\]\] 草稿文 某人 \[丙\]\(\/posts\/b\) \[外\]\(https:\/\/x\.tw\)/)
  assert.match(text, /\| \[\[posts\/b\\\|表格\]\] \|/)
  assert.match(text, /%% 保留 \[\[王小明\]\]/)
  assert.match(text, /^published: 2024-07-28$/m)
  assert.doesNotMatch(text, /私人|內部代號|大標|publish:|!\[\[/)
  assert.equal(r.warnings.length, 3)
})

test("只複製已發布筆記引用的附件，外部附件會警告", () => {
  const { run, read } = setup({
    "posts/a.md": live("![[p.png|300]] ![圖](../assets/q%201.png) ![[outside.png]]"),
    "posts/draft.md": "---\npublish: false\ndraft: true\n---\n![[secret-draft.png]]",
    "assets/p.png": "P",
    "assets/q 1.png": "Q",
    "assets/secret-draft.png": "S",
  })
  const r = run()
  assert.deepEqual(r.attachments.sort(), ["assets/p.png", "assets/q 1.png"])
  assert.match(read("posts/a.md"), /!\[\[assets\/p\.png\|300\]\] !\[圖\]\(\/assets\/q%201\.png\)/)
  assert.equal(r.warnings.length, 1)
})

test("下架會移除；首頁不能發布時中止並保留舊內容", () => {
  const { source, out, run } = setup({ "a.md": live() })
  run()
  fs.writeFileSync(path.join(source, "a.md"), "---\npublish: false\ndraft: false\n---\n")
  run()
  assert.ok(!fs.existsSync(path.join(out, "a.md")))
  fs.rmSync(path.join(source, "index.md"))
  assert.throws(run, /首頁/)
  assert.ok(fs.existsSync(path.join(out, "index.md")))
})

test("自動帶入附件資料夾中被引用的圖片，其他附件不動", () => {
  const { source, out, read } = setup({
    "posts/a.md": live(
      "![[Pasted image 1.png|300]] ![圖](../../90_Meta/attachments/sub/b.png) ![[90_Meta/attachments/sub/b.png]]\n" +
        "![[same.png]] ![[report.pdf]] ![[某課成績.png]] ![](../../20_Areas/people/face.png) ![[dup.png]]",
    ),
    "posts/draft.md": "---\npublish: true\ndraft: true\n---\n![[draft.png]]",
    "assets/same.png": "PUBLISH",
  })
  const attachments = path.join(source, "../attachments")
  const names = ["Pasted image 1.png", "sub/b.png", "same.png", "report.pdf", "某課成績.png", "face.png", "draft.png", "x/dup.png", "y/dup.png", "unused.png"]
  for (const n of names) {
    fs.mkdirSync(path.dirname(path.join(attachments, n)), { recursive: true })
    fs.writeFileSync(path.join(attachments, n), "META")
  }
  const r = sync({ source, out, attachments })
  assert.deepEqual(r.attachments.sort(), ["assets/same.png", "attachments/Pasted image 1.png", "attachments/sub/b.png"])
  assert.equal(read("assets/same.png"), "PUBLISH")
  assert.match(read("posts/a.md"), /!\[\[attachments\/Pasted image 1\.png\|300\]\] !\[圖\]\(\/attachments\/sub\/b\.png\)/)
  assert.equal(r.warnings.length, 4)
})

test("首頁自動產生目錄：主打在前、其餘依日期，文末接下一篇", () => {
  const { run, read } = setup({
    "index.md": live("你好\n\n## 舊文章\n\n- 甲\n", "title: 首頁\nlead: b\n"),
    "a.md": live("> [!plate|indigo]\n> 甲句\n\n內文（按：註）`（按：碼）`", "title: A<1>\ndate: 2025-01-01\n"),
    "b.md": live("> [!plate]\n> 乙句\n\n> [!feature|right]\n> ![圖說](https://x.tw/b.png)\n\n內文", "title: B\ndate: 2024-01-01\n"),
    "c.md": live("", "title: C\ndate: 2026-01-01\n"),
  })
  run()
  const home = read("index.md")
  assert.match(home, /> \[!plate\] &#8203;\n> 乙句\n>\n> <nav class="flip" aria-hidden="true"><a href="\/b" tabindex="-1"><\/a><a rel="next" href="\/c"[^>]*><\/a><\/nav>\n\n你好\n\n<ul class="contents"><li class="lead"><a href="\/b"><span>B<\/span><img src="https:\/\/x\.tw\/b\.png" alt="圖說"><time/)
  assert.match(home, /href="\/c".*href="\/a"><span>A&#60;1&#62;.*<\/ul>\n\n## 舊文章/)
  assert.match(read("a.md"), /<span class="note">（按：註）<\/span>`（按：碼）`/)
  assert.match(read("c.md"), /下一篇<\/small>A&#60;1&#62;/)
  assert.match(read("c.md"), /<a rel="prev" href="\/"><small>回到<\/small>首頁<\/a>/)
  assert.doesNotMatch(read("c.md"), /class="flip"/)
  assert.match(read("a.md"), /甲句\n>\n> <nav class="flip" aria-hidden="true"><a rel="prev" href="\/c"[^>]*><\/a><a rel="next" href="\/b"/)
  assert.match(read("b.md"), /class="turn"[^]*上一篇<\/small>A&#60;1&#62;/)
  assert.doesNotMatch(read("b.md"), /rel="next"/)
})

test("左頁底色：名稱保留、色碼統一格式、寫錯用預設色並警告", () => {
  const plate = (c) => live(`> [!plate|${c}]\n> 句\n\n\`[!plate|#abc]\``)
  const { run, read } = setup({ "a.md": plate("indigo"), "b.md": plate("#8A2B2B"), "c.md": plate("fc0"), "d.md": plate("red") })
  const { warnings } = run()
  assert.match(read("a.md"), /> \[!plate\|indigo\]/)
  assert.match(read("b.md"), /> \[!plate\|8a2b2b\] &#8203;\n> 句\n>\n> <nav[^\n]*\n\n`\[!plate\|#abc\]`/)
  assert.match(read("c.md"), /> \[!plate\|ffcc00\]/)
  assert.match(read("d.md"), /> \[!plate\]/)
  assert.equal(warnings.length, 1)
})

test("建置收尾：自訂底色配上看得清楚的文字色", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "finish-"))
  const tag = (c) => `<div class="callout plate" data-callout="plate" data-callout-metadata="${c}">`
  fs.writeFileSync(path.join(out, "index.css"), "")
  fs.writeFileSync(path.join(out, "x.html"), ["8a2b2b", "ffcc00", "indigo"].map(tag).join("\n"))
  execFileSync(process.execPath, [path.join(import.meta.dirname, "finish.mjs"), out])
  const [a, b, c] = fs.readFileSync(path.join(out, "x.html"), "utf8").split("\n")
  assert.match(a, /style="--plate:#8a2b2b;--plate-ink:#f3f1e7"/)
  assert.match(b, /style="--plate:#ffcc00;--plate-ink:#14110f"/)
  assert.equal(c, tag("indigo"))
})

test("首頁有自己的 [!plate] 時取代主打文章的左頁", () => {
  const { run, read } = setup({
    "index.md": live("> [!plate|#a33]\n> 封面句\n\n你好\n", "title: 首頁\n"),
    "a.md": live("> [!plate]\n> 甲句\n", "title: A\ndate: 2025-01-01\n"),
  })
  run()
  const home = read("index.md")
  assert.equal(home.match(/\[!plate/g).length, 1)
  assert.match(home, /\[!plate\|aa3333\] &#8203;\n> 封面句\n>\n> <nav class="flip" aria-hidden="true"><a rel="next" href="\/a"[^>]*><\/a><\/nav>\n\n你好/)
})
