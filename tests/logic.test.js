"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const L = require("../js/logic.js");

const base = { aqi: 150, who: [], commute: "walk", cooking: "lpg", heat: "layers", purifier: false, busy: false };
const plan = (overrides) => L.buildPlan({ ...base, ...overrides });
const has = (tips, text) => tips.some((tip) => tip.includes(text));

// ---------- bands and validation ----------
test("getBand maps boundaries to CPCB categories", () => {
  const expected = [[0, "good"], [50, "good"], [51, "satisfactory"], [100, "satisfactory"], [101, "moderate"], [200, "moderate"], [201, "poor"], [300, "poor"], [301, "verypoor"], [400, "verypoor"], [401, "severe"], [500, "severe"]];
  for (const [aqi, id] of expected) assert.equal(L.getBand(aqi).id, id, `AQI ${aqi}`);
});
test("getBand returns null for invalid input", () => {
  for (const bad of [-1, 501, NaN, "50", null, undefined]) assert.equal(L.getBand(bad), null, String(bad));
});
test("bands are ascending, unique and end at 500", () => {
  for (let i = 1; i < L.BANDS.length; i += 1) assert.ok(L.BANDS[i].max > L.BANDS[i - 1].max);
  assert.equal(new Set(L.BANDS.map((b) => b.id)).size, L.BANDS.length);
  assert.equal(L.BANDS[L.BANDS.length - 1].max, 500);
});
test("isValidAqi accepts 0 to 500 only", () => {
  for (const ok of [0, 1, 250.5, 500]) assert.ok(L.isValidAqi(ok), String(ok));
  for (const bad of [-1, 501, NaN, Infinity, "100", null, undefined]) assert.ok(!L.isValidAqi(bad), String(bad));
});
test("parseAqiInput classifies raw text", () => {
  assert.deepEqual(L.parseAqiInput(""), { status: "empty", value: null });
  assert.deepEqual(L.parseAqiInput("  "), { status: "empty", value: null });
  assert.deepEqual(L.parseAqiInput(null), { status: "empty", value: null });
  assert.deepEqual(L.parseAqiInput("320"), { status: "valid", value: 320 });
  assert.equal(L.parseAqiInput("501").status, "invalid");
  assert.equal(L.parseAqiInput("abc").status, "invalid");
});
test("estimatePm25 matches EPA breakpoints and rises with AQI", () => {
  assert.equal(L.estimatePm25(0), 0);
  assert.ok(Math.abs(L.estimatePm25(50) - 12) < 0.2);
  assert.ok(Math.abs(L.estimatePm25(100) - 35.4) < 0.2);
  assert.ok(Math.abs(L.estimatePm25(200) - 150.4) < 0.2);
  let previous = -1;
  for (let aqi = 0; aqi <= 500; aqi += 10) { const pm = L.estimatePm25(aqi); assert.ok(pm >= previous); previous = pm; }
});

