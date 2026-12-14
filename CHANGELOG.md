# 變更紀錄（Changelog）

本文件記錄專案的主要異動事項。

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
