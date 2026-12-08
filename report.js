/* التقرير: بناء الشيت وتصديره PDF أو إكسل — كله على الجهاز */
(function () {
  var LS_RPT = "hawafez.report.v1";
  var SECS = [
    { id: "mali", name: "مالي", sheet: "مالى", tag: "((المالى))" },
    { id: "idari", name: "إداري", sheet: "ادارى", tag: "((الادارى))" },
    { id: "groups", name: "مجموعات", sheet: "مجموعات", tag: "" },
    { id: "misc", name: "مكافأت متنوعة", sheet: "مكافأت متنوعة", tag: "" },
    { id: "mirrors", name: "المرايا", sheet: "المرايا", tag: "" }
  ];

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s === undefined || s === null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function n(v) { var x = num(v); return x === null ? 0 : x; }
  function money(v) { return fmt(round2(v === null || v === undefined ? 0 : v), 2); }
  function round2(v) { return Math.round((Number(v) || 0) * 100) / 100; }

  function loadRules() {
    try {
      var raw = localStorage.getItem("hawafez.v2");
      if (raw) { var s = JSON.parse(raw); if (s && s.sections) return migrate(s); }
    } catch (e) {}
    return defaultState();
  }

  function loadReport() {
    var def = {
      school: "مدرسة الاورمان الفيوم مودرن",
      month: "",
      mali: [], idari: [], groups: [], misc: []
    };
    try {
      var raw = localStorage.getItem(LS_RPT);
      if (raw) {
        var r = JSON.parse(raw);
        if (r && typeof r === "object") {
          def.school = r.school || def.school;
          def.month = r.month || "";
          ["mali", "idari", "groups", "misc"].forEach(function (k) {
            if (Array.isArray(r[k])) def[k] = r[k];
          });
        }
      }
    } catch (e) {}
    return def;
  }
  function saveReport() {
    try { localStorage.setItem(LS_RPT, JSON.stringify(report)); } catch (e) {}
  }

  var rules = loadRules();
  var report = loadReport();
  var curSec = "mali";

  function secDef(id) {
    return SECS.filter(function (s) { return s.id === id; })[0] || SECS[0];
  }
  function rulesSection(id) {
    var byId = (rules.sections || []).filter(function (s) { return s.id === id; })[0];
    if (byId) return byId;
    var want = id === "idari" ? "إداري" : "مالي";
    return (rules.sections || []).filter(function (s) {
      return String(s.name).replace(/[أإآ]/g, "ا").trim() === want.replace(/[أإآ]/g, "ا");
    })[0] || (rules.sections || [])[0];
  }
  function schoolId() {
    var name = String(report.school || "");
    var hit = (rules.schools || []).filter(function (s) { return name.indexOf(s.name) >= 0; })[0];
    return hit ? hit.id : ((rules.schools || [])[0] || {}).id;
  }
  function multiplierFor(secId, person) {
    var sec = rulesSection(secId);
    if (!sec) return { mult: 0, found: false };
    var want = normName(person);
    var row = null;
    (sec.multipliers || []).forEach(function (m) {
      if (row) return;
      if (want && normName(m.person) === want) row = m;
    });
    if (!row) return { mult: 0, found: false };
    var v = row.values ? num(row.values[schoolId()]) : null;
    return { mult: v === null ? 0 : v, found: v !== null };
  }

  function schoolLabel() {
    var id = schoolId();
    var hit = (rules.schools || []).filter(function (s) { return s.id === id; })[0];
    return hit ? hit.name : "";
  }

  function missingMult() {
    var out = [];
    ["mali", "idari"].forEach(function (k) {
      rowsOf(k).forEach(function (r, i) {
        var c = computeRow(k, r);
        if (!c.multFound) out.push({ sec: k, i: i + 1, acc: String(r.accountant === undefined || r.accountant === null ? "" : r.accountant).trim() });
      });
    });
    return out;
  }

  /* تنبيه واضح بدل الصفر الساكت: مين اللي ناقصه مضاعف في القواعد */
  function warnHtml() {
    var miss = missingMult();
    if (!miss.length) return "";
    var bySec = {};
    miss.forEach(function (m) { (bySec[m.sec] = bySec[m.sec] || []).push(m); });
    var out = "";
    Object.keys(bySec).forEach(function (k) {
      var secName = k === "mali" ? "مالي" : "إداري";
      var names = bySec[k].map(function (m) {
        return "«" + esc(m.acc || "من غير اسم محاسب") + "» (صف " + m.i + ")";
      }).join("، ");
      out += '<div class="rp-warn"><b>الأصفار اللي في الأعمدة دي مش غلط في الحساب: مفيش مضاعف في القواعد للمحاسب ' + names +
        ' في قسم «' + secName + '».</b><br>روح تبويب «القواعد» ← قسم «' + secName +
        '» ← جدول المضاعفات: ضيف اسم المحاسب زي ما هو مكتوب في خانة «المحاسب» بالظبط، وحط المضاعف قدام مدرسة «' +
        esc(schoolLabel()) + '». بعد كده الأرقام بتتحدث لوحدها.</div>';
    });
    return out;
  }

  /* ---------- حساب صف ---------- */
  function computeRow(secId, row) {
    var sec = rulesSection(secId) || {};
    var m = multiplierFor(secId, row.accountant);
    var fine = n(row.fine);
    var total = fine * m.mult;
    var kase = row.kase || "عادي";
    var dist = (sec.dist || []).filter(function (d) { return d.case === kase; });
    if (!dist.length) dist = (sec.dist || []).filter(function (d) { return d.case === "عادي"; });
    var accShare = 0, accInc = 0, mgrShare = 0, mgrInc = 0, ownerShare = 0;
    var mgrRate = 0.5;
    dist.forEach(function (d) { if (d.role === "مدير") mgrRate = num(d.inc) || 0; });
    dist.forEach(function (d) {
      var share = total * (num(d.pct) || 0);
      var inc = share * (num(d.inc) || 0);
      if (d.role === "محاسبين") { accShare += share; accInc += inc; }
      else if (d.role === "مدير") { mgrShare += share; mgrInc += inc; }
      else if (d.role === "صاحب الإيصال") {
        ownerShare += share;
        mgrShare += share;
        mgrInc += share * (num(d.inc) || 0 || mgrRate);
      }
    });
    var accounts = num(sec.accounts) || 1;
    var accColumn = kase === "إيصال نسرين" ? (accShare + accInc) / accounts : (accShare + accInc);
    return {
      mult: m.mult, multFound: m.found,
      fine: fine, total: total,
      accShare: accShare, accInc: accInc,
      mgrShare: mgrShare, mgrInc: mgrInc,
      ownerShare: ownerShare,
      accColumn: accColumn,
      perAcc: accounts
    };
  }

  function accountantsList() {
    var names = [];
    (rules.sections || []).forEach(function (s) {
      (s.multipliers || []).forEach(function (m) {
        if (names.indexOf(m.person) < 0) names.push(m.person);
      });
    });
    ["mali", "idari"].forEach(function (k) {
      report[k].forEach(function (r) {
        if (r.accountant && names.indexOf(r.accountant) < 0) names.push(r.accountant);
      });
    });
    return names;
  }

  function accountantsFor(secId) {
    var sec = rulesSection(secId) || {};
    var names = [];
    (sec.multipliers || []).forEach(function (m) {
      if (m.person && names.indexOf(m.person) < 0) names.push(m.person);
    });
    rowsOf(secId).forEach(function (r) {
      if (r.accountant && names.indexOf(r.accountant) < 0) names.push(r.accountant);
    });
    return names;
  }

  function rowsOf(secId) {
    return secId === "mali" || secId === "idari" ? report[secId] : [];
  }

  function sectionTotals(secId) {
    var t = { fine: 0, total: 0, accShare: 0, accInc: 0, mgrShare: 0, mgrInc: 0 };
    var perAcc = {};
    rowsOf(secId).forEach(function (r) {
      var c = computeRow(secId, r);
      t.fine += c.fine; t.total += c.total;
      t.accShare += c.accShare; t.accInc += c.accInc;
      t.mgrShare += c.mgrShare; t.mgrInc += c.mgrInc;
      perAcc[r.accountant] = (perAcc[r.accountant] || 0) + c.accColumn;
    });
    return { sums: t, perAcc: perAcc };
  }

  function miscTotal() {
    return report.misc.reduce(function (s, r) { return s + n(r.amount); }, 0);
  }
  function sectionGrand(secId) {
    var st = sectionTotals(secId);
    return st.sums.total + st.sums.accInc;
  }

  function mirrorsRows() {
    var per = {};
    ["mali", "idari"].forEach(function (k) {
      rowsOf(k).forEach(function (r) {
        var c = computeRow(k, r);
        per[r.accountant] = (per[r.accountant] || 0) + c.accColumn;
      });
    });
    report.misc.forEach(function (r) {
      if (!r.accountant) return;
      per[r.accountant] = (per[r.accountant] || 0) + n(r.amount);
    });
    return Object.keys(per).map(function (name) {
      var amt = per[name];
      return { accountant: name, amount: amt, pct4: amt * 0.04, pct3: amt * 0.03, net: amt - amt * 0.04 };
    });
  }

  /* ---------- الواجهة ---------- */
  function buildSecPicker() {
    var el = $("rp-sections");
    if (!el) return;
    el.innerHTML = "";
    SECS.forEach(function (s) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = s.name;
      if (s.id === curSec) b.classList.add("on");
      b.addEventListener("click", function () {
        curSec = s.id;
        hideUndo();
        buildSecPicker();
        renderEditor();
      });
      el.appendChild(b);
    });
  }

  var PASTE_HINT = {
    mali: "الصق صفوف الشيت: رقم الإيصال، سبب الغرامة، المخطئ، المحاسب، الغرامة — كل صف في سطر، والأعمدة بـ Tab.",
    idari: "الصق صفوف الشيت: رقم الإيصال، سبب الغرامة، المخطئ، المحاسب، الغرامة — كل صف في سطر، والأعمدة بـ Tab.",
    groups: "الصق: سبب الغرامة، المحاسب، المكافأة.",
    misc: "الصق: المكافأة/السبب، المحاسب، المبلغ، ملاحظات.",
    mirrors: "المرايا بتتحسب لوحدها من المالي والإداري والمتنوع. مفيش إدخال هنا."
  };

  function parsePaste(secId, text) {
    var out = [];
    String(text || "").split(/\r?\n/).forEach(function (line) {
      if (!line.trim()) return;
      var c = line.indexOf("\t") >= 0 ? line.split("\t") : line.split(/\s*;\s*/);
      if (secId === "mali" || secId === "idari") {
        out.push({
          receipt: (c[0] || "").trim(), reason: (c[1] || "").trim(),
          wrongdoer: (c[2] || "").trim(), accountant: (c[3] || "").trim(),
          fine: num(c[4]) || 0, kase: (c[5] || "").trim() || "عادي"
        });
      } else if (secId === "groups") {
        out.push({ reason: (c[0] || "").trim(), accountant: (c[1] || "").trim(), amount: num(c[2]) || 0 });
      } else if (secId === "misc") {
        out.push({ label: (c[0] || "").trim(), accountant: (c[1] || "").trim(), amount: num(c[2]) || 0, note: (c[3] || "").trim() });
      }
    });
    return out;
  }

  /* ---------- صفوف المالي/الإداري: خانه لكل بيان ---------- */
  var ROW_FIELDS = [
    { f: "receipt", label: "رقم الإيصال", type: "text", mode: "numeric" },
    { f: "fine", label: "مبلغ الغرامة", type: "number", mode: "decimal" },
    { f: "reason", label: "سبب الغرامة", type: "text", full: true },
    { f: "wrongdoer", label: "المخطئ", type: "text" },
    { f: "accountant", label: "المحاسب", type: "text", list: true }
  ];

  var saveTimer = null;
  function saveReportSoon() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = null; saveReport(); }, 250);
  }

  function emptyRow() {
    return { receipt: "", reason: "", wrongdoer: "", accountant: "", fine: "", kase: "عادي" };
  }

  function rowCalcText(secId, row) {
    var c = computeRow(secId, row);
    if (!c.multFound) return '<span class="bad">مفيش مضاعف للمحاسب ده في القواعد</span>';
    return 'المضاعف <b>' + c.mult + '</b> × <b>' + money(c.fine) + '</b> = <b>' + money(c.total) + '</b>';
  }

  var draftRow = null;

  function rowCardsHtml(secId) {
    var rows = report[secId] || [];
    var items = [];
    if (rows.length) {
      rows.forEach(function (r, i) { items.push({ r: r, i: i }); });
    } else if (draftRow) {
      items.push({ r: draftRow, i: -1 });
    }
    if (!items.length) {
      return '<p class="hint rp-none">مفيش صفوف في القسم ده لسه. دوس «+ ضيف صف» واكتب أول غرامة.</p>';
    }
    var html = "";
    items.forEach(function (it) {
      var r = it.r, i = it.i;
      html += '<div class="rp-row" data-row="' + i + '">' +
        '<div class="rp-row-head"><span>صف ' + (i < 0 ? 1 : i + 1) + '</span>' +
        '<button type="button" class="rp-del" data-del="' + i + '">حذف الصف</button></div>' +
        '<div class="rp-grid">';
      ROW_FIELDS.forEach(function (fd) {
        var v = r[fd.f];
        if (v === undefined || v === null) v = "";
        var attrs = 'data-i="' + i + '" data-f="' + fd.f + '"';
        if (fd.type === "number") attrs += ' type="number" step="any" inputmode="' + fd.mode + '"';
        else if (fd.mode) attrs += ' inputmode="' + fd.mode + '"';
        if (fd.list) attrs += ' list="rp-acc-list" autocomplete="off"';
        html += '<label class="rp-f' + (fd.full ? " full" : "") + '"><span>' + fd.label + '</span>' +
          '<input ' + attrs + ' value="' + esc(v) + '"></label>';
      });
      html += '</div>' +
        '<div class="rp-row-foot">' +
        '<label class="rp-case"><span>الحالة</span><select data-i="' + i + '" data-f="kase">' +
        '<option' + (r.kase === "إيصال نسرين" ? "" : " selected") + '>عادي</option>' +
        '<option' + (r.kase === "إيصال نسرين" ? " selected" : "") + '>إيصال نسرين</option>' +
        '</select></label>' +
        '<span class="rp-calc" data-calc="' + i + '">' + rowCalcText(secId, r) + '</span>' +
        '</div></div>';
    });
    return html;
  }

  function refreshAccList(secId) {
    var dl = $("rp-acc-list");
    if (!dl) return;
    dl.innerHTML = "";
    accountantsFor(secId).forEach(function (nm) {
      var o = document.createElement("option");
      o.value = nm;
      dl.appendChild(o);
    });
  }

  function renderSum(secId) {
    var el = $("rp-sum");
    if (!el) return;
    var rows = report[secId] || [];
    if (secId !== "mali" && secId !== "idari" || !rows.length) {
      el.classList.add("hidden");
      el.innerHTML = "";
      return;
    }
    var t = sectionTotals(secId).sums;
    el.classList.remove("hidden");
    var missSec = missingMult().filter(function (m) { return m.sec === secId; }).length;
    el.innerHTML = (missSec ? '<span class="bad">⚠ ' + missSec + ' صف من غير مضاعف في القواعد</span>' : '') +
      '<span>عدد الصفوف <b>' + rows.length + '</b></span>' +
      '<span>إجمالي الغرامات <b>' + money(t.fine) + '</b></span>' +
      '<span>إجمالي المكافآت <b>' + money(t.total) + '</b></span>' +
      '<span>مكافأة المحاسبين <b>' + money(t.accShare) + '</b></span>' +
      '<span>زيادة المحاسبين <b>' + money(t.accInc) + '</b></span>' +
      '<span>مكافأة المدير <b>' + money(t.mgrShare) + '</b></span>' +
      '<span>زيادة المدير <b>' + money(t.mgrInc) + '</b></span>';
  }

  function bindCardEvents(secId) {
    var box = $("rp-rows");
    if (!box) return;
    function apply(inp) {
      var i = Number(inp.dataset.i), f = inp.dataset.f;
      if (i < 0) {
        if (!draftRow) return;
        if (!report[secId]) report[secId] = [];
        report[secId].push(draftRow);
        draftRow = null;
        i = report[secId].length - 1;
        var card = inp.closest ? inp.closest(".rp-row") : null;
        if (card) {
          card.querySelectorAll('[data-i="-1"]').forEach(function (el) { el.dataset.i = String(i); });
        }
      }
      var row = (report[secId] || [])[i];
      if (!row) return;
      if (f === "fine") row.fine = inp.value === "" ? "" : (num(inp.value) || 0);
      else row[f] = inp.value;
      saveReportSoon();
      var cardEl = inp.closest ? inp.closest(".rp-row") : null;
      var cell = cardEl ? cardEl.querySelector("[data-calc]") : null;
      if (cell) cell.innerHTML = rowCalcText(secId, row);
      renderSum(secId);
      livePreview();
    }
    box.querySelectorAll("input,select").forEach(function (inp) {
      inp.addEventListener("input", function () { apply(inp); });
      inp.addEventListener("change", function () { apply(inp); });
    });
    box.querySelectorAll("[data-del]").forEach(function (b) {
      b.addEventListener("click", function () { deleteRow(secId, Number(b.dataset.del)); });
    });
  }

  var undoState = null, undoTimer = null;
  function showUndo(txt) {
    var bar = $("rp-undo");
    if (!bar) return;
    $("rp-undo-txt").textContent = txt;
    bar.classList.remove("hidden");
    if (undoTimer) clearTimeout(undoTimer);
    undoTimer = setTimeout(hideUndo, 9000);
  }
  function hideUndo() {
    undoState = null;
    if (undoTimer) { clearTimeout(undoTimer); undoTimer = null; }
    var bar = $("rp-undo");
    if (bar) bar.classList.add("hidden");
  }
  function deleteRow(secId, i) {
    if (i < 0) {
      draftRow = emptyRow();
      renderEditor();
      return;
    }
    var arr = report[secId] || [];
    if (!arr[i]) return;
    undoState = { sec: secId, index: i, row: arr[i] };
    arr.splice(i, 1);
    saveReport();
    renderEditor();
    livePreview();
    var label = undoState.row.reason || undoState.row.receipt || "";
    showUndo("اتحذف صف " + (i + 1) + (label ? " — " + label : ""));
  }
  function undoDelete() {
    if (!undoState) return;
    var st = undoState;
    var arr = report[st.sec] || [];
    arr.splice(Math.min(st.index, arr.length), 0, st.row);
    saveReport();
    hideUndo();
    renderEditor();
    hidePreview();
  }
  function addRow() {
    if (curSec !== "mali" && curSec !== "idari") return;
    if (!report[curSec]) report[curSec] = [];
    report[curSec].push(emptyRow());
    saveReport();
    hideUndo();
    renderEditor();
    livePreview();
    var cards = $("rp-rows").querySelectorAll(".rp-row");
    var last = cards[cards.length - 1];
    if (last) {
      if (last.scrollIntoView) last.scrollIntoView({ block: "center", behavior: "smooth" });
      var inp = last.querySelector("input");
      if (inp && inp.focus) inp.focus();
    }
  }

  function renderEditor() {
    var sec = secDef(curSec);
    var isMirror = curSec === "mirrors";
    var isRows = curSec === "mali" || curSec === "idari";

    $("rp-sec-title").textContent = "صفوف قسم " + sec.name;

    var rowsCard = $("rp-rows-card");
    if (rowsCard) rowsCard.classList.toggle("hidden", isMirror);
    var tableCard = $("rp-table-card");
    if (tableCard) tableCard.classList.toggle("hidden", isRows);

    draftRow = (isRows && !(report[curSec] || []).length) ? emptyRow() : null;
    if ($("rp-rows")) $("rp-rows").innerHTML = isRows ? rowCardsHtml(curSec) : "";
    if ($("rp-addrow")) $("rp-addrow").classList.toggle("hidden", !isRows);

    var pasteWrap = $("rp-paste-wrap");
    if (pasteWrap) {
      pasteWrap.classList.toggle("hidden", isMirror);
      if (isRows) pasteWrap.removeAttribute("open");
      else pasteWrap.setAttribute("open", "");
    }

    $("rp-paste-hint").textContent = isRows
      ? "اكتب كل غرامة في صف لوحدها — تقدر تزوّد صفوف أو تحذف صفوف على قد عدد الغرامات."
      : (PASTE_HINT[curSec] || "");
    if ($("rp-paste-hint2")) $("rp-paste-hint2").textContent = PASTE_HINT[curSec] || "";

    if ($("rp-table")) {
      $("rp-table").innerHTML = isRows ? "" : (isMirror ? mirrorsTableHtml() : rowsTableHtml(curSec));
    }

    refreshAccList(curSec);
    if (isRows) {
      bindCardEvents(curSec);
      renderSum(curSec);
    } else if (!isMirror) {
      bindRowEvents();
    }
  }

  function rowsTableHtml(secId) {
    if (secId === "mali" || secId === "idari") {
      var rows = report[secId];
      var html = '<div class="rp-scroll"><table class="dist rp-edit"><thead><tr>' +
        '<th>م</th><th>رقم الإيصال</th><th>سبب الغرامة</th><th>المخطئ</th><th>المحاسب</th><th>الغرامة</th><th>المضاعف</th><th>إجمالي المكافأة</th><th>الحالة</th><th></th>' +
        '</tr></thead><tbody>';
      rows.forEach(function (r, i) {
        var c = computeRow(secId, r);
        html += '<tr>' +
          '<td>' + (i + 1) + '</td>' +
          '<td><input data-i="' + i + '" data-f="receipt" value="' + esc(r.receipt) + '"></td>' +
          '<td><input data-i="' + i + '" data-f="reason" value="' + esc(r.reason) + '"></td>' +
          '<td><input data-i="' + i + '" data-f="wrongdoer" value="' + esc(r.wrongdoer) + '"></td>' +
          '<td><input data-i="' + i + '" data-f="accountant" value="' + esc(r.accountant) + '"></td>' +
          '<td><input data-i="' + i + '" data-f="fine" type="number" step="any" value="' + esc(r.fine) + '"></td>' +
          '<td class="' + (c.multFound ? '' : 'bad') + '">' + (c.multFound ? c.mult : '؟') + '</td>' +
          '<td>' + money(c.total) + '</td>' +
          '<td><select data-i="' + i + '" data-f="kase"><option' + (r.kase === "عادي" || !r.kase ? ' selected' : '') + '>عادي</option><option' + (r.kase === "إيصال نسرين" ? ' selected' : '') + '>إيصال نسرين</option></select></td>' +
          '<td><button class="btn danger small" data-del="' + i + '">حذف</button></td>' +
          '</tr>';
      });
      html += '</tbody></table></div>';
      return html;
    }
    if (secId === "groups") {
      var html = '<div class="rp-scroll"><table class="dist rp-edit"><thead><tr><th>م</th><th>سبب الغرامة</th><th>المحاسب</th><th>المكافأة</th><th></th></tr></thead><tbody>';
      report.groups.forEach(function (r, i) {
        html += '<tr><td>' + (i + 1) + '</td>' +
          '<td><input data-i="' + i + '" data-f="reason" value="' + esc(r.reason) + '"></td>' +
          '<td><input data-i="' + i + '" data-f="accountant" value="' + esc(r.accountant) + '"></td>' +
          '<td><input data-i="' + i + '" data-f="amount" type="number" step="any" value="' + esc(r.amount) + '"></td>' +
          '<td><button class="btn danger small" data-del="' + i + '">حذف</button></td></tr>';
      });
      return html + '</tbody></table></div>';
    }
    var html = '<div class="rp-scroll"><table class="dist rp-edit"><thead><tr><th>م</th><th>مكافأة</th><th>المحاسب</th><th>المبلغ</th><th>ملاحظات</th><th></th></tr></thead><tbody>';
    report.misc.forEach(function (r, i) {
      html += '<tr><td>' + (i + 1) + '</td>' +
        '<td><input data-i="' + i + '" data-f="label" value="' + esc(r.label) + '"></td>' +
        '<td><input data-i="' + i + '" data-f="accountant" value="' + esc(r.accountant) + '"></td>' +
        '<td><input data-i="' + i + '" data-f="amount" type="number" step="any" value="' + esc(r.amount) + '"></td>' +
        '<td><input data-i="' + i + '" data-f="note" value="' + esc(r.note) + '"></td>' +
        '<td><button class="btn danger small" data-del="' + i + '">حذف</button></td></tr>';
    });
    return html + '</tbody></table></div>';
  }

  function mirrorsTableHtml() {
    var rows = mirrorsRows();
    var html = '<div class="rp-scroll"><table class="dist"><thead><tr><th>م</th><th>المحاسب</th><th>المبلغ</th><th>نسبة 4%</th><th>نسبة 3%</th><th>الصافي</th></tr></thead><tbody>';
    rows.forEach(function (r, i) {
      html += '<tr><td>' + (i + 1) + '</td><td>' + esc(r.accountant) + '</td><td>' + money(r.amount) + '</td><td>' + money(r.pct4) + '</td><td>' + money(r.pct3) + '</td><td>' + money(r.net) + '</td></tr>';
    });
    return html + '</tbody></table></div>';
  }

  function bindRowEvents() {
    var box = $("rp-table");
    box.querySelectorAll("input,select").forEach(function (inp) {
      inp.addEventListener("change", function () {
        var i = Number(inp.dataset.i), f = inp.dataset.f;
        var arr = curSec === "mali" || curSec === "idari" ? report[curSec] : report[curSec];
        if (!arr[i]) return;
        arr[i][f] = (f === "fine" || f === "amount") ? (num(inp.value) || 0) : inp.value;
        saveReport();
        renderEditor();
        hidePreview();
      });
    });
    box.querySelectorAll("[data-del]").forEach(function (b) {
      b.addEventListener("click", function () {
        var arr = curSec === "mali" || curSec === "idari" ? report[curSec] : report[curSec];
        arr.splice(Number(b.dataset.del), 1);
        saveReport();
        renderEditor();
        hidePreview();
      });
    });
  }

  function dropFiles() {
    xlsxBuf = null;
    if (pdfUrl) { URL.revokeObjectURL(pdfUrl); pdfUrl = null; }
    pdfBlob = null;
    if ($("rp-pdf-frame")) $("rp-pdf-frame").removeAttribute("src");
    if ($("rp-xlsx-dl")) $("rp-xlsx-dl").disabled = true;
    if ($("rp-pdf-dl")) $("rp-pdf-dl").disabled = true;
    ["rp-xlsx-wrap", "rp-pdf-wrap"].forEach(function (id) {
      var el = $(id); if (el) el.classList.add("hidden");
    });
  }

  function hidePreview() {
    ["rp-preview-wrap", "rp-actions"].forEach(function (id) {
      var el = $(id); if (el) el.classList.add("hidden");
    });
    dropFiles();
  }

  /* تعديل رقم: الملفات الجاهزة بتبقى قديمة فتتشال، والمعاينة الظاهرة بتتحدّث لوحدها */
  var liveTimer = null;
  function livePreview() {
    dropFiles();
    var box = $("rp-preview-wrap");
    if (!box || box.classList.contains("hidden")) return;
    if (liveTimer) clearTimeout(liveTimer);
    liveTimer = setTimeout(function () { liveTimer = null; renderPreview(true); }, 800);
  }

  /* ---------- بناء التقرير ---------- */
  function titleBlock(secId) {
    var school = report.school || "";
    var month = report.month || "";
    var kind = secId === "mali" ? "((المالى))" : secId === "idari" ? "((الادارى))" : "";
    var t3;
    if (secId === "mali" || secId === "idari") {
      t3 = "مكافاة وحوافز المحاسبين " + kind + " " + school + (month ? " لشهر " + month : "");
    } else if (secId === "groups") {
      t3 = "مكافاة وحوافز المحاسبين متنوعة " + school + (month ? " لشهر " + month : "");
    } else if (secId === "misc") {
      t3 = "مكافاة وحوافز المحاسبين متنوعة " + school + (month ? " لشهر " + month : "");
    } else {
      t3 = "تابلوه حوافز الاداره الماليه" + (month ? " لشهر " + month : "");
    }
    return { l1: "الادارة المالية", l2: school, l3: t3 };
  }

  var HEAD_MAIN = ["م", "رقم الايصال", "سبب الغرامـــــــــــة", "المخطئ", "المحاسب", "الغرامة",
    "اجمالي المكافاة", "مكافأة المحاسبين", "زيادة المحاسب 44%", "مكافآة المدير",
    "زيادة المدير المالى 25% سفر + 20 % الزيادة باجمالى زيادة 50 %"];

  /* عدد أعمدة المحاسبين كما في ملفه: 3 أعمدة (ساره / ياسر / علاء محمد) */
  var TPL_ACC_COLS = { mali: 3, idari: 3 };

  function normName(s) {
    return String(s === undefined || s === null ? "" : s)
      .replace(/\s+/g, "").replace(/ة/g, "ه")
      .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ـ/g, "");
  }

  function buildSectionData(secId) {
    if (secId === "mali" || secId === "idari") {
      var accs = accountantsFor(secId);
      var cap = TPL_ACC_COLS[secId] || 0;
      if (cap && accs.length > cap) accs = accs.slice(0, cap);
      var head = HEAD_MAIN.concat(accs);
      var body = [];
      var totals = { fine: 0, total: 0, accShare: 0, accInc: 0, mgrShare: 0, mgrInc: 0 };
      var perAcc = {};
      rowsOf(secId).forEach(function (r, i) {
        var c = computeRow(secId, r);
        var line = [i + 1, r.receipt, r.reason, r.wrongdoer, r.accountant,
          round2(c.fine), round2(c.total), round2(c.accShare), round2(c.accInc), round2(c.mgrShare), round2(c.mgrInc)];
        var splitAll = (r.kase === "إيصال نسرين");
        accs.forEach(function (a) {
          line.push(splitAll || normName(a) === normName(r.accountant) ? round2(c.accColumn) : "");
        });
        totals.fine += c.fine; totals.total += c.total;
        totals.accShare += c.accShare; totals.accInc += c.accInc;
        totals.mgrShare += c.mgrShare; totals.mgrInc += c.mgrInc;
        var slot = null;
        accs.forEach(function (a) { if (normName(a) === normName(r.accountant)) slot = a; });
        if (r.kase === "إيصال نسرين") {
          accs.forEach(function (a) { perAcc[a] = (perAcc[a] || 0) + c.accColumn; });
        } else if (slot) {
          perAcc[slot] = (perAcc[slot] || 0) + c.accColumn;
        }
        body.push(line);
      });
      var totalLine = ["الاجمالى", "", "", "", "", round2(totals.fine), round2(totals.total),
        round2(totals.accShare), round2(totals.accInc), round2(totals.mgrShare), round2(totals.mgrInc)];
      accs.forEach(function (a) { totalLine.push(round2(perAcc[a] || 0)); });
      return { head: head, body: body, totalLine: totalLine, accs: accs, totals: totals };
    }
    if (secId === "groups") {
      var body2 = report.groups.map(function (r, i) { return [i + 1, r.reason, r.accountant, n(r.amount), ""]; });
      var sum = report.groups.reduce(function (s, r) { return s + n(r.amount); }, 0);
      return {
        head: ["م", "سبب الغرامـــــــــــة", "المحاسب", "المكافأة", "التوقيع"],
        body: body2,
        totalLine: ["الاجمالى", "", "", sum, ""],
        accs: [], totals: { total: sum }
      };
    }
    if (secId === "misc") {
      var body3 = report.misc.map(function (r, i) { return [i + 1, r.label, r.accountant, n(r.amount), r.note || ""]; });
      var sum3 = miscTotal();
      return {
        head: ["م", "مكافأت", "المحاسب", "المكافأة", "ملاحظات"],
        body: body3,
        totalLine: ["الاجمالى", "", "", sum3, ""],
        accs: [], totals: { total: sum3 }
      };
    }
    var rows = mirrorsRows();
    var body4 = rows.map(function (r, i) { return [i + 1, r.accountant, round2(r.amount), round2(r.pct4), round2(r.pct3), round2(r.net)]; });
    var t = rows.reduce(function (a, r) {
      a.amount += r.amount; a.pct4 += r.pct4; a.pct3 += r.pct3; a.net += r.net; return a;
    }, { amount: 0, pct4: 0, pct3: 0, net: 0 });
    return {
      head: ["م", "المحاسب", "المبلغ", "نسبة المندوب ال4%", "نسبة المندوب ال3%", "الصافى"],
      body: body4,
      totalLine: ["الاجمالى", "", t.amount, t.pct4, t.pct3, t.net],
      accs: [], totals: t
    };
  }

  function summaryBlock() {
    var mali = sectionGrand("mali");
    var idari = sectionGrand("idari");
    var misc = miscTotal();
    var all = mali + idari + misc;
    return { mali: mali, idari: idari, misc: misc, all: all };
  }

  /* ---------- القالب ---------- */
  var TPL_URL = "template/template.xlsx";
  var tplPromise = null;
  var SHEET_OF = { mali: "مالى", idari: "ادارى", groups: "مجموعات", misc: "مكافأت متنوعة ", mirrors: "المرايا" };
  var DATA_START = { mali: 5, idari: 5, groups: 5, misc: 6, mirrors: 5 };

  function firstAccountantName() {
    var names = accountantsList();
    return names.length ? names[0] : "";
  }

  function loadTemplate() {
    if (!tplPromise) {
      tplPromise = fetch(TPL_URL).then(function (r) {
        if (!r.ok) throw new Error("template " + r.status);
        return r.arrayBuffer();
      }).then(function (buf) {
        var wb = new ExcelJS.Workbook();
        return wb.xlsx.load(buf).then(function () { return wb; });
      });
    }
    return tplPromise;
  }

  function cloneRow(ws, fromRow, toRow, maxCol) {
    var src = ws.getRow(fromRow), dst = ws.getRow(toRow);
    dst.height = src.height;
    var lim = maxCol || ws.columnCount;
    for (var c = 1; c <= ws.columnCount; c++) {
      var st = (c <= lim) ? src.getCell(c).style : null;
      dst.getCell(c).style = st ? JSON.parse(JSON.stringify(st)) : {};
      if (c > lim) dst.getCell(c).value = null;
    }
  }

  function resetMerges(ws, list) {
    (ws.model.merges || []).slice().forEach(function (m) {
      try { ws.unMergeCells(m); } catch (e) {}
    });
    list.forEach(function (m) { try { ws.mergeCells(m); } catch (e) {} });
  }

  function snapRow(ws, r) {
    var row = ws.getRow(r);
    var cells = [];
    for (var c = 1; c <= ws.columnCount; c++) {
      var st = row.getCell(c).style;
      cells.push(st ? JSON.parse(JSON.stringify(st)) : null);
    }
    return { height: row.height, cells: cells };
  }

  function applySnap(ws, r, snap, maxCol) {
    if (!snap) return;
    var row = ws.getRow(r);
    row.height = snap.height;
    var lim = maxCol || ws.columnCount;
    for (var c = 1; c <= ws.columnCount; c++) {
      row.getCell(c).value = null;
      row.getCell(c).style = (c <= lim ? (snap.cells[c - 1] || {}) : {});
    }
    row.commit();
  }

  /* خلايا القيم بس: القالب هو اللي بيحدد العناوين والدمج والشكل */
  var TITLE_CELLS = {
    mali:    { school: "A2", title: "A3" },
    idari:   { school: "A2", title: "A3" },
    misc:    { school: "A2", title: "A3" },
    mirrors: { school: "A2", title: "A3" },
    groups:  { title: "A2" }
  };
  var NAME_CELLS = {
    mali:    { acc: "A", mgr: "G" },
    idari:   { acc: "A", mgr: "G" },
    groups:  { acc: "A" },
    mirrors: { acc: "A", mgr: "F" }
  };

  function colName(n) {
    var s = "";
    while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }
  function refParts(ref) {
    var m = /^([A-Z]+)(\d+)$/.exec(ref);
    if (!m) return null;
    var col = 0;
    for (var i = 0; i < m[1].length; i++) col = col * 26 + (m[1].charCodeAt(i) - 64);
    return { r: parseInt(m[2], 10), c: col };
  }
  function shiftMerge(m, delta) {
    var p = m.split(":");
    if (p.length !== 2 || !delta) return m;
    var a = refParts(p[0]), b = refParts(p[1]);
    if (!a || !b) return m;
    return colName(a.c) + (a.r + delta) + ":" + colName(b.c) + (b.r + delta);
  }

  function fillSheet(ws, secId) {
    var d = buildSectionData(secId);
    var start = DATA_START[secId];
    var n = d.body.length;
    var delta = n === 0 ? -1 : n - 1;
    var merges = (ws.model.merges || []).slice();

    if (n === 0) {
      ws.spliceRows(start, 1);
    } else if (n > 1) {
      var blanks = [];
      for (var k = 0; k < n - 1; k++) blanks.push([]);
      // spliceRows بياخد الصفوف كوسائط، مش مصفوفة واحدة
      ws.spliceRows.apply(ws, [start + 1, 0].concat(blanks));
      for (var r = start + 1; r < start + n; r++) cloneRow(ws, start, r, d.head.length);
    }

    // نفس دمج القالب، مزحزح مع الصفوف
    (ws.model.merges || []).slice().forEach(function (m) { try { ws.unMergeCells(m); } catch (e) {} });
    merges.forEach(function (m) {
      var p0 = m.split(":");
      var a0 = p0.length === 2 ? refParts(p0[0]) : null;
      // دمج العناوين فوق الجدول بيفضل زي ما هو، واللي تحت صف البيانات بيتزحزح معاه
      var mm = (a0 && a0.r >= start) ? shiftMerge(m, delta) : m;
      try { ws.mergeCells(mm); } catch (e) {}
    });

    // القيم
    d.body.forEach(function (line, i) {
      var row = ws.getRow(start + i);
      line.forEach(function (v, ci) {
        if (v === "" || v === null || v === undefined) { row.getCell(ci + 1).value = null; return; }
        row.getCell(ci + 1).value = v;
      });
      row.commit();
    });

    var totalRow = n === 0 ? start : start + n;
    var trow = ws.getRow(totalRow);
    d.totalLine.forEach(function (v, ci) {
      if (ci === 0) return; // عنوان «الاجمالى» بتاع القالب بيفضل زي ما هو
      if (v === "" || v === null || v === undefined) return;
      trow.getCell(ci + 1).value = (typeof v === "number") ? round2(v) : v;
    });
    trow.commit();

    // العنوان: قيم بس في خلايا القالب
    var tc = TITLE_CELLS[secId];
    if (tc) {
      if (tc.school) ws.getCell(tc.school).value = report.school || "";
      if (tc.title) ws.getCell(tc.title).value = titleBlock(secId).l3;
    }

    // أسماء المحاسب والمدير في صف التوقيع اللي في القالب
    var nc = NAME_CELLS[secId];
    if (nc) {
      var nameRow = totalRow + 2;
      if (nc.acc) ws.getCell(nc.acc + nameRow).value = firstAccountantName();
      if (nc.mgr) ws.getCell(nc.mgr + nameRow).value = report.manager || "";
    }

    // ملخص «مكافأت متنوعة»: الأرقام في صفها، والعناوين بتاعة القالب
    if (secId === "misc") {
      var sm = summaryBlock();
      var vrow = totalRow + 3;
      var vals = [round2(sm.mali), round2(sm.idari), round2(sm.misc), round2(sm.all), sm.all ? round2(sm.misc / sm.all) : 0];
      vals.forEach(function (v, i) {
        var cell = ws.getCell(colName(i + 1) + vrow);
        cell.value = v;
        if (i === 4) cell.numFmt = "0.00%";
      });
    }

    // تنضيف خلايا زيادة في صفوف الجدول بس (من غير ما نلمس العناوين أو صفوف الملخص)
    for (var rr2 = start; rr2 <= totalRow; rr2++) {
      var row2 = ws.getRow(rr2);
      var touched = false;
      for (var cc2 = d.head.length + 1; cc2 <= ws.columnCount; cc2++) {
        var cell2 = row2.getCell(cc2);
        if (cell2.value !== null || (cell2.style && Object.keys(cell2.style).length)) {
          cell2.value = null; cell2.style = {}; touched = true;
        }
      }
      if (touched) row2.commit();
    }

    var lastUsed = totalRow + (secId === "misc" ? 3 : 2);
    if (ws.rowCount > lastUsed) ws.spliceRows(lastUsed + 1, ws.rowCount - lastUsed);
    return ws;
  }

  function buildFilledWorkbook() {
    return loadTemplate().then(function (base) {
      return base.xlsx.writeBuffer().then(function (buf) {
        var wb = new ExcelJS.Workbook();
        return wb.xlsx.load(buf).then(function () {
          SECS.forEach(function (sec) {
            var ws = wb.getWorksheet(SHEET_OF[sec.id]);
            if (!ws) return;
            fillSheet(ws, sec.id);
          });
          wb.calcProperties.fullCalcOnLoad = true;
          return wb;
        });
      });
    });
  }

  /* ---------- الإكسل: معاينة الأول، والتحميل بدوسة منفصلة ---------- */
  var xlsxBuf = null, xlsxName = "", pdfBlob = null, pdfName = "", pdfUrl = null;

  function fileName(ext) {
    return ("تقرير الحوافز " + (report.month || "")).trim() + "." + ext;
  }

  function previewExcel() {
    var btn = $("rp-xlsx"), old = btn.textContent;
    btn.disabled = true; btn.textContent = "بيتجهّز…";
    var box = $("rp-xlsx-box");
    box.innerHTML = '<p class="hint">بيتجهّز…</p>';
    $("rp-xlsx-wrap").classList.remove("hidden");
    $("rp-xlsx-dl").disabled = true;
    $("rp-xlsx-name").textContent = "";
    return buildFilledWorkbook().then(function (wb) {
      return wb.xlsx.writeBuffer().then(function (buf) {
        xlsxBuf = buf;
        xlsxName = fileName("xlsx");
        var html = "";
        SECS.forEach(function (sec) {
          var ws = wb.getWorksheet(SHEET_OF[sec.id]);
          if (!ws) return;
          html += '<div class="rp-page" data-sec="' + sec.id + '">' + sheetToHtml(ws) + '</div>';
        });
        box.innerHTML = warnHtml() + (html || '<p class="hint">مفيش صفحات.</p>');
        $("rp-xlsx-name").textContent = xlsxName;
        $("rp-xlsx-dl").disabled = false;
        btn.disabled = false; btn.textContent = old;
      });
    }).catch(function (e) {
      box.innerHTML = '<p class="hint">حصلت مشكلة في تجهيز الإكسل: ' + esc(e && e.message ? e.message : e) + '</p>';
      btn.disabled = false; btn.textContent = old;
    });
  }

  function downloadExcel() {
    if (!xlsxBuf) { alert("اعمل معاينة الإكسل الأول."); return; }
    var blob = new Blob([xlsxBuf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = xlsxName || fileName("xlsx");
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  /* ---------- عرض الورقة كـ HTML (للمعاينة والـ PDF) ---------- */
  function argbColor(c) {
    if (!c) return null;
    var v = c.argb || c.value || c;
    if (typeof v !== "string") return null;
    if (v.length === 8) return "#" + v.slice(2);
    if (v.length === 6) return "#" + v;
    return null;
  }

  function borderCss(b) {
    if (!b) return "";
    var sides = ["top", "right", "bottom", "left"];
    var out = "";
    sides.forEach(function (s) {
      var side = b[s];
      if (!side || !side.style) return;
      var col = argbColor(side.color) || "#000";
      out += "border-" + s + ":1px solid " + col + ";";
    });
    return out;
  }

  function sheetToHtml(ws) {
    var merges = (ws.model.merges || []).slice();
    var covered = {};
    merges.forEach(function (m) {
      var parts = m.split(":");
      if (parts.length !== 2) return;
      var a = decode(parts[0]), b = decode(parts[1]);
      for (var r = a.r; r <= b.r; r++) {
        for (var c = a.c; c <= b.c; c++) {
          if (r === a.r && c === a.c) continue;
          covered[r + "," + c] = true;
        }
      }
    });
    function decode(ref) {
      var m = /^([A-Z]+)(\d+)$/.exec(ref);
      var col = 0, s = m[1];
      for (var i = 0; i < s.length; i++) col = col * 26 + (s.charCodeAt(i) - 64);
      return { r: parseInt(m[2], 10), c: col };
    }
    var colCount = ws.columnCount || 10;
    // آخر عمود فيه بيانات فعلاً (أو داخل دمج) — الباقي بيتشال
    var maxCol = 1;
    for (var rr = 1; rr <= ws.rowCount; rr++) {
      var rw = ws.getRow(rr);
      for (var cc = 1; cc <= colCount; cc++) {
        var v0 = rw.getCell(cc).value;
        if (v0 !== null && v0 !== undefined && v0 !== "") maxCol = Math.max(maxCol, cc);
      }
    }
    merges.forEach(function (m) {
      var parts = m.split(":");
      if (parts.length !== 2) return;
      var b = decode(parts[1]);
      maxCol = Math.max(maxCol, b.c);
    });
    colCount = Math.min(colCount, maxCol);
    var widths = [];
    var rawTotal = 0;
    for (var c = 1; c <= colCount; c++) {
      var w = (ws.getColumn(c) && ws.getColumn(c).width) || 9;
      var px = w * 7.2;
      widths.push(px);
      rawTotal += px;
    }
    var k = rawTotal > 1080 ? 1080 / rawTotal : 1;
    widths = widths.map(function (v) { return Math.max(24, Math.round(v * k)); });
    var kFont = Math.min(1, k * 1.6);
    var totalW = widths.reduce(function (a, b) { return a + b; }, 0);
    var html = '<table class="xl" style="width:' + totalW + 'px"><colgroup>' + widths.map(function (w) {
      return '<col style="width:' + w + 'px">';
    }).join("") + '</colgroup><tbody>';

    for (var r = 1; r <= ws.rowCount; r++) {
      var row = ws.getRow(r);
      var cells = "", hasContent = false;
      for (var c2 = 1; c2 <= colCount; c2++) {
        if (covered[r + "," + c2]) continue;
        var cell = row.getCell(c2);
        var style = cell.style || {};
        var css = "";
        var fill = style.fill && style.fill.fgColor ? argbColor(style.fill.fgColor) : null;
        if (fill && fill !== "#FFFFFF") css += "background:" + fill + ";";
        var font = style.font || {};
        if (font.size) css += "font-size:" + Math.min(19, Math.max(7, font.size * kFont)).toFixed(1) + "px;";
        if (font.bold) css += "font-weight:700;";
        if (font.name) css += "font-family:'" + font.name + "',Arial,sans-serif;";
        var fc = argbColor(font.color);
        if (fc) css += "color:" + fc + ";";
        css += borderCss(style.border);
        var al = style.alignment || {};
        css += "text-align:" + (al.horizontal === "left" ? "left" : al.horizontal === "right" ? "right" : "center") + ";";
        css += "vertical-align:" + (al.vertical === "top" ? "top" : al.vertical === "bottom" ? "bottom" : "middle") + ";";
        var span = "";
        merges.forEach(function (m) {
          var parts = m.split(":");
          var a = decode(parts[0]), b = decode(parts[1]);
          if (a.r === r && a.c === c2) {
            if (b.c > a.c) span += ' colspan="' + (b.c - a.c + 1) + '"';
            if (b.r > a.r) span += ' rowspan="' + (b.r - a.r + 1) + '"';
          }
        });
        var val = cell.value;
        if (val && typeof val === "object") val = (val.result !== undefined ? val.result : (val.text || val.richText && val.richText.map(function (t) { return t.text; }).join(""))) || "";
        if (val !== null && val !== undefined && val !== "") hasContent = true;
        cells += '<td' + span + ' style="' + css + '">' + esc(val === null || val === undefined ? "" : val) + '</td>';
      }
      if (!hasContent && r > 1 && !cells.replace(/<td[^>]*><\/td>/g, "")) continue;
      var h = row.height ? ' style="height:' + Math.round(Math.min(64, Math.max(16, row.height * 0.9 * k))) + 'px"' : "";
      html += "<tr" + h + ">" + cells + "</tr>";
    }
    return html + "</tbody></table>";
  }

  function renderPreview(quiet) {
    var box = $("rp-preview-box");
    if (!quiet) box.innerHTML = '<p class="hint">بيتجهّز…</p>';
    return buildFilledWorkbook().then(function (wb) {
      var html = "";
      SECS.forEach(function (sec) {
        var ws = wb.getWorksheet(SHEET_OF[sec.id]);
        if (!ws) return;
        html += '<div class="rp-page" data-sec="' + sec.id + '">' + sheetToHtml(ws) + '</div>';
      });
      box.innerHTML = warnHtml() + html;
      $("rp-preview-wrap").classList.remove("hidden");
      $("rp-actions").classList.remove("hidden");
    }).catch(function (e) {
      box.innerHTML = '<p class="hint">مش مشكلة في تحميل القالب: ' + esc(e && e.message ? e.message : e) + '</p>';
    });
  }

  function rowBreaks(el) {
    var top = el.getBoundingClientRect().top;
    var out = [];
    el.querySelectorAll("tr").forEach(function (tr) {
      var b = tr.getBoundingClientRect().bottom - top;
      if (b > 0) out.push(b);
    });
    return out;
  }

  function buildPDF() {
    return new Promise(function (resolve, reject) {
      var pages = Array.prototype.slice.call(document.querySelectorAll("#rp-preview-box .rp-page"));
      if (!pages.length) { reject(new Error("مفيش معاينة")); return; }
      var jsPDF = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
      var pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      var pageW = 297, pageH = 210, margin = 6;
      var imgW = pageW - margin * 2;
      var started = false;

      function next(el) {
        if (!el) { resolve(pdf); return; }
        var breaksCss = rowBreaks(el);
        html2canvas(el, { scale: 2, backgroundColor: "#ffffff", useCORS: true }).then(function (canvas) {
          var pxPerMm = canvas.width / imgW;
          var pageHpx = (pageH - margin * 2) * pxPerMm;
          var scaleF = canvas.width / Math.max(1, el.offsetWidth);
          var breaks = breaksCss.map(function (b) { return b * scaleF; });
          var y = 0;
          while (y < canvas.height - 1) {
            var limit = y + pageHpx;
            var cut = canvas.height;
            if (limit < canvas.height) {
              cut = limit;
              for (var i = 0; i < breaks.length; i++) {
                if (breaks[i] > y + 20 && breaks[i] <= limit) cut = Math.max(cut === limit ? 0 : cut, breaks[i]);
              }
              if (!cut || cut <= y) cut = limit;
            }
            var sliceH = cut - y;
            var c2 = document.createElement("canvas");
            c2.width = canvas.width;
            c2.height = Math.ceil(sliceH);
            c2.getContext("2d").drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
            if (started) pdf.addPage();
            var drawH = sliceH / pxPerMm;
            if (sliceH >= canvas.height - 1 && drawH > pageH - margin * 2) drawH = pageH - margin * 2;
            pdf.addImage(c2.toDataURL("image/jpeg", 0.92), "JPEG", margin, margin, imgW, drawH);
            started = true;
            y = cut;
          }
          next(pages[pages.indexOf(el) + 1]);
        }).catch(function (e) { reject(e); });
      }
      next(pages[0]);
    });
  }

  /* ---------- الـ PDF: معاينة جوه الصفحة، والتحميل بدوسة منفصلة ---------- */
  function previewPDF() {
    var btn = $("rp-pdf"), old = btn.textContent;
    btn.disabled = true; btn.textContent = "بيتجهّز…";
    var wrap = $("rp-pdf-wrap");
    wrap.classList.remove("hidden");
    $("rp-pdf-dl").disabled = true;
    $("rp-pdf-name").textContent = "بنجهّز المعاينة…";
    var prep = $("rp-preview-wrap").classList.contains("hidden") ? renderPreview() : Promise.resolve();
    return prep.then(function () { return new Promise(function (r) { setTimeout(r, 120); }); })
      .then(buildPDF)
      .then(function (pdf) {
        pdfBlob = pdf.output("blob");
        pdfName = fileName("pdf");
        if (pdfUrl) URL.revokeObjectURL(pdfUrl);
        pdfUrl = URL.createObjectURL(pdfBlob);
        $("rp-pdf-frame").src = pdfUrl;
        $("rp-pdf-name").textContent = pdfName;
        $("rp-pdf-dl").disabled = false;
        btn.disabled = false; btn.textContent = old;
      }).catch(function () {
        $("rp-pdf-name").textContent = "حصلت مشكلة في تجهيز الـ PDF. جرّب تاني.";
        btn.disabled = false; btn.textContent = old;
      });
  }

  function downloadPDF() {
    if (!pdfBlob) { alert("اعمل معاينة الـ PDF الأول."); return; }
    var a = document.createElement("a");
    a.href = pdfUrl || URL.createObjectURL(pdfBlob);
    a.download = pdfName || fileName("pdf");
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }

  /* ---------- ربط ---------- */
  function init() {
    if (!$("view-report")) return;
    $("rp-school").value = report.school || "";
    $("rp-month").value = report.month || "";
    $("rp-manager").value = report.manager || "";
    $("rp-school").addEventListener("change", function () {
      report.school = $("rp-school").value; saveReport(); livePreview();
    });
    $("rp-month").addEventListener("change", function () {
      report.month = $("rp-month").value; saveReport(); livePreview();
    });
    $("rp-manager").addEventListener("change", function () {
      report.manager = $("rp-manager").value; saveReport(); livePreview();
    });
    if ($("rp-addrow")) $("rp-addrow").addEventListener("click", addRow);
    if ($("rp-undo-btn")) $("rp-undo-btn").addEventListener("click", undoDelete);
    $("rp-add").addEventListener("click", function () {
      if (curSec === "mirrors") return;
      var parsed = parsePaste(curSec, $("rp-paste").value);
      if (!parsed.length) return;
      report[curSec] = report[curSec].concat(parsed);
      $("rp-paste").value = "";
      saveReport();
      renderEditor();
      hidePreview();
    });
    $("rp-clear").addEventListener("click", function () {
      if (curSec === "mirrors") return;
      if (!confirm("تمسح صفوف قسم " + secDef(curSec).name + "؟")) return;
      report[curSec] = [];
      saveReport();
      renderEditor();
      hidePreview();
    });
    $("rp-preview").addEventListener("click", renderPreview);
    $("rp-xlsx").addEventListener("click", previewExcel);
    $("rp-pdf").addEventListener("click", previewPDF);
    $("rp-xlsx-dl").addEventListener("click", downloadExcel);
    $("rp-pdf-dl").addEventListener("click", downloadPDF);
    buildSecPicker();
    renderEditor();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.HawafezReport = {
    exportExcel: previewExcel, exportPDF: previewPDF,
    previewExcel: previewExcel, previewPDF: previewPDF,
    downloadExcel: downloadExcel, downloadPDF: downloadPDF, renderPreview: renderPreview,
    buildPDF: buildPDF, buildFilledWorkbook: buildFilledWorkbook,
    sheetToHtml: sheetToHtml, report: report
  };
})();
