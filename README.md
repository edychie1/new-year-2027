# 新年慶祝網頁

純靜態單頁網頁（繁體中文、無後端、無建置、無外部 CDN 依賴）：

- 倒數計時、Canvas 煙火、天燈許願（本機自動去重並標示 `×次數`、顯示「共 N 個 · M 種不同」）。
- **真實煙火現場錄音音效**（來自 Freesound 的 CC0 錄音剪輯，非合成爆炸聲），加上近／中／遠距離層次、回音、碎裂聲與空間殘響；心願與介面提示音則保留輕柔的合成鈴聲。
- 心願清單分「**大家的心願**」（選用，接 Firebase Firestore 雲端共享）與「**我的心願**」（存在自己瀏覽器本機）兩個分頁。
- 字型自託管於 `fonts/`，Firebase SDK 自託管於 `vendor/`，煙火錄音內嵌於 `sounds/sound-bank.js`。

## 本機開啟

直接用瀏覽器打開 `index.html`（`file://`）即可使用，不需要起伺服器，也不會有讀取音檔的 CORS 問題。

## 上架到 GitHub Pages

已內建 GitHub Actions 部署流程 `.github/workflows/deploy-pages.yml`，會自動偵測 `index.html` 在 repo 根目錄或 `新年慶祝網頁/` 子目錄，並用官方 `upload-pages-artifact` 把整個網站目錄（含 `sounds/`、`vendor/`、`fonts/`、`firebase-config.js`）原封不動上傳。

1. 在 GitHub 建立一個新的 repository（例如 `new-year`）。
2. 把本資料夾（`新年慶祝網頁` 裡的全部內容，含 `.github`、`fonts`、`sounds`、`vendor`、`.nojekyll`）推上去：

   ```bash
   git init
   git add .
   git commit -m "New year page"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/<repo 名稱>.git
   git push -u origin main
   ```

3. 到 GitHub repo → **Settings → Pages** → **Build and deployment → Source** 選 **GitHub Actions**。
4. 第一次推送會自動跑 workflow（也可到 Actions 頁按 **Run workflow** 手動觸發）。完成後網址會出現在 Pages 設定頁，通常為 `https://<你的帳號>.github.io/<repo 名稱>/`。

所有 CSS / JS / 字型 / 腳本都是相對路徑，因此部署在 `/<repo>/` 子路徑下也能正常運作。

## 煙火音效說明

- **素材來源**：全部來自 Freesound 上的 **CC0 1.0 公有領域**真實煙火／爆炸／火箭錄音，可自由使用與散布（含商業用途，不強制署名）。完整作者與原始連結見 [`sounds/CREDITS.md`](sounds/CREDITS.md)。
- **播放方式**：`sounds/sound-bank.js` 內嵌 21 段錄音與 1 段戶外殘響脈衝（base64），由 Web Audio 即時混音、調變音高與左右聲道位置，並依距離遠近調整延遲與低通濾波。原始 `.mp3` 也保留在 `sounds/` 方便直接試聽。
- **預設開啟**：受瀏覽器自動播放政策限制，第一次點擊／觸控／按鍵後才會建立音訊環境並出聲（第一次點夜空放煙火就會有聲音，進頁本身不會跳 autoplay 警告）。
- **記住開關**：手動按右上角喇叭關閉後，會寫入 `localStorage['newyear-sound-muted'] = '1'`，下次開啟維持關閉。

## 心願：本機與雲端怎麼運作？

| | 未設定 Firebase（預設狀態） | 設定 Firebase 後 |
| --- | --- | --- |
| 放飛心願 | 放天燈、記在這台裝置的瀏覽器（`localStorage`） | 放天燈、記在本機，**同時寫入雲端** |
| 重複心願 | 本機自動合併為一筆並標示 `×N` | 全站跨裝置自動合併為一筆，次數全站累計 `×N` |
| 心願視窗 | 預設開「我的心願」；「大家的心願」顯示尚未開通的友善說明 | 預設開「大家的心願」，可切「次數最多／最新放飛」排序；自己放過的會標「我放過」；即時看到別人放飛的心願 |
| 本機資料遺失風險 | 清瀏覽器資料會不見 | 「我的心願」仍在這台裝置；「大家的心願」存在雲端不會不見 |

補充說明：

- 開通雲端**之前**已存在訪客瀏覽器裡的舊心願，不會被偷偷上傳到公開牆；只有開通後新放飛的心願會同步到雲端。
- 若雲端暫時連不上或寫入失敗，心願一樣會保留在「我的心願」，不會弄丟。
- 為了節省 Firebase 免費讀取額度，即時監聽（`onSnapshot`）**只在「大家的心願」分頁開啟時**才掛載；切到「我的心願」或關閉視窗就會立刻取消訂閱。

## 開通「大家的心願」雲端共享（站長只需設定一次）

使用 Google **Firebase 免費方案（Spark）**，不需綁信用卡、不需寫後端，大約 5 分鐘即可完成：

### 第 1 步：建立免費 Firebase 專案

1. 打開 <https://console.firebase.google.com/>，用 Google 帳號登入。
2. 點「**新增專案**」，名稱隨意（例如 `new-year-wishes`）。
3. Google Analytics 可關可不關（這個網站用不到 Analytics），按「建立專案」等它跑完。

### 第 2 步：建立 Firestore 資料庫

1. 在專案左側選單找到「**建構 → Firestore Database**」（或搜尋 Firestore）。
2. 按「**建立資料庫**」。
3. 位置選離台灣較近的 `asia-east1`（或其他地區也可以）。
4. 安全性規則先選「**正式環境模式**」即可（下一步會貼上專案專屬規則覆蓋），按「建立／啟用」。

### 第 3 步：發布安全規則 `firestore.rules`（很重要，漏了會讀不到）

