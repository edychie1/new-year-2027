/* =========================================================
   CloudWishes · Firebase Firestore 雲端心願
   - 一種心願一筆文件，doc ID 由正規化文字雜湊產生（跨裝置一致）
   - 重複的心願用 FieldValue.increment(1) 原子累加次數
   - 即時監聽只在「大家的心願」分頁開啟時掛載，關閉分頁即取消訂閱
   - 未設定 Firebase 時完全不影響本機功能
   ========================================================= */
(function () {
  'use strict';

  var COLLECTION = 'wishes';
  var MAX_TEXT = 26;
  var MIN_INTERVAL_MS = 3500; // 公開雲端的放飛冷卻，避免連點洗版

  var configured = false;
  var ready = false;
  var db = null;
  var lastError = '';
  var lastSubmitAt = 0;
  var knownTexts = Object.create(null); // id -> t on server (t is immutable by rules)

  var LINK_RE = /(https?:\/\/|www\.|[a-z0-9-]+\.(?:com|net|org|tw|cn|xyz|top|cc|me|io|co|app)\b|line\.me|t\.me|@gmail\.)/i;
  var BAN_RE = /(幹你|幹妳|操你|操妳|肏|傻逼|傻b|白癡|白痴|智障|去死|婊子|賤人|加line|加賴|賺錢私|刷單|博弈|百家樂|娛樂城|裸聊|援交)/i;
  var EDGE_PUNCT = /^[\s。．，,！!？?、；;：:·…~～"'“”‘’（）()【】\[\]]+|[\s。．，,！!？?、；;：:·…~～"'“”‘’（）()【】\[\]]+$/g;

  function isConfigured() {
    var c = window.FIREBASE_CONFIG || {};
    return !!(typeof c.apiKey === 'string' && c.apiKey.trim() &&
              typeof c.projectId === 'string' && c.projectId.trim());
  }

  function init() {
    configured = isConfigured();
    if (!configured) return false;
    if (!window.firebase || typeof window.firebase.initializeApp !== 'function' ||
        typeof window.firebase.firestore !== 'function') {
      lastError = 'sdk-missing';
      return false;
    }
    try {
      if (!window.firebase.apps || !window.firebase.apps.length) {
        window.firebase.initializeApp(window.FIREBASE_CONFIG);
      }
      db = window.firebase.firestore();
      ready = true;
      lastError = '';
      return true;
    } catch (err) {
      ready = false;
      lastError = (err && (err.code || err.message)) || 'init-failed';
      return false;
    }
  }

  function cleanText(text) {
    var s = String(text == null ? '' : text);
    if (s.normalize) s = s.normalize('NFKC');
    // strip control, zero-width and bidi override characters
    s = s.replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '');
    s = s.replace(/\s+/g, ' ').trim();
    s = s.replace(EDGE_PUNCT, '');
    s = Array.from(s).slice(0, MAX_TEXT).join('');
    return s.replace(EDGE_PUNCT, '');
  }

  function normKey(text) {
    return cleanText(text).replace(/\s+/g, '').toLowerCase();
  }

  // cyrb53 hash -> fixed 16-char hex doc id (URL-safe, never contains '/')
  function hashId(str) {
    var h1 = 0xdeadbeef ^ str.length, h2 = 0x41c6ce57 ^ str.length;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 'w_' + (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }

  function docIdFor(text) {
    var k = normKey(text);
    return k ? hashId(k) : '';
  }

  function validate(text) {
    var t = cleanText(text);
    if (!t) return { ok: false, code: 'empty', message: '先寫一句，再放飛' };
    if (LINK_RE.test(t)) {
      return { ok: false, code: 'link', message: '心願裡不放網址或聯絡帳號喔，換一句話吧' };
    }
    if (BAN_RE.test(t)) {
      return { ok: false, code: 'words', message: '換個溫暖一點的說法吧' };
    }
    return { ok: true, text: t };
  }

  function cooldownRemaining() {
    if (!configured) return 0;
    var left = MIN_INTERVAL_MS - (Date.now() - lastSubmitAt);
    return left > 0 ? Math.ceil(left / 1000) : 0;
  }

  function markSubmitted() {
    lastSubmitAt = Date.now();
  }

  /* Write or atomically increment a wish.
     Returns a Promise of { ok, id?, message?, code? }; never rejects. */
  function submit(text) {
    var v = validate(text);
    if (!v.ok) return Promise.resolve(v);
    if (!ready || !db) {
      return Promise.resolve({
        ok: false,
        code: configured ? (lastError || 'offline') : 'unconfigured',
        message: configured ? '雲端暫時連不上，心願已先記在這台裝置上' : ''
      });
    }
    markSubmitted();
    var id = docIdFor(v.text);
    var docRef = db.collection(COLLECTION).doc(id);
    var inc = window.firebase.firestore.FieldValue.increment(1);
    var knownT = knownTexts[id];
    var op;

    if (knownT) {
      // We already know the exact stored t (immutable by rules): only touch n and u.
      op = docRef.update({ n: inc, u: Date.now() });
    } else {
      op = docRef.set({ t: v.text, n: inc, u: Date.now() }, { merge: true })
        .then(function () {
          knownTexts[id] = v.text;
        })
        .catch(function (err) {
          // Race / casing difference: rules forbid changing t -> increment n and u only.
          if (err && err.code === 'permission-denied') {
            return docRef.update({ n: inc, u: Date.now() }).then(function () {
              knownTexts[id] = v.text; // truthy marker: doc now known to exist
            });
          }
          throw err;
        });
    }

    return op
      .then(function () {
        if (knownT) knownTexts[id] = knownT;
        return { ok: true, id: id, text: v.text };
      })
      .catch(function (err) {
        lastSubmitAt = 0; // allow immediate retry when write failed
        var code = (err && err.code) || 'write-failed';
        var msg = '雲端暫時沒存進去，心願已先記在這台裝置上';
        if (code === 'permission-denied') {
          msg = '雲端拒絕寫入，請站長確認 Firestore 安全規則已發布';
        }
        return { ok: false, code: code, message: msg };
      });
  }

  function friendlyReadError(err) {
    var code = (err && err.code) || '';
    if (code === 'permission-denied') {
      return { message: '雲端不允許讀取。站長需要到 Firebase Console 發布 firestore.rules 安全規則。', retry: true };
    }
    if (code === 'unavailable' || code === 'failed-precondition' || code === 'internal') {
      return { message: '這一下連不上雲端。若剛建立 Firebase 專案，請確認 Firestore 資料庫已建立。', retry: true };
    }
    return { message: '讀取大家的心願時出了點狀況，稍後再試試看。', retry: true };
  }

  /* Subscribe to live public wishes.
     handlers: { onData(items, meta), onStatus(state, info) }
       state: 'loading' | 'ready' | 'error' */
  function subscribe(opts, handlers) {
    if (!ready || !db) {
      handlers.onStatus('error', {
        code: configured ? (lastError || 'offline') : 'unconfigured',
        message: configured
          ? '雲端連線尚未就緒，稍後再試一次。'
          : '',
        retry: true
      });
      return function () {};
    }

    var sort = (opts && opts.sort) || 'top';
    var limit = (opts && opts.limit) || 100;
    var q = db.collection(COLLECTION);
    q = q.orderBy(sort === 'new' ? 'u' : 'n', 'desc').limit(limit);

    var gotAnySnapshot = false;
    var slowTimer = window.setTimeout(function () {
      if (!gotAnySnapshot) {
        handlers.onStatus('slow', {
          message: '連線時間有點久，還在等雲端回應……'
        });
      }
    }, 9000);

    handlers.onStatus('loading', {});

    var unsub = q.onSnapshot(function (snap) {
      gotAnySnapshot = true;
      window.clearTimeout(slowTimer);
      var items = [];
      snap.forEach(function (doc) {
        var d = doc.data() || {};
        if (typeof d.t !== 'string' || !d.t) return;
        var n = typeof d.n === 'number' && d.n > 0 ? Math.round(d.n) : 1;
        items.push({ id: doc.id, t: d.t, n: n, u: typeof d.u === 'number' ? d.u : 0 });
        knownTexts[doc.id] = d.t;
      });
      var fromCache = !!(snap.metadata && snap.metadata.fromCache);
      handlers.onData(items, { fromCache: fromCache });
      handlers.onStatus('ready', { fromCache: fromCache, empty: items.length === 0 });
    }, function (err) {
      gotAnySnapshot = true;
      window.clearTimeout(slowTimer);
      handlers.onStatus('error', friendlyReadError(err));
    });

    return function () {
      window.clearTimeout(slowTimer);
      try { unsub(); } catch (e) { /* ignore */ }
    };
  }

  window.CloudWishes = {
    init: init,
    isConfigured: function () { return configured; },
    isReady: function () { return ready; },
    cleanText: cleanText,
    normKey: normKey,
    docIdFor: docIdFor,
    validate: validate,
    cooldownRemaining: cooldownRemaining,
    submit: submit,
    subscribe: subscribe
  };
})();
