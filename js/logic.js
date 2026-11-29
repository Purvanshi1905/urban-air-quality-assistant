/**
 * Urban Air Quality Assistant: pure logic with no DOM access, so it is fully unit-tested in Node.
 * In the browser it is exposed as window.AirLogic.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.AirLogic = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // ---------- constants ----------
  const MAX_AQI = 500;
  const SENSITIVE_LEVEL_SHIFT = 100; // vulnerable households are treated as if the air were this much worse
  const LEVEL = Object.freeze({ NORMAL: 100, MASK: 150, LIMITED: 200, INDOORS: 300 });
  const RISK = Object.freeze({ LEVEL_DIVISOR: 5, BUSY_ROAD: 5, BIOMASS_COOKING: 5, BURNING_HEAT: 5, PURIFIER: -8, MAX: 100 });
  const PM25_PER_CIGARETTE = 22; // Berkeley Earth rule of thumb, in ug/m3 over 24 hours
  const FORECAST_HOURS = 24;
  const MAX_SAVED_ITEMS = 20;
  const MAX_ITEM_LENGTH = 200;
  const AIR_API = "https://air-quality-api.open-meteo.com/v1/air-quality";
  const GEO_API = "https://geocoding-api.open-meteo.com/v1/search";

  const HOUSEHOLD_KEYS = Object.freeze(["children", "elderly", "asthma", "pregnant"]);
  const COMMUTES = Object.freeze(["walk", "bike", "car", "transit"]);
  const COOKING_FUELS = Object.freeze(["lpg", "induction", "biomass"]);
  const HEATING = Object.freeze(["layers", "electric", "burn"]);

  /** India CPCB AQI categories. `id` drives CSS colours, so no colours live in JS. */
  const BANDS = Object.freeze([
    { max: 50, id: "good", label: "Good" },
    { max: 100, id: "satisfactory", label: "Satisfactory" },
    { max: 200, id: "moderate", label: "Moderate" },
    { max: 300, id: "poor", label: "Poor" },
    { max: 400, id: "verypoor", label: "Very poor" },
    { max: 500, id: "severe", label: "Severe" },
  ]);

  /** US EPA PM2.5 breakpoints, used to estimate ug/m3 from an AQI value. */
  const PM25_BREAKPOINTS = Object.freeze([
    { aqiLow: 0, aqiHigh: 50, pmLow: 0, pmHigh: 12 },
    { aqiLow: 51, aqiHigh: 100, pmLow: 12.1, pmHigh: 35.4 },
    { aqiLow: 101, aqiHigh: 150, pmLow: 35.5, pmHigh: 55.4 },
    { aqiLow: 151, aqiHigh: 200, pmLow: 55.5, pmHigh: 150.4 },
    { aqiLow: 201, aqiHigh: 300, pmLow: 150.5, pmHigh: 250.4 },
    { aqiLow: 301, aqiHigh: 500, pmLow: 250.5, pmHigh: 500.4 },
  ]);

  // ---------- advice content ----------
  const OUTDOOR_BY_LEVEL = Object.freeze([
    [LEVEL.NORMAL, "Normal outdoor play and exercise are fine today."],
    [LEVEL.LIMITED, "Keep outdoor exercise light and short. Prefer the cleanest hours shown in the chart."],
    [LEVEL.INDOORS, "Shift workouts, PE and play indoors. Keep outings short and essential."],
    [Infinity, "No outdoor exercise today. Step out only when essential."],
  ]);
  const MASK_TIP = "Wear a snug N95/FFP2 mask outdoors. Cloth and surgical masks filter little PM2.5. Check for gaps at the nose and cheeks.";
  const PEAK_HOURS_TIP = "Avoid early morning and after sunset, when smog is trapped close to the ground.";
  const CHILDREN_TIP = "Children: use school-bus or car windows closed; choose indoor games at break time if the school allows.";
  const ELDERLY_TIP = "Elderly members: take morning walks indoors or on a covered terrace on poor days.";

  const COMMUTE_TIPS = Object.freeze({
    car: "Carpool or merge errands into one trip, and switch off the engine at waits. Idling adds fine particles right where children stand.",
    bike: "Keep the PUC certificate valid and tyres inflated for cleaner combustion. Wear an N95 on poor days.",
    transit: "Metro or bus is the lowest-emission choice per person. Wear a mask in crowded stations on poor days.",
    walk: "Walk on inner lanes and through parks, a street or two away from main roads where PM2.5 is highest.",
  });
  const COOKING_TIPS = Object.freeze({
    biomass: "Move toward LPG or induction (check PM Ujjwala or local subsidy options). Meanwhile cook outdoors or near an open window, with children out of the kitchen.",
    lpg: "Run the chimney or exhaust fan during and 10 minutes after cooking. Frying and tadka release the most particles.",
    induction: "Induction is the cleanest option. Still use the exhaust fan when frying.",
  });
  const HEATING_TIPS = Object.freeze({
    burn: "Stop burning wood, coal, leaves or waste for warmth. Use layers, hot water bottles or a thermostat-controlled electric heater instead. Neighbourhood bonfires are a major winter smog source.",
    electric: "Use a heater with a thermostat, and warm only the room in use.",
  });
  const ALWAYS_ROUTINES = Object.freeze([
    "Join a building or street pledge: no leaf or garbage burning, no firecrackers, and report open burning to your city helpline.",
    "Switch off lights and appliances you are not using. Less power demand means less coal burnt in the grid.",
  ]);

  const CLOSED_HOME_TIPS = Object.freeze([
    "Keep windows shut in the morning and evening. Seal gaps with draught strips or rolled damp towels.",
    "Air the home for 5–10 minutes at the cleanest hour of the day, then close up again.",
  ]);
  const OPEN_HOME_TIP = "Open windows for 10–15 minutes in the afternoon for fresh air.";
  const EVERYDAY_HOME_TIPS = Object.freeze([
    "Wet-mop and wipe surfaces. Dry sweeping lifts settled dust back into the air.",
    "Skip incense, mosquito coils, candles and room sprays on bad days.",
    "Keep indoor plants as a bonus, but do not rely on them. They do not clean air meaningfully at home scale.",
    "Wash bedding weekly and clean AC and exhaust fan filters monthly.",
  ]);
  const PURIFIER_TIPS = Object.freeze([
    "Run the purifier in the bedroom with doors closed. Use the highest speed for 30 minutes after cooking.",
    "Replace the filter when the indicator says so, since smog season clogs it faster.",
  ]);
  const DIY_FILTER_TIP = "No purifier? Build a Corsi-Rosenthal box: a box fan with 4 MERV-13 filters taped around it. It costs a fraction of a purifier and cuts indoor PM2.5 noticeably.";
  const BUSY_ROAD_TIP = "Your home is near a busy road. Use the room facing away from traffic as the family's clean room.";
  const PREGNANT_TIP = "Pregnant member: stay in the cleanest room on poor days and avoid kitchen fumes.";

  const BASE_WARNINGS = Object.freeze([
    "Cough or wheeze that keeps getting worse",
    "Chest tightness or breathlessness at rest",
    "Dizziness, unusual tiredness or headache that does not ease indoors",
  ]);
  const ASTHMA_WARNING = "Reliever inhaler not helping as usual. Keep it within reach and follow your doctor's action plan.";

  // ---------- validation and bands ----------

  /** @param {unknown} value @returns {boolean} true for a finite number from 0 to 500 */
  function isValidAqi(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_AQI;
  }

  /** @param {number} aqi @returns {{max:number,id:string,label:string}|null} the CPCB band, or null if invalid */
  function getBand(aqi) {
    return isValidAqi(aqi) ? BANDS.find((band) => aqi <= band.max) : null;
  }

  /** Interpret the raw text of the AQI field. @returns {{status:"empty"|"valid"|"invalid",value:number|null}} */
  function parseAqiInput(raw) {
    const text = String(raw ?? "").trim();
    if (text === "") return { status: "empty", value: null };
    const value = Number(text);
    return isValidAqi(value) ? { status: "valid", value } : { status: "invalid", value: null };
  }

  /** Approximate PM2.5 in ug/m3 for an AQI value. @param {number} aqi */
  function estimatePm25(aqi) {
    const row = PM25_BREAKPOINTS.find((r) => aqi <= r.aqiHigh) || PM25_BREAKPOINTS[PM25_BREAKPOINTS.length - 1];
    return row.pmLow + ((aqi - row.aqiLow) * (row.pmHigh - row.pmLow)) / (row.aqiHigh - row.aqiLow);
  }

  // ---------- plan building ----------

  /** @param {unknown} value @param {readonly string[]} allowed @returns {string} value if allowed, else the first option */
  function pickOption(value, allowed) {
    return allowed.includes(value) ? value : allowed[0];
  }

  /**
   * Validate raw form input and fill in safe defaults.
   * @param {unknown} input
   * @returns {{aqi:number,who:string[],commute:string,cooking:string,heat:string,purifier:boolean,busy:boolean}}
   */
  function normaliseProfile(input) {
    const src = input !== null && typeof input === "object" ? input : {};
    if (!isValidAqi(src.aqi)) throw new RangeError("AQI must be a number from 0 to 500");
    return {
      aqi: src.aqi,
      who: Array.isArray(src.who) ? HOUSEHOLD_KEYS.filter((key) => src.who.includes(key)) : [],
      commute: pickOption(src.commute, COMMUTES),
      cooking: pickOption(src.cooking, COOKING_FUELS),
      heat: pickOption(src.heat, HEATING),
      purifier: src.purifier === true,
      busy: src.busy === true,
    };
  }

  /** AQI adjusted upward for households with vulnerable members. */
  function exposureLevel(profile) {
    return profile.aqi + (profile.who.length > 0 ? SENSITIVE_LEVEL_SHIFT : 0);
  }

  /** Tips for going outside. */
  function outdoorAdvice(profile, level) {
    const tips = [OUTDOOR_BY_LEVEL.find(([limit]) => level <= limit)[1]];
    if (level > LEVEL.MASK) {
      tips.push(MASK_TIP, PEAK_HOURS_TIP);
      if (profile.who.includes("children")) tips.push(CHILDREN_TIP);
    }
    if (profile.who.includes("elderly")) tips.push(ELDERLY_TIP);
    return tips;
  }

  /** Low-emission routines for the household. */
  function routineAdvice(profile) {
    return [COMMUTE_TIPS[profile.commute], COOKING_TIPS[profile.cooking], HEATING_TIPS[profile.heat], ...ALWAYS_ROUTINES].filter(Boolean);
  }

  /** Indoor air hacks. */
  function indoorAdvice(profile, level) {
    const tips = level > LEVEL.MASK ? [...CLOSED_HOME_TIPS] : [OPEN_HOME_TIP];
    tips.push(...EVERYDAY_HOME_TIPS);
    if (profile.purifier) tips.push(...PURIFIER_TIPS);
    else if (level > LEVEL.LIMITED) tips.push(DIY_FILTER_TIP);
    if (profile.busy) tips.push(BUSY_ROAD_TIP);
    if (profile.who.includes("pregnant")) tips.push(PREGNANT_TIP);
    return tips;
  }

  /** Today's tick-off checklist. */
  function checklist(profile, level) {
    const closed = level > LEVEL.MASK;
    const items = ["Check today's AQI before leaving home"];
    if (closed) items.push("Keep an N95 mask in each family bag");
    items.push(closed ? "Close windows; air the home once at the cleanest hour" : "Air the home for 10–15 min this afternoon");
    items.push("Wet-mop floors instead of dry sweeping");
    items.push(profile.cooking === "induction" ? "Use the exhaust fan while frying" : "Run the exhaust fan or chimney while cooking");
    if (profile.purifier) items.push("Run purifier in the bedroom tonight");
    items.push("No burning of leaves, waste or wood at home");
    if (profile.commute === "car") items.push("Combine errands into one trip");
    return items;
  }

  /** Symptoms that mean "see a doctor". */
  function warningSigns(profile) {
    return profile.who.includes("asthma") ? [ASTHMA_WARNING, ...BASE_WARNINGS] : [...BASE_WARNINGS];
  }

  /** Household risk score from 0 to 100. */
  function riskScore(profile, level) {
    const raw = Math.round(level / RISK.LEVEL_DIVISOR)
      + (profile.busy ? RISK.BUSY_ROAD : 0)
      + (profile.cooking === "biomass" ? RISK.BIOMASS_COOKING : 0)
      + (profile.heat === "burn" ? RISK.BURNING_HEAT : 0)
      + (profile.purifier ? RISK.PURIFIER : 0);
    return Math.max(0, Math.min(RISK.MAX, raw));
  }

  /**
   * Build the personalised plan.
   * @param {object} input raw form values
   * @returns {{out:string[],low:string[],home:string[],todo:string[],warn:string[],sens:boolean,cig:number,pm:number,risk:number}}
   * @throws {RangeError} when the AQI is missing or outside 0..500
   */
  function buildPlan(input) {
    const profile = normaliseProfile(input);
    const level = exposureLevel(profile);
    const pm = estimatePm25(profile.aqi);
    return {
      out: outdoorAdvice(profile, level),
      low: routineAdvice(profile),
      home: indoorAdvice(profile, level),
      todo: checklist(profile, level),
      warn: warningSigns(profile),
      sens: profile.who.length > 0,
      cig: pm / PM25_PER_CIGARETTE,
      pm,
      risk: riskScore(profile, level),
    };
  }

  // ---------- forecast and live data ----------

  /**
   * Index of the cleanest 2-hour window in a list of hourly AQI values.
   * @param {number[]} values
   * @returns {number|null} start index, or null when fewer than 2 values
   */
  function bestWindowIndex(values) {
    if (!Array.isArray(values) || values.length < 2) return null;
    let best = 0;
    let bestSum = Infinity;
    for (let i = 0; i < values.length - 1; i += 1) {
      const sum = values[i] + values[i + 1];
      if (sum < bestSum) { bestSum = sum; best = i; }
    }
    return best;
  }

  /** Cleanest window and peak for a list of {time, aqi} hours, or null when there are too few. */
  function forecastSummary(hours) {
    const startIndex = bestWindowIndex(hours.map((hour) => hour.aqi));
    if (startIndex === null) return null;
    return {
      startIndex,
      windowAqi: Math.round((hours[startIndex].aqi + hours[startIndex + 1].aqi) / 2),
      peakAqi: Math.max(...hours.map((hour) => hour.aqi)),
    };
  }

  /** @param {unknown} value @returns {number|null} whole-number AQI clamped to 0..500, or null if not a number */
  function toAqi(value) {
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return Math.min(MAX_AQI, Math.max(0, Math.round(value)));
  }

  /** Hourly values from now on; hours with missing values are dropped, not treated as zero. */
  function parseHours(hourly, now) {
    if (!hourly || !Array.isArray(hourly.time) || !Array.isArray(hourly.us_aqi)) return [];
    const hours = [];
    hourly.time.forEach((time, i) => {
      const aqi = toAqi(hourly.us_aqi[i]);
      if (aqi !== null && (!now || time >= now)) hours.push({ time, aqi });
    });
    return hours.slice(0, FORECAST_HOURS);
  }

  /** @returns {{aqi:number,hours:{time:string,aqi:number}[]}|null} parsed Open-Meteo response, or null if no current AQI */
  function parseAirData(data) {
    const current = data && data.current;
    const aqi = current ? toAqi(current.us_aqi) : null;
    return aqi === null ? null : { aqi, hours: parseHours(data.hourly, current.time) };
  }

  /** @returns {string|null} live AQI request URL, or null for non-finite coordinates */
  function buildAirUrl(lat, lon) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return `${AIR_API}?latitude=${lat}&longitude=${lon}&current=us_aqi&hourly=us_aqi&forecast_days=2&timezone=auto`;
  }

  /** @returns {string|null} city search URL, or null for an empty name */
  function buildGeoUrl(name) {
    const query = String(name ?? "").trim();
    return query ? `${GEO_API}?count=1&name=${encodeURIComponent(query)}` : null;
  }

  // ---------- small helpers ----------

  /** @param {unknown} list @returns {string[]} short strings only, capped in number and length */
  function sanitiseChecklist(list) {
    if (!Array.isArray(list)) return [];
    return list.filter((item) => typeof item === "string" && item.length < MAX_ITEM_LENGTH).slice(0, MAX_SAVED_ITEMS);
  }

  /**
   * Which tab to focus for a key press (WAI-ARIA tabs pattern).
   * @param {string} key
   * @param {number} index current tab
   * @param {number} count number of tabs
   * @returns {number|null} new index, or null if the key is not a navigation key
   */
  function nextTabIndex(key, index, count) {
    if (key === "ArrowRight") return (index + 1) % count;
    if (key === "ArrowLeft") return (index - 1 + count) % count;
    if (key === "Home") return 0;
    if (key === "End") return count - 1;
    return null;
  }

  return {
    MAX_AQI, BANDS, HOUSEHOLD_KEYS,
    isValidAqi, getBand, parseAqiInput, estimatePm25, buildPlan,
    bestWindowIndex, forecastSummary, parseAirData, buildAirUrl, buildGeoUrl,
    sanitiseChecklist, nextTabIndex,
  };
});