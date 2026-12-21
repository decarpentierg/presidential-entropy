"use strict";

// ---- Constants & political spectrum ---------------------------------------
const START = Date.UTC(2026, 0, 1); // site starts 01/01/2026
const LN2 = Math.log(2);
const LN10 = Math.log(10);
const OTHER = "Other";

const MODES = {
  neff: {
    label: "Effective candidates (e\u1D34)",
    short: "Eff. candidates",
    axis: "Effective candidates",
    fn: (h) => Math.exp(h),
    fmt: (v) => v.toFixed(2),
  },
  bits: {
    label: "Entropy (bits)",
    short: "Bits",
    axis: "Entropy (bits)",
    fn: (h) => h / LN2,
    fmt: (v) => v.toFixed(2) + " bits",
  },
  nats: {
    label: "Entropy (nats)",
    short: "Nats",
    axis: "Entropy (nats)",
    fn: (h) => h,
    fmt: (v) => v.toFixed(2) + " nats",
  },
  dits: {
    label: "Entropy (dits / bans)",
    short: "Dits",
    axis: "Entropy (dits)",
    fn: (h) => h / LN10,
    fmt: (v) => v.toFixed(2) + " dits",
  },
};

const RANGE_LABELS = {
  week: "7d ago",
  "1m": "1M ago",
  "3m": "3M ago",
  "1y": "1Y ago",
  all: "Jan 1",
};

// Candidates ordered left -> right along the French political spectrum.
// Anyone Polymarket adds later that isn't listed here stays at the right end in grey.
const SPECTRUM = [
  {
    family: "LFI / radical left",
    short: "Radical left",
    hue: 352, sat: 72,
    members: [
      "Anasse Kazib", "Philippe Poutou",
      "Jean-Luc Mélenchon", "Mathilde Panot", "Manuel Bompard", "Clémence Guetté",
      "Juan Branco", "Clémentine Autain", "François Ruffin",
    ],
  },
  {
    family: "PCF / other left",
    short: "PCF / left",
    hue: 12, sat: 68,
    members: ["Fabien Roussel", "Lucie Castets"],
  },
  {
    family: "Greens",
    short: "Greens",
    hue: 145, sat: 54,
    members: ["Marine Tondelier", "Yannick Jadot"],
  },
  {
    family: "PS / social-democrats",
    short: "PS",
    hue: 325, sat: 60,
    members: [
      "Olivier Faure", "Karim Bouamrane", "Carole Delga", "Ségolène Royal",
      "François Hollande", "Bernard Cazeneuve", "Raphaël Glucksmann",
    ],
  },
  {
    family: "Centre / macronie",
    short: "Centre",
    hue: 36, sat: 88,
    members: [
      "François Bayrou", "Élisabeth Borne", "Yaël Braun-Pivet", "Gabriel Attal",
      "Emmanuel Macron", "Jean Castex", "Sébastien Lecornu", "Édouard Philippe",
      "Bruno Le Maire", "Christine Lagarde", "Manuel Valls", "Gérald Darmanin",
    ],
  },
  {
    family: "LR / right",
    short: "LR / right",
    hue: 198, sat: 76,
    members: [
      "Dominique de Villepin", "Michel Barnier", "François Baroin", "Valérie Pécresse",
      "Xavier Bertrand", "David Lisnard", "Laurent Wauquiez", "Bruno Retailleau",
    ],
  },
  {
    family: "Souverainists",
    short: "Souverainists",
    hue: 268, sat: 46,
    members: ["Nicolas Dupont-Aignan", "François Asselineau", "Florian Philippot"],
  },
  {
    family: "Far right",
    short: "Far right",
    hue: 228, sat: 64,
    members: [
      "Marine Le Pen", "Jordan Bardella", "Marion Maréchal", "Éric Zemmour", "Sarah Knafo",
    ],
  },
];

const FAMILY_OF = {};
const SPECTRUM_RANK = {};
const MEMBER_HSL = {}; // name -> { h, s, k }
const BLOC_HSL = {};   // family -> { h, s }
const BLOC_ORDER = [];

SPECTRUM.forEach((f) => {
  BLOC_ORDER.push(f.family);
  BLOC_HSL[f.family] = { h: f.hue, s: f.sat };
  f.members.forEach((name, i) => {
    const k = f.members.length === 1 ? 0.5 : i / (f.members.length - 1);
    const h = (f.hue - 12 + 24 * k + 360) % 360;
    MEMBER_HSL[name] = { h, s: f.sat, k };
    FAMILY_OF[name] = f.family;
    SPECTRUM_RANK[name] = Object.keys(SPECTRUM_RANK).length;
  });
});

function isDark() {
  return document.documentElement.getAttribute("data-theme") === "dark";
}

function themeColors() {
  const s = getComputedStyle(document.documentElement);
  const get = (v) => s.getPropertyValue(v).trim();
  return {
    surface: get("--surface"),
    surface2: get("--surface-2"),
    text: get("--text"),
    text2: get("--text-2"),
    muted: get("--muted"),
    border: get("--border"),
    grid: get("--grid"),
    accent: get("--accent"),
    cand: get("--cand"),
    sum: get("--sum"),
    other: get("--other"),
  };
}

function colorOf(name, alpha = 1) {
  const dark = isDark();
  if (name === OTHER) {
    const c = dark ? "112, 124, 142" : "138, 148, 163";
    return alpha < 1 ? `rgba(${c}, ${alpha})` : `rgb(${c})`;
  }
  if (BLOC_HSL[name]) {
    const { h, s } = BLOC_HSL[name];
    // Keep amber/centre rich in light mode and navy/far-right crisp in dark mode
    const l = dark ? (h >= 210 && h <= 250 ? 60 : 58) : (h >= 25 && h <= 55 ? 43 : 45);
    return `hsla(${h}, ${s}%, ${l}%, ${alpha})`;
  }
  if (MEMBER_HSL[name]) {
    const { h, s, k } = MEMBER_HSL[name];
    const l = dark ? 70 - 26 * k : 54 - 22 * k;
    return `hsla(${h}, ${s}%, ${l}%, ${alpha})`;
  }
  const c = dark ? "148, 163, 184" : "100, 116, 139";
  return alpha < 1 ? `rgba(${c}, ${alpha})` : `rgb(${c})`;
}

function rank(name) {
  if (name in SPECTRUM_RANK) return SPECTRUM_RANK[name];
  const bi = BLOC_ORDER.indexOf(name);
  if (bi !== -1) return bi;
  return 999;
}

// ---- App State ------------------------------------------------------------
const state = {
  tab: "entropy",
  mode: "neff",
  range: "3m",
  group: "candidates", // "candidates" | "blocs"
  showCand: false,
  showSum: false,
  scale: "linear",
  topN: 10,
  snapMs: null,        // timestamp (ms) in Snapshot view, null = latest in range
  selected: new Set(), // multi-selected candidate or bloc names for comparison
  hoverIdx: null,      // currently scrubbed index into active series (DATA or CAND)
};