// ---------- plan building ----------
test("buildPlan rejects a missing or invalid AQI", () => {
  for (const bad of [{}, { aqi: -1 }, { aqi: 501 }, { aqi: "100" }, null, undefined]) assert.throws(() => L.buildPlan(bad), RangeError);
});
test("buildPlan ignores unknown options and falls back to safe defaults", () => {
  const p = L.buildPlan({ aqi: 100, who: ["alien", "children", "children"], commute: "plane", cooking: "?", heat: 5, purifier: "yes", busy: 1 });
  assert.equal(p.sens, true);
  assert.ok(has(p.low, "Walk on inner lanes"));
  assert.ok(has(p.low, "chimney"));
  assert.ok(!has(p.home, "busy road"));
  assert.ok(!has(p.home, "purifier in the bedroom"));
});
test("clean air allows normal outdoor activity with no mask advice", () => {
  const p = plan({ aqi: 40 });
  assert.ok(p.out[0].includes("Normal outdoor"));
  assert.ok(!has(p.out, "N95"));
});
test("severe air stops outdoor exercise and recommends an N95", () => {
  const p = plan({ aqi: 400 });
  assert.ok(has(p.out, "No outdoor exercise"));
  assert.ok(has(p.out, "N95"));
});
test("sensitive households get stricter advice at the same AQI", () => {
  assert.ok(!has(plan({ aqi: 120 }).out, "N95"));
  assert.ok(has(plan({ aqi: 120, who: ["children"] }).out, "N95"));
  assert.equal(plan({ aqi: 120 }).sens, false);
});
test("each vulnerable group adds specific advice", () => {
  assert.ok(has(plan({ aqi: 300, who: ["children"] }).out, "Children"));
  assert.ok(has(plan({ aqi: 100, who: ["elderly"] }).out, "Elderly"));
  assert.ok(has(plan({ aqi: 100, who: ["asthma"] }).warn, "inhaler"));
  assert.equal(plan({ aqi: 100, who: ["asthma"] }).warn[0].includes("inhaler"), true);
  assert.ok(has(plan({ aqi: 100, who: ["pregnant"] }).home, "Pregnant"));
});
test("purifier tips replace the DIY box-fan tip", () => {
  assert.ok(has(plan({ aqi: 320, purifier: true }).home, "purifier in the bedroom"));
  assert.ok(!has(plan({ aqi: 320, purifier: true }).home, "Corsi-Rosenthal"));
  assert.ok(has(plan({ aqi: 320 }).home, "Corsi-Rosenthal"));
  assert.ok(!has(plan({ aqi: 120 }).home, "Corsi-Rosenthal"));
});
test("cooking fuel and heating change the routines", () => {
  assert.ok(has(plan({ cooking: "biomass" }).low, "LPG or induction"));
  assert.ok(has(plan({ cooking: "lpg" }).low, "chimney"));
  assert.ok(has(plan({ cooking: "induction" }).low, "cleanest"));
  assert.ok(has(plan({ heat: "burn" }).low, "Stop burning"));
  assert.ok(has(plan({ heat: "electric" }).low, "thermostat"));
  assert.ok(!has(plan({ heat: "layers" }).low, "thermostat"));
});
test("each commute type gives a distinct first routine", () => {
  const tips = ["walk", "bike", "car", "transit"].map((commute) => plan({ commute }).low[0]);
  assert.equal(new Set(tips).size, 4);
});
test("busy road adds a clean-room tip", () => {
  assert.ok(has(plan({ busy: true }).home, "busy road"));
  assert.ok(!has(plan({ busy: false }).home, "busy road"));
});
test("closed-home tips apply above the mask threshold", () => {
  assert.ok(has(plan({ aqi: 151 }).home, "Keep windows shut"));
  assert.ok(has(plan({ aqi: 150 }).home, "Open windows"));
});
test("every section is non-empty at AQI extremes", () => {
  for (const aqi of [0, 50, 150, 320, 500]) {
    const p = plan({ aqi });
    for (const field of ["out", "low", "home", "todo", "warn"]) assert.ok(p[field].length > 0, `${field} at ${aqi}`);
  }
});
test("checklist adapts to purifier, car and cooking", () => {
  assert.ok(has(plan({ purifier: true }).todo, "purifier"));
  assert.ok(has(plan({ commute: "car" }).todo, "errands"));
  assert.ok(has(plan({ cooking: "induction" }).todo, "frying"));
  assert.ok(has(plan({ aqi: 300 }).todo, "N95"));
  assert.equal(new Set(plan({ aqi: 300, purifier: true, commute: "car" }).todo).size, plan({ aqi: 300, purifier: true, commute: "car" }).todo.length);
});
test("risk stays within 0..100, rises with AQI and falls with a purifier", () => {
  assert.equal(plan({ aqi: 0, purifier: true }).risk, 0);
  assert.equal(plan({ aqi: 500, who: ["asthma"], busy: true, cooking: "biomass", heat: "burn" }).risk, 100);
  assert.ok(plan({ aqi: 300 }).risk > plan({ aqi: 100 }).risk);
  assert.ok(plan({ aqi: 300, purifier: true }).risk < plan({ aqi: 300 }).risk);
  let previous = 0;
  for (let aqi = 0; aqi <= 500; aqi += 10) { const risk = plan({ aqi }).risk; assert.ok(risk >= previous); previous = risk; }
});
test("cigarette equivalent is PM2.5 divided by 22", () => {
  const p = plan({ aqi: 200 });
  assert.ok(Math.abs(p.cig - p.pm / 22) < 1e-9);
});
test("buildPlan does not mutate its input", () => {
  const input = Object.freeze({ ...base, who: Object.freeze(["children"]) });
  assert.doesNotThrow(() => L.buildPlan(input));
});

