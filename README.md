# 🎵 Pitchlings

A musical creature-collecting and building adventure for the browser (desktop + iPhone).
Players travel guided trails on a small 3D island, meet creatures that each embody a real
music concept, complete **real** musical challenges (note identification, singing, rhythm),
and build chords, progressions and keys in three hands-on music-theory places. What they
learn unlocks things for their own settlement at the Home Plot.

Teach by doing: discover → experiment → succeed → understand → apply.

## Current source and scope

The authoritative source is [moonj74-glitch/pitchlings](https://github.com/moonj74-glitch/pitchlings).
Main is v0.1.1 (ChatGPT's bounded repair of Vibe's original build). Claude Code's working branch
`claude/adoring-bell-qnl0a6` carries Vibe's playtest PR, its review and repairs, guided-trail
navigation and the music-theory activities; it is **not merged** yet. See `HANDOFF.md`.
The four original creatures and challenge types are kept. Other review ideas stay on hold
until Jason approves them.

The `.openai/hosting.json` manifest identifies the private HTTPS playtest deployment.
The hosting repository is a deployment mirror; continue development in the GitHub repository.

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
npm test             # node --test: 218 tests — theory, staff, workshop, harmony, circle, trails, DSP, lifecycle, UI
```

`tests/trails.test.js` builds the real island headlessly and checks that every stop is reachable
from every other stop strictly along obstacle-free trails. `tests/theory.test.js` checks spelled
chords, key signatures for all 15 keys, the circle of fifths and Roman numerals.

Unit tests cover: note↔frequency↔name math (all 12 chromatic pitch classes, sharp/flat
naming, cents), YIN pitch detection on synthesized signals (sine/voice-like/noise,
octave-error checks, noise rejection), rhythm scoring (IOI-based, latency-cancelling),
persistence save/load/migration, rarity/reward rolls, adaptive difficulty, and creature
data integrity. The repair pass also tests actual worklet code with synthetic render
quanta, mocked capture/UI lifecycles, input reset, building movement and terrain raycasts.
**These are not a full browser playthrough or a real iPhone microphone test** — see HANDOFF.md.

## How to play (mobile-first)

- **Getting around:** no joystick and no camera to steer. The trail bar at the bottom lists every
  place: ⛲ Tonic Plaza, the four creature shrines, 🎹 Chord Workshop, 🏛️ Harmony Hall,
  🔭 Circle of Fifths and 🏠 Home Plot. Tap one and you walk there along the trail (a few seconds);
  tap it again to arrive at once. Tapping a place in the scene does the same. The camera keeps one
  fixed angle and simply follows. Your current place is saved.
- **Starting things:** the card above the trail bar shows where you are and one big button for
  that place's activity. Chips only travel; they never start an activity by accident.
- **Creature challenges:** note ID (🧭 Guided practice with 12 → 4 → 2 hints, or 🎯 Test myself),
  rhythm tap-back with a synchronised rhythm staff, singing and sing-from-memory (microphone).
- **🎹 Chord Workshop:** start from a chord you hear and change its actual notes — raise, lower or
  remove a note, or tap a piano key to add one. Every change plays immediately, renames the chord,
  and marks exactly what changed on the keyboard and a treble staff. 16 transformations in four
  tiers (major/minor/5 → sus and sevenths → diminished/augmented → colour chords) on any root.
  A wrong turn is just another chord to hear and compare.
- **🏛️ Harmony Hall:** the seven chords of a key by Roman numeral (and why I is upper-case, ii
  lower-case, vii° diminished), chord positions with Root, Bass, Position and Function shown
  separately, and a progression builder with presets, substitutions and named cadences.
- **🔭 Circle of Fifths:** pick a key to see and hear its scale, key signature, relative minor,
  neighbouring keys, I–IV–V and diatonic chords. The key you pick carries into the Workshop and Hall.
- **I read music:** a switch in each theory activity hides explanations and opens advanced work.
- **🏠 Home Plot:** 🔨 walks you there and starts building; the camera frames the whole plot.
  Chord Chimes, the Seventh Tower, the Cadence Bridge and the Fifths Lantern are earned through
  the theory activities.

## Project layout

```
index.html            UI shell (HUD, overlays, panels)
styles.css            all styling (mobile-first, safe-area aware)
server.js             zero-dep static server (serves dist/ if built)
src/
  main.js             boot, game loop, shrine interaction, mic/build wiring
  core/
    notes.js          pure music math (midi/freq/names/cents/scales/chords)
    theory.js         pure SPELLED theory: notes, intervals, chords, keys, circle, numerals
    rng.js            seedable RNG (mulberry32)
    storage.js        save/load/migrate (localStorage, injectable backend)
  audio/
    engine.js         WebAudio synth engine + instruments (piano/flute/bell/pluck/voice/click)
    pitchDetect.js    pure YIN pitch detection + smoothing + browser MicPitchTracker
  game/
    data/creatures.js data-driven creature definitions (add entries to extend)
    data/buildables.js placeable building items
    challenges.js     note-ID, rhythm tap-back, sing-match, sing-from-memory runners
    workshop.js       pure Chord Workshop model: edits, naming, diffs, quests, rewards
    harmony.js        pure Harmony Hall model: numerals, positions, cadences, substitutions
    circle.js         pure circle-of-fifths relations and key-visit rewards
    staff.js          pure treble-staff SVG renderer (key signatures, chords, accidentals)
    noteId.js         pure note-ID logic: answer check, guided hints, verdict/interval text
    notation.js       pure rhythm notation model (values, beams, ties, rests) + SVG renderer
    rhythm.js         pure rhythm scoring + pattern generation
    rewards.js        rarity rolls, resource awards, achievements
    stats.js          per-challenge stats + adaptive difficulty
    building.js       place / move / remove / persist decorations
  world/
    world.js          island, water, sky, vegetation, shrines, home plot, obstacles
    creatureMesh.js   procedural creature meshes + concept-expressive animations
    navigation.js     pure island layout, trail graph, trail-only routing, nearest stop
    stops.js          the places you can travel to (trail bar data)
    player.js         avatar walking routes + fixed-angle follow camera
  ui/ui.js            HUD, collection book/encyclopedia, mic dialog, piano fallback
  ui/piano.js         playable keyboard component (real buttons, spoken names)
  ui/theory/          Chord Workshop, Harmony Hall, Circle of Fifths screens + shared host
tests/                node:test unit tests for all pure modules
```

## Privacy

Microphone audio is processed locally in the browser (YIN pitch detection on-device).
Nothing is recorded, stored, uploaded, or shared. No accounts, no purchases, no ads.

## License / assets

All code and procedural art are original. Built with [three.js](https://threejs.org) (MIT).