let DATA = null;  // { dates:[Date], ts:[ms], nats:[], cand:[], sum:[] }
let CAND = null;  // { dates:[Date], ts:[ms], names:[], p:{}, blocs:{} }
let playTimer = null;
let chartGeom = null; // cached plot geometry for pointer hit-testing

// ---- Formatting & Math helpers --------------------------------------------
const shortDateFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const monthYearFmt = new Intl.DateTimeFormat(undefined, { month: "short", year: "2-digit" });
const fullDateFmt = new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
});
const snapDateFmt = new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", year: "numeric",
});

function pct(v, digits = 1) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return (v * 100).toFixed(digits) + "%";
}

function rangeStart(lastMs) {
  const day = 86400000;
  switch (state.range) {
    case "week": return Math.max(START, lastMs - 7 * day);
    case "1m":   return Math.max(START, lastMs - 30 * day);
    case "3m":   return Math.max(START, lastMs - 91 * day);
    case "1y":   return Math.max(START, lastMs - 365 * day);
    default:     return START;
  }
}

function windowIndices(ts, startMs, endMs) {
  // Binary search for fast slicing on 60k+ points
  let lo = 0, hi = ts.length - 1;
  let l = 0, r = ts.length - 1;
  while (l < r) {
    const m = (l + r) >> 1;
    if (ts[m] < startMs) l = m + 1;
    else r = m;
  }
  lo = l;
  l = lo; r = ts.length - 1;
  while (l < r) {
    const m = (l + r + 1) >> 1;
    if (ts[m] > endMs) r = m - 1;
    else l = m;
  }
  hi = r;
  return [Math.max(0, lo), Math.max(lo, hi)];
}

function nearestIndex(ts, lo, hi, targetMs) {
  let l = lo, r = hi;
  while (l < r) {
    const m = (l + r) >> 1;
    if (ts[m] < targetMs) l = m + 1;
    else r = m;
  }
  if (l > lo && Math.abs(ts[l - 1] - targetMs) < Math.abs(ts[l] - targetMs)) return l - 1;
  return l;
}

