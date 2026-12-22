# Meltwater — Research #14

An original top-down river shooter. Ten levels from glacier to sea, each ending in a machine dam.
Static files, no build step. three.js comes from a CDN; every texture, model and sound is generated in the browser.

- `src/core/` — the whole game with no pixels: river shape, levels, rules, test pilot
- `src/render/` — terrain, water, craft and machines, particles, lens
- `src/audio.js` — sound effects and six scores, synthesised with WebAudio
- `src/main.js` — loop, input, screens, saves

Balance test (plays all ten levels at two skill settings): `node tests/balance.mjs`
URL options: `?quality=low|medium|high`, `?level=1..10`, `?bot` (watch the test pilot)

After changing any file under `src/`, bump the `?v=` numbers in `index.html`.