// ---------- forecast and live data ----------
test("bestWindowIndex finds the cleanest consecutive pair", () => {
  assert.equal(L.bestWindowIndex([100, 90, 20, 25, 80, 200]), 2);
  assert.equal(L.bestWindowIndex([10, 10]), 0);
  for (const bad of [[], [5], null]) assert.equal(L.bestWindowIndex(bad), null);
});
test("forecastSummary returns window, average and peak", () => {
  const hours = [100, 90, 20, 25, 80, 200].map((aqi, i) => ({ time: `t${i}`, aqi }));
  assert.deepEqual(L.forecastSummary(hours), { startIndex: 2, windowAqi: 23, peakAqi: 200 });
  assert.equal(L.forecastSummary([{ time: "t", aqi: 5 }]), null);
});
test("parseAirData reads a valid response and keeps only upcoming hours", () => {
  const data = {
    current: { us_aqi: 123.6, time: "2026-11-29T14:15" },
    hourly: { time: ["2026-11-29T13:00", "2026-11-29T14:00", "2026-11-29T15:00", "2026-11-29T16:00"], us_aqi: [90, 100, 110.4, 120] },
  };
  assert.deepEqual(L.parseAirData(data), { aqi: 124, hours: [{ time: "2026-11-29T15:00", aqi: 110 }, { time: "2026-11-29T16:00", aqi: 120 }] });
});
test("parseAirData clamps values and drops missing hours instead of using zero", () => {
  const data = { current: { us_aqi: 999, time: "a" }, hourly: { time: ["b", "c", "d"], us_aqi: [null, 50, "x"] } };
  assert.deepEqual(L.parseAirData(data), { aqi: 500, hours: [{ time: "c", aqi: 50 }] });
});
test("parseAirData returns null without a usable current AQI and tolerates missing hourly data", () => {
  for (const bad of [null, {}, { current: {} }, { current: { us_aqi: null } }, { current: { us_aqi: "x" } }]) assert.equal(L.parseAirData(bad), null, JSON.stringify(bad));
  assert.deepEqual(L.parseAirData({ current: { us_aqi: 10 } }), { aqi: 10, hours: [] });
});
test("parseAirData caps the forecast at 24 hours", () => {
  const time = Array.from({ length: 48 }, (_, i) => `2026-11-29T${String(i).padStart(2, "0")}`);
  const result = L.parseAirData({ current: { us_aqi: 10, time: "" }, hourly: { time, us_aqi: time.map(() => 20) } });
  assert.equal(result.hours.length, 24);
});
test("buildAirUrl and buildGeoUrl build safe URLs", () => {
  assert.match(L.buildAirUrl(28.6, 77.2), /^https:\/\/air-quality-api\.open-meteo\.com\/v1\/air-quality\?latitude=28\.6&longitude=77\.2&current=us_aqi/);
  assert.equal(L.buildAirUrl(NaN, 1), null);
  assert.equal(L.buildAirUrl(1, Infinity), null);
  assert.equal(L.buildGeoUrl("  New Delhi "), "https://geocoding-api.open-meteo.com/v1/search?count=1&name=New%20Delhi");
  assert.equal(L.buildGeoUrl("a&b=c"), "https://geocoding-api.open-meteo.com/v1/search?count=1&name=a%26b%3Dc");
  assert.equal(L.buildGeoUrl("   "), null);
});

