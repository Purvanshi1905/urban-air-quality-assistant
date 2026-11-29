# 🌫️ Urban Air Quality Assistant

![tests](https://github.com/YOUR-USERNAME/urban-air-quality-assistant/actions/workflows/test.yml/badge.svg)

Helps families beat winter smog with **low-emission routines** and **indoor air hacks**, personalised to the home, the family and today's air.

## The problem
In winter, smog traps pollution near the ground. Families see an AQI number but not what to change at home, especially with children, elderly members or asthma in the house.

## What it does
- **Live AQI** by location or city (Open-Meteo, no API key) with a 24-hour forecast chart and the cleanest 2-hour window for a walk or for airing the home
- **Household risk score** and a **cigarette-equivalent** figure for today's PM2.5
- **Personalised plan** from commute, cooking fuel, winter heating, purifier and nearby traffic
- **Stricter advice** when children, elderly, asthma or pregnancy are present
- **Daily checklist** with progress, saved on the device
- **Low-emission routines** and **indoor air hacks**, plus a room-by-room guide
- **AQI guide** (CPCB bands), FAQ, and a sources section
- Share on WhatsApp or print the plan

## Project structure
```
index.html            semantic page, ARIA tabs, AQI table
css/style.css         styles, band colours, dark mode, print
js/logic.js           pure, DOM-free logic (unit-tested)
js/app.js             UI layer: form, rendering, live data, tabs
tests/logic.test.js   48 automated tests
docs/ARCHITECTURE.md  how the code fits together
.github/workflows     CI runs tests and coverage on every push
```

## Testing
Zero runtime dependencies. Needs Node 18+.
```
npm test
npm run coverage
```
The suite covers AQI bands and validation, every plan branch, risk limits, forecast and live-data parsing (including missing values), URL building, storage sanitising and keyboard tab navigation. Static checks cover accessibility (language, landmarks, labels, ARIA tabs, table markup, WCAG contrast of every colour pair), security (no innerHTML or eval, approved hosts only) and code style (JSDoc on every function, short functions, no `var`). Optional lint: `npm install` then `npm run lint`.

## Accessibility
Skip link, landmarks, named sections, correct heading order, labelled fields, ARIA tabs with arrow keys, text alternative for the forecast chart, AA colour contrast, 44px targets, visible focus, dark mode and reduced-motion support.

## Run locally
Open `index.html` in a browser, or run `npm start` and visit http://localhost:8000.

## Live demo
<your GitHub Pages link>

## Demo video
<your unlisted YouTube or Drive link>

## AI assistance
Built with help from Claude (Anthropic) for planning, code and tests. The app itself uses no Gen AI service; its advice is rule-based and runs in the browser.

## Limits
General guidance, not medical advice. Live AQI uses the US scale from Open-Meteo, which is close to but not identical with India's CPCB scale.

## Roadmap
Hindi and regional languages, school and office modes, UI tests with a DOM library.