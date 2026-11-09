# 🎵 Pitchlings

A musical creature-collecting and building adventure for the browser (desktop + iPhone).
Players travel an illustrated storybook island by tapping places on the map, befriend creatures
that each embody a real music concept by completing **real** musical challenges (note
identification, singing, rhythm), and build chords, progressions and keys in three hands-on
music-theory places. What they learn unlocks decorations for their own Home Settlement.

Teach by doing: discover → experiment → succeed → understand → apply.

## Current source and scope

The authoritative source is [moonj74-glitch/pitchlings](https://github.com/moonj74-glitch/pitchlings).
Main is v0.1.1 (ChatGPT's bounded repair of Vibe's original build). Claude Code's working branch
`claude/adoring-bell-qnl0a6` carries Vibe's playtest and mobile-usability work (reviewed), the
music-theory activities and the illustrated 2.5D world that replaced the 3D island; it is
**not merged** yet. See `HANDOFF.md`. Vibe's next brief: `docs/VIBE_BRIEF.md`.
The four original creatures and challenge types are kept. Other review ideas stay on hold
until Jason approves them.

The `.openai/hosting.json` manifest identifies the private HTTPS playtest deployment.
The hosting repository is a deployment mirror; continue development in the GitHub repository.

## Deploy

Static site, no backend. See **`docs/DEPLOY_HANDOFF.md`** for the exact commit, build, output
directory (`dist/`), HTTPS/microphone notes, keeping it separate from the existing playtest, and
the smoke test.

## Run it

```bash
npm install
npm run build        # production build into dist/
npm run serve        # zero-dependency static server -> http://localhost:8080
# then open http://localhost:8080 on the same computer.
```

Dev mode with hot reload: `npm run dev` (Vite).

**Note:** microphone features require a secure context — `localhost` counts as secure,
so `http://localhost:8080` works for mic testing on desktop. On an iPhone, use the
private HTTPS playtest link directly in Safari, signed in as its owner. A computer's
plain-HTTP LAN address is not a secure microphone context. The included local server
binds to loopback by default; it is not automatically exposed to other devices.

## Test

```bash
npm test             # node --test: 253 tests — map, settlement, theory, staff, workshop, harmony, circle, DSP, lifecycle, UI
npm run check        # tests + production build + static-output check (scripts/verify-dist.mjs)
```

`tests/map.test.js` checks that every place reaches every other place along continuous winding
paths and that 3D-era saved locations map onto the new places. `tests/settlement.test.js` checks
the garden rules and the migration of old world-coordinate buildings. `tests/theory.test.js` checks
spelled chords, key signatures for all 15 keys, the circle of fifths and Roman numerals.
Unit tests also cover pitch math, YIN pitch detection on synthesized signals, rhythm scoring,
saves, rewards, difficulty and challenge lifecycles. **These are not a real iPhone or live
microphone test** — see HANDOFF.md.

## How to play (mobile-first)

- **The map:** an illustrated island — Home Settlement at the bottom, Pitch Grove and Rhythm Valley
  with the creature habitats, Chord Meadow's workshop, Harmony Heights, and the Circle of Fifths
  Observatory on Starlight Peak. Scroll the page; **tap any place** and your character travels there
  along the winding path (about a second; tap again to arrive at once). No joystick, no camera.
- **The place card** at the bottom says where you are; its one button starts that place's activity.
- **Creatures** sleep 💤 until you befriend them by completing their challenge; then they wake up on
  the map: note ID (🧭 Guided practice with 12 → 4 → 2 hints, or 🎯 Test myself), rhythm tap-back with
  a synchronised rhythm staff, singing and sing-from-memory (microphone).
- **🎹 Chord Workshop:** change a chord's actual notes and hear it become another chord, with the
  change marked on a keyboard and a treble staff. 16 transformations from simple to advanced.
- **🏛️ Harmony Hall:** Roman numerals in any key, chord positions (root, bass, inversion and
  function kept separate) and a progression builder with named cadences.
- **🔭 Circle of Fifths:** a key's scale, signature, relative minor, neighbours and chords; the key
  carries into the Workshop and Hall.
- **I read music:** a switch in each theory activity hides explanations and opens advanced work.
- **🏡 Home Settlement** (🔨 or the Home card): a floating isometric garden. Pick a decoration,
  tap a glowing spot; tap a placed one to move or remove it. Theory work unlocks Chord Chimes, the
  Seventh Tower, the Cadence Bridge and the Fifths Lantern.

## Project layout

Presentation and game logic are separate: `src/art` and `src/shell` draw and handle taps;
`src/game`, `src/core` and `src/audio` hold the rules. Changing the art cannot break the learning.

```
index.html            UI shell (map, settlement, HUD, overlays)
styles.css            all styling (mobile-first, safe-area aware, reduced-motion aware)
server.js             zero-dep static server (serves dist/ if built)
src/
  main.js             wires the music engine to the illustrated shell
  map/places.js       pure: places, regions, winding paths, routes, legacy location migration
  art/                pure SVG generators: mapScene, landmarks, creatures, items (settlement)
  shell/              DOM presentation: mapView (map, pins, travel, place card), settlementView
  core/
    notes.js          pure music math (midi/freq/names/cents/scales/chords)
    theory.js         pure SPELLED theory: notes, intervals, chords, keys, circle, numerals
    rng.js            seedable RNG (mulberry32)
    storage.js        save/load/migrate (localStorage, injectable backend)
  audio/
    engine.js         WebAudio synth engine + instruments (piano/flute/bell/pluck/voice/click)
    pitchDetect.js    pure YIN pitch detection + smoothing + browser MicPitchTracker
  game/
    data/creatures.js data-driven creature definitions
    data/buildables.js decorations (theory items carry an `unlock`)
    settlement.js     pure garden rules + migration of 3D-era placements
    challenges.js     note-ID, rhythm tap-back, sing-match, sing-from-memory runners
    workshop.js       pure Chord Workshop model
    harmony.js        pure Harmony Hall model
    circle.js         pure circle-of-fifths relations and key-visit rewards
    staff.js          pure treble-staff SVG renderer
    noteId.js         pure note-ID logic
    notation.js       pure rhythm notation model + SVG renderer
    rhythm.js         pure rhythm scoring + pattern generation
    rewards.js, stats.js
  ui/ui.js            HUD, collection book, mic dialog, piano fallback
  ui/piano.js         playable keyboard component
  ui/theory/          Chord Workshop, Harmony Hall, Circle of Fifths screens + shared host
tests/                node:test unit tests
docs/VIBE_BRIEF.md    scope and rules for Vibe's visual-polish branch
```

## Privacy

Microphone audio is processed locally in the browser (YIN pitch detection on-device).
Nothing is recorded, stored, uploaded, or shared. No accounts, no purchases, no ads.

## License / assets

All code and art are original (hand-written SVG/CSS). No third-party runtime libraries.
