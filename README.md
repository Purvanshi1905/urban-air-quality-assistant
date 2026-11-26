# Urban Air Quality Assistant

Helps families beat winter smog with **low-emission routines** and **indoor air hacks**, personalised to the home, the family and today's air.

## The problem
In winter, smog traps pollution close to the ground. Families see an AQI number but not what to do about it, especially with children, elderly members or asthma at home.

## Site structure
Scrollable single page: hero with key facts, Why winter air turns bad, How it works, the personalised assistant, a room-by-room smog-proof home guide, an AQI band guide, and an FAQ.

## What it does
- **Live AQI** by location or city (Open-Meteo, no API key) plus a 24-hour forecast chart that highlights the cleanest 2-hour window for a walk or for airing the home
- **Household risk score** and a **cigarette-equivalent** figure for today's PM2.5, to make the risk understandable
- **Personalised plan** from commute, cooking fuel, winter heating, purifier, and nearby traffic
- **Stricter advice** when children, elderly, asthma or pregnancy are present
- **Daily checklist** with progress, saved on the device
- **Low-emission routines**: no burning, cleaner cooking, carpooling, idling, community pledges
- **Indoor air hacks**: sealing, timed ventilation, wet mopping, purifier use, DIY Corsi-Rosenthal box
- **Share on WhatsApp** and **print** the plan
- Accessible (labels, focus rings, ARIA live regions, reduced motion, dark mode) and safe (no innerHTML)

## Run
Open `index.html`. No build step, no dependencies, works offline apart from live AQI.

## Live demo
[<GitHub Pages link>
](https://purvanshi1905.github.io/urban-air-quality-assistant/)
## Demo video
[<unlisted YouTube/Drive link>](https://drive.google.com/file/d/1g8cWML05lr2mSchNroKEQ7Si0Q55PDii/view?usp=drive_link)

## Notes and limits
Rule-based guidance, not medical advice. Open-Meteo returns the US AQI scale, which is close to but not identical with India's CPCB scale. The cigarette equivalent uses the ~22 µg/m³ PM2.5 per cigarette rule of thumb and is only indicative.

## Roadmap
Hindi and regional languages, school and office modes, LLM-powered Q&A.
