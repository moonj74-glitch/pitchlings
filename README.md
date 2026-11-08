# 🎵 Pitchlings

A 3D musical creature-collecting adventure for the browser (desktop + iPhone).
Players explore a magical island, meet creatures that each embody a real music-theory
concept, and complete **real** musical challenges — note identification, microphone
singing, and rhythm — to earn creatures, resources, and building materials.

Teach by doing: discover → experiment → succeed → understand → apply.

## Current source and scope

The authoritative source is [moonj74-glitch/pitchlings](https://github.com/moonj74-glitch/pitchlings).
Version 0.1.1 is ChatGPT's bounded repair of Vibe's original build, not a replacement.
The original island, four catchable creatures and four challenge types are retained.
New minigames, creatures and composition ideas from the independent reviews are on hold
until Jason discusses and approves them. See `HANDOFF.md` for repairs and verification limits.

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
npm test             # node --test: 178 tests — music, DSP, lifecycle, UI, scene, navigation, notation
```

`tests/trails.test.js` builds the real island headlessly and checks that every shrine,
the Home Plot and the fountain are reachable along obstacle-free routes.

Unit tests cover: note↔frequency↔name math (all 12 chromatic pitch classes, sharp/flat
naming, cents), YIN pitch detection on synthesized signals (sine/voice-like/noise,
octave-error checks, noise rejection), rhythm scoring (IOI-based, latency-cancelling),
persistence save/load/migration, rarity/reward rolls, adaptive difficulty, and creature
data integrity. The repair pass also tests actual worklet code with synthetic render
quanta, mocked capture/UI lifecycles, input reset, building movement and terrain raycasts.
**These are not a full browser playthrough or a real iPhone microphone test** — see HANDOFF.md.

## Controls (mobile-friendly)

- Move: **WASD / arrow keys**, the on-screen **joystick**, or **tap the ground** to walk there.
  Tapping on or beside a shrine walks to it. Walks go straight when clear, otherwise along the trails.
- The **➤ compass** points to the nearest shrine you haven't befriended yet. **Tap it** for the
  Go-to menu (four shrines, 🏠 Home Plot, ⛲ Fountain) and you walk there along the glowing trail.
  Joystick or keys take over at any time.
- Camera: follows behind you while you move; **drag** to look around (it stays put until you
  walk again); tap 🎥 to reset.
- Building: 🔨 walks you into the 🏠 Home Plot; pick an item from the strip and tap inside the fence.
- Note challenges: **🧭 Guided practice** (3 tries; wrong answers narrow the choices 12 → 4 → 2,
  the answer always among them) or **🎯 Test myself** (one try, all 12 choices, no hints). The mode is
  fixed for the whole challenge once you answer. Every round ends with the answer, your pick, how far
  apart they were, buttons to hear both, and a Next round / See results button. Hinted wins are
  recorded separately and do not raise difficulty.
- Rhythm challenges show the pattern on a **single-line percussion staff** (4/4, proper note values,
  beams and ties) that lights each note as its click sounds and turns green as you tap it back.
  It is rhythm notation only, not pitched staff reading.

## Project layout

```
index.html            UI shell (HUD, overlays, panels)
styles.css            all styling (mobile-first, safe-area aware)
server.js             zero-dep static server (serves dist/ if built)
src/
  main.js             boot, game loop, shrine interaction, mic/build wiring
  core/
    notes.js          pure music math (midi/freq/names/cents/scales/chords)
    rng.js            seedable RNG (mulberry32)
    storage.js        save/load/migrate (localStorage, injectable backend)
  audio/
    engine.js         WebAudio synth engine + instruments (piano/flute/bell/pluck/voice/click)
    pitchDetect.js    pure YIN pitch detection + smoothing + browser MicPitchTracker
  game/
    data/creatures.js data-driven creature definitions (add entries to extend)
    data/buildables.js placeable building items
    challenges.js     note-ID, rhythm tap-back, sing-match, sing-from-memory runners
    noteId.js         pure note-ID logic: answer check, guided hints, verdict/interval text
    notation.js       pure rhythm notation model (values, beams, ties, rests) + SVG renderer
    rhythm.js         pure rhythm scoring + pattern generation
    rewards.js        rarity rolls, resource awards, achievements
    stats.js          per-challenge stats + adaptive difficulty
    building.js       place / move / remove / persist decorations
  world/
    world.js          island, water, sky, vegetation, shrines, home plot, obstacles
    creatureMesh.js   procedural creature meshes + concept-expressive animations
    navigation.js     pure island layout, trail graph, route planning (straight or via trails)
    player.js         avatar, movement, collision, route following, follow camera (+reset)
    input.js          keyboard + touch joystick + camera drag
  ui/ui.js            HUD, collection book/encyclopedia, mic dialog, piano fallback
tests/                node:test unit tests for all pure modules
```

## Privacy

Microphone audio is processed locally in the browser (YIN pitch detection on-device).
Nothing is recorded, stored, uploaded, or shared. No accounts, no purchases, no ads.

## License / assets

All code and procedural art are original. Built with [three.js](https://threejs.org) (MIT).