function extent(arr, lo, hi) {
  let min = Infinity, max = -Infinity;
  for (let i = lo; i <= hi; i++) {
    const v = arr[i];
    if (v === null || v === undefined || Number.isNaN(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return min === Infinity ? null : [min, max];
}

// Trims 0.5% tails so single-tick market-launch spikes don't crush the y-axis.
function robustRange(arr, lo, hi, q = 0.005) {
  const vals = [];
  for (let i = lo; i <= hi; i++) {
    const v = arr[i];
    if (v !== null && v !== undefined && !Number.isNaN(v)) vals.push(v);
  }
  if (!vals.length) return null;
  vals.sort((a, b) => a - b);
  const k = Math.floor(q * (vals.length - 1));
  return [vals[k], vals[vals.length - 1 - k]];
}

function padRange(r, frac = 0.08, clampMin = -Infinity) {
  if (!r) return [0, 1];
  let [lo, hi] = r;
  if (lo === hi) {
    const d = Math.abs(lo) || 1;
    return [Math.max(clampMin, lo - d * 0.1), hi + d * 0.1];
  }
  const m = (hi - lo) * frac;
  return [Math.max(clampMin, lo - m), hi + m];
}

function niceTicks(min, max, count = 5) {
  if (max <= min) return [min];
  const span = max - min;
  const raw = span / Math.max(1, count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1.5 ? 1 : norm <= 3 ? 2 : norm <= 7 ? 5 : 10) * mag;
  const start = Math.ceil(min / step) * step;
  const ticks = [];
  for (let v = start; v <= max + step * 1e-6; v += step) {
    ticks.push(Number(v.toPrecision(10)));
  }
  return ticks;
}

function logTicks(minVal, maxVal) {
  const ticks = [];
  const dMin = Math.floor(Math.log10(minVal));
  const dMax = Math.ceil(Math.log10(maxVal));
  for (let d = dMin; d <= dMax; d++) {
    for (const m of [1, 2, 5]) {
      const v = m * Math.pow(10, d);
      if (v >= minVal * 0.999 && v <= maxVal * 1.001) ticks.push(v);
    }
  }
  return ticks;
}

// ---- Candidate & Bloc series helpers --------------------------------------
function candWindow() {
  const last = CAND.ts[CAND.ts.length - 1];
  return windowIndices(CAND.ts, rangeStart(last), last);
}

function buildBlocs(p, nPts) {
  const blocs = {};
  for (const fam of BLOC_ORDER) blocs[fam] = new Array(nPts).fill(0);
  blocs[OTHER] = new Array(nPts).fill(0);

  for (const [name, arr] of Object.entries(p)) {
    const target = name === OTHER ? OTHER : (FAMILY_OF[name] || OTHER);
    const dst = blocs[target];
    for (let i = 0; i < nPts; i++) {
      const v = arr[i];
      if (v !== null && v !== undefined && v > 0) dst[i] += v;
    }
  }
  return blocs;
}

function activeSeriesSet(lo, hi) {
  if (state.group === "blocs") {
    const items = BLOC_ORDER.filter((fam) => {
      for (let i = lo; i <= hi; i++) if (CAND.blocs[fam][i] > 1e-4) return true;
      return false;
    });
    return {
      keys: items,
      map: CAND.blocs,
      other: CAND.blocs[OTHER],
    };
  }
  // Individual candidates: top N at hi, ordered left -> right on political spectrum
  const ranked = CAND.names
    .map((n) => [n, CAND.p[n][hi] ?? -1])
    .sort((a, b) => b[1] - a[1]);
  const kept = ranked.slice(0, state.topN).map(([n]) => n);
  const keptSet = new Set(kept);
  const rest = CAND.names.filter((n) => !keptSet.has(n));
  const other = CAND.ts.map((_, i) => {
    let s = CAND.p[OTHER][i] || 0;
    for (const n of rest) s += CAND.p[n][i] || 0;
    return s;
  });
  const ordered = kept.slice().sort((a, b) => rank(a) - rank(b));
  return { keys: ordered, map: CAND.p, other };
}

function rankedCandidatesAt(i) {
  if (state.group === "blocs") {
    return BLOC_ORDER
      .map((fam) => ({ name: fam, v: CAND.blocs[fam][i] || 0, family: "" }))
      .filter((r) => r.v > 1e-4)
      .sort((a, b) => b.v - a.v);
  }
  return CAND.names
    .map((n) => ({ name: n, v: Math.max(0, CAND.p[n][i] ?? 0), family: FAMILY_OF[n] || "Unaffiliated" }))
    .sort((a, b) => b.v - a.v);
}

// ---- KPI strip & Freshness ------------------------------------------------
function updateFreshness() {
  if (!DATA || !DATA.dates.length) return;
  const last = DATA.dates[DATA.dates.length - 1];
  const ageHrs = (Date.now() - last.getTime()) / 3600000;
  const dot = document.getElementById("freshness-dot");
  const txt = document.getElementById("freshness-text");
  dot.classList.toggle("stale", ageHrs > 6);
  txt.textContent = "Updated " + shortDateFmt.format(last) + ", " +
    last.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function updateKPIs() {
  if (!DATA) return;
  const lastIdx = DATA.dates.length - 1;
  const lastMs = DATA.ts[lastIdx];
  const [lo] = windowIndices(DATA.ts, rangeStart(lastMs), lastMs);

  const mode = MODES[state.mode];
  const curVal = mode.fn(DATA.nats[lastIdx]);
  const startVal = mode.fn(DATA.nats[lo]);
  const delta = curVal - startVal;

  document.getElementById("kpi-metric-label").textContent = mode.label;
  document.getElementById("kpi-metric-value").textContent =
    state.mode === "neff" ? curVal.toFixed(2) : curVal.toFixed(2);

  const deltaEl = document.getElementById("kpi-metric-delta");
  const sign = delta > 0.005 ? "+" : delta < -0.005 ? "\u2212" : "";
  const arrow = delta > 0.005 ? "\u2191 " : delta < -0.005 ? "\u2193 " : "";
  deltaEl.textContent = `${arrow}${sign}${Math.abs(delta).toFixed(2)} vs ${RANGE_LABELS[state.range]}`;
  deltaEl.className = "kpi-delta " + (delta > 0.005 ? "up" : delta < -0.005 ? "down" : "flat");

  const nCand = DATA.cand[lastIdx];
  const sumP = DATA.sum[lastIdx];
  document.getElementById("kpi-metric-sub").textContent =
    `${nCand} active markets \u00B7 \u03A3p = ${(sumP * 100).toFixed(1)}%`;

  if (CAND) {
    const ci = CAND.ts.length - 1;
    const top3 = CAND.names
      .map((n) => ({ name: n, v: CAND.p[n][ci] ?? 0 }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 3);
    const pills = document.getElementById("leader-pills");
    pills.innerHTML = "";
    for (const item of top3) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "leader-pill";
      btn.innerHTML =
        `<span class="leader-pill-left">` +
          `<span class="dot" style="background:${colorOf(item.name)}"></span>` +
          `<span class="name">${escapeHtml(item.name)}</span>` +
        `</span>` +
        `<span class="pct">${pct(item.v, 1)}</span>`;
      btn.addEventListener("click", () => {
        if (state.tab === "lines" && state.group === "candidates") {
          if (state.selected.has(item.name)) state.selected.delete(item.name);
          else state.selected.add(item.name);
          render();
        } else {
          state.group = "candidates";
          state.selected = new Set([item.name]);
          syncGroupButtons();
          switchTab("lines");
        }
      });
      pills.appendChild(btn);
    }
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

// ---- Canvas Setup & Drawing Primitives ------------------------------------
function setupCanvas() {
  const wrap = document.getElementById("canvas-wrap");
  const canvas = document.getElementById("chart-canvas");
  const rect = wrap.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(200, Math.floor(rect.width - 16));
  const h = Math.max(200, Math.floor(rect.height - 12));
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function drawXAxis(ctx, pad, plotW, plotH, startMs, endMs, tc) {
  const spanDays = (endMs - startMs) / 86400000;
  const maxLabels = Math.max(3, Math.floor(plotW / 86));
  ctx.font = "500 11px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
  ctx.fillStyle = tc.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.strokeStyle = tc.grid;
  ctx.lineWidth = 1;

  for (let i = 0; i < maxLabels; i++) {
    const frac = maxLabels === 1 ? 0.5 : i / (maxLabels - 1);
    const ms = startMs + frac * (endMs - startMs);
    const x = pad.l + frac * plotW;
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + plotH);
    ctx.stroke();

    const d = new Date(ms);
    const label = spanDays > 160 ? monthYearFmt.format(d) : shortDateFmt.format(d);
    if (i === 0) ctx.textAlign = "left";
    else if (i === maxLabels - 1) ctx.textAlign = "right";
    else ctx.textAlign = "center";
    ctx.fillText(label, x, pad.t + plotH + 8);
  }
}

// Fast pixel-bucketed polyline drawing so 60k points draw at 60fps with zero jagged aliasing
function drawFastLine(ctx, ts, arr, lo, hi, startMs, endMs, x0, plotW, yFn, step = false) {
  const span = endMs - startMs || 1;
  const n = hi - lo + 1;
  ctx.beginPath();
  let started = false;

  if (n <= plotW * 2 || step) {
    let prevY = null;
    for (let i = lo; i <= hi; i++) {
      const v = arr[i];
      if (v === null || v === undefined || Number.isNaN(v)) { started = false; continue; }
      const x = x0 + ((ts[i] - startMs) / span) * plotW;
      const y = yFn(v);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        if (step && prevY !== null) ctx.lineTo(x, prevY);
        ctx.lineTo(x, y);
      }
      prevY = y;
    }
    ctx.stroke();
    return;
  }

  // Min-max per pixel column
  const cols = Math.max(1, Math.floor(plotW));
  let curCol = -1;
  let cFirst = 0, cMin = 0, cMax = 0, cLast = 0;
  const flush = (col) => {
    const x = x0 + col + 0.5;
    if (!started) {
      ctx.moveTo(x, cFirst);
      started = true;
    } else {
      ctx.lineTo(x, cFirst);
    }
    if (cMin !== cFirst) ctx.lineTo(x, cMin);
    if (cMax !== cMin) ctx.lineTo(x, cMax);
    if (cLast !== cMax) ctx.lineTo(x, cLast);
  };

  for (let i = lo; i <= hi; i++) {
    const v = arr[i];
    if (v === null || v === undefined || Number.isNaN(v)) continue;
    const col = Math.min(cols - 1, Math.max(0, Math.floor(((ts[i] - startMs) / span) * cols)));
    const y = yFn(v);
    if (col !== curCol) {
      if (curCol !== -1) flush(curCol);
      curCol = col;
      cFirst = cMin = cMax = cLast = y;
    } else {
      if (y < cMin) cMin = y;
      if (y > cMax) cMax = y;
      cLast = y;
    }
  }
  if (curCol !== -1) flush(curCol);
  ctx.stroke();
}

// ---- Entropy Chart --------------------------------------------------------
function renderEntropy() {
  const { ctx, w, h } = setupCanvas();
  const tc = themeColors();
  const lastMs = DATA.ts[DATA.ts.length - 1];
  const startMs = rangeStart(lastMs);
  const [lo, hi] = windowIndices(DATA.ts, startMs, lastMs);

  const mode = MODES[state.mode];
  const vals = new Array(DATA.nats.length);
  let eMin = Infinity, eMax = -Infinity;
  for (let i = lo; i <= hi; i++) {
    const hVal = DATA.nats[i];
    if (hVal === null || hVal === undefined) { vals[i] = null; continue; }
    const v = mode.fn(hVal);
    vals[i] = v;
    if (v < eMin) eMin = v;
    if (v > eMax) eMax = v;
  }
  const [yMin, yMax] = padRange(eMin === Infinity ? [0, 1] : [eMin, eMax], 0.1, 0);

  const rightAxes = (state.showCand ? 1 : 0) + (state.showSum ? 1 : 0);
  const pad = { l: 44, r: rightAxes === 0 ? 12 : rightAxes === 1 ? 42 : 76, t: 14, b: 28 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const yFn = (v) => pad.t + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

  // Grid & Y ticks
  const ticks = niceTicks(yMin, yMax, w < 500 ? 5 : 6);
  ctx.font = "500 11px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
  ctx.textBaseline = "middle";
  for (const t of ticks) {
    const y = yFn(t);
    ctx.strokeStyle = tc.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + plotW, y);
    ctx.stroke();

    ctx.fillStyle = tc.accent;
    ctx.textAlign = "right";
    ctx.fillText(t.toFixed(t < 10 ? 1 : 0), pad.l - 7, y);
  }
  drawXAxis(ctx, pad, plotW, plotH, startMs, lastMs, tc);

  // Subtle area fill under entropy curve
  ctx.save();
  ctx.beginPath();
  const span = lastMs - startMs || 1;
  const cols = Math.max(1, Math.floor(plotW));
  const step = Math.max(1, Math.floor((hi - lo) / cols));
  let firstX = null, lastX = null;
  for (let i = lo; i <= hi; i += step) {
    const v = vals[i];
    if (v === null) continue;
    const x = pad.l + ((DATA.ts[i] - startMs) / span) * plotW;
    const y = yFn(v);
    if (firstX === null) { ctx.moveTo(x, y); firstX = x; }
    else ctx.lineTo(x, y);
    lastX = x;
  }
  if (vals[hi] !== null) {
    lastX = pad.l + plotW;
    ctx.lineTo(lastX, yFn(vals[hi]));
  }
  if (firstX !== null && lastX !== null) {
    ctx.lineTo(lastX, pad.t + plotH);
    ctx.lineTo(firstX, pad.t + plotH);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + plotH);
    grad.addColorStop(0, isDark() ? "rgba(56,189,248,0.22)" : "rgba(29,78,216,0.14)");
    grad.addColorStop(1, "rgba(56,189,248,0.0)");
    ctx.fillStyle = grad;
    ctx.fill();
  }
  ctx.restore();

  // Overlays
  let overlayOffset = 0;
  let yCandFn = null, ySumFn = null;
  if (state.showCand) {
    const [cMin, cMax] = padRange(extent(DATA.cand, lo, hi), 0.15, 0);
    yCandFn = (v) => pad.t + plotH - ((v - cMin) / (cMax - cMin || 1)) * plotH;
    ctx.strokeStyle = tc.cand;
    ctx.lineWidth = 1.6;
    drawFastLine(ctx, DATA.ts, DATA.cand, lo, hi, startMs, lastMs, pad.l, plotW, yCandFn, true);

    const cTicks = niceTicks(cMin, cMax, 4);
    ctx.fillStyle = tc.cand;
    ctx.textAlign = "left";
    for (const t of cTicks) ctx.fillText(Math.round(t), pad.l + plotW + 6, yCandFn(t));
    overlayOffset += 34;
  }
  if (state.showSum) {
    const [sMin, sMax] = padRange(extent(DATA.sum, lo, hi), 0.15, 0);
    ySumFn = (v) => pad.t + plotH - ((v - sMin) / (sMax - sMin || 1)) * plotH;
    ctx.strokeStyle = tc.sum;
    ctx.lineWidth = 1.5;
    drawFastLine(ctx, DATA.ts, DATA.sum, lo, hi, startMs, lastMs, pad.l, plotW, ySumFn, false);

    const sTicks = niceTicks(sMin, sMax, 4);
    ctx.fillStyle = tc.sum;
    ctx.textAlign = "left";
    for (const t of sTicks) ctx.fillText((t * 100).toFixed(0) + "%", pad.l + plotW + 6 + overlayOffset, ySumFn(t));
  }

  // Primary entropy line on top
  ctx.strokeStyle = tc.accent;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = "round";
  drawFastLine(ctx, DATA.ts, vals, lo, hi, startMs, lastMs, pad.l, plotW, yFn, false);

  // Hover/scrub crosshair
  const idx = state.hoverIdx !== null ? Math.min(hi, Math.max(lo, state.hoverIdx)) : null;
  if (idx !== null && vals[idx] !== null) {
    const cx = pad.l + ((DATA.ts[idx] - startMs) / span) * plotW;
    ctx.save();
    ctx.strokeStyle = tc.muted;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, pad.t);
    ctx.lineTo(cx, pad.t + plotH);
    ctx.stroke();
    ctx.restore();

    drawDot(ctx, cx, yFn(vals[idx]), tc.accent, tc.surface, 5);
    if (yCandFn && DATA.cand[idx] != null) drawDot(ctx, cx, yCandFn(DATA.cand[idx]), tc.cand, tc.surface, 4);
    if (ySumFn && DATA.sum[idx] != null) drawDot(ctx, cx, ySumFn(DATA.sum[idx]), tc.sum, tc.surface, 4);
  }

  chartGeom = { pad, plotW, plotH, startMs, endMs: lastMs, lo, hi, ts: DATA.ts };
  updateEntropyReadout(idx !== null ? idx : hi, idx !== null);
  renderEntropyLegend();
}

function drawDot(ctx, x, y, fill, stroke, r = 4.5) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function updateEntropyReadout(i, isScrubbing) {
  const tc = themeColors();
  const mode = MODES[state.mode];
  const d = DATA.dates[i];
  const val = DATA.nats[i] !== null ? mode.fn(DATA.nats[i]) : null;
  document.getElementById("readout-date").textContent = isScrubbing
    ? fullDateFmt.format(d)
    : "Latest \u00B7 " + shortDateFmt.format(d);

  const items = [];
  if (val !== null) {
    items.push(
      `<span class="readout-item"><span class="dot" style="background:${tc.accent}"></span>` +
      `${mode.short}: <strong>${mode.fmt(val)}</strong></span>`
    );
  }
  if (state.showCand) {
    items.push(
      `<span class="readout-item"><span class="dot" style="background:${tc.cand}"></span>` +
      `Markets: <strong>${DATA.cand[i]}</strong></span>`
    );
  }
  if (state.showSum) {
    items.push(
      `<span class="readout-item"><span class="dot" style="background:${tc.sum}"></span>` +
      `\u03A3p: <strong>${pct(DATA.sum[i], 1)}</strong></span>`
    );
  }
  if (!isScrubbing) {
    items.push(`<span class="readout-hint">Drag chart to scrub</span>`);
  }
  document.getElementById("readout-values").innerHTML = items.join("");
}

function renderEntropyLegend() {
  const section = document.getElementById("legend-section");
  if (!state.showCand && !state.showSum) {
    section.hidden = true;
    return;
  }
  const tc = themeColors();
  section.hidden = false;
  document.getElementById("legend-title").textContent = "Active series";
  document.getElementById("clear-focus").hidden = true;
  const grid = document.getElementById("legend-grid");
  const idx = state.hoverIdx !== null ? state.hoverIdx : DATA.dates.length - 1;
  const rows = [
    { name: MODES[state.mode].short, color: tc.accent, val: MODES[state.mode].fmt(MODES[state.mode].fn(DATA.nats[idx])) },
  ];
  if (state.showCand) rows.push({ name: "Live markets", color: tc.cand, val: String(DATA.cand[idx]) });
  if (state.showSum) rows.push({ name: "Sum of probs (\u03A3p)", color: tc.sum, val: pct(DATA.sum[idx], 1) });
  grid.innerHTML = rows.map((r) => (
    `<div class="legend-chip" style="cursor:default">` +
      `<span class="legend-chip-left"><span class="dot" style="background:${r.color}"></span>` +
      `<span class="name">${escapeHtml(r.name)}</span></span>` +
      `<span class="val">${escapeHtml(r.val)}</span>` +
    `</div>`
  )).join("");
}

function activeSelection(keys) {
  const valid = new Set(keys);
  valid.add(OTHER);
  const sel = new Set();
  for (const name of state.selected) {
    if (valid.has(name)) sel.add(name);
  }
  return sel;
}

// ---- Candidate / Bloc Lines Chart -----------------------------------------
function renderLines() {
  const { ctx, w, h } = setupCanvas();
  const tc = themeColors();
  const [lo, hi] = candWindow();
  const startMs = CAND.ts[lo];
  const endMs = CAND.ts[hi];
  const { keys, map, other } = activeSeriesSet(lo, hi);
  const sel = activeSelection(keys);
  const hasSel = sel.size > 0;

  // Frame the y-axis on selected series when comparing specific candidates,
  // otherwise on all visible series.
  const rangeKeys = hasSel ? [...sel] : keys.concat([OTHER]);
  const bounds = rangeKeys
    .map((n) => robustRange(n === OTHER ? other : map[n], lo, hi))
    .filter(Boolean);
  const maxVal = bounds.length ? Math.max(...bounds.map((b) => b[1])) : 1;
  const isLog = state.scale === "log";
  let yMin = 0, yMax = Math.min(1, maxVal * 1.1);
  if (isLog) {
    const posMin = Math.max(0.001, Math.min(...bounds.map((b) => (b[0] > 0.001 ? b[0] : b[1]))));
    yMin = posMin * 0.7;
    yMax = Math.min(1, maxVal * 1.35);
  }

  const pad = { l: 44, r: 12, t: 14, b: 28 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const logMin = Math.log10(Math.max(1e-4, yMin));
  const logMax = Math.log10(Math.max(1e-3, yMax));
  const yFn = isLog
    ? (v) => pad.t + plotH - ((Math.log10(Math.max(yMin, v)) - logMin) / (logMax - logMin || 1)) * plotH
    : (v) => pad.t + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

  // Grid & Y ticks
  const ticks = isLog ? logTicks(yMin, yMax) : niceTicks(yMin, yMax, w < 500 ? 5 : 6);
  const tickStepPct = ticks.length >= 2 ? Math.abs(ticks[1] - ticks[0]) * 100 : yMax * 100;
  const pctDigits = tickStepPct < 0.1 ? 2 : tickStepPct < 1 ? 1 : 0;
  ctx.font = "500 11px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
  ctx.textBaseline = "middle";
  for (const t of ticks) {
    const y = yFn(t);
    ctx.strokeStyle = tc.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + plotW, y);
    ctx.stroke();

    ctx.fillStyle = tc.muted;
    ctx.textAlign = "right";
    let lbl;
    if (t === 0) lbl = "0%";
    else if (isLog) lbl = t * 100 >= 1 ? Math.round(t * 100) + "%" : (t * 100).toFixed(t * 100 < 0.1 ? 2 : 1) + "%";
    else lbl = (t * 100).toFixed(pctDigits) + "%";
    ctx.fillText(lbl, pad.l - 7, y);
  }
  drawXAxis(ctx, pad, plotW, plotH, startMs, endMs, tc);

  // Clip lines strictly to the plot box so out-of-range spikes never bleed past axes.
  // When one or more candidates/blocs are selected, draw ONLY the selected ones
  // so unselected series cannot create vertical clutter when the y-axis zooms in.
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.l, pad.t, plotW, plotH);
  ctx.clip();

  const drawOther = !hasSel || sel.has(OTHER);
  if (drawOther) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = colorOf(OTHER, hasSel ? 1 : 0.85);
    ctx.lineWidth = hasSel ? 2.4 : 1.4;
    drawFastLine(ctx, CAND.ts, other, lo, hi, startMs, endMs, pad.l, plotW, yFn);
    ctx.restore();
  }

  const drawKeys = hasSel ? keys.filter((k) => sel.has(k)) : keys;
  ctx.lineJoin = "round";
  for (const name of drawKeys) {
    ctx.strokeStyle = colorOf(name, hasSel ? 1 : 0.92);
    ctx.lineWidth = hasSel ? 2.5 : 1.8;
    drawFastLine(ctx, CAND.ts, map[name], lo, hi, startMs, endMs, pad.l, plotW, yFn);
  }
  ctx.restore();

  // Hover crosshair
  const span = endMs - startMs || 1;
  const idx = state.hoverIdx !== null ? Math.min(hi, Math.max(lo, state.hoverIdx)) : null;
  if (idx !== null) {
    const cx = pad.l + ((CAND.ts[idx] - startMs) / span) * plotW;
    ctx.save();
    ctx.strokeStyle = tc.muted;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, pad.t);
    ctx.lineTo(cx, pad.t + plotH);
    ctx.stroke();
    ctx.restore();

    const dotNames = hasSel
      ? [...sel]
      : keys.slice().sort((a, b) => (map[b][idx] || 0) - (map[a][idx] || 0)).slice(0, 4);
    for (const name of dotNames) {
      const v = name === OTHER ? other[idx] : map[name][idx];
      if (v != null && (!isLog || v > 0)) drawDot(ctx, cx, yFn(v), colorOf(name), tc.surface, 4.5);
    }
  }

  chartGeom = { pad, plotW, plotH, startMs, endMs, lo, hi, ts: CAND.ts };
  const inspectIdx = idx !== null ? idx : hi;
  updateCandidateReadout(inspectIdx, idx !== null, keys, map, other, sel);
  renderCandidateLegend(inspectIdx, keys, map, other, sel);
}

