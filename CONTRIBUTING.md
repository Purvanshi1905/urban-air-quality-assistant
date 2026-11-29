# Contributing

Thanks for helping families breathe cleaner. Keep changes small and tested.

## Set up
1. Install Node 18 or newer.
2. Run `npm test` to check everything passes.
3. Open `index.html` in a browser, or run `npm start` and visit http://localhost:8000.

## Rules of the codebase
- Put logic in `js/logic.js` (no DOM access) and cover it with a test in `tests/logic.test.js`.
- Put page code in `js/app.js`. Build elements with `el()`; never use `innerHTML`.
- Document every named function with a short JSDoc comment, and keep functions under about 45 lines (tests enforce both).
- Colours live in `css/style.css` only. Check contrast: the tests require 4.5:1 for text and badges.
- Keep health advice general and cautious. Do not add medical claims.

## Pull requests
Describe what changed and why, and confirm `npm test` passes.