# 🎵 Pitchlings

A 3D musical creature-collecting adventure for the browser (desktop + iPhone).
Players explore a magical island, meet creatures that each embody a real music-theory
concept, and complete **real** musical challenges — note identification, microphone
singing, and rhythm — to earn creatures, resources, and building materials.

Teach by doing: discover → experiment → succeed → understand → apply.

## Run it

```bash
npm install
npm run build        # production build into dist/
npm run serve        # zero-dependency static server -> http://localhost:8080
# then open http://localhost:8080 in a browser (Chrome/Safari, desktop or phone).
# On a phone on the same Wi-Fi, use your computer's LAN IP instead of localhost.
```

Dev mode with hot reload: `npm run dev` (Vite).

**Note:** microphone features require a secure context — `localhost` counts as secure,
so `http://localhost:8080` works for mic testing on desktop. On an iPhone, use
`https://<your-host>` (or a tunnel during development) for getUserMedia to be allowed.

## Test

```bash
npm test             # node --test: 49 unit tests (pure music/DSP/game logic)
```

Unit tests cover: note↔frequency↔name math (all 12 chromatic pitch classes, sharp/flat
naming, cents), YIN pitch detection on synthesized signals (sine/voice-like/noise,
octave-error checks, noise rejection), rhythm scoring (IOI-based, latency-cancelling),
persistence save/load/migration, rarity/reward rolls, adaptive difficulty, and creature
data integrity. **Browser and real-device (iPhone mic) behavior is NOT covered by these
tests** — see HANDOFF.md.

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
