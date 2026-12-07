/* منطق الحساب والمراجعة — من غير أي اعتماد على الواجهة */

var DEFAULT_DIST = [
  { case: "عادي", role: "محاسبين", pct: 0.8, inc: 0.44 },
  { case: "عادي", role: "مدير", pct: 0.2, inc: 0.5 },
  { case: "إيصال نسرين", role: "صاحب الإيصال", pct: 0.65, inc: 0 },
  { case: "إيصال نسرين", role: "محاسبين", pct: 0.35, inc: 0.44 }
];

var DEFAULT_SCHOOLS = [
  { id: "modern", name: "مودرن" },
  { id: "smart", name: "سمارت" }
];

function cloneDist() {
  return DEFAULT_DIST.map(function (d) { return Object.assign({}, d); });
}

function uid(prefix) {
  return (prefix || "id") + "-" + Math.random().toString(36).slice(2, 8);
}

function defaultState() {
  return {
    version: 3,
    schools: DEFAULT_SCHOOLS.map(function (s) { return Object.assign({}, s); }),
    sections: [
      {
        id: "mali", name: "مالي",
        multipliers: [
          { person: "سارة", values: { modern: 10, smart: 10 } },
          { person: "ياسر", values: { modern: 5, smart: 7.5 } },
          { person: "علاء", values: { modern: 5, smart: 7.5 } }
        ],
        dist: cloneDist(), limit: 3, accounts: 3
      },
      {
        id: "idari", name: "إداري",
        multipliers: [
          { person: "سارة", values: { modern: 4, smart: 4 } },
          { person: "نسرين", values: { modern: 4, smart: 4 } },
          { person: "ياسر", values: { modern: 2, smart: 3 } },
          { person: "علاء", values: { modern: 2, smart: 3 } }
        ],
        dist: cloneDist(), limit: 3, accounts: 3
      },
      {
        id: "tanawwo", name: "متنوع",
        multipliers: [],
        dist: cloneDist(), limit: 3, accounts: 3
      }
    ]
  };
}

/* ترقية أي نسخة قديمة (v2) للشكل الجديد */
function migrate(s) {
  if (!s) return defaultState();
  if (s.version === 3 && Array.isArray(s.sections) && Array.isArray(s.schools)) return s;

  var out = { version: 3, schools: DEFAULT_SCHOOLS.map(function (x) { return Object.assign({}, x); }), sections: [] };
  if (Array.isArray(s.schools) && s.schools.length) {
    out.schools = s.schools.map(function (x) { return { id: x.id || uid("school"), name: x.name || "مدرسة" }; });
  }
  var secs = s.sections;
  if (Array.isArray(secs)) {
    secs.forEach(function (sec) {
      out.sections.push({
        id: sec.id || uid("sec"),
        name: sec.name || "قسم",
        multipliers: (sec.multipliers || []).map(function (m) {
          if (m.values) return { person: m.person, values: Object.assign({}, m.values) };
          return { person: m.person, values: { modern: m.modern === undefined ? null : m.modern, smart: m.smart === undefined ? null : m.smart } };
        }),
        dist: (sec.dist || cloneDist()).map(function (d) { return Object.assign({}, d); }),
        limit: sec.limit === undefined ? 3 : sec.limit,
        accounts: sec.accounts === undefined ? 3 : sec.accounts
      });
    });
  } else if (secs && typeof secs === "object") {
    Object.keys(secs).forEach(function (k) {
      var sec = secs[k];
      out.sections.push({
        id: k,
        name: ({ mali: "مالي", idari: "إداري", tanawwo: "متنوع" })[k] || k,
        multipliers: (sec.multipliers || []).map(function (m) {
          return { person: m.person, values: { modern: m.modern === undefined ? null : m.modern, smart: m.smart === undefined ? null : m.smart } };
        }),
        dist: (sec.dist || cloneDist()).map(function (d) { return Object.assign({}, d); }),
        limit: sec.limit === undefined ? 3 : sec.limit,
        accounts: sec.accounts === undefined ? 3 : sec.accounts
      });
    });
  }
  if (!out.sections.length) out.sections = defaultState().sections;
  return out;
}

