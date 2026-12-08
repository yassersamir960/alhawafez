/* واجهة التطبيق */
(function () {
  var LS_KEY = "hawafez.v2";
  var state = migrate(loadState());
  var calcSectionId = state.sections[0].id;
  var rulesSectionId = state.sections[0].id;
  var treat = "mult";

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s === undefined || s === null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/'/g, "&#39;");
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.sections) return s;
      }
    } catch (e) {}
    return defaultState();
  }
  function saveState() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
  }
  function section(id) {
    return state.sections.filter(function (s) { return s.id === id; })[0] || state.sections[0];
  }

  /* ---------------- tabs ---------------- */
  var tabs = document.querySelectorAll(".tabbar button");
  tabs.forEach(function (b) {
    b.addEventListener("click", function () {
      tabs.forEach(function (x) { x.classList.remove("active"); });
      b.classList.add("active");
      document.querySelectorAll(".view").forEach(function (v) { v.classList.remove("active"); });
      $("view-" + b.dataset.tab).classList.add("active");
      window.scrollTo(0, 0);
    });
  });
  function switchTab(name) {
    var b = document.querySelector('.tabbar button[data-tab="' + name + '"]');
    if (b) b.click();
  }

  /* ---------------- section pickers ---------------- */
  function buildSectionPicker(el, currentId, onPick) {
    el.innerHTML = "";
    state.sections.forEach(function (s) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = s.name;
      if (s.id === currentId) b.classList.add("on");
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(el.children, function (c) { c.classList.remove("on"); });
        b.classList.add("on");
        onPick(s.id);
      });
      el.appendChild(b);
    });
  }

  /* ---------------- calculator ---------------- */
  var cSchool = $("c-school"), cPerson = $("c-person"), cAmount = $("c-amount"),
      cGroup = $("c-group"), cCase = $("c-case"), cManual = $("c-manual");

  function fillSchools() {
    var prev = cSchool.value;
    cSchool.innerHTML = "";
    state.schools.forEach(function (s) {
      var o = document.createElement("option");
      o.value = s.id; o.textContent = s.name;
      cSchool.appendChild(o);
    });
    if (prev && cSchool.querySelector('option[value="' + prev + '"]')) cSchool.value = prev;
  }

  function fillPeople() {
    var sec = section(calcSectionId);
    var prev = cPerson.value;
    cPerson.innerHTML = "";
    (sec.multipliers || []).forEach(function (m) {
      if (!m.person) return;
      var o = document.createElement("option");
      o.value = m.person; o.textContent = m.person;
      cPerson.appendChild(o);
    });
    var other = document.createElement("option");
    other.value = "__other__";
    other.textContent = "تاني (مضاعف يدوي)";
    cPerson.appendChild(other);
    if (prev && cPerson.querySelector('option[value="' + prev.replace(/"/g, '\\"') + '"]')) cPerson.value = prev;
    if (!cPerson.value && cPerson.options.length) cPerson.selectedIndex = 0;
  }

  function fillCases() {
    var sec = section(calcSectionId);
    var prev = cCase.value;
    var seen = {};
    cCase.innerHTML = "";
    (sec.dist || []).forEach(function (d) {
      if (!d.case || seen[d.case]) return;
      seen[d.case] = 1;
      var o = document.createElement("option");
      o.value = d.case; o.textContent = d.case;
      cCase.appendChild(o);
    });
    if (prev && cCase.querySelector('option[value="' + prev.replace(/"/g, '\\"') + '"]')) cCase.value = prev;
    if (!cCase.value && cCase.options.length) cCase.selectedIndex = 0;
  }

  function currentInput() {
    return {
      schoolId: cSchool.value,
      person: cPerson.value === "__other__" ? "" : cPerson.value,
      amount: cAmount.value,
      group: cGroup.value,
      treat: treat,
      caseName: cCase.value,
      manual: cManual.value
    };
  }

  function renderCalc() {
    var res = computeCalc(currentInput(), section(calcSectionId), state.schools);

    $("c-mult").textContent = res.mult ? String(Math.round(res.mult * 100) / 100) : "—";
    $("c-base").textContent = fmt(res.base);

    var tb = $("c-dist");
    tb.innerHTML = "";
    res.rows.forEach(function (row) {
      var tr = document.createElement("tr");
      tr.innerHTML =
        "<td>" + esc(row.role) + "</td>" +
        "<td>" + fmtPct(row.pct) + "</td>" +
        "<td>" + fmtPct(row.inc) + "</td>" +
        "<td>" + fmt(row.share) + "</td>" +
        "<td><b>" + fmt(row.total) + "</b></td>";
      tb.appendChild(tr);
    });
    $("c-total").textContent = fmt(res.total);
    $("c-peracc").textContent = res.perAcc === null ? "—" : fmt(res.perAcc);

    if ($("cl-mult")) $("cl-mult").textContent = $("c-mult").textContent;
    if ($("cl-base")) $("cl-base").textContent = $("c-base").textContent;
    if ($("cl-peracc")) $("cl-peracc").textContent = $("c-peracc").textContent;

    var warnEl = $("c-warn");
    if (res.warning) {
      warnEl.textContent = res.warning;
      warnEl.classList.remove("hidden");
    } else {
      warnEl.classList.add("hidden");
    }

    var pctEl = $("c-pctsum");
    if (Math.abs(res.pctSum - 1) < 0.0001) {
      pctEl.textContent = "مجموع نسب الحالة «" + cCase.value + "» = 100 من 100 ✔";
      pctEl.style.color = "var(--green)";
    } else {
      pctEl.textContent = "⚠ مجموع نسب الحالة «" + cCase.value + "» = " +
        Math.round(res.pctSum * 100) + " من 100 — راجعها";
      pctEl.style.color = "var(--amber)";
    }
  }

  buildSectionPicker($("calc-sections"), calcSectionId, function (id) {
    calcSectionId = id; fillPeople(); fillCases(); renderCalc();
  });

  [cSchool, cPerson, cAmount, cGroup, cCase, cManual].forEach(function (el) {
    el.addEventListener("input", renderCalc);
    el.addEventListener("change", renderCalc);
  });

  document.querySelectorAll("#c-treat button").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll("#c-treat button").forEach(function (x) { x.classList.remove("on"); });
      b.classList.add("on");
      treat = b.dataset.v;
      renderCalc();
    });
  });

  /* ---------------- review ---------------- */
  function runReview() {
    var rows = parseRows($("r-input").value);
    var limit = section(calcSectionId).limit || 3;
    var res = analyzeRows(rows, limit);
    var sum = res.summary;

    $("r-summary").classList.remove("hidden");
    $("s-rows").textContent = sum.rows;
    $("s-errors").textContent = sum.errors;
    $("s-notes").textContent = sum.notes;
    $("s-written").textContent = fmt(sum.writtenTotal);
    $("s-computed").textContent = fmt(sum.computedTotal);
    $("s-diff").textContent = "الفرق: " + fmt(sum.diff) +
      " — المراجعة بتشيك الحساب على المضاعفات المكتوبة، مش بتقرر إن المضاعف نفسه مطابق لقواعد المدرسة.";

    var errBox = $("r-errors");
    var noteBox = $("r-notes");
    errBox.innerHTML = "";
    noteBox.innerHTML = "";

    if (!rows.length) {
      errBox.innerHTML = "<div class='item'><b>مفيش صفوف</b>" +
        "<div class='hint'>الصق الصفوف الأول وبعدين اضغط «حلّل».</div></div>";
      return;
    }

    res.results.forEach(function (it) {
      if (!it.errors.length) return;
      var d = document.createElement("div");
      d.className = "item err";
      d.innerHTML = "<div class='item-head'><b>صف " + it.row.n + " — " +
        esc(it.row.person || "بدون اسم") + "</b><span class='pill'>" +
        esc(it.row.section || "بدون قسم") + "</span></div><ul>" +
        it.errors.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul>";
      errBox.appendChild(d);
    });

    res.results.forEach(function (it) {
      if (!it.notes.length) return;
      var d = document.createElement("div");
      d.className = "item note";
      d.innerHTML = "<div class='item-head'><b>صف " + it.row.n + " — " +
        esc(it.row.person || "بدون اسم") + "</b><span class='pill'>" +
        esc(it.row.section || "بدون قسم") + "</span></div><ul>" +
        it.notes.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul>";
      noteBox.appendChild(d);
    });
  }

  $("r-run").addEventListener("click", runReview);
  $("r-clear").addEventListener("click", function () {
    $("r-input").value = "";
    $("r-summary").classList.add("hidden");
    $("r-errors").innerHTML = "";
    $("r-notes").innerHTML = "";
  });

  /* ---------------- rules editor ---------------- */
  function renderRules() {
    var sec = section(rulesSectionId);

    // الأقسام
    var sl = $("rules-sections-list");
    sl.innerHTML = "";
    state.sections.forEach(function (s) {
      var row = document.createElement("div");
      row.className = "rrow";
      row.innerHTML =
        "<button class='del' data-del-sec='" + s.id + "'>حذف</button>" +
        "<label class='rfield full'><span>اسم القسم</span>" +
        "<input class='txt' value=\"" + esc(s.name) + "\" data-sec-name='" + s.id + "'></label>";
      sl.appendChild(row);
    });

    // المدارس
    var sh = $("rules-schools-list");
    sh.innerHTML = "";
    state.schools.forEach(function (s) {
      var row = document.createElement("div");
      row.className = "rrow";
      row.innerHTML =
        "<button class='del' data-del-school='" + s.id + "'>حذف</button>" +
        "<label class='rfield full'><span>اسم المدرسة</span>" +
        "<input class='txt' value=\"" + esc(s.name) + "\" data-school-name='" + s.id + "'></label>";
      sh.appendChild(row);
    });

    // المضاعفات
    var mb = $("rules-mult");
    mb.innerHTML = "";
    if (!(sec.multipliers || []).length) {
      mb.innerHTML = "<p class='hint'>مفيش أشخاص في القسم ده — اضغط «ضيف شخص».</p>";
    }
    (sec.multipliers || []).forEach(function (m, i) {
      var row = document.createElement("div");
      row.className = "rrow";
      var fields = state.schools.map(function (s) {
        var v = m.values && m.values[s.id];
        return "<label class='rfield'><span>" + esc(s.name) + "</span>" +
          "<input type='number' step='any' inputmode='decimal' value='" +
          (v === null || v === undefined ? "" : v) + "' data-k='school' data-school='" + s.id + "' data-i='" + i + "'></label>";
      }).join("");
      row.innerHTML =
        "<button class='del' data-del-mult='" + i + "'>حذف</button>" +
        "<label class='rfield full'><span>الشخص / الدور</span>" +
        "<input class='txt' value=\"" + esc(m.person) + "\" data-k='person' data-i='" + i + "'></label>" +
        "<div class='school-grid'>" + fields + "</div>";
      mb.appendChild(row);
    });

    // التوزيع
    var db = $("rules-dist");
    db.innerHTML = "";
    (sec.dist || []).forEach(function (d, i) {
      var row = document.createElement("div");
      row.className = "rrow";
      row.innerHTML =
        "<button class='del' data-del-dist='" + i + "'>حذف</button>" +
        "<label class='rfield'><span>الحالة</span>" +
        "<input class='txt' value=\"" + esc(d.case) + "\" data-dk='case' data-di='" + i + "'></label>" +
        "<label class='rfield'><span>الدور</span>" +
        "<input class='txt' value=\"" + esc(d.role) + "\" data-dk='role' data-di='" + i + "'></label>" +
        "<label class='rfield'><span>النسبة %</span>" +
        "<input type='number' step='any' inputmode='decimal' value='" + Math.round(d.pct * 100) + "' data-dk='pct' data-di='" + i + "'></label>" +
        "<label class='rfield'><span>الزيادة %</span>" +
        "<input type='number' step='any' inputmode='decimal' value='" + Math.round(d.inc * 100) + "' data-dk='inc' data-di='" + i + "'></label>";
      db.appendChild(row);
    });

    $("rules-limit").value = sec.limit;
    $("rules-accounts").value = sec.accounts;

    // wiring
    sl.querySelectorAll("[data-sec-name]").forEach(function (inp) {
      inp.addEventListener("input", function () {
        section(inp.dataset.secName).name = inp.value;
        saveState();
        buildSectionPicker($("rules-sections"), rulesSectionId, onRulesSection);
        buildSectionPicker($("calc-sections"), calcSectionId, onCalcSection);
      });
    });
    sl.querySelectorAll("[data-del-sec]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (state.sections.length <= 1) { alert("لازم يفضل قسم واحد على الأقل."); return; }
        if (!confirm("تحذف القسم ده بكل قواعده؟")) return;
        state.sections = state.sections.filter(function (s) { return s.id !== b.dataset.delSec; });
        if (!state.sections.some(function (s) { return s.id === rulesSectionId; })) rulesSectionId = state.sections[0].id;
        if (!state.sections.some(function (s) { return s.id === calcSectionId; })) calcSectionId = state.sections[0].id;
        saveState();
        buildSectionPicker($("rules-sections"), rulesSectionId, onRulesSection);
        buildSectionPicker($("calc-sections"), calcSectionId, onCalcSection);
        renderRules(); fillPeople(); fillCases(); renderCalc();
      });
    });

    sh.querySelectorAll("[data-school-name]").forEach(function (inp) {
      inp.addEventListener("input", function () {
        var sc = state.schools.filter(function (x) { return x.id === inp.dataset.schoolName; })[0];
        if (sc) sc.name = inp.value;
        saveState(); fillSchools(); renderRules(); renderCalc();
      });
    });
    sh.querySelectorAll("[data-del-school]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (state.schools.length <= 1) { alert("لازم تفضل مدرسة واحدة على الأقل."); return; }
        if (!confirm("تحذف المدرسة دي وكل مضاعفاتها؟")) return;
        state.schools = state.schools.filter(function (s) { return s.id !== b.dataset.delSchool; });
        state.sections.forEach(function (s) {
          (s.multipliers || []).forEach(function (m) { if (m.values) delete m.values[b.dataset.delSchool]; });
        });
        saveState(); fillSchools(); renderRules(); renderCalc();
      });
    });

    mb.querySelectorAll("input").forEach(function (inp) {
      inp.addEventListener("input", function () {
        var i = +inp.dataset.i, k = inp.dataset.k;
        var m = section(rulesSectionId).multipliers[i];
        if (!m) return;
        if (k === "person") m.person = inp.value;
        else {
          m.values = m.values || {};
          m.values[inp.dataset.school] = inp.value === "" ? null : Number(inp.value);
        }
        saveState(); fillPeople(); renderCalc();
      });
    });
    db.querySelectorAll("input").forEach(function (inp) {
      inp.addEventListener("input", function () {
        var i = +inp.dataset.di, k = inp.dataset.dk;
        var d = section(rulesSectionId).dist[i];
        if (!d) return;
        if (k === "case" || k === "role") d[k] = inp.value;
        else d[k] = (Number(inp.value) || 0) / 100;
        saveState(); fillCases(); renderCalc();
      });
    });
    mb.querySelectorAll("[data-del-mult]").forEach(function (b) {
      b.addEventListener("click", function () {
        section(rulesSectionId).multipliers.splice(+b.dataset.delMult, 1);
        saveState(); renderRules(); fillPeople(); fillCases(); renderCalc();
      });
    });
    db.querySelectorAll("[data-del-dist]").forEach(function (b) {
      b.addEventListener("click", function () {
        section(rulesSectionId).dist.splice(+b.dataset.delDist, 1);
        saveState(); renderRules(); fillCases(); renderCalc();
      });
    });
  }

  function onRulesSection(id) { rulesSectionId = id; renderRules(); }
  function onCalcSection(id) { calcSectionId = id; fillPeople(); fillCases(); renderCalc(); }

  buildSectionPicker($("rules-sections"), rulesSectionId, onRulesSection);

  $("rules-add-section").addEventListener("click", function () {
    var s = { id: uid("sec"), name: "قسم جديد", multipliers: [], dist: cloneDist(), limit: 3, accounts: 3 };
    state.sections.push(s);
    rulesSectionId = s.id;
    saveState();
    buildSectionPicker($("rules-sections"), rulesSectionId, onRulesSection);
    buildSectionPicker($("calc-sections"), calcSectionId, onCalcSection);
    renderRules();
  });

  $("rules-add-school").addEventListener("click", function () {
    state.schools.push({ id: uid("school"), name: "مدرسة جديدة" });
    saveState(); fillSchools(); renderRules(); renderCalc();
  });

  $("rules-add-mult").addEventListener("click", function () {
    section(rulesSectionId).multipliers.push({ person: "", values: {} });
    saveState(); renderRules();
  });
  $("rules-add-dist").addEventListener("click", function () {
    section(rulesSectionId).dist.push({ case: cCase.value || "عادي", role: "", pct: 0, inc: 0 });
    saveState(); renderRules();
  });
  $("rules-limit").addEventListener("input", function () {
    section(rulesSectionId).limit = Number($("rules-limit").value) || 0;
    saveState();
  });
  $("rules-accounts").addEventListener("input", function () {
    section(rulesSectionId).accounts = Number($("rules-accounts").value) || 1;
    saveState(); renderCalc();
  });

  /* ---------------- data ---------------- */
  $("d-export").addEventListener("click", function () {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "hawafez-backup.json";
    document.body.appendChild(a); a.click(); a.remove();
  });
  $("d-import").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var s = JSON.parse(String(fr.result));
        if (s && s.sections) {
          state = migrate(s); saveState();
          calcSectionId = state.sections[0].id;
          rulesSectionId = state.sections[0].id;
          buildSectionPicker($("calc-sections"), calcSectionId, onCalcSection);
          buildSectionPicker($("rules-sections"), rulesSectionId, onRulesSection);
          fillSchools(); fillPeople(); fillCases(); renderRules(); renderCalc();
          alert("تم الاسترجاع.");
        } else alert("الملف مش نسخة صحيحة.");
      } catch (err) { alert("الملف مش JSON صحيح."); }
    };
    fr.readAsText(f);
  });
  $("d-reset").addEventListener("click", function () {
    if (!confirm("هترجع القواعد الافتراضية وتمسح تعديلاتك. متأكد؟")) return;
    state = defaultState(); saveState();
    calcSectionId = state.sections[0].id;
    rulesSectionId = state.sections[0].id;
    buildSectionPicker($("calc-sections"), calcSectionId, onCalcSection);
    buildSectionPicker($("rules-sections"), rulesSectionId, onRulesSection);
    fillSchools(); fillPeople(); fillCases(); renderRules(); renderCalc();
  });
  $("d-version").textContent = "الإصدار 6-3 — البيانات محفوظة على الجهاز فقط";

  /* ---------------- boot ---------------- */
  fillSchools();
  fillPeople();
  fillCases();
  renderRules();
  renderCalc();

  var DEMO_ROWS = [
    ["مالي", "ياسر", "تأخير", "5001", "100", "5", "500", "400", "100", "500"],
    ["مالي", "سارة", "غياب", "5002", "100", "10", "950"],
    ["مالي", "ياسر", "تأخير", "5001", "50", "5", "250"],
    ["مالي", "سارة", "موبايل", "5003", "10", "10", "100"],
    ["مالي", "سارة", "موبايل", "5004", "10", "10", "100"],
    ["مالي", "سارة", "موبايل", "5005", "10", "10", "100"],
    ["مالي", "سارة", "موبايل", "5006", "10", "10", "100"],
    ["مالي", "سارة", "موبايل", "5008", "10", "10", "100"],
    ["إداري", "علاء", "تبديد", "5010", "100", "5", "500", "400", "150", "600"]
  ];

  if (location.hash === "#demo" || location.hash === "#demo-review") {
    cAmount.value = "100";
    cGroup.value = "5";
    document.querySelectorAll("#c-treat button").forEach(function (x) {
      x.classList.toggle("on", x.dataset.v === "none");
    });
    treat = "none";
    var opt = cPerson.querySelector('option[value="سارة"]');
    if (opt) cPerson.value = "سارة";
    renderCalc();
  }
  if (location.hash === "#demo-review") {
    $("r-input").value = DEMO_ROWS.map(function (r) { return r.join("\t"); }).join("\n");
    switchTab("review");
    runReview();
  } else if (location.hash === "#demo") {
    switchTab("calc");
  } else if (location.hash === "#rules") {
    switchTab("rules");
  } else if (location.hash === "#data") {
    switchTab("data");
  }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (reg) {
        if (reg && reg.update) reg.update();
      }).catch(function () {});
      var reloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (reloaded) return;
        reloaded = true;
        window.location.reload();
      });
    });
  }
})();
