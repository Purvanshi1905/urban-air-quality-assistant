const BANDS = [
  { max: 50,  name: "Good",         color: "#2f9e44" },
  { max: 100, name: "Satisfactory", color: "#74b816" },
  { max: 200, name: "Moderate",     color: "#f08c00" },
  { max: 300, name: "Poor",         color: "#e8590c" },
  { max: 400, name: "Very Poor",    color: "#d6336c" },
  { max: 500, name: "Severe",       color: "#862e9c" },
];

const getBand = (aqi) => BANDS.find((b) => aqi <= b.max) || BANDS[BANDS.length - 1];

function buildPlan({ aqi, who, commute, cooking, purifier }) {
  const band = getBand(aqi);
  const sensitive = who.length > 0;
  // Sensitive groups are treated one band more seriously.
  const level = aqi + (sensitive ? 100 : 0);

  const outdoor = [];
  const routines = [];
  const indoor = [];
  const warnings = [
    "Persistent cough, wheezing, chest tightness or breathlessness",
    "Eye/throat irritation that does not settle indoors",
    "Dizziness or unusual fatigue (especially in elderly members)",
  ];

  // Outdoor activity
  if (level <= 100) outdoor.push("Normal outdoor activity is fine.");
  else if (level <= 200) outdoor.push("Limit long, intense outdoor exercise. Prefer midday when air is usually cleaner.");
  else if (level <= 300) outdoor.push("Move workouts and school sports indoors. Keep outings short.");
  else outdoor.push("Avoid outdoor exercise completely. Go out only if essential.");

  if (level > 150) {
    outdoor.push("Use a well-fitted N95/FFP2 mask outdoors. Cloth and surgical masks filter little PM2.5.");
    if (who.includes("children")) outdoor.push("Children: skip outdoor play; kid-sized N95 masks only if they tolerate them.");
  }
  if (level > 150) outdoor.push("Avoid early morning and late evening, when winter smog is typically worst.");

  // Low-emission routines
  if (commute === "car") routines.push("Carpool or shift one trip a week to metro/bus; avoid idling the engine.");
  if (commute === "bike") routines.push("Keep your vehicle's pollution check (PUC) current; wear an N95 on poor days.");
  if (commute === "transit") routines.push("Great choice. Wear a mask in crowded stations on poor days.");
  if (commute === "walk") routines.push("Pick low-traffic lanes and parks over main roads, since PM2.5 is higher near traffic.");
  routines.push("Never burn leaves, garbage or wood for warmth. Use layers or an electric heater instead.");
  routines.push("Combine errands into one trip to cut vehicle emissions.");
  routines.push("Check AQI each morning and plan the day around it.");
  if (cooking === "biomass") routines.push("Switch to LPG/induction if possible; if not, cook with a chimney or in a ventilated area.");
  if (cooking === "lpg") routines.push("Use the exhaust fan or chimney while cooking, since frying produces fine particles.");

  // Indoor hacks
  if (level > 150) {
    indoor.push("Keep windows closed during peak smog hours; seal door/window gaps with draught strips or damp towels.");
    indoor.push("Ventilate briefly (5–10 min) when AQI dips, usually in the afternoon.");
  } else {
    indoor.push("Ventilate for 10–15 minutes in the afternoon.");
  }
  indoor.push("Damp-mop and wet-wipe surfaces instead of dry sweeping to avoid resuspending dust.");
  indoor.push("Skip incense, candles and aerosol sprays on bad days.");
  indoor.push("Add a few air-cleaning-friendly habits: wash bedding weekly, clean AC and exhaust filters monthly.");
  if (purifier) {
    indoor.push("Run your purifier in the bedroom or the room where the family spends most time, with doors closed.");
    indoor.push("Check or replace the HEPA filter as the manufacturer recommends; smog season clogs them fast.");
  } else if (level > 200) {
    indoor.push("Budget option: a DIY box-fan + MERV-13 filter air cleaner (Corsi-Rosenthal box) can reduce indoor PM2.5.");
  }
  if (who.includes("asthma")) warnings.push("Keep prescribed inhalers within reach and follow your doctor's action plan.");
  if (who.includes("pregnant")) indoor.push("Pregnant members should minimise exposure; stay in the cleanest room and consult a doctor if breathless.");

  return { band, outdoor, routines, indoor, warnings, sensitive };
}

function renderList(title, items) {
  const wrap = document.createDocumentFragment();
  const h = document.createElement("h3");
  h.textContent = title;
  const ul = document.createElement("ul");
  items.forEach((t) => {
    const li = document.createElement("li");
    li.textContent = t;
    ul.appendChild(li);
  });
  wrap.append(h, ul);
  return wrap;
}

function render(plan, aqi) {
  const box = document.getElementById("result");
  box.replaceChildren();
  const h = document.createElement("h2");
  h.textContent = "Your plan ";
  const badge = document.createElement("span");
  badge.className = "badge";
  badge.style.background = plan.band.color;
  badge.textContent = `AQI ${aqi} · ${plan.band.name}`;
  h.appendChild(badge);
  box.appendChild(h);
  if (plan.sensitive) {
    const p = document.createElement("p");
    p.textContent = "Your household includes sensitive members, so advice is stricter than the general public guidance.";
    box.appendChild(p);
  }
  box.append(
    renderList("🚶 Going outside", plan.outdoor),
    renderList("🌱 Low-emission routines", plan.routines),
    renderList("🏠 Indoor air hacks", plan.indoor),
    renderList("⚠️ See a doctor if you notice", plan.warnings)
  );
  box.hidden = false;
  box.scrollIntoView({ behavior: "smooth" });
}

document.getElementById("form").addEventListener("submit", (e) => {
  e.preventDefault();
  const aqi = Number(document.getElementById("aqi").value);
  if (!Number.isFinite(aqi) || aqi < 0 || aqi > 500) return;
  const input = {
    aqi,
    who: [...document.querySelectorAll('input[name="who"]:checked')].map((c) => c.value),
    commute: document.getElementById("commute").value,
    cooking: document.getElementById("cooking").value,
    purifier: document.getElementById("purifier").checked,
  };
  render(buildPlan(input), aqi);
});

// Optional live AQI via Open-Meteo (free, no key). Returns US AQI, so it is only approximate for CPCB.
document.getElementById("fetch").addEventListener("click", async () => {
  const status = document.getElementById("status");
  const city = document.getElementById("city").value.trim();
  if (!city) { status.textContent = "Enter a city first."; return; }
  status.textContent = "Fetching…";
  try {
    const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`)).json();
    if (!g.results) throw new Error("City not found");
    const { latitude, longitude, name } = g.results[0];
    const a = await (await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude}&longitude=${longitude}&current=us_aqi`)).json();
    document.getElementById("aqi").value = Math.round(a.current.us_aqi);
    status.textContent = `Live US AQI for ${name} loaded. It may differ from Indian CPCB readings, so edit it if needed.`;
  } catch (err) {
    status.textContent = "Couldn't fetch live data. Please type the AQI manually.";
  }
});