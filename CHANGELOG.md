# 變更紀錄（Changelog）

本文件記錄專案的主要異動事項。

## 2026-12-30

### 調整
- 網站改用 Quartz 5.6.0，由 GitHub Actions 建置部署；內容來自 Obsidian Vault 的 `50_Publish/`。
- 舊 Hugo 站的頁面移到 `legacy/`，部署時沿用原網址。

### 新增
- `scripts/publish.mjs`：一鍵同步、提交與推送；加 `--preview` 可在本機預覽。
- `scripts/sync.mjs`：只同步 `publish: true` 且 `draft: false` 的筆記，並擋下疑似機密的檔案；文章引用的 `90_Meta/attachments/` 圖片會自動帶入。

- 文章顯示標籤列；日期改用筆記的 `date` 欄位；隱藏 Properties 框。
- 字體改用宙黑體 0.0.11：標題 N 版、內文 F 版，昭源黑體備用；由 `scripts/finish.mjs` 在建置後載入。
- 雜誌版面：左頁直排大字（`[!plate]`）、副標（`[!deck]`）、主圖（`[!feature]`）、直排引言（`[!pull]`）與欄外編按，樣式在 `quartz/styles/custom.scss`。
- 左頁底色可用固定名稱（`indigo`、`forest`、`ink`）或色碼（如 `#8a2b2b`），文字色自動配合。
- 首頁自動產生文章目錄，可用 `lead` 指定主打文章；文末自動接下一篇。
- 含連結的段落改為靠左，避免長網址換行時把前面的字撐開。
- 換頁動畫：首頁大站名與內頁小站名互相縮放，先抓好下一頁再以站內切換播放（`scripts/page-turn.js`），避免整頁重載造成停頓。
- 左右換篇：左頁箭頭、鍵盤 `←` `→` 與手機滑動都能切換上下篇，首頁當作封面排在最前；文末加上「上一篇」。首頁可用自己的 `[!plate]`。
- 電腦版切換上下篇時沿左右頁的摺線翻頁，手機維持滑動。
- 主圖 `[!feature]` 照書寫位置排列，另有 `[!feature|right]` 靠右並排。
- 標籤頁的日期固定顯示一行，各列標題對齊。
- 搜尋與分享摘要不再出現「Plate」「Deck」等標記名稱。
- 停用側欄的檔案總管、關聯圖、反向連結與目錄等元件，改用單欄閱讀。
- `README.md`：說明網站用途、發布方式、資料夾與獨立頁面。
- `robots.txt` 開放搜尋引擎收錄，並附上網站地圖。

### 移除
- Hugo 產生的首頁、404、RSS、sitemap、標籤與分類頁，改由 Quartz 產生。

## 2026-12-14

### 調整
- 更新 `dialog.md`：加上 Mermaid 程式碼區塊、調整為台灣慣用語，並修正節點顏色語法錯誤。

### 移除
- 移出以下 DMIP 相關 HTML 工具檔案：
  - `DMIP-ig-generator.html`
  - `DMIP-ig-mockup-generator.html`
  - `DMIP-w16-cover-generator.html`
- 將 `PDIP/` 資料夾移轉至獨立儲存庫 `PDIP`，並自本儲存庫移除以下檔案：
  - `PDIP/15-20251218/15-20251218-final.pdf`
  - `PDIP/15-20251218/index.html`
  - `PDIP/15-20251218/worksheet.html`

### 維護
- 透過 `git rebase origin/master` 整合遠端分支歷史（保留 `f4791f7` 與 `dbf2052` 提交紀錄）並解決更名／修改與刪除衝突。
