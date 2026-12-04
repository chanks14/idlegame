# Exodus Engine

An idle game about what comes after the first faster-than-light drive. No aliens: just real star counts,
planets and exponential growth, from Earth to the observable universe.

Open `index.html` in a browser to play. No build step and no dependencies.

- Design and milestones: [PLAN.md](PLAN.md)
- What is built so far: [PROGRESS.md](PROGRESS.md)
- Tests: `node tools/test.js` (unit) and `node tools/smoke.js` (browser, needs Playwright with Chromium)
- Pacing: `node tools/sim.js` plays the game headless and prints when each technology, every tenth colony and each
  share of the Milky Way is reached (`--jumps N` plays on through N intergalactic jumps); `node tools/tune.js
  --write` prices the expansion's technologies and the jumps from it