function num(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return isFinite(v) ? v : null;
  var s = String(v).trim();
  if (!s) return null;
  s = s.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
  s = s.replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  s = s.replace(/[٬,\s]/g, "");
  s = s.replace(/٪/g, "");
  var n = Number(s);
  return isFinite(n) ? n : null;
}

function fmt(n, dec) {
  if (n === null || n === undefined || !isFinite(n)) return "—";
  var d = dec === undefined ? 2 : dec;
  return Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}

function fmtPct(p) {
  if (p === null || p === undefined || !isFinite(p)) return "—";
  return Math.round(p * 100) + "%";
}

/* ---------- الحاسبة ---------- */
function computeCalc(input, section, schools) {
  section = section || {};
  var schoolId = input.schoolId;
  var person = input.person;
  var amount = num(input.amount);
  var group = num(input.group);
  var manual = num(input.manual);
  var treat = input.treat === "none" ? "none" : "mult";
  var caseName = input.caseName;

  var row = null;
  (section.multipliers || []).forEach(function (m) {
    if (!row && String(m.person).trim() === String(person).trim()) row = m;
  });

  var tableMult = null;
  if (row) {
    if (row.values && row.values[schoolId] !== undefined && row.values[schoolId] !== null) {
      tableMult = num(row.values[schoolId]);
    } else {
      // توافق مع الشكل القديم
      var idx = (schools || []).findIndex(function (s) { return s.id === schoolId; });
      tableMult = num(idx === 1 ? row.smart : row.modern);
    }
  }

  var baseMult = manual !== null ? manual : (tableMult !== null ? tableMult : 0);
  var usedMult = treat === "none" ? 1 : baseMult;
  var base = (amount || 0) * usedMult;

  var dist = (section.dist || []).filter(function (d) { return d.case === caseName; });
  var rows = dist.map(function (d) {
    var share = base * (num(d.pct) || 0);
    return {
      role: d.role,
      pct: num(d.pct) || 0,
      inc: num(d.inc) || 0,
      share: share,
      total: share + share * (num(d.inc) || 0)
    };
  });

  var total = rows.reduce(function (s, r) { return s + r.total; }, 0);
  var accRow = rows.filter(function (r) { return r.role === "محاسبين"; })[0];
  var perAcc = accRow && section.accounts ? accRow.total / section.accounts : null;
  var pctSum = rows.reduce(function (s, r) { return s + r.pct; }, 0);

  var limit = num(section.limit) || 0;
  var warning = "";
  if (group !== null && limit && group > limit) {
    warning = "المجموعة فيها " + group + " صفوف — المسموح " + limit +
      " مضروبين والباقي بدون مضاعف. السطر ده محسوب " +
      (treat === "none" ? "بدون مضاعف" : "بالمضاعف") +
      ". بالمضاعف = " + fmt((amount || 0) * baseMult) +
      " | بدون مضاعف = " + fmt(amount || 0);
  } else if (baseMult <= 0) {
    warning = "الشخص ده مش في جدول المضاعفات — اكتب المضاعف اليدوي.";
  }

  return {
    tableMult: tableMult,
    baseMult: baseMult,
    mult: usedMult,
    base: base,
    rows: rows,
    total: total,
    perAcc: perAcc,
    pctSum: pctSum,
    warning: warning
  };
}

/* ---------- قراءة اللصق ---------- */
function parseRows(text) {
  var lines = String(text || "").split(/\r?\n/);
  var rows = [];
  lines.forEach(function (line, idx) {
    if (!line.trim()) return;
    var cells = line.indexOf("\t") >= 0 ? line.split("\t") : line.split(/\s{2,}|;/);
    if (idx === 0 && /الاسم|القسم/.test(cells.join(" "))) return;
    rows.push({
      n: rows.length + 1,
      section: (cells[0] || "").trim(),
      person: (cells[1] || "").trim(),
      reason: (cells[2] || "").trim(),
      receipt: (cells[3] || "").trim(),
      amount: num(cells[4]),
      mult: num(cells[5]),
      value: num(cells[6]),
      accShare: num(cells[7]),
      mgrShare: num(cells[8]),
      total: num(cells[9])
    });
  });
  return rows;
}

