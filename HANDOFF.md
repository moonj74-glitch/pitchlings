# Pitchlings — v0.1.1 repair handoff

## Current scope and source

- Authoritative repository: `https://github.com/moonj74-glitch/pitchlings`, branch `main`.
- Original Vibe baseline: `45aa207532b1c72eeba80fc9c75ebcad8a3f0b0a`. All 34 source files
  were fetched at that commit and verified against their Git blob hashes before editing.
- ChatGPT repaired this existing build at Jason's request. No rebuild, new region,
  new theory creature, new minigame, composition suite, or review-driven curriculum change.
- The independent Pitchlings ideas are **on hold for discussion**, not a build queue.
- `.openai/hosting.json` identifies the same private playtest Site for future deployments.
  Its source repository is a hosting mirror, not a competing development source.
- Claude Code remains the primary continuing developer after this bounded repair pass.

## Repairs made

- AudioWorklet now accumulates contiguous 2048-sample windows instead of sending 128-sample
  render quanta directly to YIN. Ordinary sung notes failed under the original short-window path.
- Microphone start/stop/retry is cancellation-safe. Captures release resources; ended/muted
  tracks, stalled callbacks and interrupted contexts are reported as capture problems.
- Challenge and round lifetimes own their timers and pitch handlers. Closing/backgrounding
  cancels unfinished work and scheduled synth audio; delayed callbacks cannot award hidden rewards.
- Silence and unavailable capture produce a no-score retry. Reference playback cannot remain
  active while singing is scored. Calibration has independent timeouts and does not invent range.
- Rhythm input begins after the full count-in and reference pattern; incomplete patterns cannot
  pass simply by supplying a few accurate intervals.
- Building moves use a separate preview. Confirm/cancel preserves the actual saved object.
  Placement rays and the player now follow the rendered terrain rather than a different height.
- Blueprints remain reusable. Free placed copies no longer generate shards when removed.
- Touch input resets on interruption, begins on the initial joystick touch, and respects overlays.
  Initial camera/height are corrected; narrow-screen toolbar and octave buttons no longer overlap.
- Blocked storage cannot crash startup; malformed entries are handled without discarding valid
  progress. Saving failure is visibly reported. A failed graphics/module boot offers Reload,
  not an inert Play button.

## Verification boundary

Executed on November 8, 2026: original 49 tests; expanded `npm test` **114/114 passing**;
production Vite build; syntax/diff checks. The expanded suite covers synthetic DSP, mocked
microphone/UI/output-playback lifecycles, input/storage and headless Three.js scene-graph/raycasts.
Audio readiness also has explicit retry gates: a suspended output cannot silently count as
having played a reference, and a stalled audio clock cannot enable singing/tapping early.

The actual managed Chrome browser loaded the title and exposed a graphics limitation:
`WebGL context could not be created`, with `GL_VENDOR/GL_RENDERER = Disabled`.
The new visible startup-error/reload state was verified in that browser. **This is not a
successful 3D playthrough.** No renderer substitution or fake gameplay result was used.

Still unverified: real iPhone Safari rendering/touch/camera feel/frame rate, live sung-pitch
accuracy, real device permission prompts, output sound quality and a full playable save/reload cycle.
Synthetic audio and mock browser lifecycles must not be described as real-device passes.

## Next acceptance check — existing game only

Open the private HTTPS playtest directly in Safari while signed in as its owner. Tap Play,
close the welcome panel, move toward a glowing shrine, and check the four existing challenge
types. For singing, choose comfortable calibration notes first; never push to match a target.
Complete two singing challenges without refreshing, try a denial/retry or background/return,
then verify the microphone stops when Done/close is tapped. Catch a creature, place/move/cancel
a building, reload, and verify collection/buildings remain. Report device and actual outcomes.

Do not start the historical enhancement recommendations below without Jason's next approval.

---

# Original Vibe Build v1 Handoff (historical report, preserved)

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

## Vibe playtest-fix branch (vibe/iphone-playtest-fixes-08d041)

Addressed Jason's iPhone playtest feedback in 4 commits on top of 43e3a7c:
1. `9d4eed0` pure note-ID logic module + assisted-success stat.
2. `067c96a` note-ID UX: immediate visible answer feedback, verdict panel with
   answer reveal + picked-vs-target comparison + explicit Next button, replay
   button relabelled (no more "N left" ambiguity), guided hints (12→4→2) vs
   unaided mode, auto-advance timers lengthened with Next override.
3. `a9dec5c` rhythm notation view: pure notation model + SVG single-line staff
   (4/4, noteheads/rests/barlines), playback-synced highlighting, tap highlighting.
4. `7092ec7` navigation: tap-to-travel with marker + stuck detection, glowing
   shrine trails, light pillars + beacons, HUD compass, wider 5.5m interact
   radius, camera settles behind avatar when idle.

Tests: 147/147 pass (`npm test`), `vite build` OK. **Still untested: real
browser render and live iPhone Safari/microphone** — no browser exists in the
build sandbox; DOM-mock lifecycle tests are the closest proxy.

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