// ---- Stacked Shares Chart -------------------------------------------------
function renderStacked() {
  const { ctx, w, h } = setupCanvas();
  const tc = themeColors();
  const [lo, hi] = candWindow();
  const startMs = CAND.ts[lo];
  const endMs = CAND.ts[hi];
  const span = endMs - startMs || 1;
  const { keys, map, other } = activeSeriesSet(lo, hi);

  const pad = { l: 44, r: 12, t: 14, b: 28 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const yFn = (v) => pad.t + plotH - v * plotH;

  // Stack series bottom-to-top: keys (left->right on spectrum) + Other on top.
  // When one or more series are selected, stack ONLY those from 0% at the
  // bottom so their cumulative share reads directly off the 0–100% axis.
  const allStack = keys.concat([OTHER]);
  const sel = activeSelection(keys);
  const hasSel = sel.size > 0;
  const stackNames = hasSel ? allStack.filter((name) => sel.has(name)) : allStack;
  const n = hi - lo + 1;
  const xs = new Float64Array(n);
  for (let k = 0; k < n; k++) xs[k] = pad.l + ((CAND.ts[lo + k] - startMs) / span) * plotW;

  const prevCum = new Float64Array(n); // starts at 0
  const curCum = new Float64Array(n);

  for (const name of stackNames) {
    const src = name === OTHER ? other : map[name];
    for (let k = 0; k < n; k++) {
      const v = src[lo + k] || 0;
      curCum[k] = Math.min(1, prevCum[k] + v);
    }

    ctx.beginPath();
    ctx.moveTo(xs[0], yFn(curCum[0]));
    for (let k = 1; k < n; k++) ctx.lineTo(xs[k], yFn(curCum[k]));
    for (let k = n - 1; k >= 0; k--) ctx.lineTo(xs[k], yFn(prevCum[k]));
    ctx.closePath();
    ctx.fillStyle = colorOf(name, hasSel ? 0.92 : 0.88);
    ctx.fill();

    prevCum.set(curCum);
  }

  // Crisp top edge on the cumulative stack when comparing a subset
  if (hasSel && stackNames.length > 0) {
    ctx.strokeStyle = tc.text;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(xs[0], yFn(prevCum[0]));
    for (let k = 1; k < n; k++) ctx.lineTo(xs[k], yFn(prevCum[k]));
    ctx.stroke();
  }

  // Subtle Y ticks + X axis on top
  ctx.font = "500 11px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
  ctx.textBaseline = "middle";
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const y = yFn(t);
    ctx.strokeStyle = isDark() ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + plotW, y);
    ctx.stroke();

    ctx.fillStyle = tc.muted;
    ctx.textAlign = "right";
    ctx.fillText(Math.round(t * 100) + "%", pad.l - 7, y);
  }
  drawXAxis(ctx, pad, plotW, plotH, startMs, endMs, tc);

  // Hover crosshair
  const idx = state.hoverIdx !== null ? Math.min(hi, Math.max(lo, state.hoverIdx)) : null;
  if (idx !== null) {
    const cx = pad.l + ((CAND.ts[idx] - startMs) / span) * plotW;
    ctx.save();
    ctx.strokeStyle = tc.text;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, pad.t);
    ctx.lineTo(cx, pad.t + plotH);
    ctx.stroke();
    ctx.restore();
  }

  chartGeom = { pad, plotW, plotH, startMs, endMs, lo, hi, ts: CAND.ts };
  const inspectIdx = idx !== null ? idx : hi;
  updateCandidateReadout(inspectIdx, idx !== null, keys, map, other, sel);
  renderCandidateLegend(inspectIdx, keys, map, other, sel);
}

