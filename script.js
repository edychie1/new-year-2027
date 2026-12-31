/* =========================================================
   新年慶祝網頁 · 互動邏輯
   ========================================================= */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;

  const els = {
    fx: $('fx'),
    dustLayer: $('dustLayer'),
    wishLanterns: $('wishLanterns'),
    soundToggle: $('soundToggle'),
    fullscreenToggle: $('fullscreenToggle'),
    brandYear: $('brandYear'),
    eyebrowText: $('eyebrowText'),
    pageHeading: $('pageHeading'),
    bigYear: $('bigYear'),
    subtitleText: $('subtitleText'),
    countdownSection: $('countdownSection'),
    celebrateSection: $('celebrateSection'),
    celebrateBig: $('celebrateBig'),
    celebrateDesc: $('celebrateDesc'),
    fireworksBtn: $('fireworksBtn'),
    fireworksBtnText: $('fireworksBtnText'),
    wishForm: $('wishForm'),
    wishInput: $('wishInput'),
    wishHint: $('wishHint'),
    wishListBtn: $('wishListBtn'),
    wishModal: $('wishModal'),
    wishModalSub: $('wishModalSub'),
    wishModalClose: $('wishModalClose'),
    wishList: $('wishList'),
    wishEmpty: $('wishEmpty'),
    wishTabAll: $('wishTabAll'),
    wishTabMine: $('wishTabMine'),
    wishPanelAll: $('wishPanelAll'),
    wishPanelMine: $('wishPanelMine'),
    wishCloudToolbar: $('wishCloudToolbar'),
    wishLiveText: $('wishLiveText'),
    cloudWishList: $('cloudWishList'),
    cloudWishEmpty: $('cloudWishEmpty'),
    cloudWishRetry: $('cloudWishRetry'),
    footerYear: $('footerYear'),
    toast: $('toast'),
    lanternTemplate: $('lanternTemplate'),
    days: $('days'),
    hours: $('hours'),
    minutes: $('minutes'),
    seconds: $('seconds'),
    cardDays: $('cardDays')
  };

  const ui = {
    targetYear: 0,
    targetTime: 0,
    celebrating: false,
    countdownTimer: 0,
    autoTimer: 0,
    toastTimer: 0,
    finaleTimer: 0,
    soundOn: true,
    wishTotal: 0,
    wishes: [],
    wishPlaceholder: els.wishInput ? els.wishInput.placeholder : '',
    pointer: { x: -999, y: -999, t: 0 }
  };

  const BLESSINGS = [
    '今年辛苦了，明年也請多指教',
    '願你少一點煩惱，多一點開心',
    '好運會來的，別急著關門',
    '新的一年，健康平安最重要',
    '把去年的麻煩，留在去年',
    '你想要的，都會慢慢實現'
  ];

  /* =======================================================
     Sound: real CC0 field recordings of fireworks (no synthetic bangs)
     - mono one-shots panned to each shell's screen position
     - distance tiers (near crack / mid boom + echo / far thud with light-first delay)
     - shuffle bags so samples don't repeat back-to-back
     - crackle layers arriving after the report, natural stereo echo tails
     - outdoor reflection impulse response from a real recording tail
     - FM bells kept for wishes / UI
     ======================================================= */
  const Sound = (function () {
    let ctx = null;
    let master = null;
    let conv = null;
    let noise = null;
    let enabled = false;
    let decodePromise = null;
    let suspendTimer = 0;
    let lastBoom = -1;
    let lastWhoosh = -1;
    let whistleBusyUntil = -1;
    const stats = { played: 0, byName: Object.create(null), last: [] };

    const buffers = Object.create(null);
    const offsets = Object.create(null);
    const pending = [];
    const bags = Object.create(null);
    const lastPick = Object.create(null);

    const BOOM_NAMES = ['boom-1', 'boom-2', 'boom-3', 'boom-4', 'boom-5', 'boom-6', 'boom-7', 'boom-8'];
    const ECHO_NAMES = ['echo-1', 'echo-2', 'echo-3'];
    const FAR_NAMES = ['far-1', 'far-2'];
    const CRACKLE_NAMES = ['crackle-1', 'crackle-2', 'crackle-3'];
    const THUMP_NAMES = ['thump-1', 'thump-2'];
    const LAUNCH_NAMES = ['launch-1', 'launch-2'];
    const BOOM_G = {
      'boom-1': 1.28, 'boom-2': 1.34, 'boom-3': 1.14, 'boom-4': 1.01,
      'boom-5': 0.68, 'boom-6': 0.94, 'boom-7': 0.83, 'boom-8': 1.21
    };

    function b64ToBuffer(b64) {
      const bin = atob(b64);
      const n = bin.length;
      const bytes = new Uint8Array(n);
      for (let i = 0; i < n; i++) bytes[i] = bin.charCodeAt(i);
      return bytes.buffer;
    }

    function measureOffset(buf, name) {
      const sr = buf.sampleRate;
      const d = buf.getChannelData(0);
      const limit = Math.min(d.length, Math.floor(sr * 0.25));
      const pre = (name.indexOf('boom') === 0 || name.indexOf('echo') === 0) ? 0.004 : 0.006;
      let first = 0;
      for (let i = 0; i < limit; i++) {
        if (Math.abs(d[i]) >= 0.03) { first = i; break; }
      }
      return Math.max(0, first / sr - pre);
    }

    function flushPending(name) {
      if (!pending.length) return;
      for (let i = pending.length - 1; i >= 0; i--) {
        const item = pending[i];
        if (!enabled || Date.now() - item.ts > 1500) {
          pending.splice(i, 1);
          continue;
        }
        if (!name || item.name === name) {
          pending.splice(i, 1);
          playRecorded(item.name, item.optsFn());
        }
      }
    }

    function startDecode() {
      if (decodePromise || !ctx) return decodePromise;
      const bank = window.SOUND_BANK || {};
      const names = Object.keys(bank).filter(function (n) { return n !== 'reverb-ir'; });
      const priority = ['thump-1', 'thump-2', 'boom-1', 'boom-5', 'launch-1'];
      names.sort(function (a, b) {
        const ia = priority.indexOf(a), ib = priority.indexOf(b);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      const jobs = names.map(function (name) {
        return ctx.decodeAudioData(b64ToBuffer(bank[name])).then(function (buf) {
          buffers[name] = buf;
          offsets[name] = measureOffset(buf, name);
          flushPending(name);
          return true;
        }).catch(function () { return false; });
      });
      if (bank['reverb-ir']) {
        jobs.push(ctx.decodeAudioData(b64ToBuffer(bank['reverb-ir'])).then(function (ir) {
          if (conv) conv.buffer = ir;
          return true;
        }).catch(function () { return false; }));
      }
      decodePromise = Promise.all(jobs);
      return decodePromise;
    }

    function ensure() {
      if (ctx) {
        startDecode();
        return true;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -10;
        comp.knee.value = 12;
        comp.ratio.value = 4;
        comp.attack.value = 0.003;
        comp.release.value = 0.2;
        const hpSub = ctx.createBiquadFilter();
        hpSub.type = 'highpass';
        hpSub.frequency.value = 24;
        comp.connect(hpSub);
        hpSub.connect(ctx.destination);

        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(comp);

        conv = ctx.createConvolver();
        conv.normalize = true;
        const wet = ctx.createGain();
        wet.gain.value = 0.85;
        conv.connect(wet);
        wet.connect(master);

        noise = ctx.createBuffer(2, ctx.sampleRate, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const d = noise.getChannelData(ch);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        startDecode();
      } catch (err) {
        ctx = null;
        return false;
      }
      return true;
    }

    function out(node, sendAmt) {
      node.connect(master);
      if (sendAmt > 0 && conv) {
        const s = ctx.createGain();
        s.gain.value = sendAmt;
        node.connect(s);
        s.connect(conv);
        return s;
      }
      return null;
    }

    function setEnabled(value) {
      if (value) {
        if (!ensure()) return false;
        window.clearTimeout(suspendTimer);
        if (ctx.state === 'suspended') ctx.resume();
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.03);
        enabled = true;
        return true;
      }
      enabled = false;
      pending.length = 0;
      if (ctx && master) {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
        window.clearTimeout(suspendTimer);
        suspendTimer = window.setTimeout(function () {
          if (!enabled && ctx && ctx.state === 'running') ctx.suspend().catch(function () {});
        }, 350);
      }
      return true;
    }

    function canPlay() {
      if (!enabled || !ctx) return false;
      if (ctx.state === 'running') return true;
      return !!(navigator.userActivation && navigator.userActivation.isActive);
    }

    function playRecorded(name, o) {
      if (!enabled || !ctx) return;
      const buf = buffers[name];
      if (!buf) {
        if (decodePromise && pending.length < 24) {
          pending.push({ name: name, optsFn: function () { return o; }, ts: Date.now() });
        }
        return;
      }
      const now = ctx.currentTime;
      const when = Math.max(o.when == null ? now : o.when, now + 0.003);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = o.rate || 1;

      let tail = src;
      let filter = null;
      if (o.lp) {
        filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = o.lp;
        filter.Q.value = 0.5;
        tail.connect(filter);
        tail = filter;
      }
      const g = ctx.createGain();
      const gain = Math.max(0.0002, o.gain == null ? 1 : o.gain);
      let stopAt = 0;
      if (o.hold) {
        g.gain.setValueAtTime(gain, when);
        g.gain.setValueAtTime(gain, when + o.hold);
        g.gain.exponentialRampToValueAtTime(0.0001, when + o.hold + (o.fade || 0.4));
        stopAt = when + o.hold + (o.fade || 0.4) + 0.02;
      } else {
        g.gain.setValueAtTime(gain, when);
      }
      tail.connect(g);

      let panNode = null;
      let outNode = g;
      if (typeof ctx.createStereoPanner === 'function') {
        panNode = ctx.createStereoPanner();
        panNode.pan.setValueAtTime(clamp(o.pan || 0, -1, 1), when);
        g.connect(panNode);
        outNode = panNode;
      }
      const send = out(outNode, o.wet || 0);

      const maxSkip = Math.max(0, buf.duration - 0.06);
      const startOff = Math.min(maxSkip, (offsets[name] || 0) + (o.skip || 0));
      src.start(when, startOff);
      stats.played++;
      stats.byName[name] = (stats.byName[name] || 0) + 1;
      stats.last.push({ name: name, pan: +(o.pan || 0).toFixed(2), gain: +(gain).toFixed(3), rate: +(o.rate || 1).toFixed(3), delayMs: Math.round((when - now) * 1000), lp: o.lp || 0 });
      if (stats.last.length > 30) stats.last.shift();
      if (stopAt) src.stop(stopAt);
      src.onended = function () {
        try {
          src.disconnect();
          if (filter) filter.disconnect();
          g.disconnect();
          if (panNode) panNode.disconnect();
          if (send) send.disconnect();
        } catch (err) { /* already disconnected */ }
      };
    }

    function pickBag(cat, names) {
      let bag = bags[cat];
      if (!bag || !bag.length) {
        bag = names.slice();
        for (let i = bag.length - 1; i > 0; i--) {
          const j = (Math.random() * (i + 1)) | 0;
          const t = bag[i]; bag[i] = bag[j]; bag[j] = t;
        }
        if (bag.length > 1 && bag[bag.length - 1] === lastPick[cat]) {
          const j = (Math.random() * (bag.length - 1)) | 0;
          const t = bag[bag.length - 1]; bag[bag.length - 1] = bag[j]; bag[j] = t;
        }
        bags[cat] = bag;
      }
      const v = bag.pop();
      lastPick[cat] = v;
      return v;
    }

    function boomGainFor(name) {
      return BOOM_G[name] || 1;
    }

    function panFromX(x, w, spread) {
      if (typeof x !== 'number' || !isFinite(x)) return rand(-0.4, 0.4);
      const width = w || window.innerWidth || 1000;
      return clamp((x / width * 2 - 1) * (spread || 0.72), -0.88, 0.88);
    }

    /* Shell burst: pick a real recording appropriate to apparent distance.
       Far bursts arrive later (speed of sound), darker, and wider in echo. */
    function boom(level, pitch, info) {
      if (!canPlay()) return;
      const now = ctx.currentTime;
      if (now - lastBoom < 0.03) return;
      lastBoom = now;

      const lv = clamp(level || 1, 0.3, 1.5);
      const type = (info && info.type) || 'peony';
      const isAuto = !!(info && info.auto);
      const basePan = panFromX(info && info.x, info && info.w, 0.72);

      let r = Math.random();
      if (type === 'palm' || type === 'willow') r *= 0.62;
      let tier;
      if (isAuto) tier = r < 0.28 ? 'close' : r < 0.72 ? 'mid' : 'far';
      else tier = r < 0.56 ? 'close' : r < 0.93 ? 'mid' : 'far';

      let name, delay, gain, rate, lp, wet, spread = 1;
      if (tier === 'close') {
        name = pickBag('boom', BOOM_NAMES);
        delay = rand(0.015, 0.05);
        gain = boomGainFor(name) * (0.72 + 0.22 * lv) * rand(0.88, 1.08);
        rate = rand(0.94, 1.06);
        lp = rand(14000, 19000);
        wet = 0.1;
      } else if (tier === 'mid') {
        name = Math.random() < 0.68 ? pickBag('boom', BOOM_NAMES) : pickBag('echo', ECHO_NAMES);
        delay = rand(0.1, 0.26);
        gain = boomGainFor(name) * (0.48 + 0.15 * lv) * rand(0.85, 1.1);
        rate = rand(0.88, 1.0);
        lp = name.indexOf('echo') === 0 ? rand(5200, 9500) : rand(4500, 8800);
        wet = 0.24;
      } else {
        const k = Math.random();
        name = k < 0.42 ? pickBag('far', FAR_NAMES) : k < 0.75 ? pickBag('echo', ECHO_NAMES) : pickBag('boom', BOOM_NAMES);
        delay = rand(0.32, 0.62);
        gain = name.indexOf('far') === 0
          ? (0.46 + 0.14 * lv) * rand(0.85, 1.1)
          : boomGainFor(name) * (0.36 + 0.1 * lv);
        rate = rand(0.8, 0.93);
        lp = name.indexOf('far') === 0 ? rand(1900, 3200) : rand(1100, 2300);
        wet = 0.42;
        spread = 0.5;
      }

      playRecorded(name, {
        when: now + delay, gain: gain, rate: rate, lp: lp, pan: basePan * spread, wet: wet
      });

      let crackleProb = type === 'crackle' ? 1 : (type === 'willow' || type === 'palm') ? 0.5 : 0.26;
      if (tier === 'mid') crackleProb *= 0.65;
      else if (tier === 'far') crackleProb = 0.06;

      if (Math.random() < crackleProb) {
        const cName = pickBag('crackle', CRACKLE_NAMES);
        const cGain = Math.min(0.62,
          (type === 'crackle' ? 0.58 : 0.38) * (0.7 + 0.3 * lv) * boomGainFor(name) *
          (tier === 'close' ? 1 : tier === 'mid' ? 0.62 : 0.3) * rand(0.8, 1.15)
        );
        playRecorded(cName, {
          when: now + delay + rand(0.14, 0.36),
          gain: cGain,
          rate: rand(0.92, 1.12),
          lp: tier === 'close' ? 13000 : 6000,
          pan: clamp(basePan + rand(-0.1, 0.1), -0.9, 0.9),
          wet: tier === 'close' ? 0.14 : 0.28,
          skip: rand(0, 0.18),
          hold: rand(0.65, 1.25),
          fade: 0.4
        });
      }
    }

    /* Launch: real mortar thump + rocket motor fizz, occasional real whistle
       whose length is matched to the rocket's flight time so it ends at burst. */
    function whoosh(level, info) {
      if (!canPlay()) return;
      const now = ctx.currentTime;
      if (now - lastWhoosh < 0.065) return;
      lastWhoosh = now;

      const lv = clamp(level || 0.5, 0.2, 1);
      const isAuto = !!(info && info.auto);
      const pan = panFromX(info && info.x, info && info.w, 0.55);
      const volScale = isAuto ? 0.75 : 1;

      playRecorded(pickBag('thump', THUMP_NAMES), {
        when: now + 0.008,
        gain: (0.3 + 0.14 * lv) * volScale,
        rate: rand(0.93, 1.09),
        pan: pan,
        wet: 0.12
      });

      playRecorded(pickBag('launch', LAUNCH_NAMES), {
        when: now + 0.02,
        gain: (isAuto ? 0.13 : 0.18) * rand(0.85, 1.15),
        rate: rand(0.94, 1.08),
        lp: isAuto ? 4200 : 7000,
        pan: pan,
        wet: 0.16
      });

      if (Math.random() < 0.18 && now > whistleBusyUntil) {
        const flight = (info && info.flight) || 1.05;
        const rate = clamp(1.11 / flight, 0.94, 1.18);
        whistleBusyUntil = now + (1.11 / rate);
        playRecorded('whistle-1', {
          when: now + 0.03,
          gain: (isAuto ? 0.11 : 0.17) * rand(0.85, 1.15),
          rate: rate,
          lp: 5200,
          pan: pan,
          wet: 0.3
        });
      }
    }

    /* one struck bell: carrier + inharmonic FM + noise transient (for wishes) */
    function bell(freq, when, level, decay) {
      const car = ctx.createOscillator();
      car.type = 'sine';
      car.frequency.value = freq;
      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.value = freq * 3.51;
      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(freq * 2.1, when);
      modGain.gain.exponentialRampToValueAtTime(freq * 0.05, when + 0.4);
      mod.connect(modGain);
      modGain.connect(car.frequency);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(level, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + decay);
      car.connect(g);
      out(g, 0.4);
      car.start(when);
      car.stop(when + decay + 0.1);
      mod.start(when);
      mod.stop(when + decay + 0.1);
    }

    function chime() {
      if (!enabled || !ctx) return;
      const now = ctx.currentTime + 0.02;
      const notes = [
        [523.25, 0, 0.15, 2.4],
        [659.25, 0.1, 0.13, 2.2],
        [783.99, 0.2, 0.12, 2.0],
        [1046.5, 0.3, 0.1, 1.8]
      ];
      for (let i = 0; i < notes.length; i++) {
        bell(notes[i][0], now + notes[i][1], notes[i][2], notes[i][3]);
      }
    }

    function tick() {
      if (!enabled || !ctx || !noise) return;
      const now = ctx.currentTime;
      const s = ctx.createBufferSource();
      s.buffer = noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2400;
      bp.Q.value = 1.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.035, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      s.connect(bp);
      bp.connect(g);
      g.connect(master);
      s.start(now, rand(0, 0.8));
      s.stop(now + 0.08);
    }

    return {
      setEnabled: setEnabled,
      boom: boom,
      whoosh: whoosh,
      chime: chime,
      tick: tick,
      inspect: function () {
        return {
          ctx: ctx, master: master, conv: conv, enabled: enabled,
          loaded: Object.keys(buffers).length, offsets: offsets, pendingCount: pending.length, stats: stats
        };
      }
    };
  })();

  /* =======================================================
     Shared UI helpers
     ======================================================= */
  function showToast(message, duration) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    window.clearTimeout(ui.toastTimer);
    ui.toastTimer = window.setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, duration || 2600);
  }

  function buildDust() {
    if (!els.dustLayer) return;
    els.dustLayer.innerHTML = '';
    const count = window.innerWidth < 700 ? 10 : 18;
    for (let i = 0; i < count; i++) {
      const d = document.createElement('i');
      d.className = 'dust';
      d.style.left = rand(2, 98).toFixed(1) + 'vw';
      d.style.setProperty('--size', rand(2.5, 6.5).toFixed(1) + 'px');
      d.style.setProperty('--dur', rand(13, 26).toFixed(1) + 's');
      d.style.setProperty('--delay', (-rand(0, 26)).toFixed(1) + 's');
      d.style.setProperty('--drift', rand(-110, 110).toFixed(0) + 'px');
      d.style.setProperty('--alpha', rand(0.35, 0.85).toFixed(2));
      els.dustLayer.appendChild(d);
    }
  }

  function syncSoundButton() {
    const btn = els.soundToggle;
    if (!btn) return;
    btn.classList.toggle('is-on', ui.soundOn);
    btn.setAttribute('aria-pressed', ui.soundOn ? 'true' : 'false');
    const label = ui.soundOn ? '關閉音效' : '開啟音效';
    btn.setAttribute('aria-label', label);
    btn.title = label;
  }

  function soundPrefMuted() {
    try {
      return window.localStorage.getItem('newyear-sound-muted') === '1';
    } catch (err) {
      return false;
    }
  }

  function saveSoundPref(muted) {
    try {
      if (muted) window.localStorage.setItem('newyear-sound-muted', '1');
      else window.localStorage.removeItem('newyear-sound-muted');
    } catch (err) { /* ignore */ }
  }

  function initControls() {
    buildDust();
    ui.soundOn = !soundPrefMuted();
    syncSoundButton();

    /* sound defaults to on; browsers only allow audio after the first gesture,
       so unlock on the first tap/click/keypress (which also launches fireworks) */
    const unlock = function () {
      if (ui.soundOn) Sound.setEnabled(true);
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });

    if (els.soundToggle) {
      els.soundToggle.addEventListener('click', function () {
        if (!ui.soundOn) {
          const ok = Sound.setEnabled(true);
          if (!ok) {
            showToast('這個瀏覽器不支援音效');
            return;
          }
          ui.soundOn = true;
          saveSoundPref(false);
          Sound.chime();
          showToast('音效已開啟');
        } else {
          Sound.setEnabled(false);
          ui.soundOn = false;
          saveSoundPref(true);
          showToast('音效已關閉');
        }
        syncSoundButton();
      });
    }

    const fsBtn = els.fullscreenToggle;
    if (fsBtn) {
      const canFs = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
      if (!canFs) {
        fsBtn.hidden = true;
      } else {
        const syncFs = function () {
          const on = !!(document.fullscreenElement || document.webkitFullscreenElement);
          fsBtn.classList.toggle('is-on', on);
          const label = on ? '退出全螢幕' : '進入全螢幕';
          fsBtn.setAttribute('aria-label', label);
          fsBtn.title = label;
        };
        fsBtn.addEventListener('click', function () {
          const on = !!(document.fullscreenElement || document.webkitFullscreenElement);
          try {
            if (!on) {
              const req = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
              const res = req.call(document.documentElement);
              if (res && typeof res.catch === 'function') res.catch(function () { showToast('此瀏覽器暫時無法進入全螢幕'); });
            } else {
              const exit = document.exitFullscreen || document.webkitExitFullscreen;
              const res = exit.call(document);
              if (res && typeof res.catch === 'function') res.catch(function () {});
            }
          } catch (err) {
            showToast('此瀏覽器暫時無法進入全螢幕');
          }
        });
        document.addEventListener('fullscreenchange', syncFs);
        document.addEventListener('webkitfullscreenchange', syncFs);
      }
    }
  }

  /* =======================================================
     Fireworks, pointer magic, ambience
     ======================================================= */
  let fx = null;

  function updateWishMeta() {
    if (els.wishHint) {
      els.wishHint.textContent = coarsePointer
        ? '點一下夜空放煙火，寫下心願放天燈'
        : '點一下夜空就放煙火，移動滑鼠有星光';
    }
    if (els.wishListBtn) {
      const cloudOn = !!(window.CloudWishes && window.CloudWishes.isConfigured());
      if (ui.wishTotal > 0) {
        els.wishListBtn.hidden = false;
        els.wishListBtn.textContent = '已放飛 ' + ui.wishTotal + ' 個心願';
      } else if (cloudOn) {
        els.wishListBtn.hidden = false;
        els.wishListBtn.textContent = '看大家的心願';
      } else {
        els.wishListBtn.hidden = true;
      }
    }
  }

  function scheduleAuto(delay) {
    window.clearTimeout(ui.autoTimer);
    if (!fx || reduceQuery.matches) return;
    const next = delay == null ? (ui.celebrating ? rand(1500, 2600) : rand(2000, 3500)) : delay;
    ui.autoTimer = window.setTimeout(function () {
      if (!document.hidden && !fx.state.finaleActive) {
        fx.launchRandom({ auto: true });
        if (ui.celebrating && Math.random() < 0.28) {
          window.setTimeout(function () {
            if (!fx.state.finaleActive) fx.launchRandom({ auto: true });
          }, 300);
        }
      }
      scheduleAuto();
    }, next);
  }

  function initFireworks() {
    if (!els.fx || !window.Fireworks) return;

    fx = window.Fireworks.create(els.fx, {
      onBoom: function (level, pitch, info) { Sound.boom(level, pitch, info); },
      onWhoosh: function (level, info) { Sound.whoosh(level, info); }
    });

    if (els.fireworksBtn) {
      els.fireworksBtn.addEventListener('click', function () {
        if (!fx) return;
        Sound.tick();
        fx.finale(ui.celebrating);
        showToast(pick(BLESSINGS), 3200);
      });
    }

    window.addEventListener('pointerdown', function (e) {
      if (!fx) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target;
      if (target && typeof target.closest === 'function' &&
          target.closest('button, a, input, textarea, select, form, label, .brand, .toast, .skip-link')) {
        return;
      }
      fx.launchAt(e.clientX, e.clientY, {});
    }, { passive: true });

    window.addEventListener('pointermove', function (e) {
      if (!fx || e.pointerType !== 'mouse' || coarsePointer || reduceQuery.matches) return;
      const now = performance.now();
      const dx = e.clientX - ui.pointer.x;
      const dy = e.clientY - ui.pointer.y;
      if (now - ui.pointer.t < 26 || dx * dx + dy * dy < 42) return;
      ui.pointer.x = e.clientX;
      ui.pointer.y = e.clientY;
      ui.pointer.t = now;
      fx.addSpark(e.clientX, e.clientY);
      if (Math.random() < 0.45) fx.addSpark(e.clientX + rand(-7, 7), e.clientY + rand(-7, 7));
    }, { passive: true });

    const onReduceChange = function () {
      window.clearTimeout(ui.autoTimer);
      if (!reduceQuery.matches) scheduleAuto(ui.celebrating ? 1400 : 2200);
    };
    if (typeof reduceQuery.addEventListener === 'function') reduceQuery.addEventListener('change', onReduceChange);
    else if (typeof reduceQuery.addListener === 'function') reduceQuery.addListener(onReduceChange);
  }

  /* =======================================================
     Countdown & New Year state
     ======================================================= */
  const CELEBRATION_WINDOW = 7 * 24 * 60 * 60 * 1000;

  function resolveNewYear() {
    const now = new Date();
    const y = now.getFullYear();
    const jan1 = new Date(y, 0, 1, 0, 0, 0, 0);
    const diff = now.getTime() - jan1.getTime();
    if (diff >= 0 && diff < CELEBRATION_WINDOW) {
      return { year: y, target: jan1.getTime(), celebrating: true };
    }
    return { year: y + 1, target: new Date(y + 1, 0, 1, 0, 0, 0, 0).getTime(), celebrating: false };
  }

  function setYearLabels() {
    const year = String(ui.targetYear);
    if (els.bigYear) {
      els.bigYear.textContent = year;
      els.bigYear.dataset.text = year;
    }
    if (els.brandYear) els.brandYear.textContent = year;
    if (els.footerYear) els.footerYear.textContent = year;
    if (els.pageHeading) els.pageHeading.textContent = year + ' 新年快樂';
    if (els.celebrateBig) els.celebrateBig.textContent = year + '，請多指教！';
    document.title = ui.celebrating
      ? '新年快樂 · ' + year
      : '新年快樂 · 倒數迎接 ' + year;
  }

  function updateEyebrow(days) {
    if (ui.celebrating || !els.eyebrowText) return;
    els.eyebrowText.textContent = days === 0
      ? '今晚就到 ' + ui.targetYear + ' 了'
      : '倒數迎接 ' + ui.targetYear;
  }

  function setTimeValue(el, text, animate) {
    if (!el || el.textContent === text) return;
    el.textContent = text;
    if (animate && !reduceQuery.matches) {
      el.classList.remove('is-ticking');
      void el.offsetWidth;
      el.classList.add('is-ticking');
    }
  }

  function renderCountdown(remainingMs, animate) {
    const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (els.cardDays) els.cardDays.classList.toggle('is-wide', d >= 100);
    setTimeValue(els.days, String(d).padStart(2, '0'), animate);
    setTimeValue(els.hours, String(h).padStart(2, '0'), animate);
    setTimeValue(els.minutes, String(m).padStart(2, '0'), animate);
    setTimeValue(els.seconds, String(s).padStart(2, '0'), animate);
    updateEyebrow(d);
  }

  function applyCelebrationUI() {
    ui.celebrating = true;
    document.body.classList.add('is-celebrating');
    if (els.countdownSection) els.countdownSection.hidden = true;
    if (els.celebrateSection) els.celebrateSection.hidden = false;
    if (els.eyebrowText) els.eyebrowText.textContent = 'HAPPY NEW YEAR ' + ui.targetYear;
    if (els.subtitleText) els.subtitleText.textContent = '今年辛苦了，明年也請多指教。';
    if (els.fireworksBtnText) els.fireworksBtnText.textContent = '再放一場煙火';
    setYearLabels();
  }

  function startCelebration() {
    if (ui.celebrating) return;
    window.clearInterval(ui.countdownTimer);
    ui.countdownTimer = 0;
    applyCelebrationUI();
    Sound.chime();
    showToast('新年快樂，' + ui.targetYear + ' 到了', 3400);
    window.clearTimeout(ui.finaleTimer);
    ui.finaleTimer = window.setTimeout(function () {
      if (fx) fx.finale(true);
      scheduleAuto(5200);
    }, 80);
  }

  function tickCountdown(animate) {
    const remaining = ui.targetTime - Date.now();
    if (remaining <= 0) {
      renderCountdown(0, animate);
      startCelebration();
      return;
    }
    renderCountdown(remaining, animate);
  }

  function initCountdown() {
    const info = resolveNewYear();
    ui.targetYear = info.year;
    ui.targetTime = info.target;
    ui.celebrating = info.celebrating;
    setYearLabels();

    if (ui.celebrating) {
      applyCelebrationUI();
      window.clearTimeout(ui.finaleTimer);
      ui.finaleTimer = window.setTimeout(function () {
        if (fx) fx.finale(!reduceQuery.matches);
        scheduleAuto(5200);
      }, 900);
      return;
    }

    tickCountdown(false);
    scheduleAuto();
    if (fx && !reduceQuery.matches) {
      window.setTimeout(function () {
        if (!ui.celebrating && fx) fx.launchRandom({ auto: true });
      }, 700);
    }
    ui.countdownTimer = window.setInterval(function () {
      tickCountdown(true);
    }, 250);
  }

  /* =======================================================
     Sky lantern wishes
     ======================================================= */
  function wishStorageKey() {
    return 'newyear-wishes-' + (ui.targetYear || new Date().getFullYear());
  }

  const PUNCT_EDGES = /^[\s。．，,！!？?、；;：:·…~～"'“”‘’（）()【】\[\]]+|[\s。．，,！!？?、；;：:·…~～"'“”‘’（）()【】\[\]]+$/g;

  function normalizeWish(text) {
    let s = String(text);
    if (s.normalize) s = s.normalize('NFKC');
    s = s.replace(/\s+/g, '').toLowerCase();
    return s.replace(PUNCT_EDGES, '');
  }

  function readWishes() {
    try {
      const raw = window.localStorage.getItem(wishStorageKey());
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const clean = [];
      parsed.forEach(function (it) {
        if (!it || typeof it.t !== 'string' || !it.t.trim()) return;
        const n = parseInt(it.n, 10);
        clean.push({ t: it.t.slice(0, 40), n: n > 0 ? n : 1 });
      });
      return clean;
    } catch (err) {
      return [];
    }
  }

  function saveWishes() {
    try {
      window.localStorage.setItem(wishStorageKey(), JSON.stringify(ui.wishes));
    } catch (err) {
      /* storage may be unavailable (private mode / file restriction) */
    }
  }

  function countWishes() {
    return ui.wishes.reduce(function (sum, it) { return sum + (it.n || 1); }, 0);
  }

  /* duplicates land on the existing entry instead of a new row */
  function recordWish(text) {
    let key = normalizeWish(text);
    if (!key) key = '\u0000' + text;
    for (let i = 0; i < ui.wishes.length; i++) {
      if (normalizeWish(ui.wishes[i].t) === key || ('\u0000' + ui.wishes[i].t) === key) {
        ui.wishes[i].n = (ui.wishes[i].n || 1) + 1;
        return;
      }
    }
    ui.wishes.push({ t: text, n: 1 });
  }

  function launchWishLantern(text) {
    if (!els.lanternTemplate || !els.wishLanterns) return;
    const frag = els.lanternTemplate.content.cloneNode(true);
    const node = frag.querySelector('.sky-lantern');
    const textEl = frag.querySelector('.lantern-wish');
    if (!node || !textEl) return;

    const small = window.innerWidth < 600;
    const len = Array.from(text).length;
    const fs = len <= 5 ? 16 : len <= 8 ? 14 : len <= 11 ? 13 : len <= 15 ? 12 : 11.5;
    const dir = Math.random() < 0.5 ? -1 : 1;
    const amp = small ? 20 : 36;

    node.style.setProperty('--wish-fs', fs + 'px');
    node.style.setProperty('--w', (small ? rand(122, 138) : rand(142, 164)).toFixed(0) + 'px');
    node.style.setProperty('--x', (small ? rand(30, 70) : rand(24, 76)).toFixed(1) + 'vw');
    node.style.setProperty('--dur', rand(12.5, 15.5).toFixed(2) + 's');
    node.style.setProperty('--dx1', (rand(0.25, 0.85) * amp * dir).toFixed(0) + 'px');
    node.style.setProperty('--dx2', (-rand(0.35, 1) * amp * dir).toFixed(0) + 'px');
    node.style.setProperty('--dx3', (rand(0.3, 1.15) * amp * dir).toFixed(0) + 'px');
    node.style.setProperty('--dx4', (rand(0.1, 1.6) * amp * dir).toFixed(0) + 'px');
    textEl.textContent = text;
    els.wishLanterns.appendChild(frag);

    const remove = function () {
      if (node.parentNode) node.parentNode.removeChild(node);
    };
    node.addEventListener('animationend', remove, { once: true });
    window.setTimeout(remove, 18000);
  }

  function shakeWishForm() {
    if (!els.wishForm) return;
    els.wishForm.classList.remove('is-invalid');
    void els.wishForm.offsetWidth;
    els.wishForm.classList.add('is-invalid');
  }

  function handleWishSubmit(e) {
    e.preventDefault();
    if (!els.wishInput || !els.wishForm) return;
    const raw = els.wishInput.value.trim();
    const cloud = window.CloudWishes || null;
    const cloudOn = !!(cloud && cloud.isConfigured());

    if (!raw) {
      shakeWishForm();
      els.wishInput.placeholder = '先寫一句心願吧';
      showToast('先寫一句，再放飛');
      if (!coarsePointer) els.wishInput.focus();
      return;
    }

    let wish = Array.from(raw).slice(0, 26).join('');
    if (cloudOn) {
      const v = cloud.validate(raw);
      if (!v.ok) {
        shakeWishForm();
        showToast(v.message, 3000);
        if (!coarsePointer) els.wishInput.focus();
        return;
      }
      const cd = cloud.cooldownRemaining();
      if (cd > 0) {
        shakeWishForm();
        showToast('讓天燈先飛一會兒，' + cd + ' 秒後再許下一個願', 2400);
        return;
      }
      wish = v.text;
    }

    els.wishInput.value = '';
    els.wishInput.placeholder = ui.wishPlaceholder;
    els.wishForm.classList.remove('is-invalid');

    launchWishLantern(wish);
    recordWish(wish);
    saveWishes();
    ui.wishTotal = countWishes();
    updateWishMeta();
    Sound.chime();
    showToast('心願已升空', 2600);
    if (coarsePointer) els.wishInput.blur();

    if (cloudOn) {
      cloud.submit(wish).then(function (res) {
        if (!res.ok && res.message) showToast(res.message, 3800);
        if (els.wishModal && !els.wishModal.hidden && wishModalTab === 'all') {
          renderCloudList();
        }
      });
    }

    if (fx) {
      window.setTimeout(function () {
        const type = Math.random() < 0.55 ? 'heart' : 'ring';
        fx.launchAt(
          rand(window.innerWidth * 0.28, window.innerWidth * 0.72),
          rand(window.innerHeight * 0.17, window.innerHeight * 0.3),
          {
            type: type,
            scale: 0.88,
            palette: type === 'heart' ? ['rose', 'gold'] : ['redGold', 'champagne']
          }
        );
      }, 650);
    }
  }

  /* ---- viewer: public cloud wishes / my local wishes ---- */
  let lastFocused = null;
  let wishModalTab = 'mine';
  let cloudSort = 'top';
  let cloudUnsub = null;
  let cloudItems = [];
  let cloudState = 'idle';
  let cloudEmptyText = '';

  function renderWishList() {
    if (!els.wishList) return;
    els.wishList.textContent = '';
    if (els.wishModalSub && wishModalTab === 'mine') {
      els.wishModalSub.textContent = '共 ' + countWishes() + ' 個 · ' + ui.wishes.length + ' 種不同';
    }
    ui.wishes.forEach(function (it) {
      const li = document.createElement('li');
      const text = document.createElement('span');
      text.className = 'wish-text';
      text.textContent = it.t;
      const times = document.createElement('span');
      times.className = 'wish-times';
      times.textContent = '×' + (it.n || 1);
      li.appendChild(text);
      li.appendChild(times);
      els.wishList.appendChild(li);
    });
    if (els.wishEmpty) els.wishEmpty.hidden = ui.wishes.length > 0;
  }

  function renderCloudList() {
    if (!els.cloudWishList) return;
    els.cloudWishList.textContent = '';

    const cloud = window.CloudWishes;
    const myIds = Object.create(null);
    if (cloud && cloud.docIdFor) {
      ui.wishes.forEach(function (it) {
        const id = cloud.docIdFor(it.t);
        if (id) myIds[id] = true;
      });
    }

    cloudItems.forEach(function (it) {
      const li = document.createElement('li');
      const main = document.createElement('span');
      main.className = 'wish-item-main';
      const text = document.createElement('span');
      text.className = 'wish-text';
      text.textContent = it.t;
      main.appendChild(text);
      if (myIds[it.id]) {
        const tag = document.createElement('span');
        tag.className = 'wish-mine-tag';
        tag.textContent = '我放過';
        main.appendChild(tag);
      }
      const times = document.createElement('span');
      times.className = 'wish-times';
      times.textContent = '×' + (it.n || 1);
      li.appendChild(main);
      li.appendChild(times);
      els.cloudWishList.appendChild(li);
    });

    if (els.wishModalSub && wishModalTab === 'all' && (cloudState === 'ready' || cloudState === 'loading')) {
      const configured = cloud && cloud.isConfigured();
      if (configured) {
        els.wishModalSub.textContent = cloudItems.length
          ? '列出 ' + cloudItems.length + ' 種心願 · 次數全站累計'
          : '全站共享 · 相同心願自動合併計次';
      }
    }

    if (els.cloudWishEmpty) {
      const showEmpty = cloudItems.length === 0 && !!cloudEmptyText;
      els.cloudWishEmpty.hidden = !showEmpty;
      if (showEmpty) els.cloudWishEmpty.textContent = cloudEmptyText;
    }
  }

  function stopCloudSync() {
    if (cloudUnsub) {
      cloudUnsub();
      cloudUnsub = null;
    }
  }

  function startCloudSync() {
    stopCloudSync();
    const cloud = window.CloudWishes;
    const configured = !!(cloud && cloud.isConfigured());

    cloudItems = [];
    if (els.cloudWishRetry) els.cloudWishRetry.hidden = true;

    if (!configured) {
      cloudState = 'unconfigured';
      cloudEmptyText = '大家的心願還沒開通雲端儲存。你放飛的心願一樣會好好保存在「我的心願」。';
      if (els.wishCloudToolbar) els.wishCloudToolbar.hidden = true;
      if (els.wishModalSub) els.wishModalSub.textContent = '全站共享 · 尚未開通';
      renderCloudList();
      return;
    }

    if (els.wishCloudToolbar) els.wishCloudToolbar.hidden = false;
    if (els.wishLiveText) {
      els.wishLiveText.textContent = '連線中';
      els.wishLiveText.classList.remove('is-cached');
    }
    cloudState = 'loading';
    cloudEmptyText = '正在載入大家的心願……';
    renderCloudList();

    cloudUnsub = cloud.subscribe({ sort: cloudSort, limit: 100 }, {
      onData: function (items, meta) {
        cloudItems = items;
        cloudState = 'ready';
        cloudEmptyText = items.length ? '' : '這裡還空空的，來放第一個心願吧。';
        if (els.cloudWishRetry) els.cloudWishRetry.hidden = true;
        if (els.wishLiveText) {
          els.wishLiveText.textContent = meta.fromCache ? '離線快取 · 連線後自動同步' : '即時更新';
          els.wishLiveText.classList.toggle('is-cached', !!meta.fromCache);
        }
        renderCloudList();
      },
      onStatus: function (state, info) {
        if (state === 'loading') {
          cloudState = cloudItems.length ? 'ready' : 'loading';
          if (!cloudItems.length) cloudEmptyText = '正在載入大家的心願……';
        } else if (state === 'slow') {
          if (!cloudItems.length) cloudEmptyText = info.message || '連線較慢，仍在等待雲端回應……';
        } else if (state === 'error') {
          cloudState = 'error';
          cloudItems = [];
          cloudEmptyText = info.message || '暫時讀不到大家的心願。';
          if (els.wishModalSub) els.wishModalSub.textContent = '全站共享 · 暫時無法顯示';
          if (els.wishCloudToolbar) els.wishCloudToolbar.hidden = true;
          if (els.cloudWishRetry) els.cloudWishRetry.hidden = !info.retry;
        }
        renderCloudList();
      }
    });
  }

  function switchWishTab(tab) {
    wishModalTab = tab === 'all' ? 'all' : 'mine';
    const isAll = wishModalTab === 'all';
    if (els.wishTabAll) {
      els.wishTabAll.classList.toggle('is-active', isAll);
      els.wishTabAll.setAttribute('aria-selected', isAll ? 'true' : 'false');
    }
    if (els.wishTabMine) {
      els.wishTabMine.classList.toggle('is-active', !isAll);
      els.wishTabMine.setAttribute('aria-selected', !isAll ? 'true' : 'false');
    }
    if (els.wishPanelAll) els.wishPanelAll.hidden = !isAll;
    if (els.wishPanelMine) els.wishPanelMine.hidden = isAll;

    if (isAll) startCloudSync();
    else {
      stopCloudSync();
      renderWishList();
    }
  }

  function openWishModal() {
    if (!els.wishModal) return;
    const cloudOn = !!(window.CloudWishes && window.CloudWishes.isConfigured());
    lastFocused = document.activeElement;
    els.wishModal.hidden = false;
    switchWishTab(cloudOn ? 'all' : 'mine');
    const focusTarget = cloudOn ? els.wishTabAll : (els.wishTabMine || els.wishModalClose);
    if (focusTarget) focusTarget.focus();
    Sound.tick();
  }

  function closeWishModal() {
    if (!els.wishModal || els.wishModal.hidden) return;
    stopCloudSync();
    els.wishModal.hidden = true;
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  }

  function initWishes() {
    if (window.CloudWishes) window.CloudWishes.init();
    ui.wishes = readWishes();
    ui.wishTotal = countWishes();
    updateWishMeta();

    if (els.wishListBtn) {
      els.wishListBtn.addEventListener('click', openWishModal);
    }
    if (els.wishTabAll) {
      els.wishTabAll.addEventListener('click', function () {
        if (wishModalTab === 'all') return;
        Sound.tick();
        switchWishTab('all');
      });
    }
    if (els.wishTabMine) {
      els.wishTabMine.addEventListener('click', function () {
        if (wishModalTab === 'mine') return;
        Sound.tick();
        switchWishTab('mine');
      });
    }
    document.querySelectorAll('[data-wish-sort]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const next = btn.getAttribute('data-wish-sort') === 'new' ? 'new' : 'top';
        if (next === cloudSort) return;
        cloudSort = next;
        document.querySelectorAll('[data-wish-sort]').forEach(function (b) {
          const active = b.getAttribute('data-wish-sort') === cloudSort;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        Sound.tick();
        startCloudSync();
      });
    });
    if (els.cloudWishRetry) {
      els.cloudWishRetry.addEventListener('click', function () {
        Sound.tick();
        startCloudSync();
      });
    }
    if (els.wishModal) {
      els.wishModal.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        if (!e.target || !e.target.classList || !e.target.classList.contains('wish-tab')) return;
        e.preventDefault();
        const next = wishModalTab === 'all' ? 'mine' : 'all';
        switchWishTab(next);
        const btn = next === 'all' ? els.wishTabAll : els.wishTabMine;
        if (btn) btn.focus();
      });
      els.wishModal.addEventListener('click', function (e) {
        const t = e.target;
        if (t && t.closest && t.closest('[data-wish-close], #wishModalClose')) closeWishModal();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeWishModal();
    });

    if (!els.wishForm || !els.wishInput) return;
    els.wishForm.addEventListener('submit', handleWishSubmit);
    els.wishInput.addEventListener('input', function () {
      els.wishForm.classList.remove('is-invalid');
      els.wishInput.placeholder = ui.wishPlaceholder;
    });
  }

  /* =======================================================
     Debug / preview helpers (console)
     ======================================================= */
  window.__newYear = {
    launch: function () { if (fx) fx.launchRandom(); },
    firework: function (x, y, opts) { if (fx) fx.launchAt(x, y, opts || {}); },
    finale: function () { if (fx) fx.finale(true); },
    wishes: function () { return ui.wishes.slice(); },
    sound: Sound,
    previewCelebration: function () {
      window.clearInterval(ui.countdownTimer);
      ui.countdownTimer = 0;
      if (!ui.celebrating) applyCelebrationUI();
      if (fx) fx.finale(true);
      scheduleAuto(5200);
    }
  };

  /* =======================================================
     Boot
     ======================================================= */
  initControls();
  initFireworks();
  initCountdown();
  initWishes();
})();
