# PROGRESS

## Milestones (PLAN.md §13)
- [x] 1. Skeleton (build 0.1.0)
- [ ] 2. Sol phase
- [ ] 3. Colony ships
- [ ] 4. Expansion engine + `tools/sim.js` for the galaxy
- [ ] 5. Research tree
- [ ] 6. Intergalactic jumps
- [ ] 7. Quality of life (offline summary, achievements, tooltips)
- [ ] 8. Big Crunch / Big Bang
- [ ] 9. Balancing pass
- [ ] 10. Polish

## Log
### Milestone 1: skeleton (0.1.0)
- Global namespace `EE`, classic scripts, runs from file://. Engine, state, format and save are DOM-free.
- Fixed 20 Hz simulation measured from wall-clock time; gaps over 10 s (background tab, sleep) are simulated in
  bulk with the offline cap (12 h).
- State is plain JSON with `version`, `normalize()` (repairs missing or wrongly typed fields, drops unknown ones)
  and a migration table.
- Saves: localStorage autosave (10/30/60 s), save on hide/close, export string (`EXODUS:` + base64 JSON),
  import (also raw JSON), backup slot with Restore, Erase progress behind typed RESET, damaged saves kept as
  backup.
- Cloud saves on claude.ai: one private document per player; the newer of cloud and local wins at boot.
- Number formats: named (to quadrillion, then scientific), scientific, engineering; time, %, distance helpers.
- Earth: 1 material/s, Mine button (+1), keys M / S / 1–9, Stats and Settings tabs, log.

## Known issues
- None known.

## Balance notes
- Earth industry 1 material/s and Mine +1 are placeholders until milestone 2 tunes the Sol phase.
