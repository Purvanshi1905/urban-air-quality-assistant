"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { band, pm25, buildPlan, bestWindowIndex, isValidAqi, BANDS } = require("../js/logic.js");

const base = { aqi: 150, who: [], commute: "walk", cooking: "lpg", heat: "layers", purifier: false, busy: false };
const plan = (o) => buildPlan({ ...base, ...o });
const has = (arr, text) => arr.some((t) => t.includes(text));

test("band: boundaries map to CPCB categories", () => {
  assert.equal(band(0)[1], "Good");
  assert.equal(band(50)[1], "Good");
  assert.equal(band(51)[1], "Satisfactory");
  assert.equal(band(200)[1], "Moderate");
  assert.equal(band(201)[1], "Poor");
  assert.equal(band(320)[1], "Very poor");
  assert.equal(band(500)[1], "Severe");
});
test("band: out-of-range value falls back to Severe", () => assert.equal(band(999)[1], "Severe"));
test("BANDS: six ascending bands", () => {
  assert.equal(BANDS.length, 6);
  for (let k = 1; k < BANDS.length; k++) assert.ok(BANDS[k][0] > BANDS[k - 1][0]);
});
test("pm25: zero AQI is zero", () => assert.equal(pm25(0), 0));
test("pm25: known EPA breakpoints", () => {
  assert.ok(Math.abs(pm25(50) - 12) < 0.2);
  assert.ok(Math.abs(pm25(100) - 35.4) < 0.2);
  assert.ok(Math.abs(pm25(200) - 150.4) < 0.2);
});
test("pm25: increases monotonically", () => {
  let prev = -1;
  for (let a = 0; a <= 500; a += 10) { const v = pm25(a); assert.ok(v >= prev); prev = v; }
});
test("isValidAqi: accepts 0..500 only", () => {
  assert.ok(isValidAqi(0)); assert.ok(isValidAqi(500)); assert.ok(isValidAqi(250.5));
  assert.ok(!isValidAqi(-1)); assert.ok(!isValidAqi(501)); assert.ok(!isValidAqi(NaN));
  assert.ok(!isValidAqi("100")); assert.ok(!isValidAqi(Infinity));
});
test("plan: clean air allows normal outdoor activity", () => {
  assert.ok(plan({ aqi: 40 }).out[0].includes("Normal outdoor"));
});
test("plan: severe air stops outdoor exercise and recommends N95", () => {
  const p = plan({ aqi: 400 });
  assert.ok(has(p.out, "No outdoor exercise"));
  assert.ok(has(p.out, "N95"));
});
test("plan: sensitive household gets stricter advice at same AQI", () => {
  const normal = plan({ aqi: 120 }), kids = plan({ aqi: 120, who: ["children"] });
  assert.ok(!has(normal.out, "N95"));
  assert.ok(has(kids.out, "N95"));
  assert.equal(kids.sens, true);
  assert.equal(normal.sens, false);
});
test("plan: children, elderly, asthma and pregnancy add specific advice", () => {
  assert.ok(has(plan({ aqi: 300, who: ["children"] }).out, "Children"));
  assert.ok(has(plan({ aqi: 100, who: ["elderly"] }).out, "Elderly"));
  assert.ok(has(plan({ aqi: 100, who: ["asthma"] }).warn, "inhaler"));
  assert.ok(has(plan({ aqi: 100, who: ["pregnant"] }).home, "Pregnant"));
});
test("plan: purifier tips replace the DIY box-fan tip", () => {
  assert.ok(has(plan({ aqi: 320, purifier: true }).home, "purifier"));
  assert.ok(!has(plan({ aqi: 320, purifier: true }).home, "Corsi-Rosenthal"));
  assert.ok(has(plan({ aqi: 320 }).home, "Corsi-Rosenthal"));
});
test("plan: cooking fuel changes routines", () => {
  assert.ok(has(plan({ cooking: "biomass" }).low, "LPG or induction"));
  assert.ok(has(plan({ cooking: "lpg" }).low, "chimney"));
  assert.ok(has(plan({ cooking: "induction" }).low, "cleanest"));
});
test("plan: heating by burning is discouraged", () => {
  assert.ok(has(plan({ heat: "burn" }).low, "Stop burning"));
  assert.ok(has(plan({ heat: "electric" }).low, "thermostat"));
});
test("plan: each commute type gives a distinct tip", () => {
  const tips = ["walk", "bike", "car", "transit"].map((c) => plan({ commute: c }).low[0]);
  assert.equal(new Set(tips).size, 4);
});
test("plan: busy road adds clean-room tip", () => assert.ok(has(plan({ busy: true }).home, "busy road")));
test("plan: every section is non-empty for all AQI extremes", () => {
  for (const aqi of [0, 50, 150, 320, 500]) {
    const p = plan({ aqi });
    for (const k of ["out", "low", "home", "todo", "warn"]) assert.ok(p[k].length > 0, `${k} at ${aqi}`);
  }
});
test("plan: risk score stays within 0..100", () => {
  assert.equal(plan({ aqi: 0, purifier: true }).risk, 0);
  assert.equal(plan({ aqi: 500, who: ["asthma"], busy: true, cooking: "biomass", heat: "burn" }).risk, 100);
});
test("plan: risk rises with AQI and drops with a purifier", () => {
  assert.ok(plan({ aqi: 300 }).risk > plan({ aqi: 100 }).risk);
  assert.ok(plan({ aqi: 300, purifier: true }).risk < plan({ aqi: 300 }).risk);
});
test("plan: cigarette equivalent is about PM2.5 / 22", () => {
  const p = plan({ aqi: 200 });
  assert.ok(Math.abs(p.cig - p.pm / 22) < 1e-9);
});
test("plan: does not mutate its input", () => {
  const input = Object.freeze({ ...base, who: Object.freeze(["children"]) });
  assert.doesNotThrow(() => buildPlan(input));
});
test("bestWindowIndex: finds cleanest consecutive pair", () => {
  assert.equal(bestWindowIndex([100, 90, 20, 25, 80, 200]), 2);
  assert.equal(bestWindowIndex([10, 10]), 0);
});
test("bestWindowIndex: handles bad input", () => {
  assert.equal(bestWindowIndex([]), null);
  assert.equal(bestWindowIndex([5]), null);
  assert.equal(bestWindowIndex(null), null);
});

