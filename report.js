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
    var row = (sec.multipliers || []).filter(function (m) {
      return String(m.person).trim() === String(person || "").trim();
    })[0];
    if (!row) return { mult: 0, found: false };
    var v = row.values ? num(row.values[schoolId()]) : null;
    return { mult: v === null ? 0 : v, found: v !== null };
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

  function renderEditor() {
    var sec = secDef(curSec);
    $("rp-sec-title").textContent = "صفوف قسم " + sec.name;
    $("rp-paste-hint").textContent = PASTE_HINT[curSec] || "";
    var isMirror = curSec === "mirrors";
    $("rp-paste").parentNode.classList.toggle("hidden", isMirror);
    $("rp-table").innerHTML = isMirror ? mirrorsTableHtml() : rowsTableHtml(curSec);
    bindRowEvents();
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

  function hidePreview() {
    $("rp-preview-wrap").classList.add("hidden");
    $("rp-actions").classList.add("hidden");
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

  function buildSectionData(secId) {
    if (secId === "mali" || secId === "idari") {
      var accs = accountantsFor(secId);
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
          line.push(splitAll || a === r.accountant ? round2(c.accColumn) : "");
        });
        totals.fine += c.fine; totals.total += c.total;
        totals.accShare += c.accShare; totals.accInc += c.accInc;
        totals.mgrShare += c.mgrShare; totals.mgrInc += c.mgrInc;
        if (r.kase === "إيصال نسرين") {
          accs.forEach(function (a) { perAcc[a] = (perAcc[a] || 0) + c.accColumn; });
        } else {
          perAcc[r.accountant] = (perAcc[r.accountant] || 0) + c.accColumn;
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

  /* ---------- معاينة ---------- */
  function renderPreview() {
    var box = $("rp-preview-box");
    var html = "";
    SECS.forEach(function (sec) {
      if (sec.id === "mirrors" && !mirrorsRows().length) return;
      var d = buildSectionData(sec.id);
      var tb = titleBlock(sec.id);
      html += '<div class="rp-page" data-sec="' + sec.id + '">' +
        '<div class="rp-h1">' + esc(tb.l1) + '</div>' +
        '<div class="rp-h2">' + esc(tb.l2) + '</div>' +
        '<div class="rp-h3">' + esc(tb.l3) + '</div>' +
        '<table class="rp-tbl"><thead><tr>' +
        d.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join("") +
        '</tr></thead><tbody>' +
        (d.body.length ? d.body.map(function (line) {
          return '<tr>' + line.map(function (v, ci) {
            if (ci === 0) return '<td>' + esc(v) + '</td>';
            return '<td>' + (typeof v === "number" ? money(v) : esc(v)) + '</td>';
          }).join("") + '</tr>';
        }).join("") : '<tr><td colspan="' + d.head.length + '" class="rp-empty">مفيش صفوف</td></tr>') +
        '</tbody><tfoot><tr>' +
        d.totalLine.map(function (v, ci) {
          if (ci === 0) return '<td>' + esc(v) + '</td>';
          return '<td>' + (typeof v === "number" ? money(v) : esc(v)) + '</td>';
        }).join("") + '</tr></tfoot></table>' +
        (sec.id === "misc" ? miscSummaryHtml() : "") +
        '<div class="rp-sign"><span>محاسب: ' + esc(firstAccountantName()) + '</span><span>المدير المالى: نسرين سمير</span></div>' +
        '</div>';
    });
    box.innerHTML = html;
    $("rp-preview-wrap").classList.remove("hidden");
    $("rp-actions").classList.remove("hidden");
  }

  function miscSummaryHtml() {
    var s = summaryBlock();
    return '<table class="rp-tbl rp-sum"><thead><tr><th>مالى</th><th>ادارى</th><th>متنوع</th><th>الاجمالى</th><th>النسبة</th></tr></thead>' +
      '<tbody><tr><td>' + money(s.mali) + '</td><td>' + money(s.idari) + '</td><td>' + money(s.misc) + '</td><td>' + money(s.all) + '</td><td>' + (s.all ? (s.misc / s.all * 100).toFixed(2) + "%" : "0%") + '</td></tr></tbody></table>';
  }

  function firstAccountantName() {
    var names = accountantsList();
    return names.length ? names[0] : "";
  }

  /* ---------- إكسل ---------- */
  function sheetFromSection(secId) {
    var d = buildSectionData(secId);
    var tb = titleBlock(secId);
    var aoa = [];
    aoa.push([tb.l1]);
    aoa.push([tb.l2]);
    aoa.push([tb.l3]);
    aoa.push([]);
    aoa.push(d.head);
    d.body.forEach(function (line) { aoa.push(line); });
    aoa.push(d.totalLine);
    aoa.push([]);
    aoa.push(["محاسب", "", "", "", "", "", "المدير المالى"]);
    aoa.push([firstAccountantName(), "", "", "", "", "", "نسرين سمير"]);
    if (secId === "misc") {
      var s = summaryBlock();
      aoa.push([]);
      aoa.push(["مالى", "ادارى", "متنوع", "الاجمالى", "النسبة"]);
      aoa.push([s.mali, s.idari, s.misc, s.all, s.all ? s.misc / s.all : 0]);
    }
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    var width = d.head.length;
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(0, width - 1) } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: Math.max(0, width - 1) } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: Math.max(0, width - 1) } }
    ];
    var cols = [{ wch: 5 }, { wch: 11 }, { wch: 42 }, { wch: 24 }, { wch: 24 }, { wch: 10 }, { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 12 }, { wch: 18 }];
    while (cols.length < width) cols.push({ wch: 11 });
    ws["!cols"] = cols.slice(0, width);
    return ws;
  }

  function buildWorkbook() {
    var wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    SECS.forEach(function (sec) {
      if (sec.id === "mirrors" && !mirrorsRows().length) return;
      XLSX.utils.book_append_sheet(wb, sheetFromSection(sec.id), sec.sheet.slice(0, 31));
    });
    return wb;
  }

  function exportExcel() {
    var wb = buildWorkbook();
    var name = "تقرير الحوافز " + (report.month || "") + ".xlsx";
    XLSX.writeFile(wb, name.replace(/\s+/g, " ").trim());
  }

  /* ---------- PDF ---------- */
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
    if ($("rp-preview-wrap").classList.contains("hidden")) renderPreview();
    var pages = Array.prototype.slice.call(document.querySelectorAll("#rp-preview-box .rp-page"));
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

  function exportPDF() {
    var btn = $("rp-pdf");
    var old = btn.textContent;
    btn.disabled = true;
    btn.textContent = "بيتحمّل…";
    buildPDF().then(function (pdf) {
      pdf.save(("تقرير الحوافز " + (report.month || "")).trim() + ".pdf");
      btn.disabled = false; btn.textContent = old;
    }).catch(function () {
      btn.disabled = false; btn.textContent = old;
      alert("حصلت مشكلة في تجهيز الـ PDF. جرّب تاني.");
    });
  }

  /* ---------- ربط ---------- */
  function init() {
    if (!$("view-report")) return;
    $("rp-school").value = report.school || "";
    $("rp-month").value = report.month || "";
    $("rp-school").addEventListener("change", function () {
      report.school = $("rp-school").value; saveReport(); hidePreview();
    });
    $("rp-month").addEventListener("change", function () {
      report.month = $("rp-month").value; saveReport(); hidePreview();
    });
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
    $("rp-xlsx").addEventListener("click", exportExcel);
    $("rp-pdf").addEventListener("click", exportPDF);
    buildSecPicker();
    renderEditor();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.HawafezReport = { exportExcel: exportExcel, exportPDF: exportPDF, buildWorkbook: buildWorkbook, buildPDF: buildPDF, renderPreview: renderPreview, report: report };
})();
