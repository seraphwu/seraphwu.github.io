# seraphwu.github.io

SeraphWu 的個人網站：<https://seraphwu.github.io>

文章在 Obsidian 撰寫，用 [Quartz](https://quartz.jzhao.xyz/) 5.6.0 建置，由 GitHub Actions 部署到 GitHub Pages。

```text
Obsidian Vault 的 50_Publish/ → scripts/publish.mjs → content/ → GitHub Actions → GitHub Pages
```

## 發布

需要 Node.js。第一次使用先執行 `npm install`。

| 指令 | 用途 |
| :--- | :--- |
| `npm run preview` | 在本機預覽：<http://localhost:8080>，不會提交或推送 |
| `npm run publish-site` | 同步文章、提交 `content/` 並推送上線 |
| `npm test` | 測試同步與建置程式 |

- 文章屬性要同時有 `publish: true` 和 `draft: false` 才會公開。
- `content/` 每次同步都會重建，**不要手動修改**。
- `publish-site` 只提交 `content/`，改樣式或程式要自己 commit；但推送時，本機其他已提交的 commit 也會一起上線。
- 預設讀取 `~/dev/Vault`，預覽另外需要 `~/dev/quartz`。位置不同時，用環境變數 `VAULT_DIR`、`QUARTZ_DIR` 指定。

## 資料夾

| 位置 | 內容 |
| :--- | :--- |
| `content/` | 從 Vault 同步來的公開文章，自動產生 |
| `scripts/sync.mjs` | 篩選文章、擋下疑似機密的檔案、處理連結與圖片、產生首頁目錄 |
| `scripts/publish.mjs` | 發布與本機預覽 |
| `scripts/finish.mjs` | 建置後加入字體、左頁自訂色、換頁動畫與舊站頁面 |
| `scripts/page-turn.js` | 換頁動畫 |
| `quartz/styles/custom.scss` | 雜誌版面樣式 |
| `quartz.config.yaml` | Quartz 設定與網站配色 |
| `legacy/` | 舊 Hugo 站與獨立頁面，部署時沿用原網址 |
| `.github/workflows/deploy.yml` | 推送到 `master` 後自動部署 |

## 獨立頁面

這些頁面不經過 Quartz，放在 `legacy/`。站內沒有連結，但網址可能已經分享出去，搬移或刪除前請先確認。

| 頁面 | 用途 |
| :--- | :--- |
| [color-placeholder-generator.html](https://seraphwu.github.io/color-placeholder-generator.html) | 尺寸佔位圖產生器 |
| [receipt-template.html](https://seraphwu.github.io/receipt-template.html) | 收據範本 |
| [valueproposition.html](https://seraphwu.github.io/valueproposition.html) | 產品服務價值主張拆分 |
| [glossary/](https://seraphwu.github.io/glossary/) | 園藝科技術語詞典 |
| [08-20260416.html](https://seraphwu.github.io/08-20260416.html) | 課程教材：第 08 週，數位花園與創作資料庫建置 |
| [ics.html](https://seraphwu.github.io/ics.html)、[114-2.html](https://seraphwu.github.io/114-2.html) | 轉址到[新版課表](https://seraphwu.github.io/ics-course-table/) |

`legacy/posts/` 是舊站文章，`legacy/ananke/` 與 `legacy/images/` 是舊文章使用的樣式和圖片。`legacy/robots.txt` 是整個網站的搜尋引擎設定。

## 其他

- 字體使用[宙黑體](https://github.com/chiron-fonts/zev-hei-tc)，由 jsDelivr 載入。
- 異動紀錄見 [CHANGELOG.md](CHANGELOG.md)，提交格式見 [gemini.md](gemini.md)。
