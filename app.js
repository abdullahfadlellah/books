/* ================= app ================= */
(function () {
  "use strict";

  var L = window.LIBRARY, C = window.CONTACT || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var AR = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  function ar(n) { return String(n).replace(/\d/g, function (d) { return AR[+d]; }); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }

  var K = {
    theme: "bf.theme", accent: "bf.accent", layout: "bf.layout", orient: "bf.orient",
    speed: "bf.speed", zoom: "bf.zoom", reader: "bf.reader.v1",
    page: function (id) { return "bf.page." + id; },
    notes: function (id) { return "bf.notes." + id; },
    time: function (id) { return "bf.time." + id; }
  };
  function get(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }

  var toastTimer;
  function toast(msg) {
    var t = $("#toast"); if (!t) return;
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }

  /* ---------- reader identity ---------- */
  var reader = get(K.reader, null);
  if (!reader || !reader.id) {
    var id = "", abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", buf;
    try { buf = new Uint8Array(6); crypto.getRandomValues(buf); for (var i = 0; i < 6; i++) id += abc[buf[i] % abc.length]; }
    catch (e) { for (var j = 0; j < 6; j++) id += abc[Math.floor(Math.random() * abc.length)]; }
    reader = { id: id, name: "" }; set(K.reader, reader);
  }
  function wmLabel() { return reader.name ? reader.name + " · " + reader.id : reader.id; }

  /* ---------- preferences ---------- */
  var prefs = {
    theme: get(K.theme, "day"),
    accent: get(K.accent, "olive"),
    layout: get(K.layout, "single"),
    orient: get(K.orient, "portrait"),
    speed: get(K.speed, "normal"),
    zoom: get(K.zoom, 100)
  };
  var SPEEDS = { slow: 22000, normal: 12000, fast: 6000 };

  function applyPrefs() {
    var h = document.documentElement;
    h.setAttribute("data-theme", prefs.theme);
    h.setAttribute("data-accent", prefs.accent);
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", prefs.theme === "night" ? "#0C1110" : "#F7F5EF");
    var tb = $("#themeBtn");
    if (tb) {
      tb.setAttribute("aria-label", prefs.theme === "night" ? "الوضع النهاري" : "الوضع الليلي");
      tb.innerHTML = '<svg class="ic"><use href="#i-' + (prefs.theme === "night" ? "sun" : "moon") + '"/></svg>';
    }
    $$(".sw").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.accent === prefs.accent ? "true" : "false"); });
    $$(".seg").forEach(function (seg) {
      var key = seg.dataset.key;
      $$("button", seg).forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.val) === String(prefs[key]) ? "true" : "false");
      });
    });
    var rv = $("#readerView");
    if (rv) { rv.setAttribute("data-layout", prefs.layout); rv.setAttribute("data-orient", prefs.orient); }
  }
  function setPref(k, v) { prefs[k] = v; set(K[k], v); applyPrefs(); }

  /* ---------- shelf ---------- */
  function bookById(id) { for (var i = 0; i < L.books.length; i++) if (L.books[i].id === id) return L.books[i]; return null; }
  function pageSrc(b, n) { return "pages/" + b.id + "/" + (n < 10 ? "0" + n : n) + ".jpg"; }
  function coverSrc(b) { return "covers/" + b.id + ".jpg"; }

  function renderShelf() {
    var host = $("#shelves"); host.innerHTML = "";
    var total = L.books.length;
    $("#shelfMeta").innerHTML = "<b>" + ar(total) + "</b> " + (total === 1 ? "كتاب" : "كتب") +
      " · <b>" + ar(L.topics.length) + "</b> " + (L.topics.length === 1 ? "موضوع" : "مواضيع");
    var idx = $("#topicIndex"); idx.innerHTML = "";
    L.topics.forEach(function (tp, ti) {
      if (!L.books.some(function (b) { return b.topic === tp.id; })) return;
      var a = document.createElement("a");
      a.href = "#t-" + tp.id;
      a.innerHTML = "<i>" + ar(ti + 1) + "</i>" + esc(tp.name);
      a.addEventListener("click", function (e) {
        e.preventDefault();
        var el = document.getElementById("t-" + tp.id);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      idx.appendChild(a);
    });

    L.topics.forEach(function (tp, ti) {
      var books = L.books.filter(function (b) { return b.topic === tp.id; });
      if (!books.length) return;
      var sec = document.createElement("section");
      sec.className = "topic"; sec.id = "t-" + tp.id;
      sec.innerHTML =
        '<div class="topic-head">' +
          '<span class="topic-num">' + ar(ti + 1) + '</span>' +
          '<h2 class="topic-name">' + esc(tp.name) + '</h2>' +
          '<span class="topic-count">' + ar(books.length) + ' ' + (books.length === 1 ? "كتاب" : "كتب") + '</span>' +
        '</div>' +
        '<div class="grid"></div>';
      var grid = $(".grid", sec);
      books.forEach(function (b) {
        var saved = get(K.page(b.id), 1);
        var card = document.createElement("button");
        card.type = "button"; card.className = "card"; card.dataset.id = b.id;
        card.setAttribute("aria-label", "افتح " + b.title);
        card.innerHTML =
          '<div class="cover">' +
            '<img src="' + coverSrc(b) + '" alt="غلاف ' + esc(b.title) + '" loading="lazy" draggable="false">' +
            (b.note ? '<span class="card-sample">' + esc(b.note) + '</span>' : '') +
          '</div>' +
          '<div class="card-body">' +
            '<h3 class="card-title">' + esc(b.title) + '</h3>' +
            '<span class="card-kind">' + esc(b.kind) + ' · ' + ar(b.pages) + ' صفحات</span>' +
            (saved > 1 ? '<span class="card-resume"><i></i>توقفت عند ص ' + ar(saved) + '</span>' : '') +
          '</div>';
        card.addEventListener("click", function () { openBook(b); });
        grid.appendChild(card);
      });
      host.appendChild(sec);
    });
  }
  function refreshResume() {
    $$(".card").forEach(function (card) {
      var b = bookById(card.dataset.id); if (!b) return;
      var saved = get(K.page(b.id), 1);
      var body = $(".card-body", card);
      var old = $(".card-resume", body); if (old) old.remove();
      if (saved > 1) {
        var s = document.createElement("span");
        s.className = "card-resume"; s.innerHTML = "<i></i>توقفت عند ص " + ar(saved);
        body.appendChild(s);
      }
    });
  }

  /* ---------- reader state ---------- */
  var view = $("#shelfView"), rv = $("#readerView"), stage = $("#stage"), panes = $("#panes");
  var cur = { book: null, page: 1 };
  var autoTimer = null, autoOn = false;

  function notesOf(id) { return get(K.notes(id), []); }
  function saveNotes(id, arr) { set(K.notes(id), arr); }

  function openBook(b, page) {
    cur.book = b;
    var saved = get(K.page(b.id), 1);
    cur.page = Math.min(Math.max(1, page || saved), b.pages);
    $("#rTitle").textContent = b.title;
    $("#rKind").textContent = b.kind + " · " + ar(b.pages) + " صفحات";
    $("#rTotal").textContent = ar(b.pages);
    view.hidden = true; rv.hidden = false;
    document.body.style.overflow = "hidden";
    applyPrefs();
    renderPages();
    updateNotesBadge();
    startTime();
    if (!page && saved > 1) toast("عدنا بك إلى الصفحة " + ar(cur.page));
    else if (page && page > 1) { /* deep link */ }
    history.replaceState(null, "", "#/" + b.id + "/" + cur.page);
    window.scrollTo(0, 0);
  }
  function closeBook() {
    stopAuto(); stopTime(); refreshResume();
    rv.hidden = true; view.hidden = false; cur.book = null;
    document.body.style.overflow = "";
    history.replaceState(null, "", "#/");
  }

  /* ---------- panes ---------- */
  function paneRange() {
    var b = cur.book, p = cur.page;
    if (prefs.layout !== "spread") return [p];
    if (p <= 1) return [1];
    var o = (p % 2 === 1) ? p : p - 1;              // الصفحة اليمنى فردية دائمًا
    if (b.pages % 2 === 0 && o === b.pages - 1) return [b.pages, b.pages - 1];
    var arr = [o];
    if (o - 1 >= 2) arr.push(o - 1);
    return arr;
  }

  function buildPane(n) {
    var el = document.createElement("div");
    el.className = "pane"; el.dataset.page = n;
    el.innerHTML = '<img src="' + pageSrc(cur.book, n) + '" alt="صفحة ' + ar(n) + ' من ' + esc(cur.book.title) + '" draggable="false">' +
      '<div class="wm"></div><div class="marks"></div><div class="hit"></div>';
    return el;
  }

  function renderPages() {
    if (!cur.book) return;
    panes.innerHTML = "";
    paneRange().forEach(function (n) { panes.appendChild(buildPane(n)); });
    sizePages();
    $$(".pane", panes).forEach(function (p) {
      var n = +p.dataset.page;
      buildWatermark($(".wm", p), n);
      drawMarks(p, n);
      wirePane(p, n);
    });
    updateChrome();
    preload();
  }

  function sizePages() {
    var pad = prefs.orient === "landscape" ? 0 : 20;
    var availW = Math.max(120, stage.clientWidth - pad * 2);
    var availH = Math.max(120, stage.clientHeight - pad * 2);
    var n = panes.children.length || 1, gap = prefs.orient === "landscape" ? 0 : 2;
    var aspect = 1000 / 1414;
    var maxW = (availW - gap * (n - 1)) / n;
    var w = Math.min(availH * aspect, maxW);
    var z = prefs.zoom / 100;
    panes.style.setProperty("--pw", Math.round(w * z) + "px");
    panes.style.setProperty("--ph", Math.round((w / aspect) * z) + "px");
  }

  function updateChrome() {
    var b = cur.book; if (!b) return;
    var r = paneRange(), first = Math.min.apply(null, r), last = Math.max.apply(null, r);
    $("#rPage").textContent = r.length > 1 ? ar(first) + "–" + ar(last) : ar(first);
    $("#rTotal").textContent = ar(b.pages);
    $("#rProg").style.width = Math.min(100, (last / b.pages) * 100) + "%";
    $("#prevBtn").disabled = first <= 1;
    $("#nextBtn").disabled = last >= b.pages;
    $("#zoomVal").textContent = ar(prefs.zoom) + "٪";
    updateTimeLabel();
    set(K.page(b.id), first);
    if (location.hash !== "#/" + b.id + "/" + first) history.replaceState(null, "", "#/" + b.id + "/" + first);
  }

  function preload() {
    var b = cur.book; if (!b) return;
    [1, 2, 3].forEach(function (k) {
      var n = paneRange().slice(-1)[0] + k;
      if (n <= b.pages) { var im = new Image(); im.src = pageSrc(b, n); }
    });
  }

  function goTo(page) {
    if (!cur.book) return;
    var t = Math.min(Math.max(1, page), cur.book.pages);
    if (t === cur.page) return;
    cur.page = t; stopAuto(); resetAutoTimer();
    renderPages();
  }
  function nextPage() {
    if (prefs.layout !== "spread") { goTo(cur.page + 1); return; }
    var r = paneRange(), hi = Math.max.apply(null, r), lo = Math.min.apply(null, r);
    if (hi >= cur.book.pages) return;
    goTo(hi === 1 ? 3 : hi + 2);
  }
  function prevPage() {
    if (prefs.layout !== "spread") { goTo(cur.page - 1); return; }
    var lo = Math.min.apply(null, paneRange());
    goTo(lo <= 1 ? 1 : lo - 2);
  }

  /* ---------- watermark ---------- */
  function buildWatermark(layer, pageNum) {
    var label = wmLabel(), html = "";
    for (var r = 0; r < 7; r++) {
      for (var c = 0; c < 3; c++) {
        var top = 4 + r * 14 + (c % 2 ? 4 : 0);
        var left = -14 + c * 40 + (r % 2 ? 8 : 0);
        html += '<span style="top:' + top + '%;left:' + left + '%">' + esc(label) + "</span>";
      }
    }
    layer.innerHTML = html;
  }

  /* ---------- marks ---------- */
  function drawMarks(pane, n) {
    var layer = $(".marks", pane); layer.innerHTML = "";
    notesOf(cur.book.id).filter(function (x) { return x.page === n; }).forEach(function (x, i) {
      var el = document.createElement("div");
      if (x.type === "pin") {
        el.className = "mark pin"; el.style.top = x.y + "%"; el.style.left = x.x + "%";
        el.textContent = ar(x.seq || i + 1);
      } else {
        el.className = "mark hl";
        el.style.top = x.y + "%"; el.style.left = x.x + "%";
        el.style.width = x.w + "%"; el.style.height = x.h + "%";
      }
      el.title = x.text || "تظليل";
      el.addEventListener("click", function (ev) { ev.stopPropagation(); openNoteEditor(x); });
      layer.appendChild(el);
    });
  }

  window.__bf = { openBook: openBook, closeBook: closeBook, goTo: goTo };
  /* ---------- pane interaction: notes & highlights ---------- */
  var mode = "read";

  function setMode(m) {
    mode = m;
    $$(".hit", panes).forEach(function (h) { h.classList.toggle("armed", m !== "read"); });
    if (m === "pin") toast("اضغط على موضع في الصفحة لوضع الملاحظة");
    if (m === "hl") toast("اسحب على مقطع من الصفحة لتظليله");
  }

  function pctOf(el, ev) {
    var r = el.getBoundingClientRect();
    return {
      x: Math.min(100, Math.max(0, ((ev.clientX - r.left) / r.width) * 100)),
      y: Math.min(100, Math.max(0, ((ev.clientY - r.top) / r.height) * 100))
    };
  }

  function wirePane(pane, n) {
    var hit = $(".hit", pane);
    hit.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    var drag = null;
    hit.addEventListener("pointerdown", function (ev) {
      if (mode === "read") return;
      ev.preventDefault();
      var p = pctOf(hit, ev);
      if (mode === "pin") { setMode("read"); openNoteEditor({ type: "pin", page: n, x: p.x, y: p.y, text: "", id: null }); return; }
      drag = { x0: p.x, y0: p.y, el: document.createElement("div") };
      drag.el.className = "mark draft";
      drag.el.style.left = p.x + "%"; drag.el.style.top = p.y + "%";
      $(".marks", pane).appendChild(drag.el);
      try { hit.setPointerCapture(ev.pointerId); } catch (e) { }
    });
    hit.addEventListener("pointermove", function (ev) {
      if (!drag) return;
      var p = pctOf(hit, ev);
      var x = Math.min(drag.x0, p.x), y = Math.min(drag.y0, p.y);
      drag.last = { x: x, y: y, w: Math.abs(p.x - drag.x0), h: Math.abs(p.y - drag.y0) };
      drag.el.style.left = x + "%"; drag.el.style.top = y + "%";
      drag.el.style.width = drag.last.w + "%"; drag.el.style.height = drag.last.h + "%";
    });
    hit.addEventListener("pointerup", function () {
      if (!drag) return;
      var d = drag; drag = null;
      if (d.el.parentNode) d.el.parentNode.removeChild(d.el);
      setMode("read");
      if (!d.last || d.last.w < 1.5 || d.last.h < 0.7) { toast("التظليل صغير جدًا، جرّب مرة أخرى"); return; }
      openNoteEditor({ type: "hl", page: n, x: d.last.x, y: d.last.y, w: d.last.w, h: d.last.h, text: "", id: null });
    });
  }

  /* ---------- note editor ---------- */
  var editing = null;
  function openNoteEditor(n) {
    editing = n;
    $("#noteTitle").textContent = n.type === "pin" ? "ملاحظة على موضع" : "تظليل";
    $("#noteText").value = n.text || "";
    $("#noteDelete").hidden = !n.id;
    openSheet($("#noteSheet"));
    setTimeout(function () { $("#noteText").focus(); }, 260);
  }
  $("#noteSave").addEventListener("click", function () {
    if (!editing || !cur.book) return;
    var arr = notesOf(cur.book.id), text = $("#noteText").value.trim();
    if (editing.id) {
      arr.forEach(function (x) { if (x.id === editing.id) x.text = text; });
    } else {
      var seq = 1 + arr.filter(function (x) { return x.type === "pin"; }).length;
      arr.push({
        id: "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        type: editing.type, page: editing.page, x: editing.x, y: editing.y, w: editing.w, h: editing.h,
        text: text, seq: seq, at: Date.now()
      });
    }
    saveNotes(cur.book.id, arr);
    closeSheets(); renderPages(); updateNotesBadge();
    toast(text ? "حُفظت الملاحظة" : "حُفظ الموضع");
  });
  $("#noteDelete").addEventListener("click", function () {
    if (!editing || !editing.id || !cur.book) return;
    saveNotes(cur.book.id, notesOf(cur.book.id).filter(function (x) { return x.id !== editing.id; }));
    closeSheets(); renderPages(); updateNotesBadge(); toast("حُذفت الملاحظة");
  });

  /* ---------- notes sheet ---------- */
  function updateNotesBadge() {
    if (!cur.book) { $("#notesCount").hidden = true; return; }
    var n = notesOf(cur.book.id).length;
    var b = $("#notesCount");
    b.hidden = !n; b.textContent = n > 99 ? "٩٩+" : ar(n);
  }
  function renderNotesSheet() {
    var host = $("#notesBody"), arr = cur.book ? notesOf(cur.book.id) : [];
    arr = arr.slice().sort(function (a, b) { return a.page - b.page || (a.at || 0) - (b.at || 0); });
    $("#notesTitle").textContent = "الملاحظات (" + ar(arr.length) + ")";
    if (!arr.length) {
      host.innerHTML = '<div class="empty">لا ملاحظات بعد.<br>أضف ملاحظة على موضع، أو ظلِّل مقطعًا من الصفحة.</div>';
      return;
    }
    host.innerHTML = "";
    arr.forEach(function (n) {
      var el = document.createElement("button");
      el.type = "button"; el.className = "note-item";
      el.innerHTML = '<div class="nmeta"><span>صفحة ' + ar(n.page) + ' · ' + (n.type === "pin" ? "ملاحظة" : "تظليل") + '</span>' +
        '<span>' + new Date(n.at || Date.now()).toLocaleDateString("ar-EG") + '</span></div>' +
        (n.text ? esc(n.text) : '<span style="color:var(--faint)">بلا نص</span>');
      el.addEventListener("click", function () {
        closeSheets();
        if (n.page !== cur.page) { cur.page = n.page; renderPages(); }
        setTimeout(function () { openNoteEditor(n); }, 220);
      });
      host.appendChild(el);
    });
  }

  /* ---------- settings sheet ---------- */
  function openSettings() {
    $("#wmName").value = reader.name || "";
    $("#wmHint").innerHTML = "رمزك على الصفحات: <b>" + esc(reader.id) + "</b> — يظهر مع اسمك إن كتبته.";
    var t = Math.round(getTime(cur.book ? cur.book.id : "") / 60);
    var left = cur.book ? Math.max(0, cur.book.pages - cur.page) : 0;
    $("#timeHint").innerHTML = cur.book
      ? "قرأت في هذا الكتاب <b>" + (t ? ar(t) + " دقيقة" : "أقل من دقيقة") + "</b> — والمتبقي تقديرًا <b>" + ar(Math.max(1, Math.round(left * 0.75))) + " دقيقة</b>."
      : "يُحسب وقت القراءة داخل كل كتاب.";
    openSheet($("#settingsSheet"));
  }
  $("#wmSave").addEventListener("click", function () {
    reader.name = $("#wmName").value.trim().slice(0, 40);
    set(K.reader, reader);
    closeSheets(); renderPages(); toast(reader.name ? "حُفظ الاسم على العلامة المائية" : "أُزيل الاسم");
  });

  /* ---------- buy sheet ---------- */
  function buildBuy() {
    var b = cur.book; if (!b) return;
    var rows = [];
    if (C.whatsapp) {
      var num = String(C.whatsapp).replace(/[^\d]/g, "");
      var msg = encodeURIComponent((C.whatsappText || ("مرحبًا، أريد طلب كتاب: " + b.title)).trim());
      rows.push({ href: "https://wa.me/" + num + "?text=" + msg, ic: "i-wa", label: "واتساب", sub: "" });
    }
    if (C.facebook) rows.push({ href: C.facebook, ic: "i-fb", label: "فيسبوك", sub: "" });
    if (C.email) rows.push({ href: "mailto:" + C.email + "?subject=" + encodeURIComponent("طلب كتاب: " + b.title), ic: "i-mail", label: "بريد إلكتروني", sub: C.email });
    var html = '<div class="buy-book"><img src="' + coverSrc(b) + '" alt=""><div><h4>' + esc(b.title) + '</h4><span>' +
      esc(b.kind) + (b.buy && b.buy.price ? " · " + esc(b.buy.price) : "") + '</span></div></div>';
    if (rows.length) {
      html += '<div class="buy-links">' + rows.map(function (r) {
        return '<a class="buy-link" href="' + esc(r.href) + '" target="_blank" rel="noopener">' +
          '<svg class="ic"><use href="#' + r.ic + '"/></svg>' + esc(r.label) +
          (r.sub ? "<small>" + esc(r.sub) + "</small>" : "") + "</a>";
      }).join("") + "</div>";
    } else {
      html += '<p class="buy-note">للطلب والاستفسار: تُضاف بيانات التواصل هنا قريبًا.</p>';
    }
    if (C.note) html += '<p class="buy-note">' + esc(C.note) + "</p>";
    $("#buyBody").innerHTML = html;
  }

  /* ---------- sheets plumbing ---------- */
  var scrim = $("#scrim"), openSheetEl = null;
  function openSheet(el) {
    closeSheets(true);
    el.hidden = false; scrim.hidden = false; openSheetEl = el;
    document.body.style.overflow = "hidden";
  }
  function closeSheets(keepScrim) {
    $$(".sheet").forEach(function (s) { s.hidden = true; });
    openSheetEl = null;
    if (!keepScrim) { scrim.hidden = true; if (!rv.hidden) document.body.style.overflow = "hidden"; else document.body.style.overflow = ""; }
  }
  scrim.addEventListener("click", function () { closeSheets(); });
  $$(".sheet-close").forEach(function (b) { b.addEventListener("click", function () { closeSheets(); }); });

  /* ---------- auto page turning ---------- */
  function setAutoIcon() {
    $("#autoBtn").innerHTML = '<svg class="ic"><use href="#i-' + (autoOn ? "pause" : "play") + '"/></svg>';
    $("#autoBtn").setAttribute("aria-pressed", autoOn ? "true" : "false");
    $("#autoBtn").setAttribute("aria-label", autoOn ? "إيقاف التقليب التلقائي" : "تقليب تلقائي");
  }
  function startAuto() {
    if (!cur.book) return;
    autoOn = true; setAutoIcon();
    clearInterval(autoTimer);
    autoTimer = setInterval(function () {
      var last = Math.max.apply(null, paneRange());
      if (last >= cur.book.pages) { stopAuto(); toast("وصلت إلى آخر صفحة"); return; }
      nextPage();
    }, SPEEDS[prefs.speed] || 12000);
  }
  function stopAuto() { autoOn = false; clearInterval(autoTimer); autoTimer = null; setAutoIcon(); }
  function resetAutoTimer() { if (autoOn) startAuto(); }
  $("#autoBtn").addEventListener("click", function () { autoOn ? stopAuto() : startAuto(); });

  /* ---------- reading time ---------- */
  var tRun = 0, tAcc = 0, tTimer = null;
  function getTime(id) { return id ? get(K.time(id), 0) : 0; }
  function startTime() {
    if (!cur.book) return;
    tAcc = getTime(cur.book.id); tRun = Date.now();
    clearInterval(tTimer);
    tTimer = setInterval(function () { saveTime(); updateTimeLabel(); }, 10000);
    updateTimeLabel();
  }
  function saveTime() {
    if (!cur.book || !tRun) return;
    var total = tAcc + (Date.now() - tRun) / 1000;
    set(K.time(cur.book.id), Math.round(total));
  }
  function stopTime() {
    saveTime(); tRun = 0; clearInterval(tTimer); tTimer = null;
  }
  function updateTimeLabel() {
    if (!cur.book) return;
    var total = tAcc + (tRun ? (Date.now() - tRun) / 1000 : 0);
    var m = Math.floor(total / 60);
    var txt = m >= 60 ? ar(Math.floor(m / 60)) + " س " + ar(m % 60) + " د" : ar(m) + " د";
    var el = $("#rTime b"); if (el) el.textContent = m >= 60 ? ar(Math.floor(m / 60)) + ":" + ar(m % 60) : ar(m);
    $("#rTime").title = "وقت القراءة في هذا الكتاب: " + (m ? ar(m) + " دقيقة" : "أقل من دقيقة");
  }

  /* ---------- zoom ---------- */
  var ZOOMS = [75, 100, 125, 150, 200];
  function zoomStep(dir) {
    var i = ZOOMS.indexOf(prefs.zoom); if (i < 0) i = 1;
    i = Math.min(ZOOMS.length - 1, Math.max(0, i + dir));
    setPref("zoom", ZOOMS[i]); sizePages();
  }
  $("#zoomIn").addEventListener("click", function () { zoomStep(1); });
  $("#zoomOut").addEventListener("click", function () { zoomStep(-1); });

  /* ---------- global wiring ---------- */
  $("#backBtn").addEventListener("click", closeBook);
  $("#prevBtn").addEventListener("click", prevPage);
  $("#nextBtn").addEventListener("click", nextPage);
  $("#notesBtn").addEventListener("click", function () { renderNotesSheet(); openSheet($("#notesSheet")); });
  $("#pinTool").addEventListener("click", function () { closeSheets(); setMode("pin"); });
  $("#hlTool").addEventListener("click", function () { closeSheets(); setMode("hl"); });
  $("#settingsBtn").addEventListener("click", openSettings);
  $("#buyBtn").addEventListener("click", function () { buildBuy(); openSheet($("#buySheet")); });

  $("#themeBtn").addEventListener("click", function () { setPref("theme", prefs.theme === "night" ? "day" : "night"); });
  var pop = $("#palettePop");
  $("#paletteBtn").addEventListener("click", function (e) {
    e.stopPropagation();
    pop.hidden = !pop.hidden;
    $("#paletteBtn").setAttribute("aria-expanded", String(!pop.hidden));
  });
  document.addEventListener("click", function (e) {
    if (!pop.hidden && !pop.contains(e.target) && e.target.id !== "paletteBtn") { pop.hidden = true; $("#paletteBtn").setAttribute("aria-expanded", "false"); }
  });
  $$(".sw").forEach(function (b) {
    b.addEventListener("click", function () { setPref("accent", b.dataset.accent); pop.hidden = true; });
  });
  $$(".seg button").forEach(function (b) {
    b.addEventListener("click", function () {
      var key = b.parentNode.dataset.key;
      setPref(key, key === "zoom" ? +b.dataset.val : b.dataset.val);
      if (key === "layout" || key === "orient" || key === "zoom") { sizePages(); if (key === "layout") renderPages(); }
    });
  });

  document.addEventListener("keydown", function (e) {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) {
      if (e.key === "Escape") { closeSheets(); }
      return;
    }
    if (!openSheetEl) {
      if (e.key === "Escape") { if (!rv.hidden) closeBook(); return; }
      if (rv.hidden) return;
      if (e.key === "ArrowLeft" || e.key === "PageDown" || e.key === " ") { e.preventDefault(); nextPage(); }
      else if (e.key === "ArrowRight" || e.key === "PageUp") { e.preventDefault(); prevPage(); }
      else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomStep(1); }
      else if (e.key === "-") { e.preventDefault(); zoomStep(-1); }
      else if (e.key === "p") { setMode(mode === "pin" ? "read" : "pin"); }
      else if (e.key === "h") { setMode(mode === "hl" ? "read" : "hl"); }
    } else if (e.key === "Escape") { closeSheets(); }
  });

  /* swipe */
  var tX = 0, tY = 0, tracking = false;
  stage.addEventListener("touchstart", function (e) {
    if (e.touches.length !== 1) return;
    tX = e.touches[0].clientX; tY = e.touches[0].clientY; tracking = true;
  }, { passive: true });
  stage.addEventListener("touchend", function (e) {
    if (!tracking) return; tracking = false;
    var dx = e.changedTouches[0].clientX - tX, dy = e.changedTouches[0].clientY - tY;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.6) { dx < 0 ? nextPage() : prevPage(); }
  }, { passive: true });

  var rz;
  window.addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(sizePages, 120); });
  document.addEventListener("visibilitychange", function () {
    if (!cur.book) return;
    if (document.hidden) stopTime(); else startTime();
  });
  stage.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  /* ---------- boot ---------- */
  function route() {
    var m = (location.hash || "").match(/^#\/([^/]+)(?:\/(\d+))?/);
    if (m && bookById(m[1])) {
      var b = bookById(m[1]);
      if (rv.hidden) openBook(b, m[2] ? +m[2] : null);
      else if (+m[2] && +m[2] !== cur.page) goTo(+m[2]);
    } else if (!rv.hidden) closeBook();
  }
  applyPrefs();
  renderShelf();
  setAutoIcon();
  window.addEventListener("hashchange", route);
  route();
})();
