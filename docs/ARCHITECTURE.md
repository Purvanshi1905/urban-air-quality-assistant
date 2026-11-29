# Architecture

A static site with no build step.

| File | Role |
|---|---|
| `index.html` | Semantic markup, landmarks, ARIA tabs, AQI table |
| `css/style.css` | Styles, band colours, dark mode, reduced motion, print |
| `js/logic.js` | Pure logic: bands, plan building, forecast parsing, URL building, input and storage checks |
| `js/app.js` | UI layer: reads the form, calls `logic.js`, renders, talks to Open-Meteo |
| `tests/logic.test.js` | Unit tests plus static checks for accessibility, security and code style |

## Data flow
1. The person enters an AQI (or loads it live) and household details.
2. `app.js` passes a plain object to `buildPlan`, which validates it and returns plain data.
3. `app.js` renders that data with text-only DOM helpers.
4. Live responses go through `parseAirData`, which clamps values and drops missing hours.

## Design decisions
- **Small functions, named constants:** `buildPlan` is a composition of `outdoorAdvice`, `routineAdvice`, `indoorAdvice`, `checklist` and `riskScore`.
- **Validate at the edges:** bad AQI values throw, unknown options fall back to safe defaults, and stored data is sanitised.
- **No colours in JS:** elements get a `data-band` attribute and CSS decides the colour, including dark mode.
- **Accessible by default:** WAI-ARIA tabs with arrow-key support, a text alternative for the chart, real tables, 44px targets.
- **Privacy:** nothing leaves the device except the live AQI and city lookup.