// ---------- helpers ----------
test("sanitiseChecklist keeps short strings and caps the list", () => {
  assert.deepEqual(L.sanitiseChecklist(["a", 5, null, "x".repeat(200), "b"]), ["a", "b"]);
  assert.equal(L.sanitiseChecklist(Array.from({ length: 50 }, (_, i) => `t${i}`)).length, 20);
  assert.deepEqual(L.sanitiseChecklist("a"), []);
});
test("nextTabIndex follows the WAI-ARIA tabs pattern", () => {
  assert.equal(L.nextTabIndex("ArrowRight", 0, 4), 1);
  assert.equal(L.nextTabIndex("ArrowRight", 3, 4), 0);
  assert.equal(L.nextTabIndex("ArrowLeft", 0, 4), 3);
  assert.equal(L.nextTabIndex("ArrowLeft", 2, 4), 1);
  assert.equal(L.nextTabIndex("Home", 2, 4), 0);
  assert.equal(L.nextTabIndex("End", 0, 4), 3);
  assert.equal(L.nextTabIndex("Enter", 0, 4), null);
});

// ---------- static checks on the shipped files ----------
const root = path.join(__dirname, "..");
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), "utf8");
const html = read("index.html");
const appJs = read("js", "app.js");
const logicJs = read("js", "logic.js");
const css = read("css", "style.css");

