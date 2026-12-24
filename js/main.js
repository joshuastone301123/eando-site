(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var sm5 = function (x) { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
  var smooth = function (a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  var eio = function (u) { u = clamp(u, 0, 1); return 0.5 - 0.5 * Math.cos(Math.PI * u); };
  var eBack = function (u) { u = clamp(u, 0, 1); var s = 1.3; return 1 + (s + 1) * Math.pow(u - 1, 3) + s * Math.pow(u - 1, 2); };
  var DBG = false, MAN = false, DPRQ;
  var softX = function (e, k) { return e <= -k ? 0 : e >= k ? e : (e + k) * (e + k) / (4 * k); };
  var PI = Math.PI, E3 = function (u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var body = document.body;

  var stage = $("#stage"), cv = $("#cv"), ctx = cv.getContext("2d"), cvb = $("#cvb"), ctxB = cvb.getContext("2d");
  var GL3 = !!window.Ground && window.Ground.init($("#cvg")), OB = GL3 && !!window.Objects3 && window.Objects3.init($("#cvo"));
  var world = $("#world"), gate = $("#gate"), vScale = $("#vScale"), vContact = $("#vContact"), panels = $$(".panel");
  var W = 0, H = 0, dpr = 1, rb = 24, scl = 1, G = 900, Gf = 1000, xA = 0, floorY = 0, dsp = 0, small = false;
  var gTop = $(".g-top"), ctText = $("#ctText"), camDY = 0;
  var mode = "gate", booted = false;

  /* ---------- loader ---------- */
  var loader = $("#loader"), countEl = $("#count"), lfill = $("#lfill"), bootT = 0;
  function boot() {
    if (booted) return; booted = true; bootT = performance.now();
    loader.classList.add("done"); body.classList.remove("loading");
    setTimeout(function () { loader.style.display = "none"; }, 1400);
  }
  (function () {
    if (reduce || DBG) { countEl.textContent = "100"; boot(); return; }
    // the hairline runs to 90% on time alone and only completes once fonts and the page have loaded
    var t0 = performance.now(), ready = false, shown = 0;
    var fr = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    var ld = new Promise(function (r) { if (document.readyState === "complete") r(); else window.addEventListener("load", r); });
    Promise.all([fr, ld]).then(function () { ready = true; });
    setTimeout(function () { ready = true; }, 4000);
    (function tick(now) {
      var p = clamp((now - t0) / 950, 0, 1); if (!ready) p = Math.min(p, 0.9);
      shown += (p - shown) * 0.16; if (p >= 1 && shown > 0.996) shown = 1;
      lfill.style.transform = "scaleX(" + shown.toFixed(4) + ")";
      countEl.textContent = ("00" + Math.round(shown * 100)).slice(-3);
      if (shown < 1) requestAnimationFrame(tick); else setTimeout(boot, 160);
    })(t0);
  })();

  /* ---------- sound ---------- */
  var ac = null, soundOn = false, lastClick = 0, sndBtn = $("#snd");
  sndBtn.addEventListener("click", function () {
    soundOn = !soundOn; sndBtn.setAttribute("aria-pressed", soundOn); sndBtn.textContent = soundOn ? "Sound on" : "Sound off";
    if (soundOn && !ac) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) ac = new AC(); }
    if (soundOn && ac && ac.state === "suspended") ac.resume();
  });
  function click(strength) {
    if (!soundOn || !ac) return;
    var now = ac.currentTime; if (now - lastClick < 0.03) return; lastClick = now;
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(2300 + Math.random() * 500, now);
    g.gain.setValueAtTime(clamp(strength / 3, 0.05, 1) * 0.22, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    o.connect(g); g.connect(ac.destination); o.start(now); o.stop(now + 0.08);
  }
  function scramble(el, txt) {
    clearInterval(el._i); var n = 0, total = 14, chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    if (reduce) { el.textContent = txt; return; }
    el._i = setInterval(function () {
      n++; el.textContent = txt.split("").map(function (c, i) { return c === " " ? " " : (i < txt.length * n / total ? c : chars[(Math.random() * chars.length) | 0]); }).join("");
      if (n >= total) { clearInterval(el._i); el.textContent = txt; }
    }, 30);
  }

  /* ---------- materials: per-pixel rendered chrome (neutral studio, never green) ---------- */
  var GAM = new Uint8ClampedArray(1024);
  (function () { for (var i = 0; i < 1024; i++) { var t = 1 - Math.exp(-(i / 256) * 1.35); GAM[i] = Math.round(Math.pow(t, 1 / 2.2) * 255); } })();
  function T(c) { var i = (c * 256) | 0; return GAM[i < 0 ? 0 : i > 1023 ? 1023 : i]; }
  function envC(rx, ry) {
    var up = ry, a, l;
    if (up >= 0) {
      l = 0.11 + 0.2 * smooth(0, 1, up);
      l += 1.35 * smooth(0.6, 0.76, up) * (1 - smooth(0.5, 0.88, Math.abs(rx)));
      var gl = (rx + 0.66) / 0.15; l += 1.15 * Math.exp(-gl * gl) * smooth(0.02, 0.2, up) * (1 - smooth(0.6, 0.88, up));
      var gr = (rx - 0.82) / 0.08; l += 0.5 * Math.exp(-gr * gr) * (1 - smooth(0.45, 0.85, up));
      a = (up + 0.015) / 0.045; l += 0.5 * Math.exp(-a * a);
    } else {
      l = 0.035 + 0.1 * smooth(-1, -0.05, up);
      a = (up + 0.015) / 0.045; l += 0.5 * Math.exp(-a * a);
      var fl = (rx + 0.1) / 0.55; l += 0.06 * Math.exp(-fl * fl) * smooth(-0.9, -0.2, up);
    }
    return l;
  }
  var LKx = -0.46, LKy = -0.58, LKz = 0.67, HHx, HHy, HHz;
  (function () { var n = Math.sqrt(LKx * LKx + LKy * LKy + LKz * LKz); LKx /= n; LKy /= n; LKz /= n; HHx = LKx; HHy = LKy; HHz = LKz + 1; n = Math.sqrt(HHx * HHx + HHy * HHy + HHz * HHz); HHx /= n; HHy /= n; HHz /= n; })();

  var sprites = {};
  // sprites are rendered 1.5x oversize and drawn down with high-quality smoothing
  function sphereDims(r) { var R = Math.min(Math.ceil(r * dpr * 1.5 / 4) * 4, 180), N = Math.ceil(2 * R) + 6; return { R: R, N: N, sf: r / R }; }
  var SS = 4;
  function shadeAt(nx, ny) {
    var rr = nx * nx + ny * ny; if (rr >= 1) return null;
    var nz = Math.sqrt(1 - rr), l = envC(2 * nz * nx, -2 * nz * ny), om = 1 - nz, om2 = om * om, F = 0.62 + 0.38 * om2 * om2 * om;
    var ndh = Math.max(0, nx * HHx + ny * HHy + nz * HHz);
    return { v: l * F * 0.84, sp: Math.pow(ndh, 220) * 1.7, ao: 0.8 + 0.2 * smooth(-1, 0.1, -ny) };
  }
  // 4x4 samples per pixel: clean rims and a clean horizon line at any size
  function shadePx(pxx, py, cc, R) {
    var v = 0, sp = 0, ao = 0, n = 0, i, j, o;
    for (j = 0; j < SS; j++) for (i = 0; i < SS; i++) {
      o = shadeAt((pxx + (i + 0.5) / SS - cc) / R, (py + (j + 0.5) / SS - cc) / R);
      if (o) { v += o.v; sp += o.sp; ao += o.ao; n++; }
    }
    if (!n) return null;
    return { v: v / n, sp: sp / n, ao: ao / n, a: n / (SS * SS) };
  }
  function chromeSprite(r) {
    var d = sphereDims(r), key = d.N;
    if (sprites[key]) return { s: sprites[key], d: d };
    var c = document.createElement("canvas"); c.width = c.height = d.N;
    var x = c.getContext("2d"), im = x.createImageData(d.N, d.N), px = im.data, N = d.N, cc = N / 2, R = d.R, py, pxx;
    for (py = 0; py < N; py++) for (pxx = 0; pxx < N; pxx++) {
      var q = shadePx(pxx, py, cc, R), o = (py * N + pxx) * 4; if (!q) continue;
      var v = (q.v + q.sp) * q.ao;
      px[o] = T(v * 0.97); px[o + 1] = T(v * 1.0); px[o + 2] = T(v * 1.05); px[o + 3] = Math.round(q.a * 255);
    }
    x.putImageData(im, 0, 0); sprites[key] = c; return { s: c, d: d };
  }
  var parts = {}, ballTmp = document.createElement("canvas"), ballTmpX = ballTmp.getContext("2d");
  function chromeParts(r) {
    var d = sphereDims(r), key = d.N;
    if (parts[key]) return { p: parts[key], d: d };
    var N = d.N, cc = N / 2, R = d.R, py, pxx;
    var mk = function () { var c = document.createElement("canvas"); c.width = c.height = N; return c; };
    var cb = mk(), cs = mk(), cp = mk(), ib = cb.getContext("2d").createImageData(N, N), is = cs.getContext("2d").createImageData(N, N), ip = cp.getContext("2d").createImageData(N, N);
    var pb = ib.data, ps = is.data, pp = ip.data;
    for (py = 0; py < N; py++) for (pxx = 0; pxx < N; pxx++) {
      var q = shadePx(pxx, py, cc, R), o = (py * N + pxx) * 4; if (!q) continue;
      var a = q.a, v = q.v, sp = q.sp, ao = q.ao;
      pb[o] = T(v * 0.97); pb[o + 1] = T(v); pb[o + 2] = T(v * 1.05); pb[o + 3] = Math.round(a * 255);
      ps[o + 3] = Math.round((1 - Math.pow(ao, 0.5)) * a * 255);
      pp[o] = T(sp * ao * 0.97); pp[o + 1] = T(sp * ao); pp[o + 2] = T(sp * ao * 1.05); pp[o + 3] = Math.round(a * 255);
    }
    cb.getContext("2d").putImageData(ib, 0, 0); cs.getContext("2d").putImageData(is, 0, 0); cp.getContext("2d").putImageData(ip, 0, 0);
    parts[key] = { b: cb, s: cs, p: cp }; return { p: parts[key], d: d };
  }
  function drawChromeRot(x, y, r, phi) {
    var o = chromeParts(r), w = o.d.N * o.d.sf;
    ctx.save(); ctx.translate(x, y); ctx.rotate(phi); ctx.drawImage(o.p.b, -w / 2, -w / 2, w, w); ctx.restore();
    ctx.drawImage(o.p.s, x - w / 2, y - w / 2, w, w);
    var gco = ctx.globalCompositeOperation; ctx.globalCompositeOperation = "lighter"; ctx.drawImage(o.p.p, x - w / 2, y - w / 2, w, w); ctx.globalCompositeOperation = gco;
  }
  function ballImage(r, phi) {
    var o = chromeParts(r), N = o.d.N;
    if (ballTmp.width !== N) { ballTmp.width = ballTmp.height = N; ballTmpX.imageSmoothingQuality = "high"; }
    var x = ballTmpX; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, N, N);
    x.translate(N / 2, N / 2); x.rotate(phi); x.drawImage(o.p.b, -N / 2, -N / 2); x.setTransform(1, 0, 0, 1, 0, 0);
    x.drawImage(o.p.s, 0, 0); x.globalCompositeOperation = "lighter"; x.drawImage(o.p.p, 0, 0); x.globalCompositeOperation = "source-over";
    return { s: ballTmp, d: o.d };
  }
  function drawChrome(x, y, r) { var o = chromeSprite(r), w = o.d.N * o.d.sf; ctx.drawImage(o.s, x - w / 2, y - w / 2, w, w); }
  function drawChromeMirror(x, y, r, al, sy) {
    var o = chromeSprite(r), w = o.d.N * o.d.sf;
    ctx.save(); ctx.globalAlpha = al; ctx.translate(x, sy); ctx.scale(1, -1); ctx.drawImage(o.s, -w / 2, -(y - sy) - w / 2, w, w); ctx.restore();
  }
  function softShadow(x, y, rx, ry, a) {
    if (a <= 0.01 || rx <= 1) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx);
    var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, "rgba(0,0,0," + a + ")"); gr.addColorStop(0.55, "rgba(0,0,0," + a * 0.45 + ")"); gr.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, rx, 0, 7); ctx.fill(); ctx.restore();
  }

  /* ---------- cradles ---------- */
  var SWX = [0, 0, 0, 0, 0], swayK = 0, tierDir = 1;
  var C = new Cradle(5), C2 = new Cradle(5), quiet = 0, hoverBall = false, tPulse = 0, tSim = 0;
  C.k = 10; C.damp = 0.02; C2.damp = 0.035;
  var GG = null, GC = null, BW = 14, BH = 20, BASEH = BW * 0.55 + BH;
  var gArm = false, gClacks = 0, gReady = null, lastHitG = -9, lastHitC2 = -9, c2Clacks = 0, captured = false;
  C.onHit = function (s) { click(s); if (gArm && tSim - lastHitG > 0.09) gClacks++; lastHitG = tSim; };
  C2.onHit = function (s) { click(s); if (captured && tSim - lastHitC2 > 0.09) { c2Clacks++; setOdo(c2Clacks); } lastHitC2 = tSim; };

  function mkGeom(cx, barY, yb, gapK, sceneW) {
    var r = rb, gap = r * gapK, L = yb - gap - r - barY, piv = [], i;
    for (i = 0; i < 5; i++) piv.push(cx + (i - 2) * 2 * r);
    var room = Math.min(cx - 5 * r - 14, sceneW - cx - 5 * r - 14);
    return { cx: cx, r: r, L: L, barY: barY, piv: piv, gap: gap, yb: yb, extL: 0, extR: 0, maxA: Math.min(1.1, Math.asin(clamp(room / L, 0.08, 0.95))) };
  }
  function ballPos(cr, g, i) { var th = cr.th[i]; return { x: g.piv[i] + g.L * Math.sin(th), y: g.barY + g.L * Math.cos(th) }; }
  function ballPosS(cr, g, i) {
    var mv = Math.min(1, Math.abs(cr.om[i]) * 5 + Math.abs(cr.th[i]) * 12), th = cr.th[i] + (cr.hold[i] ? 0 : 0.011 * (1 - mv) * Math.sin(tPulse * 0.65));
    return { x: g.piv[i] + g.L * Math.sin(th), y: g.barY + g.L * Math.cos(th) };
  }
  function drawString(px, py, len, ang, ring) {
    var ex = px + len * Math.sin(ang), ey = py + len * Math.cos(ang);
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px + 2.4, py); ctx.lineTo(ex + 2.4, ey); ctx.stroke();
    ctx.strokeStyle = "rgba(196,203,209,.72)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px - 0.6, py); ctx.lineTo(ex - 0.6, ey); ctx.stroke();
    ctx.strokeStyle = "rgba(120,128,134,.55)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px + 3.2, py); ctx.lineTo(ex + 1.4, ey); ctx.stroke();
    if (ring) drawRing(ex, ey, ang);
  }
  function drawRing(ex, ey, ang) {
    var rr = clamp(rb * 0.12, 3.5, 6.5), cxr = ex + rr * Math.sin(ang), cyr = ey + rr * Math.cos(ang);
    ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.arc(cxr + 0.8, cyr + 0.8, rr, 0, 7); ctx.stroke();
    ctx.strokeStyle = "#d3dadf"; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.arc(cxr, cyr, rr, 0, 7); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cxr, cyr, rr, PI * 1.1, PI * 1.6); ctx.stroke();
  }
  function drawFrame(g, z, ox, oy, front) {
    var r = g.r, po = g.po || 1.95, xs = [g.piv[0] - po * r, g.piv[4] + po * r], yT = g.yb + BW * 0.3, pw0 = clamp(r * 0.17, 4.5, 9.5), tops = [], gr;
    xs.forEach(function (px) {
      var t = pj(px, g.barY, z, ox, oy), b = pj(px, yT, z, ox, oy), pw = pw0 * t.k;
      gr = ctx.createLinearGradient(t.x - pw, 0, t.x + pw, 0);
      if (front) { gr.addColorStop(0, "#15181a"); gr.addColorStop(0.28, "#8a939a"); gr.addColorStop(0.4, "#d0d7dc"); gr.addColorStop(0.7, "#444b51"); gr.addColorStop(1, "#101213"); }
      else { gr.addColorStop(0, "#0b0d0e"); gr.addColorStop(0.3, "#454c52"); gr.addColorStop(0.42, "#6d767d"); gr.addColorStop(0.72, "#23282b"); gr.addColorStop(1, "#090a0b"); }
      softShadow(b.x + pw, b.y + 1, pw * 3.2, pw * 0.9, front ? 0.7 : 0.55);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(t.x - pw, t.y); ctx.lineTo(t.x + pw, t.y); ctx.lineTo(b.x + pw, b.y); ctx.ellipse(b.x, b.y, pw, pw * 0.32, 0, 0, PI, false); ctx.closePath(); ctx.fill();
      tops.push(t);
    });
    var hw = pw0 * 0.62 * tops[0].k, y = tops[0].y;
    gr = ctx.createLinearGradient(0, y - hw, 0, y + hw);
    if (front) { gr.addColorStop(0, "#dfe5ea"); gr.addColorStop(0.3, "#8a939a"); gr.addColorStop(0.7, "#30363a"); gr.addColorStop(1, "#0f1112"); }
    else { gr.addColorStop(0, "#6f787f"); gr.addColorStop(0.35, "#434a50"); gr.addColorStop(1, "#0c0e0f"); }
    ctx.fillStyle = gr; ctx.fillRect(tops[0].x, y - hw, tops[1].x - tops[0].x, hw * 2);
    if (front) tops.forEach(function (t) { drawChrome(t.x, t.y, pw0 * 1.1 * t.k); });
    else tops.forEach(function (t) { ctx.fillStyle = "#4a5157"; ctx.beginPath(); ctx.arc(t.x, t.y, pw0 * 1.02 * t.k, 0, 7); ctx.fill(); });
  }
  function frameZ(g) { return 1.5 * g.r; }
  function drawCradle(cr, g, ex, ox, oy) {
    var i, r = g.r, po = g.po || 1.95, x0 = g.piv[0] - po * r, x1 = g.piv[4] + po * r, yb = g.yb, ov = g.ov || 1.2, fz = frameZ(g);
    var bx0 = x0 - r * (ov + g.extL), bx1 = x1 + r * (ov + g.extR), mid = (bx0 + bx1) / 2, yT = yb + BW * 0.3;
    softShadow(mid, yb + BASEH + 6, (bx1 - bx0) * 0.64, 34, 0.7);
    drawBox(bx0, bx1, yT, BASEH - BW * 0.3, fz + 0.5 * r, ox, oy, true);
    for (i = 0; i < 5; i++) {
      if (cr.gone[i]) continue;
      var p = ballPosS(cr, g, i), h = yb - (p.y + r), sa = 0.62 * Math.exp(-h / (g.L * 0.6));
      softShadow(p.x + r * 0.12, yT, r * 1.25, r * 0.3, sa);
    }
    drawFrame(g, fz, ox, oy, false);
    for (i = 0; i < 5; i++) {
      var ab = pj(g.piv[i], g.barY, fz, ox, oy), af = pj(g.piv[i], g.barY, -fz, ox, oy);
      if (cr.gone[i]) { var rp = ex && ex.rope && ex.rope[i]; if (rp) drawRope(rp, [ab, af].map(function (a) { return { x: a.x - g.piv[i], y: a.y - g.barY }; })); continue; }
      var q = ballPosS(cr, g, i), sa2 = Math.atan2(q.x - g.piv[i], q.y - g.barY);
      [ab, af].forEach(function (a, k) {
        ctx.save(); if (!k) ctx.globalAlpha *= 0.6;
        drawString(a.x, a.y, Math.hypot(q.x - a.x, q.y - a.y), Math.atan2(q.x - a.x, q.y - a.y), false); ctx.restore();
      });
      drawChromeRot(q.x, q.y, r, -sa2);
    }
  }
  function drawCradleFront(g, ox, oy) { drawFrame(g, -frameZ(g), ox, oy, true); }

  /* drag: grab any ball, even mid-swing. A held ball is kinematic: it pushes, blocks or throws the others. Two fingers hold two balls. */
  var drags = {};
  function anyDrag() { for (var k in drags) return true; return false; }
  function toWorld(px, py) { return { x: ST.cx + (px - W / 2) / ST.z, y: ST.cy + (py - H / 2) / ST.z }; }
  function hitBall(cr, g, ox, oy, x, y) {
    var i, best = -1, bd = 1e9, lim = g.r * (window.matchMedia("(pointer:coarse)").matches ? 1.8 : 1.3);
    for (i = 0; i < 5; i++) {
      if (cr.gone[i]) continue;
      var p = ballPos(cr, g, i), dd = Math.hypot(x - ox - p.x, y - oy - p.y);
      if (dd < lim && dd < bd) { bd = dd; best = i; }
    }
    return best;
  }
  function grabDown(cr, g, ox, oy, x, y, pid) {
    var i = hitBall(cr, g, ox, oy, x, y), k; if (i < 0) return false;
    for (k in drags) if (drags[k].cr === cr && drags[k].i === i) return false;
    var a0 = Math.atan2(x - ox - g.piv[i], Math.max(10, y - oy - g.barY));
    drags[pid] = { cr: cr, g: g, ox: ox, oy: oy, i: i, off: cr.th[i] - a0, x0: x, moved: false };
    cr.hold[i] = true; cr.tgt[i] = cr.th[i];
    quiet = 0; stage.style.cursor = "grabbing";
    if (cr === C) { gArm = false; gClacks = 0; gReady = null; }
    return true;
  }
  function grabMove(pid, x, y) {
    var d = drags[pid]; if (!d) return false;
    var g = d.g, a = Math.atan2(x - d.ox - g.piv[d.i], Math.max(10, y - d.oy - g.barY)) + d.off;
    d.off *= 0.9;
    d.cr.tgt[d.i] = clamp(a, -g.maxA, g.maxA);
    if (Math.abs(x - d.x0) > 6) d.moved = true;
    return true;
  }
  function grabUp(pid) {
    var d = drags[pid]; if (!d) return false;
    var cr = d.cr; cr.hold[d.i] = false; cr.om[d.i] = clamp(cr.om[d.i] * 0.45, -2.2, 2.2);
    if (cr === C && (d.moved || Math.abs(cr.om[d.i]) > 0.6)) { gArm = true; gClacks = 0; gReady = null; quiet = 0; }
    delete drags[pid];
    if (!anyDrag()) stage.style.cursor = hoverBall ? "grab" : "";
    return true;
  }
  function dropAll(cr) { for (var k in drags) if (drags[k].cr === cr) { cr.hold[drags[k].i] = false; delete drags[k]; } }

  /* a string with no ball: a light verlet rope with a ring at its end. It whips, goes slack, swings and settles. */
  function Rope(px, py, len, ang, angV, kick) {
    this.n = 16; this.px = px; this.py = py; this.seg = len / this.n; this.p = [];
    for (var i = 0; i <= this.n; i++) this.p.push({ x: 0, y: 0, ox: 0, oy: 0 });
    this.set(ang || 0, angV || 0, kick || 0);
  }
  Rope.prototype.set = function (ang, angV, kick) {
    var h = 1 / 240, i, q, r, x, y, vx, vy;
    for (i = 0; i <= this.n; i++) {
      r = i * this.seg; q = this.p[i]; x = this.px + r * Math.sin(ang); y = this.py + r * Math.cos(ang);
      vx = angV * r * Math.cos(ang); vy = -angV * r * Math.sin(ang) - (kick || 0) * Math.pow(i / this.n, 2);
      q.x = x; q.y = y; q.ox = x - vx * h; q.oy = y - vy * h;
    }
  };
  Rope.prototype.step = function (dt, pull, wind) {
    var h = 1 / 240, n = Math.min(10, Math.max(1, Math.round(dt / h))), s, i, it, p = this.p, g = G * h * h, N = this.n;
    for (s = 0; s < n; s++) {
      for (i = 1; i <= N; i++) {
        var q = p[i], vx = (q.x - q.ox) * 0.9965, vy = (q.y - q.oy) * 0.9965;
        q.ox = q.x; q.oy = q.y; q.x += vx + (wind || 0) * h * h * (i / N); q.y += vy + g;
      }
      if (pull) { var e = p[N]; e.x += (pull.x - e.x) * pull.k; e.y += (pull.y - e.y) * pull.k; }
      for (it = 0; it < 14; it++) {
        p[0].x = this.px; p[0].y = this.py;
        for (i = 0; i < N; i++) {
          var a = p[i], b = p[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1e-6, df = (d - this.seg) / d;
          var wa = i === 0 ? 0 : 1, wb = i + 1 === N ? 0.4 : 1, ws = wa + wb;
          a.x += dx * df * wa / ws; a.y += dy * df * wa / ws; b.x -= dx * df * wb / ws; b.y -= dy * df * wb / ws;
        }
      }
    }
  };
  function strokeRope(pts, ox, a) {
    var n = pts.length - 1, i, q; ctx.beginPath();
    for (i = 0; i <= n; i++) { q = Math.pow(1 - i / n, 1); if (i) ctx.lineTo(pts[i].x + ox + a.x * q, pts[i].y + a.y * q); else ctx.moveTo(pts[i].x + ox + a.x * q, pts[i].y + a.y * q); }
    ctx.stroke();
  }
  function drawRope(rp, offs) {
    var p = rp.p; ctx.lineCap = "round"; ctx.lineJoin = "round";
    offs.forEach(function (a, k) {
      ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 2; strokeRope(p, 2.4, a);
      ctx.strokeStyle = k ? "rgba(204,211,217,.78)" : "rgba(150,158,165,.5)"; ctx.lineWidth = k ? 1.3 : 1; strokeRope(p, -0.6, a);
    });
    var e = p[rp.n], f = p[rp.n - 2]; drawRing(e.x, e.y, Math.atan2(e.x - f.x, e.y - f.y));
  }
  var ropeG = null, ropeC = null;

  /* ---------- terrain: one table from the gate, seven stations, then an S-curve ramp ---------- */
  var BAMP = [50, -36, 62, -38, 44, -40], HS = 1, CP = [], bumpC = [], sig = 40;
  var rampS = 0, rampE = 0, Lr = 0, Dd = 0, Rr = 0, UD = 0.38;
  function rampH(wx) {
    if (wx <= rampS) return 0;
    var u = Math.min(1, (wx - rampS) / Lr);
    if (u < UD) return -Dd * sm5(u / UD);
    return -Dd + (Dd + Rr) * Math.pow((u - UD) / (1 - UD), 1.7);
  }
  function tH(wx) {
    var h = rampH(wx), i;
    for (i = 0; i < 6; i++) { var q = (wx - bumpC[i]) / sig; if (q > -4 && q < 4) h += BAMP[i] * scl * HS * Math.exp(-q * q); }
    return h;
  }
  var BK = null;
  function terrH(wx) {
    if (!BK || wx <= rampE) return tH(wx);
    var f = Math.min((wx - rampE) / 4, BK.h.length - 1), i = Math.floor(f), j = Math.min(BK.h.length - 1, i + 1);
    return BK.h0 + BK.h[i] + (BK.h[j] - BK.h[i]) * (f - i);
  }
  function buildBack(dxF, dyF) {
    // a real cliff: the ground crests in a tight rounded lip, then the face drops away almost straight down, with a ledge or two, until it is out of frame
    var s0 = (tH(rampE) - tH(rampE - 3)) / 3, sd = 3.6, kb = 2 * (dyF + dxF * s0) / (dxF * dxF);
    var Lc = Math.min((s0 + sd) / (1.15 * kb), 0.3 * dxF), h = [0], t = 0, y = 0, sl, ft, fall = 1.8 * H;
    while (-y < fall && t < 4 * W) {
      t += 4;
      ft = (t - Lc) / (0.45 * H);
      sl = t < Lc ? s0 + (-sd - s0) * smooth(0, Lc, t) : -sd * (1 - 0.5 * Math.exp(-Math.pow((ft - 0.32) / 0.07, 2)) - 0.35 * Math.exp(-Math.pow((ft - 0.72) / 0.06, 2)));
      y += sl * 4; h.push(y);
    }
    BK = { h0: tH(rampE), h: h, len: (h.length - 1) * 4, Lc: Lc };
  }
  function dHdx(wx) { if (wx > rampE - 0.5 && wx < rampE + 1.5) { var q = Math.min(wx, rampE); return tH(q) - tH(q - 1); } return (tH(wx + 0.5) - tH(wx - 0.5)); }
  function centerOn(wx) { var yp = -dHdx(wx), n = Math.sqrt(1 + yp * yp); return { x: wx + rb * yp / n, y: floorY - tH(wx) - rb / n }; }

  /* ---------- scale geometry (scale scene space) ---------- */
  var SG = null, TW = [1, 1.45, 2.0, 2.7], AN = [0, 5, 10, 15].map(function (a) { return a * PI / 180; });
  var TIERS = [
    { you: "Getting started", us: "Foundations", line: "Building legal and financial structure from the ground up." },
    { you: "Rising star", us: "Optimized operations", line: "Setting up the structures to support your growth." },
    { you: "Industry leading", us: "Strategic CFO", line: "Helping you expand your solo operation into a profitable business." },
    { you: "Global phenom", us: "Partner in crime", line: "Working together to achieve what once felt impossible." }
  ];
  function plateL(a) { return { x: SG.cx - SG.half * Math.cos(a), y: SG.beamY - SG.half * Math.sin(a) + SG.str }; }
  function plateR(a) { return { x: SG.cx + SG.half * Math.cos(a), y: SG.beamY + SG.half * Math.sin(a) + SG.str }; }
  var SXw = 0, SYw = 0, CXo = 0, CYo = 0;
  function panBallW(a, phi, sx, dip) {
    var p = plateL(a), hx = p.x, hy = p.y + dip - SG.str, ly = SG.str - 6 - rb + 1, c = Math.cos(phi), sn = Math.sin(phi);
    return { x: SXw + hx + sx * c - ly * sn, y: SYw + hy + sx * sn + ly * c };
  }

  /* ---------- precomputed motion tables ---------- */
  var DUR = [], LA = null, DP = null, GF = null;
  function samp(arr, dt, t) { var f = clamp(t / dt, 0, arr.length - 1), i = Math.floor(f), j = Math.min(arr.length - 1, i + 1); return arr[i] + (arr[j] - arr[i]) * (f - i); }
  function bounceSim(vyIn, g, e, fr, vxAfter) {
    var dt = 1 / 240, x = 0, y = 0, vx = vxAfter, vy = -e * vyIn, bx = [0], by = [0], hits = [0], n = 0;
    while (n < 2400) {
      vy += g * dt; x += vx * dt; y += vy * dt;
      if (y >= 0) { y = 0; if (vy > Math.sqrt(2 * g * rb * 0.03)) { vy = -e * vy; vx *= 0.9; hits.push((n + 1) * dt); } else vy = 0; }
      if (y === 0 && vy === 0) { var dec = fr * dt; vx = vx > 0 ? Math.max(0, vx - dec) : Math.min(0, vx + dec); if (vx === 0) { bx.push(x); by.push(0); break; } }
      bx.push(x); by.push(y); n++;
    }
    return { bx: bx, by: by, dt: dt, dur: (bx.length - 1) * dt, travel: x, hits: hits };
  }

  /* gate: the end ball leaves its string with its own swing speed, hops off the base, bounces on the table, rolls to station one */
  function simGateFlight(x0, y0, vx, vy) {
    var dt = 1 / 240, x = x0, y = y0, xs = [x], ys = [y], hits = [], n = 0, e = 0.42;
    var bx0 = GG.piv[0] - 1.95 * rb - rb * 1.2, bx1 = GG.piv[4] + 1.95 * rb + rb * (1.2 + GG.extR), yT = floorY - rb, yB = GG.yb - rb, settled = false;
    while (n++ < 3000) {
      vy += G * dt; x += vx * dt; y += vy * dt;
      var onBase = x > bx0 && x < bx1 + rb * 0.25, yS = onBase ? yB : yT;
      if (y >= yS && vy > 0 && y - yS < rb * 0.8) {
        y = yS;
        if (vy > Math.sqrt(2 * G * rb * 0.05)) { vy = -e * vy; vx *= 0.93; hits.push(n * dt); }
        else { vy = 0; if (!onBase) { settled = true; xs.push(x); ys.push(y); break; } }
      }
      xs.push(x); ys.push(y);
    }
    return { xs: xs, ys: ys, dt: dt, tAir: (xs.length - 1) * dt, xR: x, vR: vx, hits: hits, ok: settled };
  }
  function rollSim(x0, vx0) {
    var o = { x: (x0 - CP[0]) / dsp, v: vx0 / dsp, a: 0, air: false, ent: true, dir: 1, hit: 0 }, h = 1 / 240, t = 0, xm = o.x, ok = false;
    while (t < 9) { physStep(o, h, 0, NOIN); t += h; if (o.x > xm) xm = o.x; if (!o.ent && !o.air && Math.abs(o.x) < 0.0015 && Math.abs(o.v) < 0.012) { ok = true; break; } }
    return { xm: xm, t: t, ok: ok };
  }
  function buildGate(p, v, th0) {
    var vy0 = Math.min(v.y, -Math.sqrt(2 * G * rb * 1.05)), vx = Math.max(0.25 * W, v.x), best = null, k, sc, s, r, sco;
    for (k = 0; k <= 30; k++) {
      sc = 0.4 + k * 0.05; s = simGateFlight(p.x, p.y, vx * sc, vy0);
      if (!s.ok) continue;
      r = rollSim(s.xR, s.vR); sco = 4 * Math.abs(r.xm - 0.34) + 0.5 * Math.abs(Math.log(sc)) + (r.ok ? 0 : 3);
      if (!best || sco < best.sco) best = { s: s, r: r, sco: sco };
    }
    if (!best) { s = simGateFlight(p.x, p.y, vx, vy0); best = { s: s, r: rollSim(s.xR, s.vR) }; }
    s = best.s;
    return { x0: p.x, y0: p.y, xs: s.xs, ys: s.ys, dt: s.dt, tAir: s.tAir, xR: s.xR, vR: s.vR, th0: th0, hits: s.hits, tEnd: s.tAir, xm: best.r.xm, tSet: best.r.t };
  }

  /* launch: a nudge off the last stop, a rolling drop down the S-curve (lip below the table), flight, landing in the dish */
  // the ball lands with the spin it rolled off the ramp with. The dish grips it, so it bites and hops back toward the middle
  function landSim(vyIn, vxIn, x0) {
    var dt = 1 / 240, x = x0, vx = -0.13 * vxIn, y = 0, vy = -0.32 * vyIn, Rb = 1.3 * SG.ph, kS = (5 / 7) * G / Rb, lim = SG.ph - 0.85 * rb, bx = [x], by = [0], n = 0, on = false;
    while (n++ < 1400) {
      if (!on) {
        vy += G * dt; y += vy * dt; x += vx * dt;
        if (Math.abs(x) > lim) { x = x > 0 ? lim : -lim; vx = -0.4 * vx; }
        if (y >= 0) { y = 0; if (vy > Math.sqrt(2 * G * rb * 0.03)) { vy = -0.36 * vy; vx = 0.5 * vx - 0.3 * x * Math.sqrt(kS); } else { vy = 0; on = true; } }
      } else { vx += (-kS * x - 3.6 * vx) * dt; x += vx * dt; }
      bx.push(x); by.push(y - x * x / (2 * Rb));
      if (on && Math.abs(x) < 1.2 && Math.abs(vx) < 6) break;
    }
    return { bx: bx, by: by, dt: dt, dur: (bx.length - 1) * dt, x0: x0 };
  }
  function buildLaunch() {
    var dxF = Math.max(0.95 * W, 0.72 * H), dyF = 0.4 * H, th, tn, cs, sn, vx, vl, vy, it, hc = function (x) { return -centerOn(x).y; }, hs, hl;
    for (it = 0; it < 6; it++) {
      th = Math.atan(dHdx(rampE - 0.75)); tn = Math.tan(th); cs = Math.cos(th); sn = Math.sin(th);
      vx = dxF * Math.sqrt(G / (2 * (dyF + dxF * tn))); vl = vx / cs;
      Rr = -clamp(0.86 * vl * vl / ((10 / 7) * G), 0.05 * H, 0.65 * Dd);
    }
    buildBack(dxF, dyF);
    vy = -vl * sn; hs = hc(rampS - 1); hl = hc(rampE);
    var cl = centerOn(rampE), v0sq = Math.max(vl * vl - (10 / 7) * G * (hs - hl), 0.1 * vl * vl), v0 = Math.sqrt(v0sq);
    var xs = [], tt = [0], j, n = Math.ceil(rampE - rampS), vp = v0, tc = 0;
    for (j = 0; j <= n; j++) {
      var x = rampS + j, vv = Math.sqrt(Math.max(v0sq + (10 / 7) * G * (hs - hc(x)), 4));
      if (j) { var c1 = centerOn(x), c0 = centerOn(x - 1), ds = Math.hypot(c1.x - c0.x, c1.y - c0.y); tc += ds / ((vp + vv) / 2); }
      xs.push(x); tt.push(tc); vp = vv;
    }
    tt.shift();
    var Tf = dxF / vx, xLand = cl.x + dxF, yRest = cl.y + dyF, vyL = vy + G * Tf, x0 = 0.1 * SG.ph;
    var bn = landSim(vyL, vx, x0), pl0 = plateL(0), xc = xLand - x0;
    SXw = xc - pl0.x; SYw = yRest - (pl0.y - 6 - rb + 1);
    LA = { F: rampS - CP[6], v0: v0, vin: 0, x0: CP[6], tTail: clamp(bn.dur, 1.1, 2.4) + 0.15, tc: tc, xs: xs, tt: tt, Tf: Tf, xc: cl.x, yc: cl.y, vx: vx, vy: vy, vyL: vyL,
      xLand: xLand, yRest: yRest, bn: bn, xRest: xc };
  }
  function slideX(ts) {
    var tt = LA.tt, lo = 0, hi = tt.length - 1;
    ts = clamp(ts, 0, tt[hi]);
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (tt[m] <= ts) lo = m; else hi = m; }
    var f = (ts - tt[lo]) / Math.max(1e-6, tt[hi] - tt[lo]); return LA.xs[lo] + f * (LA.xs[hi] - LA.xs[lo]);
  }

  /* dump: the weight outgrows the scale and the beam slams into its stop. The jolt throws the ball clear of the pan, the pan
     swings, and the ball comes down on the tilted dish and spills over the outer rim. It falls to the last cradle, bounces once
     and rises into the empty string on the arc, a few frames before it clacks the row. */
  var TH0 = 0.15;
  function dumpSim(kick) {
    var dt = 1 / 240, N = Math.round(3.6 / dt), i, t, a = AN[3], av = 0, aStop = 30 * PI / 180, kb = 17, cb = 2.4, tg = 0.34, ls = SG.str, ph = SG.ph, Rb = 2 * ph;
    var psi = 0, psv = 0, hk = plateL(a), hvx = 0, hvy = 0, A = [], PS = [], WR = [], SX = [], BX = [], BY = [], tStop = -1;
    var st = "pan", sx = -0.05 * ph, vsx = 0, bx = 0, by = 0, bvx = 0, bvy = 0, tSep = -1, clr = null, back = 0, rim = 0, lyR = ls - 6 - rb + 1, hist = [];
    function fr(h, ps, lx, ly) { var c = Math.cos(-ps), s2 = Math.sin(-ps); return { x: SXw + h.x + lx * c - ly * s2, y: SYw + h.y - ls + lx * s2 + ly * c }; }
    for (i = 0; i <= N; i++) {
      t = i * dt;
      WR.push(TW[3] * (1 + 0.35 * eBack(t / tg)));
      if (i) {
        var aEq = lerp(AN[3], 0.95, smooth(0.04, 0.3, t)), acc = kb * (aEq - a) - cb * av;
        av += acc * dt; a += av * dt;
        if (a >= aStop && av > 0) { a = aStop; if (tStop < 0) tStop = t; av = -0.26 * av; if (av > -0.05) av = 0; }
        var h = plateL(a), vx = (h.x - hk.x) / dt, vy = (h.y - hk.y) / dt, ax = (vx - hvx) / dt, ay = (vy - hvy) / dt;
        hk = h; hvx = vx; hvy = vy;
        psv += ((-ax * Math.cos(psi) - (G - ay) * Math.sin(psi)) / ls - 0.9 * psv) * dt; psi += psv * dt;
      }
      A.push(a); PS.push(psi); hist.push({ h: { x: hk.x, y: hk.y }, ps: psi });
      var H0 = hist[i], H1 = hist[Math.max(0, i - 1)], H2 = hist[Math.max(0, i - 2)], c = Math.cos(-psi), s2 = Math.sin(-psi);
      if (st === "pan") {
        var P0 = fr(H0.h, H0.ps, sx, lyR), P1 = fr(H1.h, H1.ps, sx, lyR), P2 = fr(H2.h, H2.ps, sx, lyR);
        var vF = { x: (P0.x - P1.x) / dt, y: (P0.y - P1.y) / dt }, aF = i > 1 ? { x: (P0.x - 2 * P1.x + P2.x) / (dt * dt), y: (P0.y - 2 * P1.y + P2.y) / (dt * dt) } : { x: 0, y: 0 };
        var gx = -aF.x, gy = G - aF.y, glx = gx * c + gy * s2, gly = -gx * s2 + gy * c;
        if ((tStop >= 0 && gly < 0) || sx < -0.96 * ph) {
          st = "air"; if (tSep < 0) tSep = t; bx = P0.x; by = P0.y;
          bvx = vF.x + vsx * c - Math.min(kick * Math.hypot(vF.x, vF.y), 600 * scl) * (tSep === t ? 1 : 0); bvy = vF.y + vsx * s2;
          // the slam pops the ball off the dish like a trampoline, about two ball heights
          if (tSep === t) bvy = Math.min(bvy, -Math.sqrt(2 * G * 1.8 * rb));
        } else {
          vsx += ((5 / 7) * glx - (5 / 7) * gly * sx / Rb - (tStop >= 0 ? 1.2 : 9) * vsx - (tStop >= 0 ? 0.06 * G : 0)) * dt; sx += vsx * dt;
          if (sx > 0.6 * ph) { sx = 0.6 * ph; vsx = -0.3 * Math.abs(vsx); }
          bx = P0.x; by = P0.y;
        }
      } else if (st === "air") {
        bvy += G * dt; bx += bvx * dt; by += bvy * dt;
        var hx = SXw + hk.x, hy = SYw + hk.y - ls, dx = bx - hx, dy = by - hy, lx = dx * c + dy * s2, ly = -dx * s2 + dy * c;
        var Q0 = fr(H0.h, H0.ps, lx, ly), Q1 = fr(H1.h, H1.ps, lx, ly), fvx = (Q0.x - Q1.x) / dt, fvy = (Q0.y - Q1.y) / dt;
        var vrx = bvx - fvx, vry = bvy - fvy, vlx = vrx * c + vry * s2, vly = -vrx * s2 + vry * c, hit = false;
        if (Math.abs(lx) <= 0.95 * ph && ly >= lyR && ly < lyR + rb && vly > 0) {
          ly = lyR; vly = -0.45 * vly; vlx *= 0.85; hit = true;
          if (Math.abs(vly) < 45 * scl) { st = "pan"; sx = lx; vsx = vlx; back++; }
        }
        [-ph, ph].forEach(function (ex) {
          var ey = ls - 6, ddx = lx - ex, ddy = ly - ey, d = Math.hypot(ddx, ddy);
          if (d < rb && d > 0) { var nx = ddx / d, ny = ddy / d, vn = vlx * nx + vly * ny; lx = ex + nx * rb; ly = ey + ny * rb; if (vn < 0) { vlx -= 1.5 * vn * nx; vly -= 1.5 * vn * ny; } hit = true; rim++; }
        });
        if (hit) { var W0 = fr(H0.h, H0.ps, lx, ly); bx = W0.x; by = W0.y; bvx = fvx + vlx * c - vly * s2; bvy = fvy + vlx * s2 + vly * c; }
        if (lx < -ph - 0.7 * rb && ly > lyR - 0.6 * rb) { st = "gone"; clr = { t: t, x: bx, y: by, vx: Math.min(bvx, -40 * scl), vy: bvy }; }
        else if (lx > ph + 0.7 * rb && ly > lyR - 0.6 * rb) return null;
      }
      SX.push(sx); BX.push(bx); BY.push(by);
      if (st === "gone" && t > clr.t + 0.6) break;
    }
    if (!clr || clr.t > 3) return null;
    return { dt: dt, A: A, PS: PS, WR: WR, SX: SX, BX: BX, BY: BY, tStop: tStop, tSep: tSep, clr: clr, back: back, rim: rim };
  }
  function buildDump() {
    // the ball should be thrown clear in one go, bouncing off the dish, not land back in the pan and roll out
    var r = null, any = null, q, k;
    for (q = 0; q <= 40 && !r; q++) { k = 0.15 + q * 0.1; var o = dumpSim(k); if (o && small && -o.clr.vx < 300 * scl) continue; if (o && o.back === 0 && (!any || o.rim < any.rim)) any = o; if (o && o.back === 0 && o.rim === 0 && o.clr.t < 2.2) r = o; }
    if (!r) r = any || dumpSim(3);
    var cl = r.clr, Hdrop = (small ? 0.95 : 1.9) * H, yLand = cl.y + Hdrop, i;
    var tl = (-cl.vy + Math.sqrt(cl.vy * cl.vy + 2 * G * Hdrop)) / G, vE = -Math.min(Math.abs(cl.vx), (small ? 48 : 28) * scl), tau = 0.3;
    // the throw must carry the ball past the platform's left end (and clear of it) before it drops below the platform top
    var xEdge = SXw + SG.cx - SG.pl - 1.7 * rb, uG = (-cl.vy + Math.sqrt(cl.vy * cl.vy + 2 * G * Math.max(1, SYw + SG.pTop - rb - cl.y))) / G, vcap = (small ? 48 : 28) * scl;
    while (cl.x + vE * uG + (cl.vx - vE) * tau * (1 - Math.exp(-uG / tau)) > xEdge && vcap < 500 * scl) { vcap += 6 * scl; vE = -vcap; }
    // the throw's sideways speed bleeds off in the fall, so the ball drops near-vertically into the frame
    var fx = function (u) { return cl.x + vE * u + (cl.vx - vE) * tau * (1 - Math.exp(-u / tau)); };
    var xLand = fx(tl), vxL = vE + (cl.vx - vE) * Math.exp(-tl / tau), vyL = cl.vy + G * tl, landR = 1.2 * rb, vxB = vxL * 0.8, th = 0.08, hB, vyB, tUp;
    for (i = 0; i < 4; i++) {
      hB = GC.gap + GC.L * (1 - Math.cos(th)); vyB = Math.sqrt(2 * G * hB); tUp = vyB / G;
      vxB = -Math.min(Math.abs(vxB), Math.max(0, landR - 0.6 * rb) / tUp);
      th = Math.asin(clamp((landR + vxB * tUp) / GC.L, 0.02, 0.5));
    }
    var capX = xLand + vxB * tUp;
    CXo = xLand - (GC.piv[4] + landR); CYo = yLand + rb - GC.yb;
    var yBar = CYo + GC.barY, uB = (-cl.vy + Math.sqrt(Math.max(0, cl.vy * cl.vy + 2 * G * (yBar - cl.y)))) / G, drift = Math.max(0, fx(Math.min(uB, tl)) - xLand);
    GC.po = small ? 2.2 : Math.max(1.95, (landR + drift + rb + clamp(rb * 0.2, 5, 11) + 9) / rb); GC.ov = small ? 0.7 : 0.8; GC.extR = 0;
    var tLand = cl.t + tl, tCap = tLand + tUp;
    DP = { dt: r.dt, A: r.A, PS: r.PS, WR: r.WR, SX: r.SX, BX: r.BX, BY: r.BY, tStop: r.tStop, tSep: r.tSep, clr: cl, xLand: xLand, yLand: yLand, tLand: tLand, vyL: vyL, vE: vE, tau: tau,
      vxB: vxB, vyB: vyB, eB: vyB / vyL, capX: capX, tCap: tCap, thCap: th, omCap: vxB / (GC.L * Math.cos(th)), tEnd: tCap + 1.2 };
  }
  function dumpBall(t) {
    var D = DP, u;
    if (t < D.tSep) return null;
    if (t < D.clr.t) return { x: samp(D.BX, D.dt, t), y: samp(D.BY, D.dt, t) };
    if (t < D.tLand) { u = t - D.clr.t; return { x: D.clr.x + D.vE * u + (D.clr.vx - D.vE) * D.tau * (1 - Math.exp(-u / D.tau)), y: D.clr.y + D.clr.vy * u + 0.5 * G * u * u }; }
    if (t < D.tCap) { u = t - D.tLand; return { x: D.xLand + D.vxB * u, y: D.yLand - D.vyB * u + 0.5 * G * u * u }; }
    return { x: D.capX, y: D.yLand - D.vyB * D.vyB / (2 * G) };
  }

  /* ---------- layout ---------- */
  var DPRMAX = 3, QL = 0;
  function sizeCanvases() {
    dpr = DPRQ ? +DPRQ : Math.min(window.devicePixelRatio || 1, DPRMAX);
    var obj = OB && window.Objects3.ready();
    [cv, cvb].forEach(function (c) { var idle = obj && c === cv; c.width = idle ? 1 : Math.round(W * dpr); c.height = idle ? 1 : Math.round(H * dpr); });
    [ctx, ctxB, ballTmpX, blurX].forEach(function (x) { x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; });
    sprites = {}; parts = {};
    if (GL3) window.Ground.size(W, H, Math.min(dpr, [2, 1.5, 1][QL]));
    if (OB) window.Objects3.size(W, H, Math.min(dpr, [2.5, 2, 1.5][QL]));
  }

  /* ---------- depth. z = 0 is the ball's plane, so layout, physics and hit testing never see any of this; everything in
     front of it or behind it is projected toward one eye, which leans with the camera and the pointer. ---------- */
  var PF = 1000, HZ = 0.44, EX = 0, EY = 0, eVX = 0, eVY = 0, eCx = null, ptr = { x: 0, y: 0 };
  function eyeY() { return ST.cy + (HZ - 0.5) * H / ST.z + EY; }
  function pj(x, y, z, ox, oy) { var k = PF / (PF + z), vx = ST.cx + EX - ox, vy = eyeY() - oy; return { x: vx + (x - vx) * k, y: vy + (y - vy) * k, k: k }; }
  function eyeStep(dt) {
    if (reduce || dt <= 0) return;
    var v = eCx === null ? 0 : clamp((ST.cx - eCx) / dt, -1.4 * W, 1.4 * W), w = 2.6; eCx = ST.cx;
    var tx = 0.09 * v + ptr.x * 0.1 * W + 0.02 * W * Math.sin(tPulse * 0.31), ty = ptr.y * 0.03 * H + 0.006 * H * Math.sin(tPulse * 0.23 + 1);
    eVX += (w * w * (tx - EX) - 2 * w * eVX) * dt; EX += eVX * dt; eVY += (w * w * (ty - EY) - 2 * w * eVY) * dt; EY += eVY * dt;
  }
  window.addEventListener("pointermove", function (e) { if (e.pointerType === "mouse") { ptr.x = e.clientX / W * 2 - 1; ptr.y = e.clientY / H * 2 - 1; } });
  function quad(a, b, c, d) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); }
  function edge(a, b, col, w) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  function drawBox(x0, x1, yT, h, d, ox, oy, inlay) {
    var A = pj(x0, yT, -d, ox, oy), B1 = pj(x1, yT, -d, ox, oy), C1 = pj(x1, yT, d, ox, oy), D1 = pj(x0, yT, d, ox, oy);
    var a = pj(x0, yT + h, -d, ox, oy), b = pj(x1, yT + h, -d, ox, oy), c = pj(x1, yT + h, d, ox, oy), e = pj(x0, yT + h, d, ox, oy), vx = ST.cx + EX - ox, gr;
    if (vx < x0) { quad(A, D1, e, a); ctx.fillStyle = "#23282c"; ctx.fill(); edge(A, D1, "rgba(226,232,236,.3)", 1); }
    if (vx > x1) { quad(B1, C1, c, b); ctx.fillStyle = "#0b0d0e"; ctx.fill(); edge(B1, C1, "rgba(226,232,236,.18)", 1); }
    if (A.y > D1.y) {
      gr = ctx.createLinearGradient(A.x, D1.y, B1.x * 0.4 + A.x * 0.6, A.y); gr.addColorStop(0, "#191d20"); gr.addColorStop(0.55, "#353b40"); gr.addColorStop(1, "#23282b");
      quad(A, B1, C1, D1); ctx.fillStyle = gr; ctx.fill(); edge(D1, C1, "rgba(226,232,236,.16)", 1);
    }
    gr = ctx.createLinearGradient(0, A.y, 0, a.y); gr.addColorStop(0, "#30363b"); gr.addColorStop(0.45, "#1b1f22"); gr.addColorStop(1, "#0d0f10");
    quad(A, B1, b, a); ctx.fillStyle = gr; ctx.fill(); edge(A, B1, "rgba(232,238,242,.5)", 1.2);
    if (inlay) { ctx.save(); ctx.shadowColor = "rgba(182,255,42,.55)"; ctx.shadowBlur = 8; ctx.fillStyle = "rgba(182,255,42,.85)"; ctx.fillRect(A.x + 18, A.y + (a.y - A.y) * 0.5, B1.x - A.x - 36, 2); ctx.restore(); }
  }
  var cardA = $("#cardA"), cardB = $("#cardB"), cardC = $("#cardC"), twoH = $("#twoH");
  function layout() {
    W = stage.clientWidth; H = stage.clientHeight;
    sizeCanvases();
    small = W < 700; var i;
    rb = clamp(W * (small ? 0.056 : 0.04), 18, 50); scl = H / 720; G = 1150 * scl; Gf = G;
    xA = W * (small ? 0.26 : 0.3); floorY = H * (small ? 0.75 : 0.77); camDY = floorY - H * (small ? 0.72 : 0.74); HS = small ? 0.7 : 1;
    dsp = W * (small ? 1.1 : 0.92); sig = (small ? 0.16 : 0.14) * dsp;
    for (i = 0; i < 7; i++) CP[i] = W + xA + i * dsp;
    for (i = 0; i < 6; i++) bumpC[i] = CP[i] + dsp / 2;
    Lr = Math.max(0.85 * W, 0.65 * H); rampS = CP[6] + 0.1 * W; rampE = rampS + Lr; Dd = Math.min(0.62 * H, 0.5 * Lr); Rr = -0.2 * H;
    SG = { cx: W / 2, half: W / 2 - xA, beamY: H * (small ? 0.48 : 0.41), str: H * (small ? 0.28 : 0.275), ph: rb * 2.6, bottom: H * (small ? 0.89 : 0.865) };
    SG.pl = small ? W / 2 : SG.half + 1.15 * SG.ph; SG.pTop = SG.bottom + 23;
    var gBot = gTop.offsetTop + gTop.offsetHeight;
    GG = mkGeom(W / 2, Math.max(gBot + H * (small ? 0.08 : 0.06), H * 0.3), floorY - BASEH, 0.55, W);
    ctText.style.left = small ? "var(--pad)" : (W * 0.55) + "px"; ctText.style.top = small ? "" : (H * 0.32) + "px";
    if (small) {
      var ch0 = $("h2", ctText); if (!ch0.dataset.fs) ch0.dataset.fs = ch0.style.fontSize; ch0.style.fontSize = ch0.dataset.fs; ch0.style.whiteSpace = "nowrap";
      var room0 = W - 2 * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--pad")) || 24), cf0 = parseFloat(getComputedStyle(ch0).fontSize);
      if (ch0.scrollWidth > room0) ch0.style.fontSize = Math.floor(cf0 * room0 / ch0.scrollWidth) + "px";
    }
    var ctBot = small ? ctText.offsetTop + ctText.offsetHeight : 0;
    GC = small ? mkGeom(W * 0.5, Math.max(ctBot + H * 0.04, H * 0.47), H * 0.93, 1.6, W) : mkGeom(W * 0.3, H * 0.245, H * 0.82, 2.0, W);
    C.cap = GG.maxA + 0.06; C2.cap = GC.maxA + 0.06; C2.k = 10;
    buildLaunch(); buildDump();
    PF = 1.4 * H; HZ = small ? 0.46 : 0.44; eCx = null;
    if (GL3) {
      var hx0 = -3 * W, hx1 = rampE + BK.len, hs = Math.max(4, (hx1 - hx0) / (window.Ground.maxHeights() - 2)), hn = Math.ceil((hx1 - hx0) / hs) + 1, ha = new Float32Array(hn);
      for (i = 0; i < hn; i++) ha[i] = terrH(hx0 + i * hs);
      window.Ground.heights(0, ha, hx0, hs);
      placeLands();
    }
    if (!small) {
      // the closing line sits clear of the final cradle's right post, and shrinks to fit if it must
      var ch = $("h2", ctText), cl0 = Math.max(W * 0.55, GC.piv[4] + (GC.po + 0.25) * rb + 0.035 * W); ctText.style.left = cl0 + "px"; if (!ch.dataset.fs) ch.dataset.fs = ch.style.fontSize; ch.style.fontSize = ch.dataset.fs;
      var cf = parseFloat(getComputedStyle(ch).fontSize), room = W - cl0 - 84; ch.style.whiteSpace = "nowrap";
      if (ch.scrollWidth > room) ch.style.fontSize = Math.floor(cf * room / ch.scrollWidth) + "px";
    }
    var sc = reduce ? 0.5 : 1;
    DUR = [1, 1, 1, 1, 1, 1, LA.tEnd * sc, 1, 1, 1, DP.tEnd * sc]; setVin(0, CP[6]);
    ropeC = new Rope(GC.piv[4], GC.barY, GC.L - rb, 0, 0, 0); ropeG = C.gone[4] ? new Rope(GG.piv[4], GG.barY, GG.L - rb, 0, 0, 0) : null;
    panels.forEach(function (p, k) { p.style.left = (CP[k] - xA) + "px"; p.style.width = W + "px"; p.style.top = camDY + "px"; });
    placeRxn();
    var cw = small ? W * 0.84 : W * 0.195, cds = [cardA, cardB, cardC];
    cds.forEach(function (c) { c.style.width = cw + "px"; });
    twoH.parentNode.style.setProperty("top", "20vh");
    if (small) {
      // phones: the block sits low, ending just above the resting ball
      var block = cds.reduce(function (n, c) { return n + c.offsetHeight + 8; }, twoH.offsetHeight + 6);
      var low = floorY - tH(CP[6]) - 2 * rb - camDY - 14 - block;
      twoH.parentNode.style.setProperty("top", Math.max(twoH.parentNode.offsetTop, low) + "px", "important");
      var top = twoH.parentNode.offsetTop + twoH.offsetHeight + 14;
      cds.forEach(function (c) { c.style.left = W * 0.08 + "px"; c.style.top = top + "px"; top += c.offsetHeight + 8; });
    } else {
      var mh = 0; cds.forEach(function (c) { c.style.minHeight = ""; mh = Math.max(mh, c.offsetHeight); });
      cds.forEach(function (c, k) { c.style.minHeight = mh + "px"; c.style.left = W * (0.3 + 0.2225 * k) + "px"; c.style.top = H * 0.16 + "px"; });
    }
    [[vScale, SXw, SYw], [vContact, CXo, CYo]].forEach(function (a) { a[0].style.left = a[1] + "px"; a[0].style.top = a[2] + "px"; a[0].style.width = W + "px"; a[0].style.height = H + "px"; });
    SW.L.hx = null; SW.R.hx = null;
  }

  // the scale stands on a mountaintop with a cliff at its left end, where the ball is thrown off; the last cradle stands on the valley floor
  var LS = null, LC = null;
  function placeLands() {
    var a = SG.cx - SG.pl + SXw - 0.1 * rb, b = SG.cx + SG.pl + SXw + 0.6 * rb, cb = onBase(GC, CXo, CYo), n = 1400, st = 4 * W / n, A = new Float32Array(n), B = new Float32Array(n), i, x, t, y = 0;
    for (i = 0; i < n; i++) {
      x = SXw - 1.5 * W + i * st; t = x - b;
      if (t > 0) A[i] = 0.1 * H * smooth(0, 0.3 * W, t) + 0.03 * H * Math.sin(t / (0.16 * W)) * smooth(0.1 * W, 0.5 * W, t);
      x = CXo - 1.5 * W + i * st; t = x > cb.x1 ? x - cb.x1 - 0.8 * rb : cb.x0 - 0.8 * rb - x;
      if (t > 0) B[i] = 0.12 * H * (1 - Math.cos(t / Math.max(0.11 * W, 0.19 * H))) * 0.5;
    }
    for (i = Math.floor((a - SXw + 1.5 * W) / st); i >= 0; i--) { t = a - (SXw - 1.5 * W + i * st); y -= st * 4.2 * smooth(0, 0.9 * rb, t); A[i] = Math.max(-2 * H, y); }
    window.Ground.heights(1, A, SXw - 1.5 * W, st); window.Ground.heights(2, B, CXo - 1.5 * W, st);
    LS = { i: 1, floorY: SYw + SG.pTop + BASEH, skew: 0.8, relief: 1, line: 0.35, base: { x0: a, x1: b - 0.6 * rb, d: 1.5 * rb } };
    LC = { i: 2, floorY: CYo + GC.yb + BASEH, skew: 0.34, relief: 1.25, line: 0.35, base: cb };
    LS.lipY = LS.floorY; LC.lipY = LC.floorY;
  }

  // Reaction mirrors action: white action top left, green reaction in the right column (as Your move / Our move on the
  // scale), set on the ball's own axis so the ball rolls through the words on its way to the next stop.
  function placeRxn() {
    var pad = parseFloat(getComputedStyle($(".act")).left) || 24, rx = W - pad - (small ? 12 : 40), lx = small ? pad : xA + rb + Math.max(18, 0.03 * W);
    var els = $$(".rxn"), hs = els.map(function (el) { return $("h3", el); }), wMax = 0, base;
    hs.forEach(function (h) { h.style.fontSize = ""; }); base = parseFloat(getComputedStyle(hs[0]).fontSize);
    els.forEach(function (el, k) { el.style.left = lx + "px"; el.style.width = (rx - lx) + "px"; el.style.maxWidth = "none"; wMax = Math.max(wMax, hs[k].scrollWidth); });
    var fs = Math.floor(base * Math.min(1, (rx - lx) / Math.max(1, wMax))); rxReach = (rx - xA) / dsp;
    els.forEach(function (el, k) {
      var h = hs[k], pk = +el.parentNode.dataset.i, x0 = CP[pk] - xA, top = floorY - 2 * rb, wx;
      h.style.fontSize = fs + "px";
      // never cross the horizon: the line sits clear of the highest ground under it and of the resting ball
      for (wx = x0 + lx; wx <= x0 + rx; wx += 4) top = Math.min(top, floorY - tH(wx) - (Math.abs(wx - CP[pk]) < 2 * rb ? 2 * rb : 0));
      el.style.top = (top - camDY - 0.8 * rb - (h.offsetTop + h.offsetHeight)) + "px";
    });
    placeOur();
  }
  function placeOur() { var yb = $("#youBox"); $("#ourBox").style.top = small ? (yb.offsetTop + yb.offsetHeight + 14) + "px" : yb.offsetTop + "px"; }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (W) placeRxn(); });

  /* ---------- scene state ---------- */
  var ST = { cx: 0, cy: 0, z: 1, bx: 0, by: 0, bvis: true, onT: false, haze: 1, onPan: null, tDump: -1, psiL: null,
    sc: { show: false, a: 0, wr: 1 }, c2: { show: false } };
  var SW = { L: { psi: 0, v: 0, hx: null }, R: { psi: 0, v: 0, hx: null } };

  function keepOn(s, x, y, mx, my, vw) {
    var sx = (x - s.cx) * s.z + W / 2, sy = (y - s.cy) * s.z + H / 2, k = rb * 1.2;
    s.cx += (softX(sx - (W - mx), k) - softX(mx - sx, k)) / s.z;
    s.cy += (vw === undefined ? 1 : vw) * (softX(sy - (H - my), k) - softX(my - sy, k)) / s.z;
  }
  function followY(by, y0) { var d = (by - y0) * 0.78; return H / 2 + (d > 0 ? H * Math.tanh(d / H) : -0.35 * H * Math.tanh(-d / (0.35 * H))); }
  function angForW(w) { for (var i = 0; i < 3; i++) if (w <= TW[i + 1] || i === 2) return lerp(AN[i], AN[i + 1], (w - TW[i]) / (TW[i + 1] - TW[i])); }
  function idleA() { return reduce ? 0 : 0.005 * Math.sin(tPulse * 1.25) + 0.0025 * Math.sin(tPulse * 2.1 + 1.3); }
  function launchAt(t) {
    var L = LA, c, u, on = true, pan = null, ka = 0;
    if (t <= L.tFlat) c = centerOn(L.x0 + L.vin * t + 0.5 * L.aF * t * t);
    else if (t <= L.tLip) c = centerOn(slideX(t - L.tFlat));
    else if (t <= L.tLand) { u = t - L.tLip; c = { x: L.xc + L.vx * u, y: L.yc + L.vy * u + 0.5 * G * u * u }; on = false; }
    else { u = t - L.tLand; var sxp = samp(L.bn.bx, L.bn.dt, u), lf = samp(L.bn.by, L.bn.dt, u); c = { x: L.xRest + sxp, y: L.yRest + lf }; on = false; pan = { sx: sxp, lift: lf }; ka = -0.07 * clamp(L.vyL / (900 * scl), 0.6, 1.5) * Math.exp(-3.4 * u) * Math.sin(7 * u); }
    var tb = L.tLip - 0.35, xb = tb <= L.tFlat ? L.x0 : centerOn(slideX(tb - L.tFlat)).x;
    var w = t >= L.tLand ? 1 : sm5((c.x - xb) / (L.xRest - xb));
    var sceneC = { x: SXw + W / 2, y: SYw + H / 2 }, fx = c.x - xA + W / 2, fy = followY(c.y, floorY - rb) + camDY;
    var kk = t > L.tLand ? 0.0035 * L.vyL * Math.exp(-13 * (t - L.tLand)) * Math.sin(38 * (t - L.tLand)) : 0;
    return { c: c, on: on, pan: pan, ka: ka, w: w, cx: lerp(fx, sceneC.x, smooth(L.tLand - 0.05, L.tLand + 0.9, t)), cy: lerp(fy, sceneC.y, w) + kk, z: 1 - 0.06 * Math.sin(PI * w) };
  }
  function dumpCam(t) {
    var D = DP, c = dumpBall(t), wx = 0, wy = 0, ct = D.clr.t;
    if (t >= D.tLand) { wx = 1; wy = 1; }
    else if (t > ct - 0.15) { wx = eio((t - ct + 0.15) / (D.tLand - ct + 0.15)); if (c && t > ct) wy = sm5((c.y - D.clr.y) / (D.yLand - D.clr.y)); }
    var sceneC = { x: SXw + W / 2, y: SYw + H / 2 }, cradleC = { x: CXo + W / 2, y: CYo + H / 2 };
    var kk = t > D.tLand ? 0.003 * D.vyL * Math.exp(-14 * (t - D.tLand)) * Math.sin(40 * (t - D.tLand)) : 0;
    return { c: c, wv: wy, cx: lerp(sceneC.x, cradleC.x, wx), cy: lerp(sceneC.y, cradleC.y, wy) + kk, z: 1 - 0.05 * Math.sin(PI * wy) };
  }
  // a camera operator, not a rig: average the planned framing over a short window so it never snaps
  var KER = [-2, -1, 0, 1, 2], KW = [1, 4, 6, 4, 1];
  function smoothCam(fn, t, D, sig) {
    var sc = sig * Math.min(1, t / 0.4, (D - t) / 0.4), i, ax = 0, ay = 0, az = 0, o;
    if (sc < 0.004) { o = fn(t); return { cx: o.cx, cy: o.cy, z: o.z }; }
    for (i = 0; i < 5; i++) { o = fn(clamp(t + KER[i] * sc, 0, D)); ax += o.cx * KW[i]; ay += o.cy * KW[i]; az += o.z * KW[i]; }
    return { cx: ax / 16, cy: ay / 16, z: az / 16 };
  }
  function evalP(Pq, inCine) {
    var s = ST, sc = s.sc, t, c, k;
    sc.show = false; sc.a = 0; sc.wr = TW[0]; s.z = 1; s.onT = false; s.bvis = true; s.haze = 1; s.onPan = null; s.tDump = -1; s.psiL = null; s.c2.show = false; s.solo = 0;
    var sceneC = { x: SXw + W / 2, y: SYw + H / 2 }, rest = floorY - rb, zq = zoneOf(Pq);
    if (inCine && Pq < 7) {
      t = (Pq - 6) * DUR[6] / (reduce ? 0.5 : 1); var o = launchAt(t), cm = smoothCam(launchAt, t, LA.tEnd, 0.07);
      sc.show = true; c = o.c; s.onT = o.on; s.bx = c.x; s.by = c.y; s.cx = cm.cx; s.cy = cm.cy; s.z = cm.z;
      if (o.pan) { s.onPan = o.pan; sc.a = o.ka + idleA() * smooth(0, 1.2, t - LA.tLand); }
      s.haze = 0.5 + 0.5 * smooth(LA.tLip - 0.2, LA.tLand, t);
      keepOn(s, c.x, c.y, rb * 2.2, rb * 1.6 + H * 0.04);
    } else if (inCine || zq === 2) {
      var D = DP; t = inCine ? (Pq - 10) * DUR[10] / (reduce ? 0.5 : 1) : D.tEnd; s.tDump = t; sc.show = true;
      var ti = clamp(t, 0, D.A.length * D.dt - D.dt);
      sc.a = samp(D.A, D.dt, ti) + idleA() * (1 - smooth(0, 0.3, t)); sc.wr = samp(D.WR, D.dt, ti); s.psiL = samp(D.PS, D.dt, ti);
      var dc = dumpCam(t), cm2 = smoothCam(dumpCam, t, D.tEnd, 0.06); c = dc.c;
      if (!c) s.onPan = { sx: samp(D.SX, D.dt, ti), lift: 0 }; else { s.bx = c.x; s.by = c.y; }
      s.cx = cm2.cx; s.cy = cm2.cy; s.z = cm2.z; s.solo = dc.wv;
      if (t > D.tStop) { var ts = t - D.tStop; s.cy += 5 * scl * Math.exp(-11 * ts) * Math.sin(58 * ts); }
      if (c) keepOn(s, c.x, c.y, rb * 2.2, rb * 2.2 + H * 0.08, 1 - dc.wv);
      s.c2.show = t > D.tSep;
    } else if (zq === 0) {
      c = centerOn(stationX(Pq));
      s.bx = c.x; s.by = c.y; s.onT = true; s.cx = stationX(Pq) - xA + W / 2; s.cy = H / 2 + camDY + 0.3 * (c.y - rest);
    } else {
      var q = clamp(Pq, 7, 10); k = Math.min(2, Math.floor(q - 7)); var f = q - 7 - k;
      var f2 = smooth(0.2, 0.8, f);
      sc.show = true; sc.wr = lerp(TW[k], TW[k + 1], f2); sc.a = lerp(AN[k], AN[k + 1], f2) + idleA();
      if (Pq > 10) { sc.wr *= 1 + 0.25 * (Pq - 10); sc.a += 0.12 * (Pq - 10); }
      if (Pq < 7) sc.a -= 0.1 * (7 - Pq);
      s.onPan = { sx: 0, lift: 0 }; s.cx = sceneC.x; s.cy = sceneC.y;
    }
    if (Pq >= 10.98 && !(inCine && Pq < 7)) s.c2.show = true;
    return s;
  }

  function evalGate(t) {
    var g = GF, s = ST, c;
    t = Math.min(t, g.tAir); c = { x: samp(g.xs, g.dt, t), y: samp(g.ys, g.dt, t) };
    s.bx = c.x; s.by = c.y; s.bvis = true; s.onT = true; s.z = 1; s.haze = 1; s.sc.show = false; s.c2.show = false; s.onPan = null;
    var w = clamp((c.x - g.x0) / (CP[0] - g.x0), 0, 1);
    s.cx = W / 2 + (CP[0] - xA) * E3(w); s.cy = H / 2 + camDY * E3(w);
    return w;
  }

  /* ---------- site timeline. The ball is a real ball on the track. Scroll or drag pushes it, never past a gentle top speed.
     Hills and dips act on it with gravity: it runs through a dip without stopping, slows over a hill, and can hop off a
     crest and bounce on the way down. On the flat around each stop, a ball left to itself brakes into the stop the way a
     rolling ball loses speed. Pushing on past the last stop plays the next moment. ---------- */
  var X = 0, V = 0, A = 0, tau = 0, tauS = 0, Tg = 0, ctl = "rest", zone = 0, Pr = 0, P = 0, cine = null, needFresh = false;
  var lastIn = -9, lastDir = 0, touching = false, vPr = 0, PrPrev = 0, edgePush = 0, vCap = 1.15;
  var ZL = [[0, 6], [7, 10], [11, 11]], VIN = 1.0, KTR = 9, AMAX = 1.9, ABRK = 2.4, AMIN = 0.4, CFLAT = 1.4, CLO = 0.25, VMAX = 1.8;
  var RW = 2 * PI / 2.6;
  var FLG = 1.3;
  function rockAmp() { return (small ? 0.22 : 0.16) * rb / dsp; }
  function inWell(e, v, te, tv) { if (zone === 0 && !reduce) return (e * v >= 0 && Math.sqrt(e * e + v * v / (RW * RW)) < 2.2 * rockAmp()) || (Math.abs(e) < 0.0015 && Math.abs(v) < 0.012); return Math.abs(e) < te && Math.abs(v) < tv; }
  var eng = 0, pend = 0, vtg = 0, rockT = 0, NOIN = { eng: 0, trk: 0, vt: 0 };
  var B = { x: 0, v: 0, a: 0, air: false, ax: 0, ay: 0, avx: 0, avy: 0, ent: false, dir: 1, hit: 0 };
  var CF = { on: false, x: 0, y: 0, vx: 0, vy: 0 };
  function clk() { return MAN ? tSim : performance.now() / 1000; }
  function zoneOf(x) { return x <= 6.5 ? 0 : x <= 10.5 ? 1 : 2; }
  function stationX(p) { return CP[0] + p * dsp; }
  // gravity along the ball-centre path, as an acceleration of the contact point's x (px/s^2)
  function gAcc(x, xd) {
    var e = 1.5, c0 = centerOn(x - e), c1 = centerOn(x), c2 = centerOn(x + e);
    var tx = (c2.x - c0.x) / (2 * e), ty = (c2.y - c0.y) / (2 * e), qx = (c2.x - 2 * c1.x + c0.x) / (e * e), qy = (c2.y - 2 * c1.y + c0.y) / (e * e), t2 = tx * tx + ty * ty;
    return { a: ((5 / 7) * G * ty - (tx * qx + ty * qy) * xd * xd) / t2, tx: tx, ty: ty, qx: qx, qy: qy, t2: t2, c: c1 };
  }
  // the hand and the ground: push from the input, rolling resistance, and braking into a stop (station units/s^2)
  function ctlAcc(o, z, inp) {
    var x = o.x, v = o.v, a = 0, fr = 1 - smooth(0.05, 0.3, inp.eng), lo = ZL[z][0], hi = ZL[z][1];
    if (inp.trk && !o.air) { a += inp.trk * (inp.vt - v); if (z === 0) { var hx = stationX(x); a += (5 / 7) * G * (tH(hx + 1) - tH(hx - 1)) / 2 / dsp; } }
    if (fr > 0 && !o.air) {
      var mv = Math.abs(v) > 0.03, n = z === 0 ? clamp(Math.round(x), 0, 6) : z === 1 ? clamp(mv ? (v > 0 ? Math.ceil(x - 0.004) : Math.floor(x + 0.004)) : Math.round(x), 7, 10) : 11;
      var dx = n - x, ad = Math.abs(dx), dir = mv ? (v > 0 ? 1 : -1) : (dx > 0 ? 1 : -1), sp = Math.abs(v), wx = stationX(x);
      var gs = z === 0 ? -(5 / 7) * G * (tH(wx + 1) - tH(wx - 1)) / 2 / dsp : 0, ends = z > 0 || x < 0 || x > 6;
      // the backstop: once a free ball is within a third of a stop and heading for it, it brakes to rest exactly there
      if ((ends || ad < (z === 0 ? 0.42 : 0.32)) && dx * dir > 0 && !(o.ent && v > 0)) {
        if (ad < 0.0015 && sp < 0.012) a -= 8 * v * fr;
        else if (z === 0 && !ends) {
          // ease into the stop: follow a speed that falls in proportion to the distance left, so the slide ends as a smooth curve the rock can pick up
          var vp = 1.6 * rockAmp() * RW, vd = Math.sqrt(12 * ad * ad + vp * vp), tw = 8 * (vd - sp) - 12 * ad * sp / vd;
          if (tw > 0) tw = Math.min(tw, 1.4 * AMIN); else tw = -Math.min(Math.max(-tw, 0.7 * Math.max(0, sp * sp - vp * vp) / (2 * ad)), 8);
          a += dir * tw * fr;
        }
        else if (sp >= Math.sqrt(2 * AMIN * ad)) a -= dir * Math.min(Math.max(sp * sp / (2 * ad), CLO * sp), 8) * fr;
        else a += dir * 1.4 * AMIN * fr;
        a -= gs * fr;
      } else if (ends || ad < 0.2) {
        if (o.ent && v > 0) a -= CLO * v * fr;
        else if (ad < 0.0015 && sp < 0.012) a -= 8 * v * fr;
        else a -= (v > 0 ? 1 : -1) * Math.max(CFLAT * sp, 0.7) * fr;
      } else {
        a -= 0.06 * v * fr;
        // gravity never parks the ball: it runs on through a dip, and a slow ball on a hill goes the way the hill leans
        var i = Math.floor(x), vp = v * dsp, hh = tH(wx);
        if (BAMP[i] < 0 && 0.7 * vp * vp + G * hh < G * 3 * scl) a += (o.dir * 0.6 + Math.max(0, -gs * o.dir) * o.dir) * fr;
        else if (sp < 0.04) a += (Math.abs(gs) > 0.02 ? (gs > 0 ? 0.3 : -0.3) : o.dir * 0.3) * fr;
      }
    }
    if (x > hi) a -= 60 * (x - hi) + 6 * Math.max(0, v);
    if (x < lo && !o.ent) a += 40 * (lo - x) - 6 * Math.min(0, v);
    return a;
  }
  function physStep(o, h, z, inp) {
    var ca = ctlAcc(o, z, inp);
    o.a += (ca - o.a) * (1 - Math.exp(-h * 22));
    if (z !== 0) { o.v = clamp(o.v + o.a * h, -VMAX, VMAX); o.x += o.v * h; }
    else if (!o.air) {
      var x = CP[0] + o.x * dsp, xd = o.v * dsp, g = gAcc(x, xd), xdd = g.a + o.a * dsp;
      var ax = g.qx * xd * xd + g.tx * xdd, ay = g.qy * xd * xd + g.ty * xdd, tn = Math.sqrt(g.t2), N = (ax * g.ty - ay * g.tx) / tn + G * g.tx / tn;
      if (N < -0.02 * G && Math.abs(xd) > 30 * scl) { o.air = true; o.ax = g.c.x; o.ay = g.c.y; o.avx = g.tx * xd; o.avy = g.ty * xd; }
      else { xd = clamp(xd + xdd * h, -VMAX * dsp, VMAX * dsp); o.x += xd * h / dsp; o.v = xd / dsp; }
    }
    if (z === 0 && o.air) {
      o.avy += G * h; o.ax += o.avx * h; o.ay += o.avy * h;
      var xc = o.ax, k; for (k = 0; k < 3; k++) xc += o.ax - centerOn(xc).x;
      var cc = centerOn(xc); o.x = (xc - CP[0]) / dsp; o.v = o.avx / dsp;
      if (o.ay >= cc.y) {
        var p0 = centerOn(xc - 1.5), p1 = centerOn(xc + 1.5), tx = (p1.x - p0.x) / 3, ty = (p1.y - p0.y) / 3, tl = Math.hypot(tx, ty), ux = tx / tl, uy = ty / tl;
        var vt = o.avx * ux + o.avy * uy, vn = o.avx * uy - o.avy * ux;
        o.ay = cc.y;
        if (vn < 0) {
          vn = -0.32 * vn; vt *= 0.94;
          if (vn < 70 * scl) { o.air = false; o.v = vt / tl / dsp; }
          else { o.avx = vt * ux + vn * uy; o.avy = vt * uy - vn * ux; o.hit = Math.max(o.hit, vn); }
        }
      }
    }
    if (z === 0) o.x = clamp(o.x, o.ent ? -4 : -0.35, 6.12);
    if (Math.abs(o.v) > 0.05) o.dir = o.v > 0 ? 1 : -1;
    if (o.ent && o.v < 0) o.ent = false;
  }
  // where would the ball come to rest if the visitor let go now?
  var predN = 0, predT = -9;
  function predictStop() {
    if (ctl === "gov") return predHold(Tg);
    if (ctl === "rest") return predHold(clamp(Math.round(X), 0, 6));
    if (tSim - predT < 0.05) return predN;
    var o = { x: X, v: V, a: A, air: B.air, ax: B.ax, ay: B.ay, avx: B.avx, avy: B.avy, ent: B.ent, dir: B.dir, hit: 0 }, i;
    o.v += pend;
    for (i = 0; i < 300; i++) { physStep(o, 1 / 60, 0, NOIN); if (!o.air && Math.abs(o.v) < 0.02 && Math.abs(o.x - Math.round(o.x)) < 0.03) break; }
    predT = tSim; return predHold(clamp(Math.round(o.x), 0, 6));
  }
  // the words follow where the ball is headed, and only once that has held for a moment
  var predRaw = 0, predSince = 0;
  function predHold(n) {
    if (n !== predRaw) { predRaw = n; predSince = tSim; }
    if (n !== predN && (tSim - predSince > 0.12 || ctl === "rest")) predN = n;
    return predN;
  }
  function inputTick(dir, amt) {
    lastIn = clk(); hideCue();
    var lo = ZL[zone][0], hi = ZL[zone][1];
    if (zone < 2 && dir > 0 && X > hi - 0.12) { edgePush += amt; if (edgePush > 1) { startCine(zone === 0 ? 6 : 10, 1); return false; } }
    else if (zone > 0 && dir < 0 && X < lo + 0.12) { edgePush += amt; if (edgePush > 1) { edgePush = 0; jump(zone === 1 ? 6 : 10); return false; } }
    else edgePush = Math.max(0, edgePush - amt * 0.5);
    if (dir !== lastDir) edgePush = 0;
    lastDir = dir; ctl = "free"; B.ent = false; return true;
  }
  function setVin(v, x0) {
    var v0 = LA.v0; v = clamp(v, 0.55 * v0, v0);
    LA.x0 = x0; LA.F = Math.max(4, rampS - x0); LA.vin = v; LA.aF = (v0 * v0 - v * v) / (2 * LA.F);
    LA.tFlat = 2 * LA.F / (v + v0); LA.tLip = LA.tFlat + LA.tc; LA.tLand = LA.tLip + LA.Tf; LA.tEnd = LA.tLand + LA.tTail;
    DUR[6] = LA.tEnd * (reduce ? 0.5 : 1);
  }
  function camLock() { return { x: stationX(X) - xA + W / 2, y: H / 2 + camDY + 0.3 * (ST.by - (floorY - rb)) }; }
  function startCine(k, dir) {
    var off = null;
    if (k === 6 && dir > 0) { setVin(Math.max(0, vPr) * dsp, stationX(Pr)); var l = camLock(); off = { x: ST.cx - l.x, y: ST.cy - l.y }; }
    else if (k === 6) setVin(0, CP[6]);
    cine = { k: k, dir: dir, t: dir > 0 ? 0 : DUR[k], off: off }; V = 0; A = 0; tau = 0; ctl = "cine"; needFresh = true; edgePush = 0; hideCue();
    B.air = false; B.ent = false; B.a = 0; pend = 0; eng = 0;
    if (td) td.dead = true;
  }
  function endCine(n) { cine = null; zone = zoneOf(n); X = Tg = n; V = 0; A = 0; rockT = 0; tau = 0; ctl = "rest"; needFresh = true; lastDir = 0; edgePush = 0; B.air = false; B.a = 0; setVin(0, CP[6]); }
  function tierStep(dir) {
    lastIn = clk(); hideCue(); needFresh = false;
    var n = Math.round(X) + dir;
    if (n > 10) { startCine(10, 1); return; }
    if (n < 7) { jump(6); return; }
    X = Tg = n; V = 0; A = 0; ctl = "rest"; B.air = false; pend = 0;
  }
  /* A wheel or trackpad scroll works like a swipe: one push rolls the ball one stop, however hard the push. A trackpad
     keeps sending events after the fingers lift; that fading tail is ignored. A fresh push, or a steady scroll that is
     not fading, earns the next stop once the ball is over the hill. */
  var WGT = 0.06, WG = { t: -9, L: 0, S: 0, dir: 0, acc: 0, used: false, at: -9, lo: 0 }, want = { dir: 0, until: -9 }, pendT = 0.07;
  function wheelPush(d, now) {
    var dir = d > 0 ? 1 : -1, m = Math.min(Math.abs(d), 240), gap = now - WG.t, need = zone === 2 ? 60 : 24;
    if (dir !== WG.dir && gap < 0.2 && m < 3) return 0;
    if (dir !== WG.dir || gap > 0.2) { if (WG.used || dir !== WG.dir || gap > 0.7) WG.acc = 0; WG.used = false; WG.L = WG.S = m; WG.dir = dir; }
    else {
      // L is the scroll rate now, S its average over the last half second: in a fading tail L always sits below S
      var g = Math.max(gap, 0.004), e = Math.exp(-g / WGT);
      WG.L = WG.L * e + m * (1 - e) * WGT / g; WG.S += (WG.L - WG.S) * (1 - Math.exp(-g / 0.5));
    }
    WG.t = now;
    var age = now - WG.at, fresh = 0;
    if (!WG.used) { WG.acc += m; if (WG.acc >= need) { WG.used = true; fresh = 1; } }
    else if (age < 0.2) WG.lo = Math.max(WG.lo, WG.L);
    else {
      if (age > 0.35 && WG.L > 1.8 * WG.lo + 8) fresh = 1;
      else if (age > 0.9 && WG.L > 0.92 * WG.S) fresh = 2;
      WG.lo = Math.min(WG.lo, WG.L);
    }
    if (fresh === 1) { WG.at = now; WG.lo = WG.L; }
    return fresh;
  }
  function wheelIn(d, at) {
    if (mode !== "site" || veilOn || !d) return;
    var now = at || clk(), gap = now - lastWheel, dir = d > 0 ? 1 : -1, f = wheelPush(d, now); lastWheel = now;
    if (needFresh) { if (gap > 0.22 || f === 1) needFresh = false; else return; }
    if (cine || touching) return;
    if (zone === 1) { if (f === 1) tierStep(dir); return; }
    lastIn = clk(); hideCue();
    if (zone === 0) { wheelDrive(d, dir, gap, f); return; }
    if (f) { want.dir = dir; want.until = clk() + 0.35; }
  }
  function takeWant() {
    if (!want.dir) return;
    if (clk() > want.until || cine || touching || zone !== 2) { want.dir = 0; return; }
    if (want.dir < 0) jump(10);
    want.dir = 0;
  }
  /* New ground is rolled for you: a scroll at the furthest stop reached rolls the ball into the next one. Behind it the
     scroll holds the ball the way a finger does, so the visitor can roam over everything already seen: it follows at a
     gentle top speed and rolls on by itself once the scroll stops. WH.left is the travel still owed to the scroll, in
     stops; anything past WOWE is dropped so a hard flick cannot queue up a long run. */
  var PACE = 2.0, WPX = 800, WTOP = 0.55, WOWE = 0.3, WH = { t: -9, left: 0, dir: 0, fromEnd: false, endAt: -1, acc: 0, seen: 0, roll: null };
  function wheelDrive(d, dir, gap, f) {
    var now = clk(), end = dir > 0 && X > WH.seen - 0.15;
    if (gap > 0.25 || dir !== WH.dir) { WH.acc = 0; WH.fromEnd = end; edgePush = 0; } else if (f) WH.fromEnd = end;
    if (dir !== WH.dir) WH.left = 0;
    WH.dir = dir; WH.acc += Math.abs(d);
    if (WH.roll !== null) { if (dir > 0) return; WH.roll = null; }
    if (B.ent && X < -0.45) return;
    if (!end) WH.endAt = -1; else if (WH.endAt < 0) WH.endAt = now;
    if (end) {
      // roaming up to the furthest stop never moves on by itself: it takes a new scroll, or a long one that stays there
      if ((WH.fromEnd || now - WH.endAt > 1.2) && WH.acc >= (WH.seen >= 6 ? 60 : 24)) rollOn();
      else { WH.left = Math.min(WH.left, Math.max(0, WH.seen - X)); WH.t = now; }
      return;
    }
    if (!inputTick(dir, Math.abs(d) / 240)) { WH.left = 0; return; }
    WH.left = clamp(WH.left + d / WPX, -WOWE, WOWE); WH.t = now; pend = 0;
  }
  function rollOn() {
    WH.left = 0; WH.fromEnd = false; WH.endAt = -1;
    if (B.air) return;
    if (WH.seen >= 6) { startCine(6, 1); return; }
    var n = WH.seen + 1, v; lastDir = 1; B.ent = false; WH.roll = n; v = aim(n, 1);
    if (v === null) { Tg = n; ctl = "gov"; vCap = 0.9; pend = 0; return; }
    ctl = "free"; pend = v - V; pendT = 0.12; eng = 1; tau = 0.8;
  }
  // roll a stand-in ball at a range of speeds and keep the one that settles on stop n nearest the wanted pace
  function aim(n, dir) {
    var best = null, bs = 1e9, goal = PACE * Math.abs(n - X), T = [], v, i, s;
    for (i = 0; i < 16; i++) T.push(tryRoll(n, dir, dir * (0.36 + 0.06 * i)));
    for (i = 0; i < 16; i++) {
      if (T[i] < 0) continue;
      s = Math.abs(T[i] - goal) + (i > 0 && T[i - 1] < 0 ? 0.35 : 0) + (i < 15 && T[i + 1] < 0 ? 0.35 : 0);
      if (s < bs) { bs = s; best = dir * (0.36 + 0.06 * i); }
    }
    return best;
  }
  function tryRoll(n, dir, v) {
    var o = { x: X, v: V, a: A, air: false, ax: 0, ay: 0, avx: 0, avy: 0, ent: false, dir: dir, hit: 0 }, p = v - V, inp = { eng: 1, trk: 0, vt: 0 }, h = 1 / 120, i, tk;
    for (i = 0; i < 540; i++) {
      inp.eng *= Math.exp(-h * 10);
      if (!o.air && p) { tk = p * (1 - Math.exp(-h / 0.12)); p -= tk; o.v += tk; }
      physStep(o, h, 0, inp);
      if ((o.x - n) * dir > -0.02) return Math.abs(o.v) < 0.4 && !o.air ? i * h : -1;
      if (i > 40 && o.v * dir < 0 && Math.abs(o.x - n) > 0.3) return -1;
    }
    return -1;
  }
  var lastWheel = -9, td = null;
  function touchStart(x, y) {
    if (mode !== "site" || cine || veilOn) return false;
    touching = true; needFresh = false; hideCue(); want.dir = 0; WH.left = 0; WH.roll = null;
    td = { x0: x, y0: y, ax: 0, last: 0, t: clk(), vel: 0 };
    return true;
  }
  function touchMove(x, y) {
    if (!td || td.dead) return;
    var dx = td.x0 - x, dy = td.y0 - y;
    if (!td.ax) { if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return; td.ax = Math.abs(dx) > Math.abs(dy) ? 1 : 2; }
    var d = td.ax === 1 ? dx : dy, step = d - td.last, now = clk(), dtm = Math.max(0.008, now - td.t); td.last = d; td.t = now;
    if (zone === 1) { if (!td.stepped && Math.abs(d) > 26) { td.stepped = true; tierStep(d > 0 ? 1 : -1); } return; }
    if (!inputTick(step >= 0 ? 1 : -1, Math.abs(step) / 70)) return;
    td.vel += (step / dtm - td.vel) * 0.5; td.mv = now;
  }
  function touchEnd() {
    if (!td) return; touching = false;
    if (zone === 1) { td = null; touching = false; return; }
    var dead = td.dead, fv = td.ax && clk() - (td.mv || 0) < 0.08 ? clamp(td.vel * 0.6 * FLG / dsp, -0.9, 0.9) : 0; td = null; if (dead || cine) return;
    lastIn = clk() - 0.2;
    // a flick hands its speed to the ball, the way a flicked page keeps scrolling
    if (fv * (V + pend) >= 0 && Math.abs(fv) > Math.abs(V + pend)) { pend += (fv - V - pend) * 0.9; eng = 1; }
  }
  function stepKey(dir) {
    if (mode !== "site" || cine || veilOn) return;
    needFresh = false; hideCue(); WH.roll = null;
    var lo = ZL[zone][0], hi = ZL[zone][1], base = ctl === "gov" ? Tg : Math.round(X), n = base + dir;
    if (n > hi) { if (zone < 2) startCine(zone === 0 ? 6 : 10, 1); return; }
    if (n < lo) { if (zone > 0) jump(zone === 1 ? 6 : 10); return; }
    if (zone === 1) { tierStep(dir); return; }
    Tg = n; ctl = "gov"; vCap = 1.15; lastDir = dir; B.air = false; B.ent = false; pend = 0;
  }
  function stepZone(dt) {
    var trk = 0;
    takeWant(); if (cine) return;
    if (zone === 0) {
      if (WH.roll !== null && (ctl === "rest" || (Math.abs(X - WH.roll) < 0.04 && Math.abs(V) < 0.25))) WH.roll = null;
      if (WH.roll === null && Math.abs(X - Math.round(X)) < 0.1) WH.seen = Math.max(WH.seen, clamp(Math.round(X), 0, 6));
    }
    if (ctl !== "rest") rockT = 0;
    if (td && td.ax) {
      if (clk() - (td.mv || 0) > 0.05) td.vel *= Math.exp(-dt * 12);
      vtg = clamp(td.vel * 0.6 * FLG / dsp, -VIN, VIN); trk = KTR; eng = 1; tau = vtg / VIN;
    } else if (ctl === "free" && zone === 0 && Math.abs(WH.left) > 0.004 && clk() - WH.t < 0.9) {
      vtg = clamp(WH.left * 5, -WTOP, WTOP); trk = KTR; eng = 1; tau = vtg / VIN; WH.left -= vtg * dt;
    } else { tau *= Math.exp(-dt * 7); eng *= Math.exp(-dt * 10); }
    if (pend && ctl === "rest") ctl = "free";
    if (ctl === "gov") {
      if (zone === 0 && !reduce) {
        // same law as a free ball: a speed that eases down to a gentle through-speed at the stop, captured by the rock as it crosses
        var dg = Tg - X, sg = dg >= 0 ? 1 : -1, vd = Math.min(vCap, Math.sqrt(4 * dg * dg + Math.pow(1.6 * rockAmp() * RW, 2))), pe = X - Tg;
        var ac = sg * clamp(20 * (vd - sg * V), -2.6, AMAX);
        A += (ac - A) * (1 - Math.exp(-dt * 12));
        V = clamp(V + A * dt, -vCap, vCap); X += V * dt;
        if (pe * (X - Tg) <= 0 && inWell(X - Tg, V, 0, 0)) { A = 0; ctl = "rest"; edgePush = 0; }
      } else {
        var w = 3.4; ac = clamp(w * w * (Tg - X) - 2 * w * V, -AMAX, AMAX);
        A += (ac - A) * (1 - Math.exp(-dt * 12));
        V = clamp(V + A * dt, -vCap, vCap); X += V * dt;
        if (inWell(X - Tg, V, 6e-4, 4e-3)) { A = 0; ctl = "rest"; edgePush = 0; }
      }
    } else if (ctl === "rest" && Math.abs(tau) < 0.015 && !trk) {
      A = 0;
      // at rest the ball never quite stops: one pendulum-like oscillator inherits the ball's own position and speed on arrival and swells to a small steady rock
      if (zone === 0 && !reduce) {
        var ra = rockAmp(), wr = RW, n0 = Math.round(X), e = X - n0, v = V, h2 = dt / 4, k, a2, fl = ra * 0.12, g;
        if (rockT === 0 && e * e + v * v / (wr * wr) < 1.2 * fl * 1.2 * fl) v = (v < 0 ? -1 : 1) * wr * Math.sqrt(Math.max(0, 1.44 * fl * fl - e * e));
        rockT += dt;
        for (k = 0; k < 4; k++) { a2 = Math.max(e * e + v * v / (wr * wr), 1e-12); g = Math.max(-3, 1 - fl * fl / a2); v += (-wr * wr * e - (2 / 3) * g * v) * h2; e += v * h2; }
        X = n0 + e; V = v;
      } else { X = Math.round(X); V = 0; }
    }
    else {
      ctl = "free"; B.x = X; B.v = V; B.a = A;
      var n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n, i, inp = { eng: eng, trk: trk, vt: vtg };
      if (pend && !B.air) { var tk = pend * (1 - Math.exp(-dt / pendT)); if (Math.abs(pend) < 0.004) tk = pend; pend -= tk; B.v = clamp(B.v + tk, -VMAX, VMAX); }
      for (i = 0; i < n; i++) physStep(B, h, zone, inp);
      if (B.hit) { click(clamp(B.hit / (420 * scl), 0.15, 0.9)); B.hit = 0; }
      X = B.x; V = B.v; A = B.a;
      var nS = Math.round(X);
      if (!B.air && !B.ent && !trk && !pend && eng < 0.05 && inWell(X - nS, V, 0.0015, 0.012) && nS >= ZL[zone][0] && nS <= ZL[zone][1]) { A = 0; ctl = "rest"; edgePush = 0; }
    }
    tauS += (tau - tauS) * (1 - Math.exp(-dt * 6));
  }
  var veil = $("#veil"), veilOn = false;
  function setState(n) {
    predT = -9; predN = predRaw = clamp(n, 0, 6);
    zone = zoneOf(n); X = Tg = n; V = 0; A = 0; rockT = 0; tau = tauS = 0; ctl = "rest"; cine = null; lastDir = 0; edgePush = 0; setVin(0, CP[6]); Pr = P = PrPrev = n; vPr = 0;
    B.air = false; B.ent = false; B.a = 0; CF.on = false; pend = 0; eng = 0;
    SW.L.psi = SW.L.v = SW.R.psi = SW.R.v = 0; SW.L.hx = SW.R.hx = null; SP.init = false;
    if (n >= 11) capture(false); else if (captured) uncapture();
  }
  function jump(n) {
    if (mode !== "site" || veilOn) return;
    WH.roll = null; WH.left = 0;
    if (!cine && zoneOf(n) === zone) { Tg = n; ctl = "gov"; vCap = Math.max(1.15, Math.abs(n - X) * 0.6); lastDir = n > X ? 1 : -1; return; }
    veilOn = true; veil.classList.add("on"); hideCue();
    setTimeout(function () { setState(n); if (n > 0) gate.style.display = "none"; setTimeout(function () { veil.classList.remove("on"); veilOn = false; }, 90); }, 280);
  }

  /* final cradle: catch and release */
  function resetC2() { for (var i = 0; i < 5; i++) { C2.th[i] = 0; C2.om[i] = 0; C2.hold[i] = false; } }
  function capture(withVel) { captured = true; dropAll(C2); resetC2(); C2.gone[4] = false; C2.th[4] = withVel ? DP.thCap : 0; C2.om[4] = withVel ? DP.omCap : 0; capT = tSim; if (withVel) click(2.4); }
  function uncapture() { captured = false; dropAll(C2); resetC2(); C2.gone[4] = true; c2Clacks = 0; setOdo(0); if (ropeC) ropeC.set(0, 0, 0); }
  var capT = -9;
  C2.gone[4] = true;

  // a confirmed booking gives the last cradle one push
  window.addEventListener("eo:booked", function () { if (captured && !reduce) C2.om[0] = -Math.sqrt(2 * C2.k * (1 - Math.cos(Math.min(0.6, GC.maxA)))); });

  /* ---------- input ---------- */
  window.addEventListener("wheel", function (e) {
    e.preventDefault();
    var d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    d *= e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1;
    wheelIn(d, MAN ? 0 : e.timeStamp / 1000);
  }, { passive: false });
  window.addEventListener("keydown", function (e) {
    var k = e.key, dir = 0;
    if (k === "ArrowDown" || k === "ArrowRight" || k === "PageDown" || k === " ") dir = 1;
    else if (k === "ArrowUp" || k === "ArrowLeft" || k === "PageUp") dir = -1;
    else if (k === "Home") { e.preventDefault(); jump(0); return; } else if (k === "End") { e.preventDefault(); jump(11); return; }
    if (dir) { e.preventDefault(); stepKey(dir); }
  });
  var dotsEl = $("#dots"), dots = [];
  (function () { for (var i = 0; i < 12; i++) { var b = document.createElement("button"); b.setAttribute("aria-label", "Step " + (i + 1)); b.dataset.i = i; dotsEl.appendChild(b); dots.push(b); b.addEventListener("click", function () { jump(+this.dataset.i); }); } })();

  var scrollPid = null;
  function pDown(pid, cx, cy, ptype) {
    var w = toWorld(cx, cy), ok = false;
    if (mode === "gate") ok = grabDown(C, GG, 0, 0, w.x, w.y, pid);
    else if (mode === "site" && captured && !cine) ok = grabDown(C2, GC, CXo, CYo, w.x, w.y, pid);
    if (ok) return true;
    if (mode === "site" && ptype !== "mouse" && scrollPid === null && touchStart(cx, cy)) { scrollPid = pid; return true; }
    return false;
  }
  function pMove(pid, cx, cy, ptype) {
    var w = toWorld(cx, cy);
    if (grabMove(pid, w.x, w.y)) return;
    if (pid === scrollPid) { touchMove(cx, cy); return; }
    if (ptype === "mouse" && !anyDrag()) {
      var h = false;
      if (mode === "gate") h = hitBall(C, GG, 0, 0, w.x, w.y) >= 0;
      else if (mode === "site" && captured) h = hitBall(C2, GC, CXo, CYo, w.x, w.y) >= 0;
      if (h !== hoverBall) { hoverBall = h; stage.style.cursor = h ? "grab" : ""; }
    }
  }
  function pUp(pid) { if (grabUp(pid)) return; if (pid === scrollPid) { scrollPid = null; touchEnd(); } }
  stage.addEventListener("pointerdown", function (e) { if (e.target.closest("a")) return; if (pDown(e.pointerId, e.clientX, e.clientY, e.pointerType)) { try { stage.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); } });
  stage.addEventListener("pointermove", function (e) { pMove(e.pointerId, e.clientX, e.clientY, e.pointerType); });
  stage.addEventListener("pointerup", function (e) { pUp(e.pointerId); });
  stage.addEventListener("pointercancel", function (e) { pUp(e.pointerId); });
  $("#skip").addEventListener("click", function (e) { e.preventDefault(); launch(true); });
  $("#brand").addEventListener("click", function (e) { e.preventDefault(); jump(0); });
  var cueEl = $("#cue"), cueHidden = false;
  function hideCue() { if (!cueHidden) { cueHidden = true; cueEl.classList.add("off"); } }

  /* ---------- gate -> site ---------- */
  var GFt = 0, gHitI = 0;
  function launch(skip) {
    if (mode !== "gate") return;
    var p = ballPos(C, GG, 4), th = C.th[4], om = skip ? Math.max(0, C.om[4]) : C.om[4];
    GF = buildGate(p, { x: om * GG.L * Math.cos(th), y: -om * GG.L * Math.sin(th) }, th); GFt = 0; gHitI = 0; spin = -th; spinV = -om; sPrev = { x: p.x, y: p.y };
    dropAll(C); for (var i = 0; i < 5; i++) C.hold[i] = false;
    ropeG = new Rope(GG.piv[4], GG.barY, GG.L - rb, th, om * 0.92, G * 0.18);
    C.gone[4] = true; C.th[4] = 0; C.om[4] = 0;
    stage.style.cursor = ""; mode = "flight"; gArm = false; click(1.2);
  }
  // the ball lands on the table and carries on rolling under the same physics the visitor controls, so nothing snaps
  function handoff() {
    var cx = ST.cx, cy = ST.cy; evalGate(GF.tAir - 0.02); var vx = (cx - ST.cx) / 0.02, vy = (cy - ST.cy) / 0.02; evalGate(GF.tAir);
    enterSite();
    X = Pr = P = PrPrev = (GF.xR - CP[0]) / dsp; V = vPr = GF.vR / dsp; B.ent = true; B.air = false; ctl = "free";
    CF.on = true; CF.x = cx; CF.y = cy; CF.vx = vx; CF.vy = vy;
  }
  function enterSite() {
    mode = "site"; setState(0); body.classList.remove("locked"); body.classList.add("site");
    $("#cueT").textContent = window.matchMedia("(pointer:coarse)").matches ? "Swipe" : "Scroll";
  }

  /* ---------- per-frame update ---------- */
  var SP = { a: 0, av: 0, w: 1, wv: 0, init: false };
  function idleF(sd) { return reduce ? 0 : 0.035 * Math.sin(tPulse * 1.15 + sd * 2.1) + 0.02 * Math.sin(tPulse * 1.9 + sd * 0.7); }
  function swayStep(o, hk, dt, fo) {
    if (o.hx === null || dt <= 0) { o.hx = hk.x; o.hy = hk.y; o.vx = 0; o.vy = 0; return; }
    var vx = (hk.x - o.hx) / dt, vy = (hk.y - o.hy) / dt, ax = clamp((vx - o.vx) / dt, -9000, 9000), ay = clamp((vy - o.vy) / dt, -9000, 9000);
    o.hx = hk.x; o.hy = hk.y; o.vx = vx; o.vy = vy;
    var acc = (-ax * Math.cos(o.psi) - (G - ay) * Math.sin(o.psi)) / SG.str - 0.9 * o.v + (fo || 0);
    o.v += acc * dt; o.psi = clamp(o.psi + o.v * dt, -0.45, 0.45);
  }
  function update(dt) {
    tPulse += dt; tSim += dt;
    C2.step(dt);
    if (ropeG) ropeG.step(dt, null, 0);
    if (ropeC && !captured) {
      var pull = null;
      // the empty string swings out along its own arc to meet the rising ball, staying straight
      if (ST.tDump >= 0 && DP && ST.tDump > DP.tCap - 0.3) pull = { x: GC.piv[4] + (GC.L - rb) * Math.sin(DP.thCap), y: GC.barY + (GC.L - rb) * Math.cos(DP.thCap), k: 0.2 * smooth(DP.tCap - 0.3, DP.tCap, ST.tDump) };
      ropeC.step(dt, pull, reduce ? 0 : 16 * Math.sin(tPulse * 0.9) + 7 * Math.sin(tPulse * 1.7 + 2));
    }
    if (mode === "gate") {
      // until a ball is pulled the row drifts together, a couple of degrees: the only hint that it moves. Too slow to clack
      var swOn = !gArm && !anyDrag() && !reduce ? 1 : 0, si;
      swayK += (swOn - swayK) * (1 - Math.exp(-dt / 1.6));
      for (si = 0; si < 5; si++) SWX[si] = swayK * (0.17 * Math.sin(1.3 * tPulse - 0.22 * si) + 0.04 * Math.sin(2.1 * tPulse + 0.5 - 0.3 * si));
      C.ext = SWX; C.step(dt);
      var mo = 0, mt = 0, i;
      for (i = 0; i < 5; i++) { mo = Math.max(mo, Math.abs(C.om[i])); mt = Math.max(mt, Math.abs(C.th[i])); }
      if (!anyDrag() && mo < 0.05 && mt < 0.03) quiet += dt; else quiet = 0;
      if (gArm && !gReady && !C.hold[4] && gClacks >= 3 && C.om[4] > 0.05 && C.th[4] >= -0.01) gReady = { amp: C.om[4] / Math.sqrt(C.k) };
      if (gReady && !C.hold[4] && C.om[4] > 0 && C.th[4] >= gReady.amp * 0.5) launch(false);
      else if (gReady && C.om[4] <= 0) gReady = null;
      if (gArm && !anyDrag() && quiet > 3 && gClacks < 3) { C.lift(-1, 1, GG.maxA * 0.85); quiet = 0; }
      ST.cx = W / 2; ST.cy = H / 2; ST.z = 1; ST.bvis = false; ST.onT = false; ST.sc.show = false; ST.c2.show = false; ST.haze = 1; ST.onPan = null;
    } else if (mode === "flight") {
      C.ext = null; C.step(dt); GFt += dt;
      while (gHitI < GF.hits.length && GF.hits[gHitI] <= GFt) { click(1.4 - gHitI * 0.3); gHitI++; }
      var w = evalGate(GFt); spinStep(dt);
      gate.style.opacity = (1 - clamp(E3(w) * 2.6, 0, 1)).toFixed(3);
      if (GFt >= GF.tAir) { var rem = GFt - GF.tAir; handoff(); siteUpdate(rem); }
    } else siteUpdate(dt);
    eyeStep(dt);
  }
  function siteUpdate(dt) {
    if (cine) {
      cine.t += cine.dir * dt * (cine.dir < 0 ? 1.7 * (0.3 + 0.7 * smooth(0, 0.6, cine.t)) : 1);
      var D = DUR[cine.k];
      if (cine.dir > 0 && cine.t >= D) endCine(cine.k + 1);
      else if (cine.dir < 0 && cine.t <= 0) endCine(cine.k);
    }
    if (!cine) { stepZone(dt); Pr = X; } else Pr = cine.k + cine.t / DUR[cine.k];
    P = Pr;
    if (dt > 0) vPr = (Pr - PrPrev) / dt; PrPrev = Pr;
    ST.tilt = mode === "site" && !cine && zone === 0 && !reduce ? tauS * 0.022 : 0;
    evalP(Pr, !!cine);
    if (cine && cine.off) { var ek = Math.exp(-4.5 * (cine.dir > 0 ? cine.t : 9)); ST.cx += cine.off.x * ek; ST.cy += cine.off.y * ek; }
    ST.air = false;
    if (!cine && zone === 0) {
      // the camera frames the stop the ball is going to come to rest at, so the words hold still while the ball plays
      // around them, and it eases over to the next stop as soon as the ball is bound for it
      if (B.air) { ST.bx = B.ax; ST.by = B.ay; ST.air = true; }
      var nP = predictStop(), tx = stationX(nP) - xA + W / 2, ty = H / 2 + camDY + 0.2 * (ST.by - (floorY - rb));
      var sb = ST.bx - tx + W / 2, eR = W * 0.84, eL = W * 0.12;
      if (sb > eR) tx += sb - eR; else if (sb < eL) tx -= eL - sb;
      if (!CF.on) { CF.on = true; CF.x = tx; CF.y = ty; CF.vx = CF.vy = 0; }
      else if (dt > 0) { var wc = 3.8; CF.vx += (wc * wc * (tx - CF.x) - 2 * wc * CF.vx) * dt; CF.x += CF.vx * dt; CF.vy += (wc * wc * (ty - CF.y) - 2 * wc * CF.vy) * dt; CF.y += CF.vy * dt; }
      ST.cx = CF.x; ST.cy = CF.y; keepOn(ST, ST.bx, ST.by, rb * 1.8, rb * 1.8 + H * 0.06);
    } else CF.on = false;
    var sc = ST.sc, inTier = !cine && zone === 1;
    if (inTier && SP.init) {
      SP.wv += (150 * (sc.wr - SP.w) - 2 * 0.72 * Math.sqrt(150) * SP.wv) * dt; SP.w += SP.wv * dt;
      var aT = angForW(SP.w) + (sc.a - angForW(sc.wr)), kb2 = 72 / (1 + SP.w);
      SP.av += (kb2 * (aT - SP.a) - 2 * 0.6 * Math.sqrt(kb2) * SP.av) * dt; SP.a += SP.av * dt;
      sc.a = SP.a; sc.wr = SP.w;
    } else { SP.av = dt > 0 && SP.init ? (sc.a - SP.a) / dt : 0; SP.a = sc.a; SP.w = sc.wr; SP.wv = 0; SP.init = true; }
    if (sc.show) {
      if (ST.psiL !== null) { var pv = (ST.psiL - SW.L.psi) / Math.max(dt, 1e-3); SW.L.psi = ST.psiL; SW.L.v = dt > 0 ? pv : 0; SW.L.hx = null; }
      else swayStep(SW.L, plateL(sc.a), dt, idleF(0));
      swayStep(SW.R, plateR(sc.a), dt, idleF(1));
    }
    if (ST.onPan) { var q = panBallW(sc.a, -SW.L.psi, ST.onPan.sx, 0); ST.bx = q.x; ST.by = q.y + ST.onPan.lift; }
    spinStep(dt);
    var cap = Pr >= 10.999 || (ST.tDump >= 0 && ST.tDump >= DP.tCap);
    if (cap && !captured) capture(!!cine && cine.dir > 0);
    else if (!cap && captured) uncapture();
  }

  /* ---------- drawing ---------- */
  function setCam(c) {
    c.setTransform(dpr * ST.z, 0, 0, dpr * ST.z, dpr * (W / 2 - ST.cx * ST.z), dpr * (H / 2 - ST.cy * ST.z));
    var tl = ST.tilt || 0;
    if (Math.abs(tl) > 1e-4) { c.translate(ST.bx, ST.by + rb); c.rotate(tl); c.translate(-ST.bx, -ST.by - rb); }
  }
  var DUST = [], soft = document.createElement("canvas");
  (function () {
    var s = 777, i; function rnd() { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }
    for (i = 0; i < 26; i++) DUST.push({ x: rnd(), y: rnd(), p: 0.12 + rnd() * 0.5, r: 1.6 + rnd() * 2.4, a: 0.08 + rnd() * 0.14, soft: true });
    for (i = 0; i < 14; i++) DUST.push({ x: rnd(), y: rnd(), p: 0.06 + rnd() * 0.1, r: 14 + rnd() * 30, a: 0.018 + rnd() * 0.022, soft: true });
    soft.width = soft.height = 64; var x = soft.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(200,210,216,1)"); g.addColorStop(1, "rgba(200,210,216,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  })();
  var AMB = [
    { x: 0.2, y: 0.16, r: 0.95, a: 0.06, c: "206,214,222", ox: 0.16, oy: 0.1, w: 0.21, ph: 0, px: 0.22, py: 0.12 },
    { x: 0.84, y: 0.58, r: 0.8, a: 0.05, c: "150,168,188", ox: 0.12, oy: 0.14, w: 0.16, ph: 2.1, px: -0.3, py: 0.18 },
    { x: 0.5, y: 1.02, r: 0.75, a: 0.03, c: "226,231,235", ox: 0.22, oy: 0.05, w: 0.12, ph: 4.2, px: 0.15, py: -0.1 }
  ], ambC = document.createElement("canvas"), ambX = ambC.getContext("2d");
  function drawAmbient() {
    var aw = Math.max(32, Math.round(W / 8)), ah = Math.max(32, Math.round(H / 8)), M = Math.max(aw, ah);
    if (ambC.width !== aw || ambC.height !== ah) { ambC.width = aw; ambC.height = ah; }
    var t = reduce ? 0 : tPulse, sx = Math.sin(ST.cx / (W * 2.6)), sy = Math.sin(ST.cy / (H * 2.2));
    ambX.globalCompositeOperation = "source-over"; ambX.clearRect(0, 0, aw, ah); ambX.globalCompositeOperation = "lighter";
    AMB.forEach(function (g) {
      var cx = aw * (g.x + g.ox * Math.sin(t * g.w + g.ph) + g.px * sx), cy = ah * (g.y + g.oy * Math.cos(t * g.w * 0.8 + g.ph) + g.py * sy), R = M * g.r;
      var gr = ambX.createRadialGradient(cx, cy, 0, cx, cy, R);
      gr.addColorStop(0, "rgba(" + g.c + "," + g.a + ")"); gr.addColorStop(0.4, "rgba(" + g.c + "," + (g.a * 0.42).toFixed(3) + ")"); gr.addColorStop(1, "rgba(" + g.c + ",0)");
      ambX.fillStyle = gr; ambX.fillRect(0, 0, aw, ah);
    });
    ctxB.setTransform(dpr, 0, 0, dpr, 0, 0); ctxB.drawImage(ambC, 0, 0, W, H);
  }
  function drawDust() {
    ctxB.setTransform(dpr, 0, 0, dpr, 0, 0);
    var mw = W * 1.4, mh = H * 1.4;
    DUST.forEach(function (d) {
      var dr = Math.sin(tPulse * 0.25 + d.x * 40) * 5 * (d.soft ? 3 : 1), sx = (((d.x * mw - ST.cx * d.p + dr) % mw) + mw) % mw - W * 0.2, sy = (((d.y * mh - ST.cy * d.p + dr * 0.6) % mh) + mh) % mh - H * 0.2;
      ctxB.globalAlpha = d.a;
      if (d.soft) ctxB.drawImage(soft, sx - d.r, sy - d.r, d.r * 2, d.r * 2);
      else { ctxB.fillStyle = "#cfd6db"; ctxB.beginPath(); ctxB.arc(sx, sy, d.r, 0, 7); ctxB.fill(); }
    });
    ctxB.globalAlpha = 1;
  }
  function hash(i) { var x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); }

  var MIST = new Float32Array([0.043, 0.049, 0.054]);
  function drawTerrain(ball) {
    var tf = 1 - smooth(SYw + H * 0.62, SYw + H * 1.02, ST.cy);
    if (GL3 && window.Ground.ready()) {
      var ey = eyeY(), D = Math.max(0, (ey - (floorY - 0.3 * H)) / H), span = SXw + W / 2 - rampE, lands = [];
      // the drop to the last cradle passes no land: the mountaintop is gone as soon as the camera falls, and the valley comes up only at the end
      var q = clamp((ST.cy - SYw - H / 2) / (CYo - SYw), 0, 1), far = mode === "site" && (Pr >= 7 || ST.tDump >= 0);
      var top = mode === "site" ? smooth(0.3, 0.85, (ST.cx - rampE) / span) * (1 - smooth(0.02, 0.2, q)) : 0, val = far ? smooth(0.62, 0.96, q) : 0, land = far ? 0 : 1 - smooth(0.3, 0.85, (ST.cx - rampE) / span);
      if (far) top = 1 - smooth(0.02, 0.2, q);
      if (tf * land > 0.004) lands.push({ i: 0, floorY: floorY, lipY: floorY - (BK ? BK.h0 : 0), skew: 0.34, relief: 1, line: 1, alpha: tf * land });
      if (top > 0.004) { LS.alpha = top; lands.push(LS); }
      if (val > 0.004) { LC.alpha = val; lands.push(LC); }
      window.Ground.draw({ W: W, H: H, scl: scl, F: PF, cx: ST.cx, cy: ST.cy, z: ST.z, ex: EX, eyeY: ey, hor: (ey - ST.cy) * ST.z + H / 2, drop: -0.2 * Math.tanh(D / 0.9),
        tx: ST.bx, ty: ST.by + rb, tilt: ST.tilt || 0, bx: ST.bx, by: ST.by, br: rb, ball: ball, mist: MIST, land: Math.max(land, top, val), lands: lands });
      return;
    }
    if (ST.tDump >= 0) return;
    if (tf <= 0.005) return;
    var cF = ctx; ctx = ctxB; setCam(ctx); ctx.globalAlpha = tf;
    var vx0 = ST.cx - W / (2 * ST.z) - 10, vx1 = ST.cx + W / (2 * ST.z) + 10, vy1 = ST.cy + H / (2 * ST.z);
    var xs = vx0, xe = Math.min(rampE + (BK ? BK.len : 0), vx1);
    if (xe > xs && floorY - 140 * scl < vy1) {
      var pts = [], x, i, k;
      var yCap = floorY + 1.15 * H + 40;
      for (x = xs; x < xe; x += 4) pts.push([x, Math.min(yCap, floorY - terrH(x))]);
      pts.push([xe, Math.min(yCap, floorY - terrH(xe))]);
      var bot = floorY + 1.15 * H, gr = ctx.createLinearGradient(0, floorY - 120 * scl, 0, bot);
      gr.addColorStop(0, "#252a2e"); gr.addColorStop(0.14, "#15181a"); gr.addColorStop(0.5, "#0b0d0e"); gr.addColorStop(0.8, "rgba(5,6,7,.6)"); gr.addColorStop(1, "rgba(5,6,7,0)");
            ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(pts[0][0], bot);
      for (i = 0; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.lineTo(xe, bot); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.clip(); ctx.lineJoin = "round";
      for (k = 0; k < 10; k++) {
        ctx.strokeStyle = "rgba(190,200,208," + (0.075 * Math.pow(1 - k / 10, 1.6)) + ")"; ctx.lineWidth = 6; ctx.beginPath();
        for (i = 0; i < pts.length; i++) { if (i) ctx.lineTo(pts[i][0], pts[i][1] + 3 + k * 6); else ctx.moveTo(pts[i][0], pts[i][1] + 3 + k * 6); }
        ctx.stroke();
      }
      for (k = 1; k <= 7; k++) {
        var dep = k * 28 * scl * (1 + k * 0.07);
        ctx.strokeStyle = k % 2 ? "rgba(0,0,0,.3)" : "rgba(255,255,255,.04)"; ctx.lineWidth = k % 2 ? 2 : 1.2; ctx.beginPath();
        for (i = 0; i < pts.length; i++) { if (i) ctx.lineTo(pts[i][0], pts[i][1] + dep); else ctx.moveTo(pts[i][0], pts[i][1] + dep); }
        ctx.stroke();
      }
      var c0 = Math.floor(xs / 9), c1 = Math.ceil(xe / 9);
      for (var cI = c0; cI <= c1; cI++) for (k = 0; k < 6; k++) {
        var hx = cI * 9 + hash(cI * 7 + k) * 9, hy0 = floorY - terrH(hx);
        var yy = hy0 + 12 + hash(cI * 13 + k * 3) * (k * 38 + 30) * scl;
        ctx.fillStyle = "rgba(" + (hash(cI + k) > 0.5 ? "225,232,236" : "0,0,0") + "," + (0.025 + hash(cI * 3 + k) * 0.06) + ")";
        ctx.fillRect(hx, yy, 1 + hash(cI + 9 * k) * 1.5, 1 + hash(cI + 5 * k) * 1.5);
      }
      ctx.restore();
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 3.5; ctx.beginPath();
      for (i = 0; i < pts.length; i++) { if (i) ctx.lineTo(pts[i][0], pts[i][1] + 3); else ctx.moveTo(pts[i][0], pts[i][1] + 3); }
      ctx.stroke();
      ctx.strokeStyle = "rgba(222,230,235,.55)"; ctx.lineWidth = 1.8; ctx.beginPath();
      for (i = 0; i < pts.length; i++) { if (i) ctx.lineTo(pts[i][0], pts[i][1]); else ctx.moveTo(pts[i][0], pts[i][1]); }
      ctx.stroke();
      if (ST.onT && ST.bvis) {
        // the shadow sits at the contact point, which on a slope is off to one side of the ball's centre
        var bxc = ST.bx, cq = bxc - (centerOn(bxc).x - bxc); cq = bxc - (centerOn(cq).x - cq);
        var ys = floorY - tH(cq), gap = Math.max(0, centerOn(cq).y - ST.by), pr = clamp(1 - gap / (150 * scl), 0, 1), slope = Math.abs(dHdx(cq));
        if (bxc < rampE - 2) {
          softShadow(cq, ys + 2, rb * (1.2 + gap / (120 * scl)), rb * 0.28, 0.75 * pr);
          if (slope < 0.3) drawChromeMirror(bxc, ST.by, rb, 0.2 * pr * (1 - slope / 0.3), ys);
        }
      }
    }
    ctx.globalAlpha = 1; ctx = cF;
  }

  function panAt(p, phi, fn) {
    var ex = p.x, ey = p.y - SG.str;
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(phi); ctx.translate(-ex, -ey); fn(); ctx.restore();
  }
  function drawPan(p, phi, inner) {
    var g = SG, ph = g.ph, tl = clamp((p.y - 6 - eyeY() + SYw) / PF, -0.3, 0.32), ry = ph * Math.max(0.035, Math.abs(tl)), ry2 = ph * 0.5, cx = p.x, cy = p.y - 6, gr, ex = p.x, ey = p.y - g.str;
    panAt(p, phi, function () {
      [-1, 1].forEach(function (sd) {
        ctx.lineCap = "round";
        ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(ex + 1.5, ey); ctx.lineTo(cx + sd * ph * 0.96 + 1.5, cy); ctx.stroke();
        ctx.strokeStyle = "rgba(204,210,216,.7)"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(cx + sd * ph * 0.96, cy); ctx.stroke();
      });
      gr = ctx.createLinearGradient(cx - ph, 0, cx + ph, 0);
      gr.addColorStop(0, "#101213"); gr.addColorStop(0.26, "#59626a"); gr.addColorStop(0.38, "#9aa4ab"); gr.addColorStop(0.62, "#30363a"); gr.addColorStop(1, "#0c0d0e");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(cx - ph, cy);
      ctx.bezierCurveTo(cx - ph * 0.95, cy + ry2 * 0.9, cx - ph * 0.4, cy + ry2 * 1.05, cx, cy + ry2 * 1.05);
      ctx.bezierCurveTo(cx + ph * 0.4, cy + ry2 * 1.05, cx + ph * 0.95, cy + ry2 * 0.9, cx + ph, cy);
      ctx.ellipse(cx, cy, ph, ry, 0, 0, PI, tl < 0); ctx.closePath(); ctx.fill();
      gr = ctx.createRadialGradient(cx - ph * 0.2, cy - ry * 0.2, 0, cx, cy, ph);
      gr.addColorStop(0, "#2d3438"); gr.addColorStop(0.7, "#14171a"); gr.addColorStop(1, "#08090a");
      if (tl > 0) { ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(cx, cy, ph, ry, 0, 0, 7); ctx.fill(); }
      ctx.lineWidth = 2.2; ctx.strokeStyle = "rgba(224,230,234,.6)"; ctx.beginPath(); ctx.ellipse(cx, cy, ph, ry, 0, PI, 2 * PI, false); ctx.stroke();
      ctx.strokeStyle = "rgba(150,158,165,.65)"; ctx.beginPath(); ctx.ellipse(cx, cy, ph, ry, 0, 0, PI, false); ctx.stroke();
      if (inner) inner(cx, cy + ph * 0.0425);
    });
  }
  var tierT = -9;
  function drawWeight(cx, by, side) {
    var x0 = cx - side / 2, th = side * 0.17, y0 = by - side, gr, rad = side * 0.16, gw = clamp((SP.w - 1) / 1.7, 0, 1);
    var sq = reduce ? 0 : clamp(SP.wv * 0.04, -0.08, 0.08);
    softShadow(cx, by + 1, side * 0.85 * (1 - sq * 0.5), side * 0.24, 0.7);
    ctx.save(); ctx.translate(cx, by); ctx.scale(1 - sq * 0.55, 1 + sq); ctx.translate(-cx, -by);
    var wz = side * 0.46, wn = 18, wi, wv, wk, wx = ST.cx + EX - SXw, wy = eyeY() - SYw;
    for (wi = 0; wi < wn; wi++) {
      wk = PF / (PF + wz * (1 - 2 * wi / wn));
      ctx.save(); ctx.translate(wx, wy); ctx.scale(wk, wk); ctx.translate(-wx, -wy);
      gr = ctx.createLinearGradient(0, y0, 0, by); wv = wi / wn;
      gr.addColorStop(0, "rgb(" + Math.round(lerp(150, 214, wv)) + "," + Math.round(lerp(206, 255, wv)) + "," + Math.round(lerp(36, 112, wv)) + ")"); gr.addColorStop(0.2, "#5d930c"); gr.addColorStop(1, "#2c4a04");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(x0, y0, side, side, rad); ctx.fill(); ctx.restore();
    }
    wk = PF / (PF - wz); ctx.translate(wx, wy); ctx.scale(wk, wk); ctx.translate(-wx, -wy);
    ctx.save(); ctx.shadowColor = "rgba(182,255,42," + (0.14 + 0.3 * gw).toFixed(3) + ")"; ctx.shadowBlur = 5 + 18 * gw;
    gr = ctx.createLinearGradient(0, y0, 0, by); gr.addColorStop(0, "#e9ffa6"); gr.addColorStop(0.3, "#bbff32"); gr.addColorStop(1, "#5e9a0a");
    ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(x0, y0, side, side, rad); ctx.fill(); ctx.restore();
    gr = ctx.createLinearGradient(x0, 0, x0 + side, 0); gr.addColorStop(0, "rgba(255,255,255,.28)"); gr.addColorStop(0.18, "rgba(255,255,255,0)"); gr.addColorStop(0.8, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.38)");
    ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(x0, y0, side, side, rad); ctx.fill();
    var u = (tSim - tierT) / 0.75;
    if (u > 0 && u < 1 && !reduce) {
      ctx.save(); ctx.beginPath(); ctx.roundRect(x0, y0, side, side, rad); ctx.clip();
      var bx = x0 - side * 0.8 + E3(u) * side * 2.6, sg = ctx.createLinearGradient(bx - side * 0.35, y0, bx + side * 0.35, by);
      sg.addColorStop(0, "rgba(255,255,255,0)"); sg.addColorStop(0.5, "rgba(255,255,255,.55)"); sg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = sg; ctx.fillRect(x0, y0, side, side); ctx.restore();
    }
    ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.roundRect(x0 + side * 0.1, y0 + side * 0.1, side * 0.05, side * 0.4, side * 0.025); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.42)"; ctx.beginPath(); ctx.roundRect(x0 + rad * 0.6, y0 + 1.5, side - rad * 1.2, th * 0.35, th * 0.2); ctx.fill();
    ctx.restore();
  }
  function drawScale() {
    var g = SG, sc = ST.sc, a = sc.a, pl = plateL(a), pr = plateR(a), gr, bottom = g.bottom, bt = Math.max(6, rb * 0.15);
    var al = ST.haze * (1 - smooth(0.4, 0.85, ST.solo || 0)); if (al < 0.01) return;
    ctx.save(); ctx.translate(SXw, SYw); ctx.globalAlpha = al;
    // the stand sits on a defined platform with a clean edge at each end, built like the cradle's base
    var px0 = g.cx - g.pl, px1 = g.cx + g.pl, pyb = g.pTop;
    softShadow(g.cx, pyb + BASEH + 6, (px1 - px0) * 0.6, 26, 0.7);
    drawBox(px0, px1, pyb, BASEH, 1.5 * rb, SXw, SYw, true);
    softShadow(g.cx + 14, pyb + 2, 176, 30, 0.7);
    drawBox(g.cx - 110, g.cx + 110, bottom - 4, 28, 0.85 * rb, SXw, SYw, false);
    gr = ctx.createLinearGradient(g.cx - 38, 0, g.cx + 38, 0);
    gr.addColorStop(0, "#0e1012"); gr.addColorStop(0.3, "#3a4147"); gr.addColorStop(0.42, "#6b747b"); gr.addColorStop(0.62, "#262b2f"); gr.addColorStop(1, "#0b0c0d");
    softShadow(g.cx + 8, bottom - 3, 58, 13, 0.75);
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(g.cx - 9, g.beamY); ctx.lineTo(g.cx + 9, g.beamY); ctx.lineTo(g.cx + 34, bottom - 4); ctx.ellipse(g.cx, bottom - 4, 34, 9, 0, 0, PI, false); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(g.cx, g.beamY); ctx.rotate(a);
    var bl = g.half + 16;
    gr = ctx.createLinearGradient(0, -bt, 0, bt); gr.addColorStop(0, "#c2cad0"); gr.addColorStop(0.25, "#79828a"); gr.addColorStop(0.62, "#30363a"); gr.addColorStop(1, "#111314");
    ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(-bl, -bt, bl * 2, bt * 2, bt); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.38)"; ctx.fillRect(-bl + bt, -bt + 1.6, bl * 2 - 2 * bt, 1.4);
    ctx.restore();
    var op = ST.onPan;
    drawPan(pl, -SW.L.psi, function (cx, fy) {
      if (op && ST.bvis) { var lift = -op.lift, al = clamp(1 - lift / (170 * scl), 0, 1); softShadow(cx + op.sx, fy + 1, rb * 1.15, rb * 0.3, 0.75 * al); }
      else if (ST.bvis && ST.tDump >= 0 && ST.tDump < DP.tLand) { var b = ST, d = Math.abs(b.bx - (SXw + pl.x)), up = (SYw + pl.y) - b.by; if (d < g.ph) softShadow(b.bx - SXw, fy + 1, rb * 1.3, rb * 0.3, 0.6 * clamp(1 - up / (200 * scl), 0, 1) * (1 - d / g.ph)); }
    });
    drawPan(pr, -SW.R.psi, function (cx, fy) {
      var side = 1.35 * rb * Math.pow(sc.wr, 0.7), ut = (tSim - tierT) / 0.7;
      if (ut > 0 && ut < 1 && !reduce) { var rr = side * (0.8 + 0.7 * E3(ut)); ctx.strokeStyle = "rgba(182,255,42," + (0.26 * (1 - ut)).toFixed(3) + ")"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(cx, fy, rr, rr * 0.2, 0, 0, 7); ctx.stroke(); }
      drawWeight(cx, fy, side);
    });
    var er = Math.max(7, rb * 0.16);
    drawChrome(pl.x, pl.y - g.str, er); drawChrome(pr.x, pr.y - g.str, er); drawChrome(g.cx, g.beamY, er * 2);
    ctx.restore();
  }

  var prevScr = null, blurC = document.createElement("canvas"), blurX = blurC.getContext("2d");
  function drawBall(x, y) {
    var sx = (x - ST.cx) * ST.z + W / 2, sy = (y - ST.cy) * ST.z + H / 2, o = ballImage(rb, spin), w = o.d.N * o.d.sf;
    if (prevScr && !MAN && !reduce) {
      var dx = (sx - prevScr.x) * 0.6, dy = (sy - prevScr.y) * 0.6, d = Math.hypot(dx, dy);
      if (d > rb * 0.12 && d < W * 0.3) {
        var ws = w * ST.z, n = Math.min(12, Math.ceil(d / (rb * 0.08)) + 1), j;
        var bw = Math.ceil((ws + Math.abs(dx)) * dpr) + 4, bh = Math.ceil((ws + Math.abs(dy)) * dpr) + 4;
        if (blurC.width < bw || blurC.height < bh) { blurC.width = Math.max(bw, blurC.width); blurC.height = Math.max(bh, blurC.height); blurX.imageSmoothingQuality = "high"; }
        blurX.setTransform(1, 0, 0, 1, 0, 0); blurX.clearRect(0, 0, bw, bh); blurX.globalCompositeOperation = "lighter"; blurX.globalAlpha = 1 / n;
        for (j = 0; j < n; j++) { var f = j / (n - 1) - 0.5; blurX.drawImage(o.s, (bw - ws * dpr) / 2 + f * dx * dpr, (bh - ws * dpr) / 2 + f * dy * dpr, ws * dpr, ws * dpr); }
        blurX.globalCompositeOperation = "source-over"; blurX.globalAlpha = 1;
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(blurC, 0, 0, bw, bh, sx * dpr - bw / 2, sy * dpr - bh / 2, bw, bh); ctx.restore();
        prevScr = { x: sx, y: sy }; return;
      }
    }
    prevScr = { x: sx, y: sy };
    ctx.drawImage(o.s, x - w / 2, y - w / 2, w, w);
  }
  var spin = 0, spinV = 0, sPrev = null;
  function spinStep(dt) {
    var onS = (ST.onT && !ST.air) || (ST.onPan && ST.onPan.lift > -1);
    if (!sPrev || mode === "gate") { sPrev = { x: ST.bx, y: ST.by }; return; }
    var dx = ST.bx - sPrev.x, dy = ST.by - sPrev.y; sPrev = { x: ST.bx, y: ST.by };
    if (Math.abs(dx) > W * 0.5 || dt <= 0) return;
    if (onS) { var ds = (dx >= 0 ? 1 : -1) * Math.hypot(dx, dy); spin += ds / rb; spinV += (ds / rb / dt - spinV) * 0.5; }
    else spin += spinV * dt;
    if (ST.tDump >= 0 && DP && ST.tDump > DP.tCap - 0.35 && ST.tDump < DP.tCap) {
      var tgt = -(DP.thCap || 0) + 2 * PI * Math.round((spin + (DP.thCap || 0)) / (2 * PI));
      spin += (tgt - spin) * smooth(DP.tCap - 0.35, DP.tCap, ST.tDump) * 0.35;
    }
  }
  function baseShadow(g, ox, oy, bx, by) {
    var x0 = g.piv[0] - 1.95 * rb - rb * (1.2 + g.extL) + ox, x1 = g.piv[4] + 1.95 * rb + rb * (1.2 + g.extR) + ox, yb = g.yb + oy;
    if (bx < x0 || bx > x1 || by > yb) return;
    var h = yb - (by + rb), pr = clamp(1 - h / (220 * scl), 0, 1);
    softShadow(bx, yb + BW * 0.22, rb * (1.1 + h / (160 * scl)), rb * 0.22, 0.7 * pr);
    softShadow(bx, yb + BW * 0.18, rb * 0.45, rb * 0.07, 0.8 * pr * pr);
  }
  /* ---------- the same scene in real geometry. Positions come from the same functions the 2D fallback uses. ---------- */
  var PRF = null;
  function profiles() {
    if (PRF && PRF.rb === rb && PRF.H === H) return PRF;
    var P = window.Objects3.profile, ph = SG.ph, pw = clamp(rb * 0.14, 3.4, 8), s = clamp(rb / 50, 0.62, 1.1), R = Math.max(2.05 * rb, 62), hc = SG.bottom - 4 - SG.beamY, col = [[0, -hc + 4], [8 * s, -hc + 4]], i, t, ring = [], rr = clamp(rb * 0.12, 3.5, 6.5);
    for (i = 0; i <= 12; i++) { t = i / 12; col.push([(8.5 + 13 * Math.pow(t, 2.1)) * s, -hc + 8 + (hc - 8 - 20 * s) * t]); }
    col.push([25 * s, -17 * s], [31 * s, -13 * s], [32 * s, -10 * s], [31 * s, -7 * s], [37 * s, -5 * s], [39 * s, 0]);
    for (i = 0; i <= 8; i++) { t = i / 4 * PI; ring.push([rr + 0.95 * Math.cos(t), 0.95 * Math.sin(t)]); }
    var dish = []; for (i = 0; i <= 8; i++) { t = i / 8 * 0.95; dish.push([t * ph, 1 - 0.2 * ph * t * t]); }
    dish.push([0.972 * ph, -0.2 * ph], [0.992 * ph, -0.207 * ph], [1.012 * ph, -0.202 * ph], [1.02 * ph, -0.186 * ph]); for (i = 1; i <= 18; i++) { t = i / 18 * PI / 2; dish.push([1.015 * ph * Math.cos(t), ph * (-0.175 + 0.43 * Math.sin(t))]); }
    PRF = { rb: rb, H: H, pw: pw, s: s, rr: rr, col: P(col), ring: P(ring), dish: P(dish),
      foot: P([[pw, -1.05 * pw], [1.3 * pw, -1.02 * pw], [1.42 * pw, -0.9 * pw], [1.46 * pw, -0.7 * pw], [1.46 * pw, -0.42 * pw], [1.95 * pw, -0.36 * pw], [2.05 * pw, -0.24 * pw], [2.05 * pw, 0]]),
      plinth: P([[0, -27], [0.8 * R, -27], [0.835 * R, -26], [0.85 * R, -23.5], [0.85 * R, -14], [0.93 * R, -13], [0.98 * R, -11.5], [R, -8.5], [R, 0]]) };
    return PRF;
  }
  function onBase(g, ox, oy) { var po = g.po || 1.95, ov = g.ov || 1.2; return { x0: g.piv[0] - (po + ov + g.extL) * g.r + ox, x1: g.piv[4] + (po + ov + g.extR) * g.r + ox, y: g.yb + BW * 0.3 + oy, d: frameZ(g) + 0.5 * g.r }; }
  function cradle3(cr, g, ox, oy, rope, free) {
    var O = window.Objects3, M = O.M, F = profiles(), r = g.r, po = g.po || 1.95, xs = [g.piv[0] - po * r + ox, g.piv[4] + po * r + ox], b = onBase(g, ox, oy), hb = BASEH - BW * 0.3, fz = frameZ(g), bar = g.barY + oy, pw = F.pw, list = [], pos = [], i;
    for (i = 0; i < 5; i++) if (!cr.gone[i]) { var q = ballPosS(cr, g, i); pos[i] = { x: q.x + ox, y: q.y + oy, k: list.length, th: Math.atan2(q.x - g.piv[i], q.y - g.barY) }; list.push([q.x + ox, q.y + oy, 0, r]); }
    if (free) list.push(free);
    var mid = (b.x0 + b.x1) / 2, hw = (b.x1 - b.x0) / 2, yi = b.y + hb * 0.54;
    O.ctx({ sph: list, posts: [[xs[0], -fz, pw * 2], [xs[1], -fz, pw * 2], [xs[0], fz, pw * 2], [xs[1], fz, pw * 2]], inl: [b.x0 + 18, b.x1 - 18, yi, b.d] });
    O.box(mid, b.y + hb / 2, 0, hw, hb / 2, b.d, Math.min(6, hb * 0.3), M.dark);
    O.box(mid, yi, -b.d, hw - 18, 1.1, 0.9, 0.5, M.light);
    O.ctx({ sph: list });
    [fz, -fz].forEach(function (z) {
      xs.forEach(function (x) { O.lathe(F.foot, x, b.y, z, M.steel); O.tube([x, b.y, z], [x, bar, z], pw, pw, M.steel); O.ball({ x: x, y: bar, z: z, r: pw * 1.42 }); });
      O.tube([xs[0], bar, z], [xs[1], bar, z], pw * 0.86, pw * 0.86, M.steel);
      for (i = 0; i < 5; i++) O.tube([g.piv[i] + ox - pw * 0.55, bar, z], [g.piv[i] + ox + pw * 0.55, bar, z], pw * 1.14, pw * 1.14, M.chrome);
    });
    for (i = 0; i < 5; i++) {
      var px = g.piv[i] + ox;
      if (!pos[i]) {
        var rp = rope && rope[i], p, n, k, last, e; if (!rp) continue; p = rp.p; n = rp.n;
        [fz, -fz].forEach(function (z) { last = [px, bar, z]; for (k = 2; k <= n; k += 2) { e = [p[k].x + ox, p[k].y + oy, z * (1 - k / n)]; O.tube(last, e, 0.75, 0.75, M.wire); last = e; } });
        var a = Math.atan2(p[n].x - p[n - 2].x, p[n].y - p[n - 2].y); O.lathe(F.ring, p[n].x + ox + F.rr * Math.sin(a), p[n].y + oy + F.rr * Math.cos(a), 0, M.chrome, [1, 0, 0, 0, 0, 1, 0, 1, 0]); continue;
      }
      var c = pos[i], ux = -Math.sin(c.th), uy = -Math.cos(c.th), tx = c.x + ux * r * 0.97, ty = c.y + uy * r * 0.97, nx = c.x + ux * r * 1.13, ny = c.y + uy * r * 1.13;
      O.tube([tx, ty, 0], [nx, ny, 0], r * 0.085, r * 0.06, M.chrome);
      O.tube([nx, ny, 0], [px, bar, fz], 0.75, 0.75, M.wire); O.tube([nx, ny, 0], [px, bar, -fz], 0.75, 0.75, M.wire);
      O.ball({ x: c.x, y: c.y, r: r, sph: list, self: c.k, gr: [2, b.y, 0, 1], gb: [b.x0, b.x1, b.d, 0], spin: -c.th, seam: 1 });
    }
  }
  function scale3(free) {
    var al = ST.haze * (1 - smooth(0.4, 0.85, ST.solo || 0)); if (al < 0.01) return;
    var O = window.Objects3, M = O.M, F = profiles(), g = SG, sc = ST.sc, a = sc.a, ph = g.ph, s = F.s, X = g.cx + SXw, yp = g.pTop + SYw, by = g.beamY + SYw, d = 1.5 * rb, yi = yp + BASEH * 0.52, er = Math.max(6, rb * 0.15), bt = Math.max(5, rb * 0.13);
    var sq = reduce ? 0 : clamp(SP.wv * 0.04, -0.08, 0.08), side = 1.35 * rb * Math.pow(sc.wr, 0.7), gw = clamp((SP.w - 1) / 1.7, 0, 1), u = reduce ? 0 : (tSim - tierT) / 0.75, hy = side / 2 * (1 + sq);
    var pans = [[plateL(a), -SW.L.psi], [plateR(a), -SW.R.psi]].map(function (q) { var c = Math.cos(q[1]), n = Math.sin(q[1]), ex = q[0].x + SXw, ey = q[0].y - g.str + SYw; return { ex: ex, ey: ey, M: [c, n, 0, -n, c, 0, 0, 0, 1], at: function (x, y) { return [ex + x * c - y * n, ey + x * n + y * c]; } }; });
    var wc = pans[1].at(0, g.str - 5 - hy), pc = pans.map(function (p) { return p.at(0, g.str - 6); }), turn = -0.4 + (u > 0 && u < 1 ? tierDir * PI / 2 * sm5(u) : 0), cy = Math.cos(turn), sy = Math.sin(turn), Mp = pans[1].M;
    var glow = [wc[0], wc[1], 0, 0.05 + 0.07 * gw + (u > 0 && u < 1 ? 0.12 * Math.sin(PI * u) : 0)], fx = [u > 0 && u < 1 ? u : 0, side, 0, 0];
    O.glow(wc[0], wc[1], 0, side * 1.9, (0.07 + 0.13 * gw) * al);
    O.ctx({});
    O.group(al, function () {
      O.ctxKeep({ posts: [[X, 0, Math.max(2.05 * rb, 62)]], inl: [X - g.pl + 18, X + g.pl - 18, yi, d], sph: pc.map(function (q) { return [q[0], Math.min(q[1] - 0.3 * ph, yp - 0.75 * ph), 0, ph * 0.5]; }) });
      O.box(X, yp + BASEH / 2, 0, g.pl, BASEH / 2, d, 6, M.slab); O.box(X, yi, -d, g.pl - 18, 1.1, 0.9, 0.5, M.light);
      O.ctxKeep({ posts: [[X, 0, 39 * s]] }); O.lathe(F.plinth, X, yp, 0, M.satin);
      O.ctxKeep({}); O.lathe(F.col, X, yp - 27, 0, M.satin);
      O.tube([X, by, -15 * s], [X, by, 15 * s], 12.5 * s, 12.5 * s, M.steel);
      [-1, 1].forEach(function (k) { var ex = X + k * g.half * Math.cos(a), ey = by + k * g.half * Math.sin(a); O.tube([X, by, 0], [ex, ey, 0], bt * 1.15, bt * 0.6, M.steel); });
      pans.forEach(function (p, k) {
        O.ctxKeep(k ? { sph: [[wc[0], wc[1], 0, side * 0.52]], glow: glow, fx: fx } : { sph: free ? [free] : [] });
        var o = pc[k], R = 0.99 * ph, i; O.lathe(F.dish, o[0], o[1], 0, k ? M.dishR : M.dish, p.M);
        for (i = 0; i < 3; i++) { var an = k ? PI / 2 + (i - 1) * 1.2 : PI / 2 + i * 2 * PI / 3, q = p.at(Math.cos(an) * R, g.str - 6 - 0.2 * ph); O.tube([p.ex, p.ey, 0], [q[0], q[1], Math.sin(an) * R], 0.8, 0.8, M.wire); }
      });
      O.ctxKeep({ glow: glow, fx: fx });
      O.box(wc[0], wc[1], 0, side / 2 * (1 - sq * 0.55), hy, side / 2 * (1 - sq * 0.55), side * 0.15, M.green, [Mp[0] * cy, Mp[1] * cy, -sy, Mp[3], Mp[4], 0, Mp[0] * sy, Mp[1] * sy, cy]);
    });
    pans.forEach(function (p) { O.ball({ x: p.ex, y: p.ey, z: 0, r: er, al: al }); });
    O.ball({ x: X, y: by, z: -13 * s, r: 11 * s, al: al });
  }
  function drawObjects(showBall, showG, showS, showC) {
    var O = window.Objects3, free = showBall ? [ST.bx, ST.by, 0, rb] : null, near = null, gr = [0, 0, 0, 1], gb = [0, 0, 1, 0], b, x = ST.bx, y = ST.by, i, q;
    if (showG) { var cc = ctx; ctx = ctxB; setCam(ctx); b = onBase(GG, 0, 0); softShadow((b.x0 + b.x1) / 2 + 10, floorY + 5, (b.x1 - b.x0) * 0.66, 46, 0.8); ctx = cc; }
    O.begin({ W: W, H: H, cx: ST.cx, cy: ST.cy, z: ST.z, F: PF, ex: ST.cx + EX, ey: eyeY(), tx: ST.bx, ty: ST.by + rb, tilt: ST.tilt || 0 });
    if (showG) cradle3(C, GG, 0, 0, mode !== "gate" && ropeG ? [null, null, null, null, ropeG] : null, mode === "flight" ? free : null);
    if (showS) scale3(ST.onPan || ST.tDump >= 0 || (cine && cine.k === 6) ? free : null);
    if (showC) cradle3(C2, GC, CXo, CYo, [null, null, null, null, captured ? null : ropeC], ST.tDump >= 0 ? free : null);
    if (!showBall) { prevScr = null; O.end(); return; }
    if (ST.onPan) { b = plateL(ST.sc.a); gr = [3, y + rb, 0, 1]; gb = [b.x + SXw, 0, SG.ph, 0]; }
    else if (ST.tDump >= 0) { b = onBase(GC, CXo, CYo); if (ST.c2.show && y > CYo + GC.barY) { near = [C2, GC, CXo, CYo]; if (x > b.x0 && x < b.x1) { gr = [2, b.y, 0, 1]; gb = [b.x0, b.x1, b.d, 0]; } } }
    else if (x < rampE) { b = onBase(GG, 0, 0); if (mode === "flight" && x < b.x1) { gr = [2, b.y, 0, 1]; gb = [b.x0, b.x1, b.d, 0]; near = [C, GG, 0, 0]; } else gr = [1, floorY - tH(x), dHdx(x), 0.055 * PF]; }
    var list = [free]; if (near) for (i = 0; i < 5; i++) if (!near[0].gone[i]) { q = ballPosS(near[0], near[1], i); list.push([q.x + near[2], q.y + near[3], 0, near[1].r]); }
    var sx = (x - ST.cx) * ST.z + W / 2, sy = (y - ST.cy) * ST.z + H / 2, dx = 0, dy = 0, n = 1;
    if (prevScr && !MAN && !reduce) { dx = (sx - prevScr.x) * 0.6; dy = (sy - prevScr.y) * 0.6; var dd = Math.hypot(dx, dy); if (dd > rb * 0.12 && dd < W * 0.3) n = Math.min(10, Math.ceil(dd / (rb * 0.09)) + 1); else dx = dy = 0; }
    prevScr = { x: sx, y: sy };
    O.ball({ x: x, y: y, r: rb, dx: dx / ST.z, dy: dy / ST.z, n: n, sph: list, self: 0, gr: gr, gb: gb, spin: spin, seam: 1 });
    O.end();
  }
  function drawScene() {
    if (OB && window.Objects3.ready() !== (cv.width === 1)) sizeCanvases();
    ctxB.setTransform(dpr, 0, 0, dpr, 0, 0); ctxB.clearRect(0, 0, W, H);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    var showBall = mode === "flight" || (mode === "site" && ST.bvis && !captured);
    drawAmbient(); drawDust(); drawTerrain(showBall);
    setCam(ctx);
    var vx0 = ST.cx - W / (2 * ST.z) - 60, vx1 = ST.cx + W / (2 * ST.z) + 60, vy0 = ST.cy - H / (2 * ST.z) - 60, vy1 = ST.cy + H / (2 * ST.z) + 60;
    var showG = vx0 < W + 100 && vy0 < H, showC = (ST.c2.show || captured) && CXo + W > vx0 && CXo < vx1 && CYo + H > vy0 && CYo < vy1;
    var showS = ST.sc.show && SXw + W > vx0 && SXw < vx1 && SYw + H > vy0 && SYw < vy1;
    if (OB && window.Objects3.ready()) { drawObjects(showBall, showG, showS, showC); return; }
    if (showG) drawCradle(C, GG, mode !== "gate" && ropeG ? { rope: [null, null, null, null, ropeG] } : null, 0, 0);
    if (showS) drawScale();
    if (showC) { ctx.save(); ctx.translate(CXo, CYo); drawCradle(C2, GC, { rope: [null, null, null, null, captured ? null : ropeC] }, CXo, CYo); ctx.restore(); }
    if (showBall) {
      if (mode === "flight" && showG) baseShadow(GG, 0, 0, ST.bx, ST.by);
      if (showC && ST.tDump >= 0) baseShadow(GC, CXo, CYo, ST.bx, ST.by);
      drawBall(ST.bx, ST.by);
      // thrown off the dish, the ball leaves between the pan's strings: the near string passes in front of it
      if (ST.sc.show && DP && ST.tDump > DP.tSep && ST.tDump < DP.clr.t + 0.5) {
        var pl = plateL(ST.sc.a), ex = pl.x, ey = pl.y - SG.str;
        ctx.save(); ctx.translate(SXw, SYw); ctx.globalAlpha = ST.haze;
        panAt(pl, -SW.L.psi, function () { ctx.lineCap = "round"; ctx.strokeStyle = "rgba(204,210,216,.75)"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(pl.x - SG.ph * 0.96, pl.y - 6); ctx.stroke(); });
        ctx.restore();
      }
    } else prevScr = null;
    if (showG) drawCradleFront(GG, 0, 0);
    if (showC) { ctx.save(); ctx.translate(CXo, CYo); drawCradleFront(GC, CXo, CYo); ctx.restore(); }
  }

  /* ---------- clack counter: a rolling odometer ---------- */
  var odoEl = $("#odo"), funEl = $("#fun"), odoShown = -1, plEl = $("#clkS");
  function setOdo(n) {
    if (!odoEl) return;
    funEl.classList.toggle("on", n > 0);
    if (n === odoShown) return;
    var s = n.toLocaleString("en-US");
    if (odoEl.dataset.s === undefined || odoEl.dataset.s.length !== s.length) {
      var prev = odoEl.dataset.s || "", html = "";
      for (var i = 0; i < s.length; i++) {
        if (s[i] === ",") { html += '<span class="sep">,</span>'; continue; }
        var st = "";
        for (var d = 0; d <= 10; d++) st += "<span>" + (d % 10) + "</span>";
        html += '<span class="col"><span class="st" data-d="0">' + st + "</span></span>";
      }
      odoEl.innerHTML = html;
      var pd = prev.replace(/,/g, ""), sd0 = s.replace(/,/g, ""), off = sd0.length - pd.length;
      $$(".st", odoEl).forEach(function (el, k) { var v = k - off >= 0 && pd[k - off] ? +pd[k - off] : 0; el.style.transition = "none"; el.style.transform = "translateY(" + (-v * 10 / 11 * 100 / 10) + "%)"; el.dataset.d = v; });
      void odoEl.offsetWidth;
    }
    odoEl.dataset.s = s;
    var digits = s.replace(/,/g, "");
    $$(".st", odoEl).forEach(function (el, k) {
      var v = +digits[k], cur = +el.dataset.d;
      if (v === cur) return;
      el.style.transition = "";
      if (v === 0 && cur === 9) {
        el.style.transform = "translateY(" + (-100 * 10 / 11) + "%)";
        setTimeout(function () { el.style.transition = "none"; el.style.transform = "translateY(0%)"; void el.offsetWidth; el.style.transition = ""; }, 560);
      } else el.style.transform = "translateY(" + (-v * 100 / 11) + "%)";
      el.dataset.d = v;
    });
    if (plEl) plEl.textContent = n === 1 ? "clack" : "clacks";
    odoShown = n;
  }

  /* ---------- DOM ---------- */
  var holdI = -1, rxReach = 0.8, oYou = $("#oYou"), oUs = $("#oUs"), oLine = $("#oLine"), panelOp = [], panelOn = [], dpx = $$("[data-px]"), shownTier = -1, prog = $("#prog");
  function updateDom() {
    world.style.transform = "translate(" + (W / 2 - ST.cx * ST.z).toFixed(2) + "px," + (H / 2 - ST.cy * ST.z).toFixed(2) + "px) scale(" + ST.z.toFixed(4) + ")";
    var i, Pf = mode === "site" ? Pr : 0;
    if (mode === "site" && !cine && zone === 0 && ctl === "rest") holdI = Math.round(X); else if (mode !== "site" || cine || zone !== 0) holdI = -1;
    if (mode === "site" && gate.style.display !== "none") { var gw2 = clamp((ST.cx - W / 2) / (CP[0] - xA), 0, 1), go = 1 - clamp(E3(gw2) * 2.6, 0, 1); gate.style.opacity = go.toFixed(3); if (go < 0.005) gate.style.display = "none"; }
    for (i = 0; i < panels.length; i++) {
      // a station's words stay up until the ball has rolled out from under them
      var onp = (mode === "site" && !cine && zone === 0 && (predN === i || (holdI === i && X > i - 0.45 && X < i + rxReach))) || (i === 0 && mode === "flight" && GFt > GF.tAir - 0.7);
      if (panelOn[i] !== onp) { panelOn[i] = onp; panels[i].classList.toggle("on", onp); }
      var cxp = CP[i] - xA + W / 2, dist = Math.abs(ST.cx - cxp), op = 1 - sm5((dist / dsp - 0.1) / 0.5);
      if (panelOp[i] !== op) { panelOp[i] = op; panels[i].style.opacity = op.toFixed(3); panels[i].style.visibility = op < 0.01 ? "hidden" : "visible"; }
    }
    dpx.forEach(function (el) { var pi = +el.parentNode.dataset.i, off = (ST.cx - (CP[pi] - xA + W / 2)) * parseFloat(el.dataset.px); el.style.transform = "translateX(" + (-off).toFixed(1) + "px)"; });
    var so = mode === "site" ? smooth(6.75, 7.05, Pf) * (1 - smooth(10.04, 10.3, Pf)) : 0;
    vScale.style.opacity = so.toFixed(3);
    var tier = Pf < 7 ? 0 : clamp(Math.round(Pf - 7), 0, 3);
    if (tier !== shownTier) {
      var first = shownTier === -1, prevTier = shownTier; shownTier = tier;
      if (first || so < 0.05) { reveal(oYou, TIERS[tier].you); reveal(oUs, TIERS[tier].us); oLine.textContent = TIERS[tier].line; placeOur(); }
      else {
        tierDir = tier > prevTier ? 1 : -1; tierT = tSim; click(0.7);
        if (!reduce) { SP.av += 0.12 * tierDir; SW.R.v += 0.22 * tierDir; SW.L.v -= 0.1 * tierDir; }
        reveal(oYou, TIERS[tier].you); reveal(oUs, TIERS[tier].us); oLine.textContent = TIERS[tier].line; placeOur(); }
    }
    ctText.classList.toggle("show", mode === "site" && captured && tSim - capT > 0.35);
    prog.style.width = (clamp(Pf, 0, 11) / 11 * 100) + "%"; cueEl.style.opacity = Pf > 6.4 ? "0" : "";
    var di = Math.round(Pf); for (i = 0; i < dots.length; i++) dots[i].classList.toggle("on", i === di);
  }

  /* ---------- loop ---------- */
  var last = performance.now();
  var pfN = 0, pfSlow = 0;
  function frame(now) {
    var raw = now - last, dt = Math.min(0.033, raw / 1000); last = now;
    // full device resolution while the frame rate holds; up to two steps down if it doesn't
    if (!MAN && !DPRQ && booted && QL < 2 && dpr > 1 && now - bootT > 2000 && raw < 250) {
      pfN++; if (raw > 22) pfSlow++;
      if (pfN >= 120) { if (pfSlow > 30) { QL++; DPRMAX = 2; sizeCanvases(); } pfN = 0; pfSlow = 0; }
    }
    if (!MAN) { update(dt); drawScene(); updateDom(); }
    requestAnimationFrame(frame);
  }
  function splitWords(el) {
    var idx = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (w) {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(" ")); return; }
            var o = document.createElement("span"), q = document.createElement("span");
            o.className = "w"; q.className = "wi"; q.style.setProperty("--i", idx++); q.textContent = w; o.appendChild(q); frag.appendChild(o);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1 && n.tagName !== "BR") walk(n);
      });
    })(el);
  }
  $$(".panel h2, .panel h3").forEach(splitWords);
  function reveal(el, txt) { el.classList.add("sw"); el.classList.remove("in"); el.textContent = txt; splitWords(el); void el.offsetWidth; el.classList.add("in"); }
  window.addEventListener("resize", function () { layout(); });
  layout(); setOdo(0);
  if (DBG) {
    window.__dbg = {
      go: function (p) { if (mode !== "site") { mode = "site"; gate.style.display = "none"; body.classList.remove("locked"); body.classList.add("site"); loader.style.display = "none"; C.gone[4] = true; } setState(p); update(0); drawScene(); updateDom(); return ST; },
      tick: function (n, dt) { for (var i = 0; i < (n || 1); i++) update(dt || 1 / 60); drawScene(); updateDom(); },
      wheel: function (d) { wheelIn(d); },
      touch: function (ph, x, y) { if (ph === 0) pDown(99, x, y, "touch"); else if (ph === 1) pMove(99, x, y, "touch"); else pUp(99); },
      grabTest: 0,
      grab: function (ph, x, y) { if (ph === 0) return pDown(77, x, y, "mouse"); if (ph === 1) pMove(77, x, y, "mouse"); else pUp(77); },
      key: function (dir) { stepKey(dir); },
      pull: function (side, idx, frac) { loader.style.display = "none"; var a = GG.maxA * (frac || 1) * side; C.lift(side, idx + 1, Math.abs(a)); dropAll(C); gArm = true; gClacks = 0; gReady = null; },
      skip: function () { launch(true); },
      ballXY: function (i, two) { var cr = two ? C2 : C, g = two ? GC : GG, q = ballPos(cr, g, i), ox = two ? CXo : 0, oy = two ? CYo : 0; return { x: (q.x + ox - ST.cx) * ST.z + W / 2, y: (q.y + oy - ST.cy) * ST.z + H / 2 }; },
      state: function () { return { mode: mode, P: P, X: X, V: V, ctl: ctl, air: B.air, ent: B.ent, tau: tau, zone: zone, Pr: Pr, cine: cine && { k: cine.k, t: cine.t, dir: cine.dir }, captured: captured, clacks: gClacks, c2: c2Clacks, bx: ST.bx, by: ST.by, cx: ST.cx, cy: ST.cy, z: ST.z, GFt: GFt }; },
      st: ST, dur: function () { return DUR; },
      tables: function () { return { W: W, H: H, rb: rb, G: G, GG: { L: GG.L, barY: GG.barY, yb: GG.yb, maxA: GG.maxA }, GC: { L: GC.L, yb: GC.yb, barY: GC.barY, piv: GC.piv, po: GC.po, extR: GC.extR, k: C2.k }, LA: { tFlat: LA.tFlat, tLip: LA.tLip, tLand: LA.tLand, tEnd: LA.tEnd, v0: LA.v0, vx: LA.vx, Rr: Rr, Dd: Dd, vyL: LA.vyL, tail: LA.tTail }, DP: { vE: DP.vE, tau: DP.tau, xLand: DP.xLand, thCap: DP.thCap, tStop: DP.tStop, tSep: DP.tSep, clr: DP.clr, tLand: DP.tLand, tCap: DP.tCap, tEnd: DP.tEnd, eB: DP.eB, vxB: DP.vxB, omCap: DP.omCap, extR: GC.extR }, GF: GF && { tAir: GF.tAir, xR: GF.xR, vR: GF.vR, xm: GF.xm, tSet: GF.tSet, hits: GF.hits }, CP: CP, SXw: SXw, SYw: SYw, CXo: CXo, CYo: CYo }; }
    };
  }
  requestAnimationFrame(frame);
})();
