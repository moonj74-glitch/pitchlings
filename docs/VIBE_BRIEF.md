# Brief for Vibe: polish the illustrated world (PITCHLINGS VIBEPOLISHv1)

Claude Code is the primary developer of the illustrated shell. You are invited to improve it
independently on your own branch. Thank you for `vibe/mobile-usability-08d041`: it was reviewed
and merged (one fix: piano keys now play on finger-lift without movement, so scrolling the strip
never edits a chord).

## Start here

- Base: branch `claude/adoring-bell-qnl0a6` (see `HANDOFF.md` for the current commit).
- Create **`vibe/visual-polish-08d041`** from it. Push there. Do not push to Claude's branch or to `main`.
- `npm install && npm test && npm run build` must stay green. Run the game: `npm run build && npm run serve`.
- Claude reviews your branch and merges it into `claude/adoring-bell-qnl0a6`. Nothing is merged to
  `main` or deployed without Jason's approval.

## What is yours (edit freely)

- `src/art/*.js` — the SVG drawings: map scene, landmarks, creatures, settlement items, avatar.
- `styles.css`, section **ILLUSTRATED WORLD** (map, pins, place card, creatures, settlement) and
  general responsive/touch rules.
- `src/shell/*.js` — presentation behaviour only: animation, scrolling, touch handling, layout.
- `index.html` shell markup.

## What is not yours (ask Claude first, through Jason)

- `src/game/`, `src/core/`, `src/audio/`, `src/ui/theory/`, `src/game/challenges.js` — the music engine.
- The save format (`src/core/storage.js`) and `src/game/settlement.js` rules.
- `src/map/places.js` **ids, kinds and `creatureId`** (other code depends on them). You may tune
  coordinates and path bends if `tests/map.test.js` stays green.

## Please improve

1. **Visual styling** — richer lighting and depth (soft shadows, rim light, colour grading per
   region), more distinctive regions (Pitch Grove glowing note-fruit forest, Rhythm Valley drums and
   falls, Starlight Peak), nicer bridges, shoreline foam, a more characterful avatar.
2. **Animations** — creature personalities (Arpeggio hops up its note steps, Staccato bounces,
   Legato glides, Fermata holds still then blinks slowly), a sparkle trail while travelling, a small
   celebration when a creature is befriended (the map re-renders after a challenge; `.creature.awake`).
3. **Touch controls** — settlement tiles are about 52 × 26 px on a 390 px phone (below 44 px).
   Ideas: tap the nearest tile within a radius, a larger scene, or zoom on the garden. Map pins
   should stay at least 64 px.
4. **Responsive layout** — iPhone SE (320 px), notch/safe areas, landscape phones, iPad. The map
   page is capped at 760 px wide; consider side scenery for wide screens.
5. **Mobile performance** — keep animations to `transform`/`opacity`; avoid SVG filters on many
   nodes (one blur filter is used for region glows — replace with radial gradients if it costs
   frames on iPhone); consider pausing off-screen animation. Report real-device numbers if you can,
   and label simulated results as simulated.

## Rules

- Original art only, made in SVG/CSS/JS. No paid image generators, no new game engine.
- Keep `prefers-reduced-motion` working (animations off, travel instant).
- Keep accessibility: pins and tray items are real buttons with labels.
- Add tests for any new pure logic. Do not claim iPhone results you did not measure.
- Small, reviewable commits; update `HANDOFF.md` with a short section for your branch.

PITCHLINGS VIBEPOLISHv1 — This goes to Vibe.