test("html: language, viewport, title, one h1, landmarks, skip link", () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /name="viewport"/);
  assert.match(html, /<title>[^<]+<\/title>/);
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
  for (const tag of ["<header", "<nav", "<main", "<footer"]) assert.ok(html.includes(tag), tag);
  assert.match(html, /class="skip"/);
});
test("html: no inline scripts, styles or event handlers", () => {
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/);
  assert.doesNotMatch(html, /\sstyle=/);
  assert.doesNotMatch(html, /\son[a-z]+=/i);
});
test("html: every form control has a label and groups have legends", () => {
  for (const id of ["city", "aqi", "commute", "cooking", "heat"]) assert.match(html, new RegExp(`for="${id}"`));
  assert.match(html, /<fieldset>\s*<legend>/);
});
test("html: sections are named by their headings", () => {
  const sections = html.match(/<section [^>]*aria-labelledby="([\w-]+)"/g) || [];
  assert.ok(sections.length >= 7);
  for (const [, id] of sections.map((s) => s.match(/aria-labelledby="([\w-]+)"/))) assert.match(html, new RegExp(`id="${id}"`), id);
});
test("html: tabs follow the WAI-ARIA pattern", () => {
  assert.match(html, /role="tablist"/);
  assert.equal((html.match(/role="tab"/g) || []).length, 4);
  assert.match(html, /role="tabpanel"/);
  assert.equal((html.match(/aria-controls="tabpanel"/g) || []).length, 4);
  assert.equal((html.match(/aria-selected="true"/g) || []).length, 1);
});
test("html: the AQI guide is a real table with captions and column headers", () => {
  assert.match(html, /<table[\s\S]*<caption[\s\S]*<th scope="col">/);
  for (const band of L.BANDS) assert.match(html, new RegExp(`data-band="${band.id}"`), band.id);
});
test("html: names the problem-statement topics", () => {
  for (const phrase of [/winter smog/i, /low-emission routines/i, /indoor air hacks/i, /famil/i]) assert.match(html, phrase);
});
test("app.js: every $('id') exists in index.html", () => {
  const ids = [...appJs.matchAll(/\$\("([\w-]+)"\)/g)].map((m) => m[1]);
  assert.ok(ids.length > 10);
  for (const id of new Set(ids)) assert.match(html, new RegExp(`id="${id}"`), id);
});
test("app.js: result headings sit below the section h2", () => {
  assert.doesNotMatch(appJs, /el\("h2"/);
  assert.doesNotMatch(appJs, /el\("h1"/);
});
test("security: no innerHTML, eval or document.write; only approved hosts", () => {
  assert.doesNotMatch(appJs + logicJs, /innerHTML|outerHTML|insertAdjacentHTML|eval\(|new Function|document\.write/);
  const urls = (appJs + logicJs).match(/https:\/\/[^"'`\s)$]+/g) || [];
  assert.ok(urls.length >= 3);
  for (const url of urls) assert.match(url, /^https:\/\/(air-quality-api|geocoding-api)\.open-meteo\.com|^https:\/\/wa\.me/, url);
});
test("code quality: every named function has a JSDoc comment", () => {
  for (const [name, source] of [["logic.js", logicJs], ["app.js", appJs]]) {
    const lines = source.split("\n");
    lines.forEach((line, i) => {
      if (!/^\s*(async\s+)?function\s+\w+/.test(line)) return;
      assert.match(lines[i - 1].trim(), /\*\/$/, `${name}:${i + 1} ${line.trim()}`);
    });
  }
});
test("code quality: no var, console.log or loose equality", () => {
  for (const [name, source] of [["logic.js", logicJs], ["app.js", appJs]]) {
    assert.doesNotMatch(source, /\bvar\s/, name);
    assert.doesNotMatch(source, /console\.log/, name);
    assert.doesNotMatch(source, /[^=!]==[^=]|!=[^=]/, name);
  }
});
test("code quality: functions stay short", () => {
  for (const [name, source] of [["logic.js", logicJs], ["app.js", appJs]]) {
    const lines = source.split("\n");
    lines.forEach((line, i) => {
      const match = line.match(/^(\s*)(async\s+)?function\s+(\w+)/);
      if (!match) return;
      const end = lines.findIndex((l, j) => j > i && l.startsWith(`${match[1]}}`));
      assert.ok(end - i <= 45, `${name}: ${match[3]} is ${end - i} lines`);
    });
  }
});

// ---------- accessibility: colour contrast ----------
/** @param {string} hex @returns {number} WCAG relative luminance */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** @returns {number} WCAG contrast ratio of two hex colours */
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
/** @returns {Object<string,string>} custom properties declared in a :root block */
function vars(block) {
  return Object.fromEntries([...block.matchAll(/--([\w-]+):(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
}
test("contrast: every AQI band colour has 4.5:1 against white badge text", () => {
  const colours = Object.fromEntries([...css.matchAll(/\[data-band=(\w+)\]\{--band:(#[0-9a-f]{6})\}/g)].map((m) => [m[1], m[2]]));
  for (const band of L.BANDS) {
    assert.ok(colours[band.id], `${band.id} colour missing`);
    assert.ok(contrast(colours[band.id], "#ffffff") >= 4.5, `${band.id} ${contrast(colours[band.id], "#ffffff").toFixed(2)}`);
  }
});
test("contrast: text colours pass 4.5:1 in light and dark themes", () => {
  const [light, dark] = [...css.matchAll(/:root\{([^}]*)\}/g)].map((m) => vars(m[1]));
  for (const [theme, v] of [["light", light], ["dark", { ...light, ...dark }]]) {
    for (const [fg, bg] of [["ink", "bg"], ["ink", "card"], ["mute", "bg"], ["mute", "card"], ["acc", "card"], ["accfg", "acc"]]) {
      assert.ok(contrast(v[fg], v[bg]) >= 4.5, `${theme}: ${fg} on ${bg} = ${contrast(v[fg], v[bg]).toFixed(2)}`);
    }
  }
});
test("css: focus styles, reduced motion and dark mode are supported", () => {
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /prefers-color-scheme:\s*dark/);
});
test("repo: stays well under 10 MB", () => {
  let total = 0;
  (function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
      if (name === ".git" || name === "node_modules") continue;
      const full = path.join(dir, name);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) walk(full);
      else total += stat.size;
    }
  })(root);
  assert.ok(total < 10 * 1024 * 1024);
});