// ---- static checks on the shipped files (accessibility, security, structure)
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const appJs = fs.readFileSync(path.join(root, "js", "app.js"), "utf8");

test("html: declares language, viewport and title", () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /name="viewport"/);
  assert.match(html, /<title>[^<]+<\/title>/);
});
test("html: every form control has a label", () => {
  for (const id of ["city", "aqi", "commute", "cooking", "heat"]) assert.match(html, new RegExp(`for="${id}"`));
});
test("html: has skip link, nav landmark and live regions", () => {
  assert.match(html, /class="skip"/);
  assert.match(html, /<nav aria-label=/);
  assert.match(html, /aria-live="polite"/);
});
test("html: external files exist and no inline script remains", () => {
  assert.ok(fs.existsSync(path.join(root, "css", "style.css")));
  assert.ok(fs.existsSync(path.join(root, "js", "logic.js")));
  assert.ok(!/<script>/.test(html));
});
test("security: app never uses innerHTML, eval or document.write", () => {
  assert.ok(!/innerHTML|eval\(|document\.write/.test(appJs));
});
test("security: external requests only go to Open-Meteo over https", () => {
  const urls = appJs.match(/https?:\/\/[^"'`\s)]+/g) || [];
  for (const u of urls) assert.ok(/^https:\/\/(geocoding-api|air-quality-api)\.open-meteo\.com|^https:\/\/wa\.me/.test(u), u);
});
test("repo: stays well under 10 MB", () => {
  let total = 0;
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      if (f === ".git" || f === "node_modules") continue;
      const p = path.join(d, f), st = fs.statSync(p);
      st.isDirectory() ? walk(p) : (total += st.size);
    }
  })(root);
  assert.ok(total < 10 * 1024 * 1024);
});