function updateCandidateReadout(i, isScrubbing, keys, map, other, sel) {
  const d = CAND.dates[i];
  document.getElementById("readout-date").textContent = isScrubbing
    ? fullDateFmt.format(d)
    : "Latest \u00B7 " + shortDateFmt.format(d);

  const items = [];
  if (sel.size > 0) {
    const shown = [...sel]
      .map((n) => [n, (n === OTHER ? other[i] : map[n][i]) || 0])
      .sort((a, b) => b[1] - a[1]);
    if (state.tab === "stacked" && shown.length >= 2) {
      const total = shown.reduce((s, [, v]) => s + v, 0);
      items.push(`<span class="readout-item">Total: <strong>${pct(total, 1)}</strong></span>`);
    }
    const cap = window.innerWidth < 520 ? 3 : 5;
    for (const [n, v] of shown.slice(0, cap)) {
      items.push(
        `<span class="readout-item"><span class="dot" style="background:${colorOf(n)}"></span>` +
        `${escapeHtml(n)}: <strong>${pct(v, 1)}</strong></span>`
      );
    }
    if (shown.length > cap) {
      items.push(`<span class="readout-hint">+${shown.length - cap} more</span>`);
    }
  } else {
    const top = keys
      .map((n) => [n, map[n][i] || 0])
      .sort((a, b) => b[1] - a[1])
      .slice(0, window.innerWidth < 520 ? 2 : 3);
    for (const [n, v] of top) {
      items.push(
        `<span class="readout-item"><span class="dot" style="background:${colorOf(n)}"></span>` +
        `${escapeHtml(n)}: <strong>${pct(v, 1)}</strong></span>`
      );
    }
  }
  if (!isScrubbing && sel.size === 0) {
    items.push(`<span class="readout-hint">Tap below to compare</span>`);
  }
  document.getElementById("readout-values").innerHTML = items.join("");
}

