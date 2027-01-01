# BrewMez project instructions

- At the start of every session, load the `brewmez-chunk` skill and follow it before making changes.
- Progress lives in `IMPLEMENTATION_STATUS.md`; the binding specification is
  `Coffee Ordering Platform Technical Spec (MVP First).md`.
- Keep context small: run `npm run status` for the current state instead of reading the status file,
  and read only the pending chunk line in spec section 14. Never read either file end to end, and
  never read `package-lock.json`, `test-results/` or the full `openapi.json`.
- Work one section-14 chunk at a time and update the status file at the end of each chunk.
- Before claiming a chunk is done: `npm run typecheck`, `npm test`, `npm run openapi:check`.

## Project-wide frontend design

For customer, staff, admin and shared UI work, use the project skills
[`liquid-glass-frontend`](skill/liquid-glass-frontend/SKILL.md) and
[`layered-glass`](skill/layered-glass/SKILL.md) alongside the existing 8-point design grid.
The layered-glass guide defines how to apply the supplied visual direction in BrewMez.
Use [ambient-lighting](skill/ambient-lighting/SKILL.md) for depth across all frontend surfaces.
Keep lighting in the shared stylesheet and preserve the glass accessibility fallbacks.
