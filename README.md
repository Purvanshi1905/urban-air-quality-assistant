# Urban Air Quality Assistant

Helps families beat winter smog with **low-emission routines** and **indoor air hacks**, personalised to the home, the family and today's air.

## The problem
In winter, smog traps pollution close to the ground. Families see an AQI number but not what to do about it, especially with children, elderly members or asthma at home.

## Site structure
Scrollable single page: hero with key facts, Why winter air turns bad, How it works, the personalised assistant, a room-by-room smog-proof home guide, an AQI band guide, and an FAQ.

## What it does
- **Live AQI** by location or city (Open-Meteo, no API key) plus a 24-hour forecast chart that highlights the cleanest 2-hour window for a walk or for airing the home
- **Household risk score** and a **cigarette-equivalent** figure for today's PM2.5
- **Personalised plan** from commute, cooking fuel, winter heating, purifier, and nearby traffic
- **Stricter advice** when children, elderly, asthma or pregnancy are present
- **Daily checklist** with progress, saved on the device
- **Low-emission routines**: no burning, cleaner cooking, carpooling, idling, community pledges
- **Indoor air hacks**: sealing, timed ventilation, wet mopping, purifier use, DIY Corsi-Rosenthal box
- **Share on WhatsApp** and **print** the plan
- Accessible (labels, skip link, focus rings, ARIA live regions, reduced motion, dark mode) and safe (no innerHTML)

## Project structure
```
index.html          page markup (semantic, accessible)
css/style.css       styles (light/dark, responsive, print, reduced motion)
js/logic.js         pure, DOM-free logic: AQI bands, PM2.5, plan builder (unit-tested)
js/app.js           UI layer: form, rendering, live data, tabs
tests/logic.test.js 30 automated tests
.github/workflows   CI runs the tests on every push
```

## Testing
Zero dependencies. Requires Node 18+.
```
npm test
```
30 tests cover AQI band boundaries, PM2.5 conversion, every plan branch, risk score limits, input validation, the cleanest-hours finder, plus static checks for accessibility, security (no innerHTML/eval, only approved HTTPS hosts) and repo size. GitHub Actions runs them automatically.

## Run
Open `index.html` in a browser. No build step, no dependencies.

## Live demo
<GitHub Pages link>

## Demo video
<unlisted YouTube/Drive link>

## Notes and limits
Rule-based guidance, not medical advice. Open-Meteo returns the US AQI scale, which is close to but not identical with India's CPCB scale. The cigarette equivalent uses the ~22 µg/m³ PM2.5 per cigarette rule of thumb and is only indicative.

## Roadmap
Hindi and regional languages, school and office modes, LLM-powered Q&A.