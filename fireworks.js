/* Fireworks engine - Canvas 2D: rockets, shells, confetti, cursor sparkles. */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

  const PALETTES = {
    gold: ['255,194,88', '255,222,148', '255,158,58', '255,238,200'],
    champagne: ['255,228,170', '255,196,112', '255,242,206', '255,174,88'],
    redGold: ['255,72,68', '255,122,86', '255,190,104', '255,226,170'],
    rose: ['255,76,140', '255,138,184', '255,198,220', '255,118,102'],
    peach: ['255,134,86', '255,190,116', '255,228,184'],
    jade: ['66,236,202', '128,222,250', '212,255,242', '84,255,166'],
    violet: ['158,104,255', '214,134,255', '120,106,255', '255,194,238'],
    azure: ['86,166,255', '160,216,255', '236,248,255', '90,202,255'],
    ember: ['255,108,56', '255,166,72', '255,220,152']
  };

  const CONFETTI_COLORS = ['#ffd166', '#ff6b5f', '#ff9d6c', '#fff1d0', '#ff9ecb', '#7ce8d5', '#f5b642', '#ffe3a3'];

  const DEFAULT_MAIN = {
    peony: 'redGold', chrysanthemum: 'gold', willow: 'champagne', ring: 'jade',
    doubleRing: 'redGold', crackle: 'gold', palm: 'gold', heart: 'rose'
  };
  const DEFAULT_SECOND = {
    peony: 'gold', chrysanthemum: 'champagne', willow: 'gold', ring: 'azure',
    doubleRing: 'jade', crackle: 'champagne', palm: 'ember', heart: 'gold'
  };
  const TYPE_POOL = [
    'peony', 'peony', 'peony', 'chrysanthemum', 'chrysanthemum', 'chrysanthemum',
    'willow', 'willow', 'ring', 'ring', 'doubleRing', 'crackle', 'palm', 'heart'
  ];

  function create(canvas, callbacks) {
    const cb = callbacks || {};
    const onBoom = typeof cb.onBoom === 'function' ? cb.onBoom : function () {};
    const onWhoosh = typeof cb.onWhoosh === 'function' ? cb.onWhoosh : function () {};
    const g = canvas.getContext('2d');
    const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = reduceQuery.matches;

    const state = {
      w: 1, h: 1, dpr: 1, mobile: false, powerScale: 1,
      particles: [], rockets: [], flashes: [], confetti: [],
      maxParticles: 2600, finaleActive: false
    };

    function resize() {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      state.w = w;
      state.h = h;
      state.mobile = w < 700;
      state.dpr = Math.min(window.devicePixelRatio || 1, state.mobile ? 1.6 : 2);
      canvas.width = Math.round(w * state.dpr);
      canvas.height = Math.round(h * state.dpr);
      g.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      state.powerScale = clamp(Math.min(w, h) / 860, 0.68, 1.06);
      state.maxParticles = state.mobile ? 1500 : 2600;
    }

    function addParticle(o) {
      if (state.particles.length >= state.maxParticles) return;
      const tl = o.trailLen || 1;
      state.particles.push({
        x: o.x, y: o.y, px: o.x, py: o.y,
        vx: o.vx, vy: o.vy, age: 0, life: o.life,
        size: o.size, gravity: o.gravity == null ? 0.045 : o.gravity,
        drag: o.drag == null ? 0.98 : o.drag,
        rgb: o.rgb || '255,220,150', flicker: o.flicker || 0,
        seed: Math.random() * TAU, trailLen: tl,
        trail: tl > 1 ? [o.x, o.y] : null,
        fade: o.fade == null ? 1.3 : o.fade,
        opacity: o.opacity == null ? 1 : o.opacity
      });
    }

    function addFlash(x, y, radius, rgb, life, ring) {
      state.flashes.push({ x: x, y: y, r: radius, rgb: rgb, age: 0, life: life || 24, ring: !!ring });
    }

    function burst(x, y, type, options) {
      const o = options || {};
      const scale = o.scale || 1;
      const count = state.particles.length;
      const crowd = count > 1500 ? 0.5 : count > 950 ? 0.74 : 1;
      const k = (state.mobile ? 0.68 : 1) * (reduced ? 0.55 : 1) * crowd * Math.min(1.35, Math.pow(scale, 0.85));
      const power = (o.power || 4.9) * state.powerScale * (scale > 1 ? 1 + (scale - 1) * 0.22 : 1);
      const sizeK = state.mobile ? 0.92 : 1.08;
      const keyA = (o.palette && o.palette[0]) || DEFAULT_MAIN[type] || 'gold';
      const keyB = (o.palette && o.palette[1]) || DEFAULT_SECOND[type] || 'gold';
      const palA = PALETTES[keyA] || PALETTES.gold;
      const palB = PALETTES[keyB] || PALETTES.gold;
      const fr = (state.mobile ? 72 : 104) * (power / (4.9 * state.powerScale));
      let i, n, ang, sp, rgb, tilt, rot, cr, sr;

      if (type === 'chrysanthemum') {
        addFlash(x, y, fr * 1.3, palA[0], 28, true);
        n = Math.round(112 * k);
        for (i = 0; i < n; i++) {
          ang = Math.random() * TAU;
          sp = power * rand(0.7, 1.02);
          rgb = Math.random() < 0.14 ? pick(palB) : pick(palA);
          addParticle({
            x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            life: rand(102, 142), size: rand(1.6, 2.7) * sizeK,
            gravity: 0.046, drag: 0.9755, rgb: rgb, trailLen: state.mobile ? 5 : 7,
            flicker: Math.random() < 0.22 ? rand(0.3, 0.5) : 0, fade: 0.95
          });
        }
        n = Math.round(26 * k);
        for (i = 0; i < n; i++) {
          ang = Math.random() * TAU;
          sp = power * 0.28 * Math.sqrt(Math.random());
          addParticle({
            x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            life: rand(48, 74), size: rand(1.4, 2.1) * sizeK, gravity: 0.036,
            drag: 0.972, rgb: pick(palB), trailLen: 2, fade: 1.1
          });
        }
      } else if (type === 'willow') {
        addFlash(x, y, fr * 1.15, palA[0], 30, true);
        n = Math.round(82 * k);
        for (i = 0; i < n; i++) {
          ang = Math.random() * TAU;
          sp = power * rand(0.5, 0.94);
          addParticle({
            x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.4,
            life: rand(170, 235), size: rand(1.6, 2.65) * sizeK,
            gravity: 0.074, drag: 0.985, rgb: pick(palA),
            trailLen: state.mobile ? 6 : 9, fade: 0.85,
            flicker: Math.random() < 0.25 ? rand(0.15, 0.3) : 0
          });
        }
      } else if (type === 'ring') {
        addFlash(x, y, fr * 1.25, palA[0], 26, true);
        n = Math.round(70 * k);
        tilt = rand(0.48, 0.88);
        rot = rand(-0.45, 0.45);
        cr = Math.cos(rot);
        sr = Math.sin(rot);
        for (i = 0; i < n; i++) {
          ang = (i / n) * TAU + rand(-0.025, 0.025);
          const ux = Math.cos(ang) * power;
          const uy = Math.sin(ang) * power * tilt;
          addParticle({
            x: x, y: y, vx: ux * cr - uy * sr, vy: ux * sr + uy * cr,
            life: rand(92, 114), size: rand(2.1, 3.1) * sizeK,
            gravity: 0.044, drag: 0.9785,
            rgb: Math.random() < 0.25 ? pick(palB) : pick(palA),
            trailLen: 5, fade: 1.0
          });
        }
        for (i = 0; i < Math.round(28 * k); i++) {
          ang = (i / Math.round(28 * k)) * TAU + rand(-0.03, 0.03);
          const ux2 = Math.cos(ang) * power * 0.56;
          const uy2 = Math.sin(ang) * power * 0.56 * (tilt * 0.8);
          addParticle({
            x: x, y: y, vx: ux2 * cr - uy2 * sr, vy: ux2 * sr + uy2 * cr,
            life: rand(74, 94), size: rand(1.5, 2.3) * sizeK,
            gravity: 0.04, drag: 0.976, rgb: pick(palB), trailLen: 3, fade: 1.1
          });
        }
        n = Math.round(50 * k);
        for (i = 0; i < n; i++) {
          ang = Math.random() * TAU;
          sp = power * 0.42 * (0.25 + 0.75 * Math.sqrt(Math.random()));
          addParticle({
            x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            life: rand(52, 80), size: rand(1.5, 2.35) * sizeK,
            gravity: 0.04, drag: 0.973, rgb: pick(palB), trailLen: 2, fade: 1.2
          });
        }
      } else if (type === 'doubleRing') {
        addFlash(x, y, fr * 1.3, palA[0], 28, true);
        const ringLoop = function (num, pwr, tl, rotA, pal, trailLen, lMin, lMax) {
          const c1 = Math.cos(rotA);
          const s1 = Math.sin(rotA);
          for (let j = 0; j < num; j++) {
            const a2 = (j / num) * TAU + rand(-0.02, 0.02);
            const rx = Math.cos(a2) * pwr;
            const ry = Math.sin(a2) * pwr * tl;
            addParticle({
              x: x, y: y, vx: rx * c1 - ry * s1, vy: rx * s1 + ry * c1,
              life: rand(lMin, lMax), size: rand(2.0, 3.05) * sizeK,
              gravity: 0.044, drag: 0.9785, rgb: pick(pal), trailLen: trailLen, fade: 1.0
            });
          }
        };
        ringLoop(Math.round(58 * k), power, rand(0.32, 0.62), rand(-0.35, 0.35), palA, 5, 95, 116);
        ringLoop(Math.round(44 * k), power * 0.62, rand(0.62, 0.92), rand(-0.6, 0.6), palB, 4, 88, 108);
        n = Math.round(26 * k);
        for (i = 0; i < n; i++) {
          ang = Math.random() * TAU;
          sp = power * 0.28 * Math.sqrt(Math.random());
          addParticle({
            x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            life: rand(58, 90), size: rand(1.2, 1.95) * sizeK, gravity: 0.035,
            drag: 0.97, rgb: pick(palB), trailLen: 2, fade: 1.2, flicker: 0.45
          });
        }
      } else if (type === 'crackle') {
        addFlash(x, y, fr * 1.3, palA[0], 26, true);
        n = Math.round(76 * k);
        for (i = 0; i < n; i++) {
          ang = Math.random() * TAU;
          sp = power * 0.82 * (0.28 + 0.72 * Math.sqrt(Math.random())) * rand(0.88, 1.08);
          addParticle({
            x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            life: rand(52, 74), size: rand(1.6, 2.5) * sizeK, gravity: 0.05,
            drag: 0.971, rgb: pick(palA), trailLen: 3, fade: 1.2
          });
        }
        n = Math.round(150 * k);
        for (i = 0; i < n; i++) {
          ang = Math.random() * TAU;
          sp = power * (0.18 + 0.8 * Math.sqrt(Math.random()));
          addParticle({
            x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            life: rand(48, 102), size: rand(1.25, 2.15) * sizeK, gravity: 0.03,
            drag: 0.965, rgb: Math.random() < 0.55 ? '255,244,214' : pick(palB),
            trailLen: 1, fade: 1.3, flicker: rand(0.45, 0.8)
          });
        }
      } else if (type === 'palm') {
        addFlash(x, y, fr * 1.3, palA[0], 28, true);
        n = Math.round(21 * Math.max(0.8, k));
        for (i = 0; i < n; i++) {
          ang = Math.random() * TAU;
          sp = power * rand(0.82, 1.08);
          addParticle({
            x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            life: rand(115, 164), size: rand(2.9, 4.0) * sizeK, gravity: 0.07,
            drag: 0.979, rgb: Math.random() < 0.25 ? pick(palB) : pick(palA),
            trailLen: 9, fade: 0.95
          });
        }
        n = Math.round(72 * k);
        for (i = 0; i < n; i++) {
          ang = Math.random() * TAU;
          sp = power * rand(0.35, 0.95);
          addParticle({
            x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            life: rand(54, 96), size: rand(1.3, 2.2) * sizeK, gravity: 0.05,
            drag: 0.972, rgb: Math.random() < 0.5 ? pick(palB) : pick(palA),
            trailLen: 3, fade: 1.2, flicker: Math.random() < 0.3 ? 0.4 : 0
          });
        }
      } else if (type === 'heart') {
        const cy = y - power * 5;
        addFlash(x, cy, fr * 1.25, palA[0], 28, true);
        rot = rand(-0.22, 0.22);
        cr = Math.cos(rot);
        sr = Math.sin(rot);
        const kk = power / 16.5;
        const heartLoop = function (num, mult, pal, sMin, sMax, trailLen, fade) {
          for (let j = 0; j < num; j++) {
            const t = (j / num) * TAU + rand(-0.02, 0.02);
            const hx = 16 * Math.pow(Math.sin(t), 3);
            const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
            const sm = mult * kk * (1 + rand(-0.03, 0.03));
            const ux = hx * sm;
            const uy = hy * sm;
            addParticle({
              x: x, y: cy, vx: ux * cr - uy * sr, vy: ux * sr + uy * cr,
              life: rand(104, 134), size: rand(sMin, sMax) * sizeK, gravity: 0.04,
              drag: 0.974, rgb: pick(pal), trailLen: trailLen, fade: fade,
              flicker: Math.random() < 0.12 ? 0.25 : 0
            });
          }
        };
        heartLoop(Math.round(112 * k), 1, palA, 1.95, 2.85, 5, 1.0);
        heartLoop(Math.round(56 * k), 0.56, palB, 1.65, 2.35, 4, 1.05);
      } else {
        /* peony */
        addFlash(x, y, fr * 1.3, palA[0], 26, true);
        n = Math.round(132 * k);
        for (i = 0; i < n; i++) {
          ang = Math.random() * TAU;
          sp = power * (0.22 + 0.78 * Math.sqrt(Math.random())) * rand(0.88, 1.08);
          rgb = Math.random() < 0.16 ? pick(palB) : pick(palA);
          addParticle({
            x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            life: rand(68, 102), size: rand(1.6, 2.75) * sizeK, gravity: 0.05,
            drag: 0.9725, rgb: rgb, trailLen: 3, fade: 1.15
          });
        }
        n = Math.round(22 * k);
        for (i = 0; i < n; i++) {
          ang = Math.random() * TAU;
          sp = power * 0.36 * Math.sqrt(Math.random());
          addParticle({
            x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            life: rand(46, 70), size: rand(1.7, 2.45) * sizeK, gravity: 0.04,
            drag: 0.973, rgb: pick(palB), trailLen: 2, fade: 1.1
          });
        }
      }

      onBoom(0.6 + 0.3 * Math.min(1.3, scale), rand(0.82, 1.18), {
        x: x, y: y, w: state.w, h: state.h, type: type, scale: scale, auto: !!o.auto
      });
    }

    function launchAt(tx, ty, options) {
      const o = options || {};
      const x = clamp(tx, state.w * 0.06, state.w * 0.94);
      const y = clamp(ty, state.h * 0.07, state.h * 0.68);
      const sx = clamp(x + rand(-state.w * 0.035, state.w * 0.035), state.w * 0.04, state.w * 0.96);
      const sy = state.h + 14;
      const frames = 48 + rand(0, 16) + ((state.h - y) / state.h) * 10;
      const dx = x - sx;
      const dy = y - sy;
      const len = Math.hypot(dx, dy) || 1;
      const type = o.type || pick(TYPE_POOL);
      state.rockets.push({
        sx: sx, sy: sy, x: sx, y: sy, px: sx, py: sy, tx: x, ty: y,
        p: 0, frames: frames, emit: 0, type: type, opts: o, ux: dx / len, uy: dy / len
      });
      onWhoosh(0.5, { x: sx, y: sy, w: state.w, flight: frames / 60, auto: !!o.auto });
    }

    function launchRandom(options) {
      const o = options || {};
      const rx = state.mobile ? 0.16 : 0.13;
      const x = o.center ? state.w * 0.5 + rand(-state.w * 0.08, state.w * 0.08) : rand(state.w * rx, state.w * (1 - rx));
      const y = rand(state.h * 0.14, state.h * (state.mobile ? 0.38 : 0.46));
      const merged = Object.assign({}, o, { type: o.type || pick(TYPE_POOL) });
      launchAt(x, y, merged);
    }

    /* ---------- particles ---------- */

    function updateParticles(dt) {
      const list = state.particles;
      const h = state.h;
      const w = state.w;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.age += dt;
        if (p.age >= p.life) {
          list[i] = list[list.length - 1];
          list.pop();
          continue;
        }
        const drag = 1 - (1 - p.drag) * dt;
        p.px = p.x;
        p.py = p.y;
        p.vx *= drag;
        p.vy = p.vy * drag + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.trail) {
          p.trail.push(p.x, p.y);
          if (p.trail.length > p.trailLen * 2) p.trail.splice(0, 2);
        }
        if (p.y > h + 80 || p.y < -360 || p.x < -110 || p.x > w + 110) {
          list[i] = list[list.length - 1];
          list.pop();
        }
      }
    }

    function drawParticles() {
      const list = state.particles;
      g.lineCap = 'round';
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const q = p.age / p.life;
        let alpha = Math.min(1, q * 14) * Math.pow(1 - q, p.fade) * p.opacity;
        if (p.flicker) alpha *= 0.62 + 0.38 * Math.sin(p.age * p.flicker + p.seed);
        const a = Math.round(alpha * 100) / 100;
        if (a <= 0.01) continue;

        const tr = p.trail;
        if (tr && tr.length >= 4) {
          g.beginPath();
          g.moveTo(tr[0], tr[1]);
          for (let j = 2; j < tr.length; j += 2) g.lineTo(tr[j], tr[j + 1]);
          g.strokeStyle = 'rgba(' + p.rgb + ',' + (a * 0.28) + ')';
          g.lineWidth = p.size * 2.8;
          g.stroke();
          g.strokeStyle = 'rgba(' + p.rgb + ',' + (a * 0.9) + ')';
          g.lineWidth = p.size * 0.92;
          g.stroke();
        }
        if (p.px !== p.x || p.py !== p.y) {
          g.beginPath();
          g.moveTo(p.px, p.py);
          g.lineTo(p.x, p.y);
          g.strokeStyle = 'rgba(' + p.rgb + ',' + a + ')';
          g.lineWidth = p.size * 1.12;
          g.stroke();
        }
        if (a > 0.22) {
          g.fillStyle = 'rgba(255,247,226,' + (a * 0.52) + ')';
          g.beginPath();
          g.arc(p.x, p.y, p.size * 0.4, 0, TAU);
          g.fill();
        }
      }
    }

    /* ---------- rockets, flashes ---------- */

    function updateRockets(dt) {
      const rockets = state.rockets;
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.p += dt / r.frames;
        r.px = r.x;
        r.py = r.y;
        const p = Math.min(1, r.p);
        const ey = 1 - Math.pow(1 - p, 3);
        const ex = 1 - Math.pow(1 - p, 2);
        r.x = r.sx + (r.tx - r.sx) * ex;
        r.y = r.sy + (r.ty - r.sy) * ey;
        r.emit -= dt;
        while (r.emit <= 0) {
          r.emit += 1.7;
          addParticle({
            x: r.x + rand(-1.4, 1.4), y: r.y + rand(0, 6),
            vx: rand(-0.35, 0.35), vy: rand(0.35, 1.1),
            life: rand(16, 32), size: rand(0.95, 1.8),
            gravity: 0.012, drag: 0.945,
            rgb: Math.random() < 0.5 ? '255,224,150' : '255,246,224',
            trailLen: 1, fade: 1.4
          });
        }
        if (r.p >= 1) {
          rockets.splice(i, 1);
          burst(r.tx, r.ty, r.type, r.opts);
        }
      }
    }

    function drawRockets() {
      const rockets = state.rockets;
      for (let i = 0; i < rockets.length; i++) {
        const r = rockets[i];
        const tx = r.x - r.ux * 22;
        const ty = r.y - r.uy * 22;
        g.beginPath();
        g.moveTo(tx, ty);
        g.lineTo(r.x, r.y);
        g.strokeStyle = 'rgba(255,214,150,0.62)';
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = 'rgba(255,176,96,0.22)';
        g.beginPath();
        g.arc(r.x, r.y, 6.5, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(255,250,236,0.96)';
        g.beginPath();
        g.arc(r.x, r.y, 2.1, 0, TAU);
        g.fill();
      }
    }

    function updateFlashes(dt) {
      const list = state.flashes;
      for (let i = list.length - 1; i >= 0; i--) {
        const f = list[i];
        f.age += dt;
        if (f.age >= f.life) {
          list[i] = list[list.length - 1];
          list.pop();
        }
      }
    }

    function drawFlashes() {
      const list = state.flashes;
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        const q = f.age / f.life;
        const grow = 1 - Math.pow(1 - q, 2);
        const alpha = Math.pow(1 - q, 2);
        const rad = f.r * (0.45 + 0.55 * grow);
        const grad = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, rad);
        grad.addColorStop(0, 'rgba(255,250,236,' + (alpha * 0.88) + ')');
        grad.addColorStop(0.22, 'rgba(' + f.rgb + ',' + (alpha * 0.5) + ')');
        grad.addColorStop(0.55, 'rgba(' + f.rgb + ',' + (alpha * 0.16) + ')');
        grad.addColorStop(1, 'rgba(' + f.rgb + ',0)');
        g.fillStyle = grad;
        g.fillRect(f.x - rad, f.y - rad, rad * 2, rad * 2);
        if (f.ring) {
          g.beginPath();
          g.arc(f.x, f.y, rad * 0.9, 0, TAU);
          g.strokeStyle = 'rgba(' + f.rgb + ',' + (alpha * 0.38) + ')';
          g.lineWidth = 1.8 * (1 - q) + 0.5;
          g.stroke();
        }
      }
    }

    /* ---------- confetti ---------- */

    function addConfetti(o) {
      if (state.confetti.length >= 560) return;
      state.confetti.push({
        x: o.x, y: o.y, vx: o.vx, vy: o.vy,
        w: o.w, h: o.h, color: o.color,
        rot: o.rot, vr: o.vr, flip: o.flip, vflip: o.vflip,
        sway: o.sway, swayFreq: o.swayFreq, swayAmp: o.swayAmp,
        gravity: o.gravity, dragX: o.dragX, dragY: o.dragY,
        age: 0, round: !!o.round, ribbon: !!o.ribbon
      });
    }

    function confettiBurst(x, y, count, angle, spread, power) {
      const pScale = state.mobile ? 0.84 : 1;
      for (let i = 0; i < count; i++) {
        const a = angle + rand(-spread, spread);
        const sp = power * rand(0.55, 1.1) * pScale;
        const ribbon = Math.random() < 0.2;
        addConfetti({
          x: x + rand(-8, 8), y: y + rand(-8, 8),
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          w: ribbon ? rand(4, 6.5) : rand(5, 10),
          h: ribbon ? rand(13, 22) : rand(7, 13),
          color: pick(CONFETTI_COLORS),
          rot: rand(0, TAU), vr: rand(-0.22, 0.22),
          flip: rand(0, TAU), vflip: rand(0.12, 0.26),
          sway: rand(0, TAU), swayFreq: rand(0.035, 0.07), swayAmp: rand(0.25, 0.9),
          gravity: rand(0.115, 0.155), dragX: 0.991, dragY: 0.996,
          round: Math.random() < 0.14, ribbon: ribbon
        });
      }
    }

    function confettiRain(count) {
      for (let i = 0; i < count; i++) {
        const ribbon = Math.random() < 0.18;
        addConfetti({
          x: rand(state.w * 0.04, state.w * 0.96), y: rand(-140, -12),
          vx: rand(-0.9, 0.9), vy: rand(1.2, 2.8),
          w: ribbon ? rand(4, 6) : rand(5, 9),
          h: ribbon ? rand(12, 19) : rand(7, 13),
          color: pick(CONFETTI_COLORS),
          rot: rand(0, TAU), vr: rand(-0.18, 0.18),
          flip: rand(0, TAU), vflip: rand(0.09, 0.2),
          sway: rand(0, TAU), swayFreq: rand(0.03, 0.06), swayAmp: rand(0.3, 0.9),
          gravity: 0.02, dragX: 0.996, dragY: 0.994,
          round: Math.random() < 0.12, ribbon: ribbon
        });
      }
    }

    function confettiCannons(strength) {
      if (reduced) return;
      const s = strength == null ? 1 : strength;
      const amount = Math.round((state.mobile ? 28 : 44) * s);
      const leftAngle = -Math.PI / 3.05;
      const rightAngle = -Math.PI + Math.PI / 3.05;
      confettiBurst(0, state.h + 6, amount, leftAngle, 0.5, 21);
      confettiBurst(state.w, state.h + 6, amount, rightAngle, 0.5, 21);
      confettiRain(Math.round(amount * 0.5));
      window.setTimeout(function () {
        if (reduced) return;
        confettiBurst(0, state.h + 6, Math.round(amount * 0.8), -Math.PI / 2.85, 0.55, 23);
        confettiBurst(state.w, state.h + 6, Math.round(amount * 0.8), -Math.PI + Math.PI / 2.85, 0.55, 23);
      }, 380);
      window.setTimeout(function () {
        if (!reduced) confettiRain(Math.round(amount * 0.4));
      }, 820);
    }

    function updateConfetti(dt) {
      const list = state.confetti;
      const w = state.w;
      const h = state.h;
      for (let i = list.length - 1; i >= 0; i--) {
        const c = list[i];
        c.age += dt;
        c.vx *= 1 - (1 - c.dragX) * dt;
        c.vy = c.vy * (1 - (1 - c.dragY) * dt) + c.gravity * dt;
        c.x += (c.vx + Math.sin(c.age * c.swayFreq + c.sway) * c.swayAmp) * dt;
        c.y += c.vy * dt;
        c.rot += c.vr * dt;
        c.flip += c.vflip * dt;
        if (c.y > h + 40 || c.x < -90 || c.x > w + 90) {
          list[i] = list[list.length - 1];
          list.pop();
        }
      }
    }

    function drawConfetti() {
      const list = state.confetti;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        const f = Math.cos(c.flip);
        if (Math.abs(f) < 0.08) continue;
        g.save();
        g.translate(c.x, c.y);
        g.rotate(c.rot);
        g.scale(f, 1);
        g.fillStyle = c.color;
        if (c.round) {
          g.beginPath();
          g.arc(0, 0, c.w * 0.55, 0, TAU);
          g.fill();
        } else {
          g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
          if (c.ribbon) {
            g.fillStyle = 'rgba(255,255,255,0.26)';
            g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h * 0.28);
          }
        }
        g.restore();
      }
    }

    /* ---------- finale ---------- */

    function finale(intense) {
      const big = intense !== false;
      if (state.finaleActive) {
        launchRandom();
        window.setTimeout(launchRandom, 180);
        return;
      }
      state.finaleActive = true;
      if (reduced) {
        launchRandom({ type: 'peony', scale: 0.85 });
        window.setTimeout(function () { state.finaleActive = false; }, 1400);
        return;
      }

      const w = state.w;
      const h = state.h;
      const later = function (ms, fn) { window.setTimeout(fn, ms); };
      confettiCannons(big ? 1 : 0.7);

      if (big) {
        later(0, function () {
          launchAt(w * 0.28, h * 0.3, { type: 'chrysanthemum', palette: ['gold', 'champagne'] });
          launchAt(w * 0.72, h * 0.26, { type: 'ring', palette: ['jade', 'azure'] });
        });
        later(320, function () {
          launchAt(w * 0.5, h * 0.25, { type: 'heart', scale: 1.3, palette: ['rose', 'gold'] });
        });
        later(700, function () {
          launchAt(w * 0.18, h * 0.22, { type: 'willow', palette: ['champagne', 'gold'] });
          launchAt(w * 0.82, h * 0.22, { type: 'willow', palette: ['gold', 'champagne'] });
        });
        later(1050, function () {
          launchAt(w * 0.36, h * 0.36, { type: 'doubleRing', palette: ['redGold', 'jade'] });
          launchAt(w * 0.64, h * 0.2, { type: 'peony', palette: ['rose', 'gold'] });
        });
        later(1500, function () {
          launchAt(w * 0.22, h * 0.3, { type: 'palm', palette: ['gold', 'ember'] });
          launchAt(w * 0.78, h * 0.3, { type: 'palm', palette: ['ember', 'gold'] });
        });
        later(1950, function () {
          launchAt(w * 0.5, h * 0.31, { type: 'heart', scale: 1.1, palette: ['redGold', 'rose'] });
          launchAt(w * 0.3, h * 0.2, { type: 'crackle', palette: ['champagne', 'gold'] });
          launchAt(w * 0.7, h * 0.2, { type: 'crackle', palette: ['gold', 'champagne'] });
        });
        later(2500, function () {
          [0.18, 0.4, 0.6, 0.82].forEach(function (fx, i) {
            launchAt(w * fx, h * (0.2 + (i % 2) * 0.12), {
              type: i % 2 ? 'chrysanthemum' : 'peony',
              palette: i % 2 ? ['gold', 'champagne'] : ['rose', 'redGold']
            });
          });
        });
        later(3100, function () {
          launchAt(w * 0.5, h * 0.2, { type: 'willow', scale: 1.25, palette: ['champagne', 'gold'] });
        });
        later(3500, function () {
          launchAt(w * 0.25, h * 0.26, { type: 'ring', palette: ['violet', 'azure'] });
          launchAt(w * 0.75, h * 0.26, { type: 'ring', palette: ['gold', 'rose'] });
        });
        later(4000, function () {
          launchAt(w * 0.3, h * 0.2, { type: 'peony', palette: ['redGold', 'gold'] });
          launchAt(w * 0.5, h * 0.31, { type: 'heart', scale: 1.15, palette: ['rose', 'gold'] });
          launchAt(w * 0.7, h * 0.2, { type: 'peony', palette: ['gold', 'champagne'] });
        });
        later(4400, function () { state.finaleActive = false; });
      } else {
        later(0, function () {
          launchAt(w * 0.35, h * 0.3, { type: 'chrysanthemum', palette: ['gold', 'champagne'] });
          launchAt(w * 0.65, h * 0.24, { type: 'ring', palette: ['jade', 'azure'] });
        });
        later(260, function () {
          launchAt(w * 0.5, h * 0.28, { type: 'peony', scale: 1.1, palette: ['redGold', 'gold'] });
        });
        later(620, function () {
          launchAt(w * 0.25, h * 0.24, { type: 'willow', palette: ['champagne', 'gold'] });
          launchAt(w * 0.75, h * 0.3, { type: 'crackle', palette: ['gold', 'champagne'] });
        });
        later(980, function () {
          launchAt(w * 0.5, h * 0.22, { type: 'heart', scale: 1.05, palette: ['rose', 'gold'] });
        });
        later(1400, function () { state.finaleActive = false; });
      }
    }

    /* ---------- main loop ---------- */

    let last = performance.now();
    function frame(now) {
      const dt = clamp((now - last) / 16.6667, 0.25, 2.5);
      last = now;
      g.clearRect(0, 0, state.w, state.h);
      updateFlashes(dt);
      updateParticles(dt);
      updateRockets(dt);
      updateConfetti(dt);
      g.globalCompositeOperation = 'lighter';
      drawFlashes();
      drawParticles();
      drawRockets();
      g.globalCompositeOperation = 'source-over';
      drawConfetti();
      window.requestAnimationFrame(frame);
    }

    function handleReduceChange(e) {
      reduced = e.matches;
    }
    if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', handleReduceChange);
    else if (reduceQuery.addListener) reduceQuery.addListener(handleReduceChange);

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.requestAnimationFrame(frame);

    return {
      state: state,
      launchAt: launchAt,
      launchRandom: launchRandom,
      confettiCannons: confettiCannons,
      finale: finale,
      addSpark: function (x, y) {
        if (reduced) return;
        if (state.particles.length > 1100) return;
        addParticle({
          x: x + rand(-3, 3), y: y + rand(-3, 3),
          vx: rand(-0.45, 0.45), vy: rand(0.05, 0.55),
          life: rand(22, 38), size: rand(0.85, 1.7),
          gravity: 0.006, drag: 0.97,
          rgb: Math.random() < 0.4 ? '255,246,228' : '255,214,150',
          trailLen: 1, fade: 1.35, opacity: 0.85
        });
      }
    };
  }

  window.Fireworks = { create: create };
})();
