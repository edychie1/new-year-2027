/* =========================================================
   Firebase 設定檔（用於「大家的心願」雲端儲存）

   還沒填入設定時，網站完全正常運作：
   - 煙火、天燈、音效都照常使用
   - 心願照常存在這台裝置的瀏覽器（localStorage）
   - 「我的心願」分頁照常可看

   想讓所有人放飛的心願即時共享、互相看見：
   1. 到 https://console.firebase.google.com/ 建立免費專案
   2. 在專案裡「新增應用程式 → 網頁 </>」，取得 firebaseConfig 物件
   3. 把下方各欄位的值換成你的設定（只填 apiKey 與 projectId 即可運作，
      其餘欄位建議一起貼上；Firestore 只需要 apiKey + projectId + appId）
   4. 在 Firebase Console 開啟 Firestore 資料庫，並到「規則」分頁
      貼上專案內附的 firestore.rules 內容後按「發布」

   詳細步驟請看 README.md。
   注意：這裡的 apiKey 是給前端瀏覽器用的公開識別碼（不是密碼），
   真正的資料防護由 firestore.rules 把關。
   ========================================================= */
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDnpjqy2In4W50If97UNIoHQI8D2CEqdH8",
  authDomain: "project-2783832523333126526.firebaseapp.com",
  projectId: "project-2783832523333126526",
  storageBucket: "project-2783832523333126526.firebasestorage.app",
  messagingSenderId: "845241654394",
  appId: "1:845241654394:web:24451d9db8fc93e8edefc3"
};
