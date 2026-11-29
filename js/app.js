/* UI layer: reads the form, calls AirLogic (logic.js), renders results, loads live data. */
"use strict";
(function () {
  const L = window.AirLogic;
  const CHECKLIST_KEY_PREFIX = "aqa-checklist-";
  const GAUGE_ARC_LENGTH = 251; // length of the semicircle path in the SVG
  const FETCH_TIMEOUT_MS = 8000;
  const MIN_CHART_AXIS = 50;
  const PLAN_SECTIONS = Object.freeze([
    ["🚶 Going outside", "out"],
    ["🌱 Low-emission routines", "low"],
    ["🏠 Indoor air hacks", "home"],
  ]);
  const ROOM_TIPS = Object.freeze([
    ["Run the chimney or exhaust fan while cooking and for 10 minutes after.", "Cook with lids on and avoid deep frying on the worst days.", "Move off wood, coal and cow-dung fuel as soon as possible. Until then, cook outdoors or by an open window with children away.", "Wet-wipe counters and shelves, since cooking dust and soot settle there."],
    ["Choose the room facing away from the road as the family's clean room.", "Seal door and window gaps with draught strips. Close the door when a purifier or DIY box fan is running.", "Wash bedding weekly and skip incense and mosquito coils.", "Keep a small N95 stock by the door for anyone heading out."],
    ["Check the cleanest hour before leaving and shift non-urgent trips to it.", "Combine errands, carpool and switch off the engine when waiting.", "Walk or cycle on inner lanes, away from main roads.", "In a car, keep windows shut and use recirculation mode in heavy traffic."],
    ["Say no to burning leaves, garbage and wood. Offer blankets or a shared community heater instead.", "Report open burning and construction dust to your city helpline.", "Plant trees and keep roadside dust down with water sprinkling in your society.", "Start a building group chat that shares the morning AQI and one tip."],
  ]);

  /** Hourly forecast from the last live lookup. */
  let forecast = [];

  /** @param {string} id @returns {HTMLElement} the element with that id */
  const $ = (id) => document.getElementById(id);

  // ---------- small helpers ----------

  /**
   * Create an element with optional class and text. Text is never parsed as HTML.
   * @param {string} tag
   * @param {string} [className]
   * @param {string} [text]
   * @returns {HTMLElement}
   */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /** @param {string} message text for the live status line */
  function say(message) {
    $("status").textContent = message;
  }

  /** @param {string} iso ISO time string @returns {string} e.g. "3 PM" */
  function formatHour(iso) {
    return new Date(iso).toLocaleTimeString([], { hour: "numeric" });
  }

  /** @param {string} title @param {string[]} items @returns {DocumentFragment} a heading plus bullet list */
  function listSection(title, items) {
    const fragment = document.createDocumentFragment();
    const list = el("ul");
    items.forEach((text) => list.append(el("li", "", text)));
    fragment.append(el("h4", "", title), list);
    return fragment;
  }

  // ---------- gauge ----------

  /** @param {number} aqi value to show on the gauge and badge */
  function renderGauge(aqi) {
    const band = L.getBand(aqi);
    $("gv").textContent = String(aqi);
    $("gb").textContent = band.label;
    $("gb").setAttribute("data-band", band.id);
    $("arc").setAttribute("data-band", band.id);
    $("arc").style.strokeDashoffset = String(GAUGE_ARC_LENGTH * (1 - aqi / L.MAX_AQI));
  }

  // ---------- results ----------

  /** @param {HTMLElement} parent card to add the forecast chart to */
  function renderForecast(parent) {
    const summary = L.forecastSummary(forecast);
    if (!summary) return;
    const start = formatHour(forecast[summary.startIndex].time);
    const end = formatHour(forecast[summary.startIndex + 1].time);
    const axisMax = Math.max(summary.peakAqi, MIN_CHART_AXIS);

    const chart = el("div", "chart");
    chart.setAttribute("role", "img");
    chart.setAttribute("aria-label",
      `Hourly AQI for the next ${forecast.length} hours. Cleanest window ${start} to ${end}, around AQI ${summary.windowAqi}. Peak AQI ${summary.peakAqi}.`);
    forecast.forEach((hour, i) => {
      const inBestWindow = i === summary.startIndex || i === summary.startIndex + 1;
      const bar = el("i", inBestWindow ? "best" : "");
      bar.setAttribute("data-band", L.getBand(hour.aqi).id);
      bar.style.setProperty("--h", String(Math.round((hour.aqi / axisMax) * 100)));
      bar.title = `${formatHour(hour.time)}: AQI ${hour.aqi}`;
      chart.append(bar);
    });
    const axis = el("div", "axis");
    axis.setAttribute("aria-hidden", "true");
    [0, Math.floor(forecast.length / 2), forecast.length - 1].forEach((i) => axis.append(el("span", "", formatHour(forecast[i].time))));

    parent.append(el("h4", "", "Cleanest hours in the next 24 h"), chart, axis,
      el("p", "", `Best window for a walk or airing the home: ${start} to ${end} (outlined bars).`));
  }

  /** @param {object} plan from AirLogic.buildPlan @returns {HTMLElement} the snapshot card */
  function renderSnapshot(plan) {
    const card = el("section", "card");
    card.append(el("h3", "", "Today's snapshot"));
    const stats = el("div", "stat");
    [
      [`${plan.risk}/100`, "Household risk score"],
      [plan.cig.toFixed(1), "Cigarette equivalent of today's air (24 h)"],
      [plan.sens ? "Strict" : "Standard", "Advice level"],
    ].forEach(([value, label]) => {
      const box = el("div");
      box.append(el("b", "", value), el("span", "", label));
      stats.append(box);
    });
    card.append(stats);
    renderForecast(card);
    return card;
  }

  /** @param {string} key storage key @returns {string[]} ticked items saved today */
  function loadChecklist(key) {
    try {
      return L.sanitiseChecklist(JSON.parse(localStorage.getItem(key) || "[]"));
    } catch {
      return [];
    }
  }

  /** @param {string} key storage key @param {string[]} done ticked items */
  function saveChecklist(key, done) {
    try {
      localStorage.setItem(key, JSON.stringify(done));
    } catch {
      // Private mode or full storage: ticks last for this visit only.
    }
  }

  /** @param {object} plan @returns {HTMLElement} the checklist card with saved progress */
  function renderChecklist(plan) {
    const key = CHECKLIST_KEY_PREFIX + new Date().toDateString();
    const saved = loadChecklist(key);
    const card = el("section", "card");
    const fill = el("b");
    const progress = el("div", "bar");
    progress.append(fill);
    const count = el("p", "ui");
    const list = el("ul", "todo");
    const boxes = plan.todo.map((text, i) => {
      const box = document.createElement("input");
      box.type = "checkbox";
      box.id = `todo-${i}`;
      box.checked = saved.includes(text);
      const label = el("label", "", text);
      label.htmlFor = box.id;
      const item = el("li");
      item.append(box, label);
      list.append(item);
      return box;
    });

    /** Update the bar and text, then save the ticked items. */
    function update() {
      const done = plan.todo.filter((text, i) => boxes[i].checked);
      fill.style.setProperty("--w", String(Math.round((done.length / plan.todo.length) * 100)));
      count.textContent = `${done.length} of ${plan.todo.length} done`
        + (done.length === plan.todo.length ? ". Well done, your family breathed easier today." : "");
      saveChecklist(key, done);
    }
    boxes.forEach((box) => box.addEventListener("change", update));
    card.append(el("h3", "", "Today's checklist"), progress, count, list);
    update();
    return card;
  }

  /** @param {object} plan @param {number} aqi @returns {HTMLElement} the tips card with share and print buttons */
  function renderTips(plan, aqi) {
    const card = el("section", "card");
    PLAN_SECTIONS.forEach(([title, field]) => card.append(listSection(title, plan[field])));
    const warning = el("div", "warn");
    warning.append(listSection("See a doctor if you notice", plan.warn));

    const share = el("button", "", "Share on WhatsApp");
    const print = el("button", "", "Print plan");
    share.type = "button";
    print.type = "button";
    share.addEventListener("click", () => {
      const message = `Air today: AQI ${aqi} (${L.getBand(aqi).label}). ${plan.out[0]} Keep windows closed at peak hours, wear N95 outdoors, no burning.`;
      window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener");
    });
    print.addEventListener("click", () => window.print());
    const actions = el("div", "row noprint");
    actions.append(share, print);
    card.append(warning, actions);
    return card;
  }

  /** @param {object} plan @param {number} aqi draw the full result */
  function renderResult(plan, aqi) {
    const result = $("result");
    result.replaceChildren(renderSnapshot(plan), renderChecklist(plan), renderTips(plan, aqi));
    result.hidden = false;
    result.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // ---------- form ----------

  /** @returns {object} the household and home details currently in the form */
  function readForm() {
    return {
      aqi: L.parseAqiInput($("aqi").value).value,
      who: [...document.querySelectorAll('input[name="who"]:checked')].map((box) => box.value),
      commute: $("commute").value,
      cooking: $("cooking").value,
      heat: $("heat").value,
      purifier: $("purifier").checked,
      busy: $("busy").checked,
    };
  }

  /** @param {Event} event submit event: validate, then build and show the plan */
  function onSubmit(event) {
    event.preventDefault();
    const input = readForm();
    if (!L.isValidAqi(input.aqi)) {
      say("Enter an AQI from 0 to 500.");
      $("aqi").setAttribute("aria-invalid", "true");
      return;
    }
    renderGauge(input.aqi);
    renderResult(L.buildPlan(input), input.aqi);
  }

  /** Keep the gauge and validity state in step with the AQI field. */
  function onAqiInput() {
    const { status, value } = L.parseAqiInput($("aqi").value);
    $("aqi").setAttribute("aria-invalid", String(status === "invalid"));
    say(status === "invalid" ? "Enter an AQI from 0 to 500." : "");
    if (status === "valid") renderGauge(value);
  }

  // ---------- live data ----------

  /** @param {string} url @returns {Promise<any>} parsed JSON, failing after a timeout */
  async function fetchJson(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  /** @param {number} lat @param {number} lon @param {string} label place name for the message */
  async function loadLiveAir(lat, lon, label) {
    const url = L.buildAirUrl(lat, lon);
    if (!url) { say("Could not read that location."); return; }
    say("Fetching live air quality…");
    try {
      const data = L.parseAirData(await fetchJson(url));
      if (!data) throw new Error("No AQI in response");
      forecast = data.hours;
      $("aqi").value = String(data.aqi);
      $("aqi").setAttribute("aria-invalid", "false");
      renderGauge(data.aqi);
      say(`Live US AQI for ${label} loaded. It may differ from Indian CPCB readings, so edit it if needed.`);
    } catch {
      forecast = [];
      say("Could not fetch live data. Please type the AQI manually.");
    }
  }

  /** Look up the typed city, then load its air quality. */
  async function searchCity() {
    const url = L.buildGeoUrl($("city").value);
    if (!url) { say("Enter a city first."); return; }
    say("Searching…");
    try {
      const data = await fetchJson(url);
      const place = data.results && data.results[0];
      if (!place) { say("City not found. Check the spelling or type the AQI."); return; }
      await loadLiveAir(place.latitude, place.longitude, place.name);
    } catch {
      say("Could not reach the air quality service. Please type the AQI manually.");
    }
  }

  /** Use the browser's location to load air quality. */
  function useLocation() {
    if (!navigator.geolocation) { say("Location is not available. Search your city instead."); return; }
    say("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      (position) => loadLiveAir(position.coords.latitude, position.coords.longitude, "your location"),
      () => say("Location was blocked. Search your city instead."),
      { timeout: FETCH_TIMEOUT_MS }
    );
  }

  // ---------- room tabs ----------

  /** @param {number} index room @returns {HTMLElement} the tip list for that room */
  function roomList(index) {
    const list = el("ul");
    ROOM_TIPS[index].forEach((tip) => list.append(el("li", "", tip)));
    return list;
  }

  /** Make the room tabs work with mouse and keyboard (arrow keys, Home, End). */
  function setupTabs() {
    const tabs = [...document.querySelectorAll('[role="tab"]')];
    const panel = $("tabpanel");

    /** @param {number} index tab to show @param {boolean} focus move focus to it */
    function select(index, focus) {
      tabs.forEach((tab, i) => {
        tab.setAttribute("aria-selected", String(i === index));
        tab.tabIndex = i === index ? 0 : -1;
      });
      panel.setAttribute("aria-labelledby", tabs[index].id);
      panel.replaceChildren(roomList(index));
      if (focus) tabs[index].focus();
    }

    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => select(i, false));
      tab.addEventListener("keydown", (event) => {
        const next = L.nextTabIndex(event.key, i, tabs.length);
        if (next === null) return;
        event.preventDefault();
        select(next, true);
      });
    });
    select(0, false);
  }

  // ---------- start-up ----------

  /** Start the app. */
  function init() {
    $("form").addEventListener("submit", onSubmit);
    $("aqi").addEventListener("input", onAqiInput);
    $("cityBtn").addEventListener("click", searchCity);
    $("geo").addEventListener("click", useLocation);
    setupTabs();
  }

  init();
})();