function renderCandidateLegend(i, keys, map, other, sel) {
  const section = document.getElementById("legend-section");
  section.hidden = false;
  const hasSel = sel.size > 0;
  document.getElementById("legend-title").textContent =
    state.group === "blocs"
      ? "Political blocs (left \u2192 right) \u00B7 tap one or more to compare"
      : `Top ${keys.length} candidates (left \u2192 right) \u00B7 tap one or more to compare`;

  const clearBtn = document.getElementById("clear-focus");
  clearBtn.hidden = !hasSel;
  clearBtn.textContent = hasSel ? `Clear (${sel.size})` : "Clear";

  const list = keys.concat([OTHER]);
  const grid = document.getElementById("legend-grid");
  grid.innerHTML = "";
  for (const name of list) {
    const v = name === OTHER ? other[i] : map[name][i];
    const isSel = sel.has(name);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(isSel));
    btn.className = "legend-chip" + (hasSel ? (isSel ? " active" : " dimmed") : "");
    btn.innerHTML =
      `<span class="legend-chip-left">` +
        `<span class="dot" style="background:${colorOf(name)}"></span>` +
        `<span class="name">${escapeHtml(name)}</span>` +
      `</span>` +
      `<span class="val">${pct(v, 1)}</span>`;
    btn.addEventListener("click", () => {
      if (state.selected.has(name)) state.selected.delete(name);
      else state.selected.add(name);
      render();
    });
    grid.appendChild(btn);
  }
}

// ---- Snapshot Native HTML/CSS Bar-Chart Race ------------------------------
const snapMaxCache = {};
function snapshotWindowMax(lo, hi) {
  const key = `${lo}:${hi}:${state.group}:${state.topN}`;
  if (snapMaxCache[key] !== undefined) return snapMaxCache[key];
  let max = 0.05;
  for (let i = lo; i <= hi; i++) {
    const rows = rankedCandidatesAt(i);
    const shown = state.group === "blocs" ? rows : rows.slice(0, state.topN);
    let sum = 0;
    for (const r of shown) {
      sum += r.v;
      if (r.v > max) max = r.v;
    }
    const rem = Math.max(0, 1 - sum);
    if (rem > max) max = rem;
  }
  snapMaxCache[key] = max;
  return max;
}