1. 進到 Firestore Database 頁面後，切到上方的「**規則**」分頁。
2. 把編輯器裡原本的規則全部刪掉，**完整貼上**本專案 `firestore.rules` 檔案的內容。
3. 按右上角「**發布**」。

這份規則的保護範圍：
- 任何人（不用登入）都能**讀取** `wishes` 心願。
- 新增心願時：只能有 `t`（文字）、`n`（次數）、`u`（時間）三個欄位，新文件的 `n` 必須等於 `1`。
- 更新次數時：只能改 `n` 與 `u`，而且 `n` 只能**剛好加 1**（`increment(1)`），不能一次灌成 9999，也不能改掉原本的心願文字 `t`。
- **禁止公開刪除**，也禁止讀寫 `wishes` 以外的任何資料。站長要清理不當內容時，到 Firebase Console 手動刪除文件即可。

### 第 4 步：取得 `firebaseConfig` 並填進 `firebase-config.js`

1. 點左上方專案名稱旁的齒輪「**專案設定**」。
2. 往下捲到「**你的應用程式**」區塊，點「**網頁 `</>`**」圖示註冊應用程式。
   - 應用程式暱稱隨意（例如 `new-year`）。
   - **不用勾**「也為這個應用程式設定 Firebase Hosting」（我們用 GitHub Pages）。
3. 註冊後畫面會顯示一段 `const firebaseConfig = { ... };`，把裡面各欄位的值複製到本專案的 `firebase-config.js`，例如：

   ```js
   window.FIREBASE_CONFIG = {
     apiKey: "AIzaSy...你的金鑰...",
     authDomain: "你的專案.firebaseapp.com",
     projectId: "你的專案-id",
     storageBucket: "你的專案.firebasestorage.app",
     messagingSenderId: "123456789012",
     appId: "1:123456789012:web:abcdef123456"
   };
   ```

   只要 `apiKey` 和 `projectId` 有填（其餘欄位照貼上即可），`window.CloudWishes` 就會自動啟用。
4. 存檔後推上 GitHub（或本機直接開 `index.html` 測試）：

   ```bash
   git add firebase-config.js
   git commit -m "Enable cloud wishes"
   git push
   ```

   GitHub Pages 約 1 分鐘後自動更新。開啟頁面後放一個心願、再打開「大家的心願」，或從手機開同一個網址，就能看到心願即時同步。

### 常見問題與注意事項

- **`apiKey` 貼在公開網頁安全嗎？**
  安全。Firebase 網頁版 SDK 的 `apiKey` 本來就是公開的前端識別碼（不是伺服器密碼），真正保護資料的是第 3 步發布的 `firestore.rules`。訪客無法透過這把 key 去刪除或竄改別人的資料。
- **本機 `file://` 雙擊開檔能連雲端嗎？**
  可以（已實測 Firebase compat SDK 在 `file://` 正常載入）。**唯一要注意**：如果你去 Google Cloud Console 幫這組 API key 設了「應用程式限制 → 網站（HTTP 來源網址／HTTP referrer）」，瀏覽器直接開 `file://` 時不會帶 referrer，就會被 Google 擋下。因此若你要讓 `file://` 與 GitHub Pages 同時能連雲端，建議**不要設 HTTP referrer 限制**（反正有 `firestore.rules` 把關）；若要設限制，請只用在 GitHub Pages 網址，本機測試改用 `python -m http.server` 並把 `http://localhost:*` 加入允許來源。本網站沒有啟用 Firebase Authentication，訪客放飛心願不需要登入，也不需要把網域加進登入白名單。
- **免費額度夠不夠？會不會被收費？**
  Spark 免費方案每天提供 **50,000 次讀取、20,000 次寫入**，超過只會暫停當天配額（太平洋時間午夜重置），**不會自動扣款**。本網站每次放飛最多 1 次寫入、只在「大家的心願」開啟時訂閱最多 100 筆，一般新年活動綽綽有餘。
- **有人故意洗版或放奇怪文字的話？**
  - 前端已內建：3.5 秒放飛冷卻（在 `cloud-wishes.js` 的 `MIN_INTERVAL_MS` 調整）、網址／通訊軟體帳號過濾（`LINK_RE`）、常見不雅字與詐騙關鍵字過濾（`BAN_RE`）。被擋下時不會寫進雲端。
  - 規則層已擋下「一次灌大量次數」、「竄改別人的心願文字」與「刪除文件」。
  - 若還是有人用腳本硬刷 `+1` 或分段避開關鍵字，站長隨時可到 Firebase Console → Firestore →「資料」分頁，手動刪掉那一筆文件即可。若要更強的機器人防護，可進階研究 Firebase App Check（reCAPTCHA v3，需要額外載入 App Check SDK 並在 Console 啟用強制執行，一般活動不需要先做）。

## 檔案結構簡介

```text
index.html              頁面結構與腳本載入順序
style.css               樣式（含心願視窗雙分頁樣式）
fireworks.js            Canvas 煙火動畫（含遠近距離資訊回呼給音效）
script.js               倒數、天燈、音效混音引擎（讀取真實錄音）、本機心願與雲端心願介面串接
firebase-config.js      Firebase 設定（未填值時自動只用本機模式）
cloud-wishes.js         Firestore 讀寫、去重雜湊鍵、原子累加、敏感詞與冷卻防護
firestore.rules         要貼到 Firebase Console 發布的安全規則
sounds/                 22 個 CC0 錄音 MP3、內嵌 base64 的 sound-bank.js、出處 CREDITS.md
vendor/                 本地自託管的 Firebase compat SDK（10.12.5，無 CDN 依賴）
fonts/                  自託管字型
.github/workflows/      GitHub Pages 自動部署 workflow
```