/* ---------- المراجعة ---------- */
function analyzeRows(rows, limit) {
  var groups = {};
  rows.forEach(function (r) {
    var k = [r.section, r.person, r.reason].join("|");
    if (!groups[k]) groups[k] = { n: 0, nmul: 0, first: null };
    groups[k].n += 1;
    if (r.mult !== null && r.mult > 1) groups[k].nmul += 1;
    if (groups[k].first === null) groups[k].first = r.n;
  });

  var out = [];
  var errCount = 0, noteCount = 0;
  var writtenTotal = 0, computedTotal = 0;

  rows.forEach(function (r) {
    var errors = [], notes = [];
    var key = [r.section, r.person, r.reason].join("|");
    var g = groups[key];

    if (r.amount !== null && r.mult !== null && r.value !== null) {
      var expect = r.amount * r.mult;
      if (Math.abs(expect - r.value) > 0.005) {
        errors.push("الضرب غلط: المفروض " + fmt(expect) + " والمكتوب " + fmt(r.value) + ".");
      }
    } else if (r.amount !== null && r.value !== null && r.mult === null) {
      errors.push("المضاعف ناقص.");
    }

    if (r.accShare !== null && r.mgrShare !== null && r.total !== null) {
      var sum = r.accShare + r.mgrShare;
      if (Math.abs(sum - r.total) > 0.005) {
        errors.push("الإجمالي غلط: المفروض " + fmt(sum) + " والمكتوب " + fmt(r.total) + ".");
      }
    }

    if (r.receipt) {
      var dup = rows.filter(function (x) { return x.receipt === r.receipt; }).length;
      if (dup > 1) errors.push("رقم إيصال مكرر (" + dup + " مرات).");
    }

    if (g.first === r.n && g.n > limit) {
      var who = "«" + r.person + " / " + r.reason + "»";
      if (g.nmul < limit) {
        errors.push("مجموعة " + who + " فيها " + g.n + " صفوف والمضروب منهم " + g.nmul +
          " — المفروض " + limit + " مضروبين. ناقص " + (limit - g.nmul) + " صف مضروب.");
      } else if (g.nmul > limit) {
        errors.push("مجموعة " + who + " فيها " + g.n + " صفوف والمضروب منهم " + g.nmul +
          " — المفروض " + limit + " بس. ناقص " + (g.nmul - limit) + " صف يتحوّل لبدون مضاعف.");
      } else {
        notes.push("مجموعة " + who + " فيها " + g.n + " صفوف: " + limit + " مضروبين و" +
          (g.n - limit) + " بدون مضاعف — مظبوطة.");
      }
    }

    if (r.person && (r.amount === null || r.value === null)) {
      notes.push("البيانات ناقصة (مبلغ أو قيمة).");
    }

    if (errors.length) errCount += 1;
    if (notes.length) noteCount += 1;
    if (r.total !== null) writtenTotal += r.total;
    if (r.amount !== null && r.mult !== null) computedTotal += r.amount * r.mult;

    out.push({ row: r, errors: errors, notes: notes });
  });

  return {
    results: out,
    summary: {
      rows: rows.length,
      errors: errCount,
      notes: noteCount,
      writtenTotal: writtenTotal,
      computedTotal: computedTotal,
      diff: writtenTotal - computedTotal
    }
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    defaultState: defaultState, migrate: migrate, computeCalc: computeCalc,
    parseRows: parseRows, analyzeRows: analyzeRows, num: num, fmt: fmt,
    uid: uid, cloneDist: cloneDist, DEFAULT_DIST: DEFAULT_DIST
  };
}