function renderSnapshot() {
  document.getElementById("legend-section").hidden = true;
  const [lo, hi] = candWindow();
  const startMs = CAND.ts[lo];
  const endMs = CAND.ts[hi];
  const span = endMs - startMs || 1;
  const curMs = state.snapMs === null ? endMs : Math.min(Math.max(state.snapMs, startMs), endMs);
  const i = nearestIndex(CAND.ts, lo, hi, curMs);

  const slider = document.getElementById("snap");
  slider.min = "0";
  slider.max = "1000";
  slider.value = String(Math.round(((curMs - startMs) / span) * 1000));
  document.getElementById("snap-date").textContent = snapDateFmt.format(CAND.dates[i]);

  // Show entropy at this exact snapshot timestamp
  const snapMs = CAND.ts[i];
  const dIdx = nearestIndex(DATA.ts, 0, DATA.ts.length - 1, snapMs);
  const h = DATA.nats[dIdx];
  const mode = MODES[state.mode];
  document.getElementById("snapshot-meta").innerHTML =
    `<span>${state.group === "blocs" ? "Political blocs" : `Top ${state.topN} candidates`}</span>` +
    `<span>${mode.short}: <strong>${h != null ? mode.fmt(mode.fn(h)) : "\u2014"}</strong></span>`;

  const all = rankedCandidatesAt(i);
  const shown = state.group === "blocs" ? all : all.slice(0, state.topN);
  const sumShown = shown.reduce((s, r) => s + r.v, 0);
  const otherVal = Math.max(0, 1 - sumShown);
  const rows = shown.concat([{ name: OTHER, v: otherVal, family: "" }]);

  const max = snapshotWindowMax(lo, hi);
  const isLog = state.scale === "log";
  const logMin = Math.log10(0.002);
  const logMax = Math.log10(Math.max(0.01, max));

  const barPct = (v) => {
    if (v <= 0) return 0;
    if (isLog) {
      const clamped = Math.max(0.002, Math.min(max, v));
      return Math.max(1, ((Math.log10(clamped) - logMin) / (logMax - logMin || 1)) * 100);
    }
    return Math.min(100, (v / max) * 100);
  };

  const list = document.getElementById("snapshot-list");
  list.innerHTML = rows.map((r, idx) => {
    const isOther = r.name === OTHER;
    const rankTxt = isOther ? "" : String(idx + 1);
    const famHtml = r.family ? `<span class="snap-family">${escapeHtml(r.family)}</span>` : "";
    return (
      `<div class="snap-row" role="listitem">` +
        `<div class="snap-row-top">` +
          `<span class="snap-row-left">` +
            `<span class="snap-rank">${rankTxt}</span>` +
            `<span class="snap-dot" style="background:${colorOf(r.name)}"></span>` +
            `<span class="snap-name">${escapeHtml(r.name)}</span>` +
            famHtml +
          `</span>` +
          `<span class="snap-pct">${pct(r.v, 1)}</span>` +
        `</div>` +
        `<div class="snap-track">` +
          `<div class="snap-fill" style="width:${barPct(r.v).toFixed(2)}%;background:${colorOf(r.name)}"></div>` +
        `</div>` +
      `</div>`
    );
  }).join("");
}

// ---- Main Render & Controls Sync ------------------------------------------
function render() {
  if (!DATA) return;
  updateKPIs();
  updateOptionsBadge();

  if (state.tab === "entropy") {
    renderEntropy();
  } else if (!CAND) {
    return;
  } else if (state.tab === "lines") {
    renderLines();
  } else if (state.tab === "stacked") {
    renderStacked();
  } else {
    renderSnapshot();
  }
}

function showTabControls() {
  document.querySelectorAll("[data-tabs]").forEach((el) => {
    const visible = el.dataset.tabs.split(" ").includes(state.tab);
    el.style.display = visible ? "" : "none";
  });
  // Disable Top-N slider when grouped by Blocs
  const topnGroup = document.getElementById("topn-group");
  if (topnGroup) {
    topnGroup.style.opacity = state.group === "blocs" ? "0.45" : "1";
    document.getElementById("topn").disabled = state.group === "blocs";
  }
}

function updateOptionsBadge() {
  let count = 0;
  if (state.tab === "entropy") {
    if (state.mode !== "neff") count++;
    if (state.showCand) count++;
    if (state.showSum) count++;
  } else {
    if (state.scale !== "linear" && (state.tab === "lines" || state.tab === "snapshot")) count++;
    if (state.group === "candidates" && state.topN !== 10) count++;
  }
  const badge = document.getElementById("options-badge");
  badge.hidden = count === 0;
  badge.textContent = String(count);
}

function syncModeButtons() {
  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.classList.toggle("active", b.dataset.mode === state.mode);
  });
}

function syncScaleButtons() {
  document.querySelectorAll("[data-scale]").forEach((b) => {
    b.classList.toggle("active", b.dataset.scale === state.scale);
  });
}

function syncGroupButtons() {
  document.querySelectorAll("[data-group]").forEach((b) => {
    b.classList.toggle("active", b.dataset.group === state.group);
  });
}

function switchTab(tab) {
  stopPlay();
  state.tab = tab;
  state.hoverIdx = null;
  document.querySelectorAll("#tab-switch button").forEach((b) => {
    const active = b.dataset.tab === tab;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
  });
  showTabControls();
  render();
}

// ---- Pointer & Touch Scrubbing (zero vertical scroll hijacking) -----------
function wireCanvasInteraction() {
  const canvas = document.getElementById("chart-canvas");
  let touchStartX = 0, touchStartY = 0, touchMode = null; // null | "scrub" | "scroll"

  const scrubAtClientX = (clientX) => {
    if (!chartGeom) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const frac = Math.min(1, Math.max(0, (x - chartGeom.pad.l) / (chartGeom.plotW || 1)));
    const targetMs = chartGeom.startMs + frac * (chartGeom.endMs - chartGeom.startMs);
    const idx = nearestIndex(chartGeom.ts, chartGeom.lo, chartGeom.hi, targetMs);
    if (idx !== state.hoverIdx) {
      state.hoverIdx = idx;
      render();
    }
  };

  // Mouse hover on desktop
  canvas.addEventListener("mousemove", (e) => scrubAtClientX(e.clientX));
  canvas.addEventListener("mouseleave", () => {
    if (state.hoverIdx !== null) {
      state.hoverIdx = null;
      render();
    }
  });

  // Touch: tap or horizontal drag scrubs; vertical swipe scrolls page naturally
  canvas.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchMode = null;
  }, { passive: true });

  canvas.addEventListener("touchmove", (e) => {
    if (e.touches.length !== 1) return;
    const dx = Math.abs(e.touches[0].clientX - touchStartX);
    const dy = Math.abs(e.touches[0].clientY - touchStartY);
    if (touchMode === null && (dx > 6 || dy > 6)) {
      touchMode = dx > dy ? "scrub" : "scroll";
    }
    if (touchMode === "scrub") {
      e.preventDefault();
      scrubAtClientX(e.touches[0].clientX);
    }
  }, { passive: false });

  canvas.addEventListener("touchend", (e) => {
    if (touchMode === null && e.changedTouches.length === 1) {
      // Single tap toggles inspection at that point
      scrubAtClientX(e.changedTouches[0].clientX);
    }
    touchMode = null;
  }, { passive: true });
}

