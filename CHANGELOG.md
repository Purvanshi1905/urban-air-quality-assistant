# Changelog

## 2.0.0
- Split `buildPlan` into small functions with named constants; validated inputs.
- Moved live-data parsing and URL building into tested pure functions.
- Fixed a bug where missing forecast hours were treated as AQI 0.
- Accessibility: AA contrast for band colours, correct heading order, ARIA tabs with keyboard support, chart text alternative, AQI guide as a table, named sections, larger touch targets.
- Added a "Sources and notes" section.
- Added ESLint config, coverage in CI, contributing guide and architecture notes.

## 1.0.0
- First release.