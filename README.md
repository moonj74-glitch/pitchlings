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
npm test             # node --test: 147 tests — music, DSP, lifecycle, UI, scene, navigation, notation
```

Unit tests cover: note↔frequency↔name math (all 12 chromatic pitch classes, sharp/flat
naming, cents), YIN pitch detection on synthesized signals (sine/voice-like/noise,
octave-error checks, noise rejection), rhythm scoring (IOI-based, latency-cancelling),
persistence save/load/migration, rarity/reward rolls, adaptive difficulty, and creature
data integrity. The repair pass also tests actual worklet code with synthetic render
quanta, mocked capture/UI lifecycles, input reset, building movement and terrain raycasts.
**These are not a full browser playthrough or a real iPhone microphone test** — see HANDOFF.md.

## Controls (mobile-friendly)

- Move: **WASD / arrow keys**, the on-screen **joystick**, or **tap the ground** to walk there automatically.
- The **➤ compass** at the top points to the nearest shrine (with distance). Glowing trails lead from the fountain to every shrine.
- Camera: **drag** to orbit; it settles behind you automatically; tap 🎥 to reset.
- Note challenges have two modes: **🧭 Guided practice** (3 tries, choices narrow 12→4→2, assisted wins count half) and **🎯 Test myself** (one try, no hints — the unaided assessment).
- Rhythm challenges show a synchronized **single-line notation staff** (noteheads/rests, 4/4) that highlights during playback; the round measures timing only, not pitch.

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
    rhythm.js         pure rhythm scoring + pattern generation
    rewards.js        rarity rolls, resource awards, achievements
    stats.js          per-challenge stats + adaptive difficulty
    building.js       place / move / remove / persist decorations
  world/
    world.js          island, water, sky, vegetation, shrines, home plot, obstacles
    creatureMesh.js   procedural creature meshes + concept-expressive animations
    player.js         avatar, movement, collision, follow camera (+reset)
    input.js          keyboard + touch joystick + camera drag
  ui/ui.js            HUD, collection book/encyclopedia, mic dialog, piano fallback
tests/                node:test unit tests for all pure modules
```

## Privacy

Microphone audio is processed locally in the browser (YIN pitch detection on-device).
Nothing is recorded, stored, uploaded, or shared. No accounts, no purchases, no ads.

## License / assets

All code and procedural art are original. Built with [three.js](https://threejs.org) (MIT).