// ---- Snapshot Playback ----------------------------------------------------
function stopPlay() {
  if (playTimer) { clearInterval(playTimer); playTimer = null; }
  const btn = document.getElementById("play");
  const icon = document.getElementById("play-icon");
  if (btn) btn.classList.remove("playing");
  if (icon) icon.innerHTML = "&#9654;";
}

function togglePlay() {
  if (playTimer) return stopPlay();
  const btn = document.getElementById("play");
  const icon = document.getElementById("play-icon");
  btn.classList.add("playing");
  icon.innerHTML = "&#10074;&#10074;";
  playTimer = setInterval(() => {
    const [lo, hi] = candWindow();
    const startMs = CAND.ts[lo];
    const endMs = CAND.ts[hi];
    const curMs = state.snapMs === null ? endMs : state.snapMs;
    const stepMs = (endMs - startMs) / 120;
    state.snapMs = curMs >= endMs - 1 ? startMs : Math.min(endMs, curMs + stepMs);
    render();
  }, 75);
}

// ---- Options Sheet --------------------------------------------------------
function openOptions() {
  document.getElementById("sheet-backdrop").hidden = false;
  document.getElementById("options-sheet").hidden = false;
  document.getElementById("options-open").setAttribute("aria-expanded", "true");
}

function closeOptions() {
  document.getElementById("sheet-backdrop").hidden = true;
  document.getElementById("options-sheet").hidden = true;
  document.getElementById("options-open").setAttribute("aria-expanded", "false");
}

// ---- Event Wiring ---------------------------------------------------------
function wire() {
  // Tabs
  document.querySelectorAll("#tab-switch button").forEach((b) => {
    b.addEventListener("click", () => switchTab(b.dataset.tab));
  });

  // Range
  document.querySelectorAll("#range-switch button").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#range-switch button").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.range = b.dataset.range;
      state.snapMs = null;
      state.hoverIdx = null;
      render();
    });
  });

  // Grouping (Candidates vs Blocs)
  document.querySelectorAll("#group-switch button").forEach((b) => {
    b.addEventListener("click", () => {
      state.group = b.dataset.group;
      state.selected.clear();
      syncGroupButtons();
      showTabControls();
      render();
    });
  });

  // Mode (both inline desktop + sheet)
  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.addEventListener("click", () => {
      state.mode = b.dataset.mode;
      syncModeButtons();
      render();
    });
  });

  // Scale (both inline desktop + sheet)
  document.querySelectorAll("[data-scale]").forEach((b) => {
    b.addEventListener("click", () => {
      state.scale = b.dataset.scale;
      syncScaleButtons();
      render();
    });
  });

  // Overlays
  document.getElementById("toggle-candidates").addEventListener("change", (e) => {
    state.showCand = e.target.checked;
    render();
  });
  document.getElementById("toggle-sum").addEventListener("change", (e) => {
    state.showSum = e.target.checked;
    render();
  });

  // Top-N slider
  document.getElementById("topn").addEventListener("input", (e) => {
    state.topN = Number(e.target.value);
    document.getElementById("topn-value").textContent = String(state.topN);
    render();
  });

  // Snapshot slider & play (linear in calendar time)
  document.getElementById("snap").addEventListener("input", (e) => {
    stopPlay();
    const [lo, hi] = candWindow();
    const startMs = CAND.ts[lo];
    const endMs = CAND.ts[hi];
    state.snapMs = startMs + (Number(e.target.value) / 1000) * (endMs - startMs);
    render();
  });
  document.getElementById("play").addEventListener("click", togglePlay);

  // Clear selection
  document.getElementById("clear-focus").addEventListener("click", () => {
    state.selected.clear();
    render();
  });

  // Options sheet
  document.getElementById("options-open").addEventListener("click", openOptions);
  document.getElementById("options-close").addEventListener("click", closeOptions);
  document.getElementById("sheet-backdrop").addEventListener("click", closeOptions);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeOptions();
  });

  // Theme toggle
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("pe-theme", next);
    render();
  });

  wireCanvasInteraction();

  // Re-render smoothly on container resize / phone orientation change
  const ro = new ResizeObserver(() => {
    if (DATA && state.tab !== "snapshot") render();
  });
  ro.observe(document.getElementById("canvas-wrap"));

  showTabControls();
}

// ---- Boot -----------------------------------------------------------------
async function load() {
  const [histRaw, candRaw] = await Promise.all([
    fetch("data/history.json", { cache: "no-cache" }).then((r) => r.json()),
    fetch("data/candidates.json", { cache: "no-cache" }).then((r) => r.json()),
  ]);

  const dates = [], ts = [], nats = [], cand = [], sum = [];
  for (let i = 0; i < histRaw.grid.length; i++) {
    const ms = histRaw.grid[i] * 1000;
    if (ms < START) continue;
    dates.push(new Date(ms));
    ts.push(ms);
    nats.push(histRaw.entropy_nats[i]);
    cand.push(histRaw.n_candidates[i]);
    sum.push(histRaw.sum_probs[i]);
  }
  DATA = { dates, ts, nats, cand, sum };

  const cDates = [], cTs = [], keep = [];
  candRaw.grid.forEach((s, i) => {
    const ms = s * 1000;
    if (ms < START) return;
    cDates.push(new Date(ms));
    cTs.push(ms);
    keep.push(i);
  });
  const p = {};
  for (const [name, row] of Object.entries(candRaw.candidates)) {
    p[name] = keep.map((i) => row[i]);
  }
  const names = Object.keys(p).filter((n) => n !== OTHER).sort((a, b) => rank(a) - rank(b));
  const blocs = buildBlocs(p, cDates.length);
  CAND = { dates: cDates, ts: cTs, names, p, blocs };

  // Match the "Candidates shown" slider upper bound to the actual candidate count.
  const topnInput = document.getElementById("topn");
  if (topnInput && names.length >= 3) {
    topnInput.max = String(names.length);
    if (state.topN > names.length) {
      state.topN = names.length;
      topnInput.value = String(state.topN);
      document.getElementById("topn-value").textContent = String(state.topN);
    }
  }

  updateFreshness();
  wire();
  render();
}

load().catch((err) => {
  document.getElementById("readout-values").innerHTML =
    `<span style="color:var(--neg)">Failed to load data: ${escapeHtml(err)}</span>`;
});
