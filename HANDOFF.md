# Pitchlings — Build v1 Handoff (for Claude Code)

## What this build is

First playable milestone of **Pitchlings**, a 3D browser game (three.js + Vite + zero-dep
Node static server). One island region with 4 creature shrines, 4 working challenge types,
a collection book, resource economy, a building system, and localStorage persistence.

## What actually works (verified in this environment)

- `npm test` — **49/49 unit tests pass** (`node --test "tests/*.test.js"`):
  - `tests/notes.test.js` — pitch math: A4=440, octave doubling, all 12 pitch classes with
    sharp/flat/enharmonic display names, cents math, scales/chords/intervals.
  - `tests/pitchDetect.test.js` — YIN detector on synthesized signals: sines A3–C6 within
    10¢, low notes ~100 Hz, harmonic-rich "voice" signals with octave-error safeguard,
    silence & pure noise rejected, mild-noise robustness, smoother glitch damping.
  - `tests/rhythm.test.js` — IOI-based scoring: perfect=1.0, constant latency (80–350 ms)
    cancelled, sloppy/random taps penalized, steady-beat consistency, pattern generation
    always sums to 4 beats.
  - `tests/storage.test.js` — save/load round-trip, corruption → defaults, migration.
  - `tests/rewards.test.js` — rarity distribution shifts with performance, legendary stays
    rare, awards scale, achievements fire once.
  - `tests/creatures.test.js` / `tests/stats.test.js` — data integrity, all 4 milestone
    challenge types present, adaptive difficulty 1–5.
- `npm run build` — Vite production build succeeds (dist/ ~628 kB JS, 163 kB gzip).
- `node server.js` — serves dist/; verified over loopback HTTP: `/` 200 html, JS/CSS 200
  with correct MIME types, unknown asset 404.
- Bundle syntax-checked with `node --check`.

## What was NOT tested (be honest about this)

- **No real browser run in this sandbox** (no headless Chrome available). Rendering,
  pointer/touch handling, and WebAudio output were not executed end-to-end here.
- **No iPhone / real microphone test.** `getUserMedia` + AudioWorklet/ScriptProcessor path
  and Safari-specific autoplay behavior are untested on-device. The DSP core is unit-tested
  on synthetic audio, but real vocal input (vibrato, breath noise, room acoustics) is not.
- Camera feel, collision feel, and mobile performance (frame rate) are untested on device.

## Architecture notes for continuing work

- **Creatures are data-driven** (`src/game/data/creatures.js`): add an entry (concept,
  colors, mesh params, behavior type, challenge, demo sound) and it appears in the
  encyclopedia; drop a shrine for it in `world.js` to make it catchable. Behaviors in
  `creatureMesh.js` map 1:1 to concepts (hop=staccato, glide=legato, expand=crescendo,
  hold=fermata, steps=arpeggio, offbeat=syncopation, mirror=octave, home=tonic).
- **Challenges** (`src/game/challenges.js`) are DOM overlays driven by
  `difficultyLevel()` (stats.js). Note-ID never plays a reference note before the target;
  replays are allowed below level 4, single-play above. Sing challenges only pick targets
  inside the calibrated vocal range (`settings.vocalRange`, default C4–A5).
- **Mic** (`src/audio/pitchDetect.js`): `MicPitchTracker` uses AudioWorklet when available,
  ScriptProcessor fallback, silent sink (no speaker echo), YIN + RMS gate + smoother.
  All processing is local; nothing is recorded or transmitted. If permission is denied,
  the mic dialog offers the Piano Playground (earns 🎵) + a retry button.
- **Persistence**: `localStorage['pitchlings.save.v1']`, debounced saves + save on
  pagehide/visibilitychange. State shape in `core/storage.js` (`migrate()` handles
  upgrades — bump SAVE_VERSION and extend migrate).
- **Building** (`src/game/building.js`): palette → ghost preview → tap to place; tap a
  placed object → move/remove (50% refund); persisted in `state.placed`.
- **Regions**: world regions (Pitch Grove, Rhythm Valley, …) are planned as separate
  scenes/areas — current architecture keeps one scene; add a region manager when building
  them. Future creatures/concepts are already listed (`FUTURE_CONCEPTS`).

## Known defects / rough edges

- Cloud drift animation in `world.js` has clumsy modulo math (cosmetic only).
- `runSing` denies a round immediately if mic permission fails (by design), but the
  fallback piano lives in the mic dialog — flow could be smoother.
- Desktop mouse-drag orbits the camera even over UI buttons on the canvas edge (minor).
- No background music yet (intentional: avoids reference-note contamination for pitch
  assessment; add a toggleable, non-pitched ambient pad later).
- `vite` dev server and `server.js` both work; `server.js` reads `PORT` (default 8080).

## Recommended next tasks (priority order)

1. **Real-device pass**: test on an actual iPhone (Safari) — mic permission, AudioWorklet,
   autoplay unlock on first tap, touch joystick, camera drag, frame rate. Fix what breaks.
2. **Browser smoke test**: load `dist/` in desktop Chrome; verify title → Play → world
   renders, walk to each shrine, complete each challenge type once, catch a creature,
   open collection, place/move/remove a building, reload page → progress persists.
3. Add **background ambience** (non-pitched pad) with a mute toggle, kept OFF during
   note-ID/singing rounds.
4. Add more catchable creatures (Crescendo/Syncopation/Octave/Tonic are already defined —
   wire their shrines + slightly harder challenge variants: intervals, chords, octave
   comparison, BPM estimation, time signatures 3/4 & 6/8, triplets).
5. Creature-arrangement music (place creatures to compose interactive loops) — the
   long-term "Composition Kingdom" feature.
6. Optional: PWA manifest + service worker for install-to-home-screen and offline play.

## How to run / test

```bash
npm install
npm test                 # unit tests (49)
npm run build && npm run serve   # http://localhost:8080 (PORT env overrides)
# phone on same Wi-Fi: http://<computer-LAN-IP>:8080  (mic needs https or localhost)
npm run dev              # vite dev server
```
