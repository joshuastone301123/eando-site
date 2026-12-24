/* Booking panel for the header and closing buttons. Cal.com holds the calendar; everything the visitor sees is drawn here.
   No key and no Cal.com script. If anything here fails to run, each button is still a plain link to the booking page. */
(function () {
  "use strict";
  var btns = [document.getElementById("cta"), document.getElementById("bookBtn")], btn = btns[1];
  if (!btns[0] || !btn || !window.fetch || !window.HTMLDialogElement || !window.AbortController) return;

  var PAGE = btn.href, API = "https://api.cal.com/v2/", USER = "joshuapollak", EVENT = "intro", MINUTES = 30, FRESH = 120000;
  var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  var reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
  var clock = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 === false ? "h23" : "h12";
  function fmt(o) { return new Intl.DateTimeFormat("en-US", o); }
  var fDay = fmt({ weekday: "long", month: "long", day: "numeric" }), fMonth = fmt({ month: "long", year: "numeric" }), fMon = fmt({ month: "long" });
  var fTime = fmt({ hour: "numeric", minute: "2-digit", hourCycle: clock });

  // some browsers still report these cities by their old names
  var RENAMED = { Calcutta: "Kolkata", Katmandu: "Kathmandu", Rangoon: "Yangon", Saigon: "Ho Chi Minh City", Kiev: "Kyiv" };
  function zoneName() {
    if (tz === "UTC" || tz === "Etc/UTC") return "Coordinated Universal Time (UTC)";
    var name = tz, city = tz.indexOf("/") > 0 ? tz.split("/").pop().replace(/_/g, " ") : "";
    city = RENAMED[city] || city;
    try { name = fmt({ timeZone: tz, timeZoneName: "longGeneric" }).formatToParts(new Date()).filter(function (p) { return p.type === "timeZoneName"; })[0].value; } catch (_) {}
    return city && name.indexOf(city) < 0 ? name + " (" + city + ")" : name;
  }
  function describe(el) { [fDay.format(slot), span(slot), zoneName()].forEach(function (t, i) { el.children[i].textContent = t; }); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function key(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function fromKey(k) { var p = k.split("-"); return new Date(+p[0], p[1] - 1, +p[2]); }
  function span(d) {
    var a = fTime.format(d), b = fTime.format(new Date(+d + MINUTES * 60000)), half = /\s(AM|PM)$/;
    return (half.test(a) && a.slice(-2) === b.slice(-2) ? a.replace(half, "") : a) + " to " + b;
  }

  var dlg = document.createElement("dialog");
  dlg.className = "bk"; dlg.setAttribute("aria-labelledby", "bkT1");
  dlg.innerHTML =
    '<div class="bk-scrim"></div><div class="bk-panel">' +
    '<section class="bk-v" data-v="time">' +
      '<div class="tag">Intro call</div><h2 class="giant bk-h" id="bkT1" tabindex="-1"><span>Pick <em>a time.</em></span></h2><p class="bk-sub">30 minutes on Google Meet.</p>' +
      '<p class="bk-note" role="alert" hidden></p>' +
      '<div class="bk-pick"><div class="bk-mh"><h3 id="bkM" aria-live="polite"></h3><button type="button" class="bk-ar" data-go="-1" aria-label="Previous month"><svg viewBox="0 0 24 24"><path d="M14.5 5 8 12l6.5 7"/></svg></button><button type="button" class="bk-ar" data-go="1" aria-label="Next month"><svg viewBox="0 0 24 24"><path d="M9.5 5 16 12l-6.5 7"/></svg></button></div>' +
      '<div class="bk-wd" aria-hidden="true"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>' +
      '<div class="bk-days" role="group" aria-labelledby="bkM"></div>' +
      '<div class="bk-load" role="status"><i></i><span>Loading open times</span></div>' +
      '<div class="bk-times"><h3 id="bkD" aria-live="polite"></h3><div class="bk-ts" role="group" aria-labelledby="bkD"></div></div></div>' +
      '<p class="bk-tz"></p>' +
      '<div class="bk-fail" role="alert" hidden><p></p><div class="bk-row"><button type="button" class="pill bk-again">Try again</button><a class="bk-ln" target="_blank" rel="noopener">Use the booking page</a></div></div>' +
    '</section>' +
    '<section class="bk-v" data-v="form" hidden>' +
      '<div class="tag">Intro call</div><h2 class="giant bk-h" id="bkT2" tabindex="-1"><span>Your <em>details.</em></span></h2>' +
      '<div class="bk-sum"><div><strong></strong><span></span><span></span></div><button type="button" class="bk-ln bk-back">Change</button></div>' +
      '<form novalidate>' +
        '<label for="bkN">Name</label><input id="bkN" name="name" type="text" autocomplete="name" maxlength="120" required aria-describedby="bkNe"><p class="bk-e" id="bkNe" hidden></p>' +
        '<label for="bkE">Email</label><input id="bkE" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="200" required aria-describedby="bkEe"><p class="bk-e" id="bkEe" hidden></p>' +
        '<label for="bkO">What would you like to talk about? <i>Optional</i></label><textarea id="bkO" name="note" rows="3" maxlength="1000"></textarea>' +
        '<div class="bk-fail" role="alert" hidden><p></p><a class="bk-ln" target="_blank" rel="noopener">Use the booking page</a></div>' +
        '<button type="submit" class="pill big bk-go"><span>Book the call</span></button><p class="bk-fine">Bookings run through Cal.com. <a href="privacy.html" target="_blank" rel="noopener">Privacy</a></p>' +
      '</form>' +
    '</section>' +
    '<section class="bk-v" data-v="done" hidden>' +
      '<div class="tag">Intro call</div><h2 class="giant bk-h" id="bkT3" tabindex="-1"><span>You’re <em>booked.</em></span></h2>' +
      '<div class="bk-when"><strong></strong><span></span><span></span></div>' +
      '<p class="bk-sub">The invite and Google Meet link are on their way to <b></b>. To move or cancel the call, use the links in that email.</p>' +
      '<button type="button" class="pill big bk-end">Done</button>' +
    '</section></div>' +
    '<button type="button" class="bk-x" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
  document.body.appendChild(dlg);

  function q(s, el) { return (el || dlg).querySelector(s); }
  function qa(s) { return Array.prototype.slice.call(dlg.querySelectorAll(s)); }
  var panel = q(".bk-panel"), V = { time: q('[data-v="time"]'), form: q('[data-v="form"]'), done: q('[data-v="done"]') };
  var daysEl = q(".bk-days"), timesEl = q(".bk-ts"), noteEl = q(".bk-note"), form = q("form"), goBtn = q(".bk-go");
  var fName = q("#bkN"), fMail = q("#bkE"), fNote = q("#bkO"), failT = q(".bk-fail", V.time), failF = q(".bk-fail", V.form);
  qa("a.bk-ln").forEach(function (a) { a.href = PAGE; });
  q(".bk-tz").textContent = "Times are in " + zoneName() + ".";

  var days = null, at = 0, busy = null, state = "idle", mon = null, day = null, slot = null, view = "time", open = false, sending = false, shut = 0;

  /* ---------- Cal.com ---------- */
  function call(path, version, ms, opt) {
    var ac = new AbortController(), t = setTimeout(function () { ac.abort(); }, ms), o = opt || {};
    o.headers = Object.assign({ "cal-api-version": version }, o.headers); o.signal = ac.signal;
    return fetch(API + path, o).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) { clearTimeout(t); return { ok: r.ok && !!j && j.status === "success", status: r.status, json: j }; });
    }, function (e) { clearTimeout(t); throw e; });
  }
  function load(force) {
    if (busy) return busy;
    if (!force && days && Date.now() - at < FRESH) return Promise.resolve(true);
    var n = new Date(), end = new Date(n.getFullYear(), n.getMonth() + 3, 0);
    if (!days) { state = "loading"; drawTime(); }
    busy = call("slots?" + new URLSearchParams({ username: USER, eventTypeSlug: EVENT, start: key(n), end: key(end), timeZone: tz }), "2024-09-04", 12000).then(function (r) {
      if (!r.ok) throw new Error("slots " + r.status);
      var out = {};
      Object.keys(r.json.data).forEach(function (k) { r.json.data[k].forEach(function (s) { var d = new Date(s.start), kk = key(d); (out[kk] = out[kk] || []).push(d); }); });
      Object.keys(out).forEach(function (k) { out[k].sort(function (a, b) { return a - b; }); });
      days = out; at = Date.now(); state = Object.keys(out).length ? "ready" : "none"; return true;
    }).catch(function () { if (!days || force) state = "error"; return false; }).then(function (ok) {
      busy = null; if (state === "ready") settle(); drawTime(); return ok;
    });
    return busy;
  }

  /* ---------- day and time ---------- */
  function keys() { return days ? Object.keys(days).sort() : []; }
  function settle() {
    var ks = keys();
    if (!day || !days[day]) day = ks.filter(function (k) { return !day || k >= day; })[0] || ks[0];
    if (!mon || !ks.some(function (k) { return k.slice(0, 7) === key(mon).slice(0, 7); })) showMonth(day);
  }
  function showMonth(k) { var d = fromKey(k); mon = new Date(d.getFullYear(), d.getMonth(), 1); }
  function drawTime() {
    var now = new Date(), m0 = new Date(now.getFullYear(), now.getMonth(), 1), m2 = new Date(now.getFullYear(), now.getMonth() + 2, 1), today = key(now), html = "", inMonth, tab;
    if (!mon) mon = m0;
    V.time.dataset.state = state;
    failT.hidden = state !== "error" && state !== "none"; q(".bk-tz").hidden = !failT.hidden;
    q("p", failT).textContent = state === "none" ? "There are no open times in the next few weeks." : "The open times didn’t load.";
    q(".bk-again").hidden = state === "none";
    q("#bkM").textContent = fMonth.format(mon);
    q('[data-go="-1"]').disabled = mon <= m0; q('[data-go="1"]').disabled = mon >= m2 || state !== "ready";
    inMonth = keys().filter(function (k) { return k.slice(0, 7) === key(mon).slice(0, 7); });
    tab = inMonth.indexOf(day) >= 0 ? day : inMonth[0];
    var d = new Date(mon), last = new Date(mon.getFullYear(), mon.getMonth() + 1, 0), i, k, c, sat;
    d.setDate(1 - d.getDay());
    for (; d <= last; d.setDate(d.getDate() + 7)) {
      sat = new Date(d); sat.setDate(d.getDate() + 6);
      if (key(sat) < today) continue;
      for (i = 0; i < 7; i++) {
        c = new Date(d); c.setDate(d.getDate() + i); k = key(c);
        if (c.getMonth() !== mon.getMonth()) html += "<span></span>";
        else if (days && days[k]) html += '<button type="button" class="bk-d" data-k="' + k + '" tabindex="' + (k === tab ? 0 : -1) + '" aria-pressed="' + (k === day) + '" aria-label="' + fDay.format(c) + ", " + days[k].length + (days[k].length > 1 ? " open times" : " open time") + '">' + c.getDate() + "</button>";
        else html += '<span class="bk-n">' + c.getDate() + "</span>";
      }
    }
    daysEl.innerHTML = html;
    drawTimes(inMonth);
  }
  function drawTimes(inMonth) {
    var on = state === "ready" && inMonth.indexOf(day) >= 0;
    q("#bkD").textContent = state !== "ready" ? "" : on ? fDay.format(fromKey(day)) : inMonth.length ? "Pick a day in " + fMon.format(mon) + "." : "No open times in " + fMon.format(mon) + ".";
    timesEl.innerHTML = on ? days[day].map(function (d, i) { return '<button type="button" class="bk-t" style="--i:' + i + '" data-t="' + (+d) + '">' + fTime.format(d) + "</button>"; }).join("") : "";
  }
  function pickDay(k, focus) {
    day = k; if (key(mon).slice(0, 7) !== k.slice(0, 7)) showMonth(k);
    drawTime(); if (focus) q('[data-k="' + k + '"]').focus();
  }
  function turn(n) { mon = new Date(mon.getFullYear(), mon.getMonth() + n, 1); drawTime(); }

  daysEl.addEventListener("click", function (e) { var b = e.target.closest(".bk-d"); if (b) { noteEl.hidden = true; pickDay(b.dataset.k, true); } });
  daysEl.addEventListener("keydown", function (e) {
    var b = e.target.closest(".bk-d"), ks = keys(), i, t, d, m;
    if (!b) return;
    i = ks.indexOf(b.dataset.k);
    if (e.key === "ArrowRight") t = ks[i + 1];
    else if (e.key === "ArrowLeft") t = ks[i - 1];
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      d = fromKey(b.dataset.k); d.setDate(d.getDate() + (e.key === "ArrowDown" ? 7 : -7)); d = key(d);
      t = e.key === "ArrowDown" ? ks.filter(function (k) { return k >= d; })[0] : ks.filter(function (k) { return k <= d; }).pop();
    } else if (e.key === "Home" || e.key === "End") { m = ks.filter(function (k) { return k.slice(0, 7) === b.dataset.k.slice(0, 7); }); t = e.key === "Home" ? m[0] : m.pop(); }
    else return;
    e.preventDefault(); if (t) pickDay(t, true);
  });
  timesEl.addEventListener("click", function (e) {
    var b = e.target.closest(".bk-t"); if (!b) return;
    slot = new Date(+b.dataset.t); failF.hidden = true; noteEl.hidden = true;
    describe(q(".bk-sum div"));
    show("form");
  });
  qa(".bk-ar").forEach(function (b) { b.addEventListener("click", function () { turn(+b.dataset.go); if (b.disabled) q(".bk-ar:not(:disabled)").focus(); }); });
  q(".bk-again").addEventListener("click", function () { days = null; q("#bkT1").focus(); load(true); });
  q(".bk-back").addEventListener("click", function () { if (!sending) show("time"); });

  /* ---------- details ---------- */
  function fieldError(el, msg) { var p = document.getElementById(el.id + "e"); p.textContent = msg; p.hidden = !msg; if (msg) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid"); }
  function checkName() { fieldError(fName, fName.value.trim() ? "" : "Add your name."); return !!fName.value.trim(); }
  function checkMail() { var v = fMail.value.trim(), ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); fieldError(fMail, ok ? "" : v ? "This email looks incomplete." : "Add your email."); return ok; }
  [[fName, checkName], [fMail, checkMail]].forEach(function (f) { f[0].addEventListener("input", function () { if (f[0].hasAttribute("aria-invalid")) f[1](); }); });
  function setSending(on) { sending = on; goBtn.setAttribute("aria-disabled", on); goBtn.classList.toggle("wait", on); q("span", goBtn).textContent = on ? "Booking" : "Book the call"; [fName, fMail, fNote].forEach(function (f) { f.readOnly = on; }); }
  function formFail(msg) { q("p", failF).textContent = msg; failF.hidden = false; failF.scrollIntoView({ block: "nearest" }); }

  form.addEventListener("submit", function (e) {
    e.preventDefault(); if (sending) return;
    var a = checkName(), b = checkMail(); if (!a || !b) { (a ? fMail : fName).focus(); return; }
    var body = { start: slot.toISOString().replace(".000Z", "Z"), username: USER, eventTypeSlug: EVENT, attendee: { name: fName.value.trim(), email: fMail.value.trim(), timeZone: tz, language: "en" } };
    if (fNote.value.trim()) body.bookingFieldsResponses = { notes: fNote.value.trim() };
    failF.hidden = true; setSending(true);
    call("bookings", "2026-02-25", 25000, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) {
      if (r.ok) return booked(body.attendee.email);
      return refused(r);
    }, function () { setSending(false); formFail("The connection dropped before the booking was confirmed. Check your email for an invite before you try again."); });
  });
  function refused(r) {
    var why = JSON.stringify(r.json || ""), gone = r.status === 409 || /already has booking|not available|no_available|no available|booking_limit|booking limit|limit_reached/i.test(why);
    return load(true).then(function (ok) {
      setSending(false);
      var k = key(slot), still = ok && (days[k] || []).some(function (d) { return +d === +slot; });
      if (gone && still) { days[k] = days[k].filter(function (d) { return +d !== +slot; }); if (!days[k].length) delete days[k]; }
      if (ok && (gone || !still)) {
        if (!keys().length) state = "none"; else { day = k; settle(); showMonth(day); }
        drawTime(); noteEl.textContent = "That time was just taken. Here’s what’s still open."; noteEl.hidden = state === "none"; show("time"); return;
      }
      if (r.status === 400 && /email/i.test(why)) { fieldError(fMail, "This email wasn’t accepted. Check it and try again."); fMail.focus(); return; }
      formFail("The booking didn’t go through. Try again, or book on Cal.com.");
    });
  }
  function booked(mail) {
    setSending(false); days = null; at = 0; state = "idle";
    describe(q(".bk-when"));
    q(".bk-sub b", V.done).textContent = mail;
    show("done"); window.dispatchEvent(new Event("eo:booked"));
  }

  /* ---------- panel ---------- */
  function show(v) {
    view = v;
    Object.keys(V).forEach(function (k) { V[k].hidden = k !== v; V[k].classList.remove("in"); });
    var h = q(".bk-h", V[v]); dlg.setAttribute("aria-labelledby", h.id);
    panel.scrollTop = 0; void panel.offsetWidth; V[v].classList.add("in");
    if (!open) return;
    if (v === "form" && matchMedia("(hover:hover) and (pointer:fine)").matches) fName.focus({ preventScroll: true }); else h.focus({ preventScroll: true });
  }
  function openPanel() {
    clearTimeout(shut); if (!dlg.open) dlg.showModal();
    if (view === "done") { form.reset(); slot = null; day = null; mon = null; view = "time"; }
    open = true; void dlg.offsetWidth; dlg.classList.add("on"); document.body.classList.add("booking");
    if (state === "error") { days = null; load(true); } else load();
    if (view === "time") { if (state === "ready") settle(); drawTime(); }
    show(view);
  }
  function closePanel() {
    if (!open) return;
    open = false; dlg.classList.remove("on"); document.body.classList.remove("booking"); noteEl.hidden = true;
    shut = setTimeout(function () { dlg.close(); btn.focus({ preventScroll: true }); }, reduce ? 0 : 300);
  }
  btns.forEach(function (b) {
    ["pointerenter", "pointerdown", "focus"].forEach(function (t) { b.addEventListener(t, function () { if (!open) load(); }); });
    b.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      btn = b; openPanel(); e.preventDefault();
    });
  });
  dlg.addEventListener("cancel", function (e) { e.preventDefault(); closePanel(); });
  q(".bk-scrim").addEventListener("click", closePanel); q(".bk-x").addEventListener("click", closePanel); q(".bk-end").addEventListener("click", closePanel);
  dlg.addEventListener("keydown", function (e) {
    if (e.key !== "Tab") return;
    var f = qa("button,a[href],input,textarea").filter(function (el) { return !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null; }), a = document.activeElement, first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (a === first || f.indexOf(a) < 0)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  });
  // the scene listens on window for keys and the wheel: nothing done while the panel is open may reach it
  ["keydown", "wheel"].forEach(function (t) {
    dlg.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true });
    window.addEventListener(t, function (e) {
      if (!dlg.open || dlg.contains(e.target)) return;
      e.stopImmediatePropagation(); if (t === "wheel") e.preventDefault(); else if (e.key === "Escape") closePanel();
    }, { capture: true, passive: false });
  });
})();
