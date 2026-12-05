# 🎵 Pitchlings

A musical creature-collecting game for the browser (desktop + iPhone), set in a small 3D music
world. Players walk its paths to activity stations, practise freely, and win each challenge to
befriend a creature that embodies a real music concept — pitch, intervals, rhythm, tempo, meter,
harmony, keys, scales, modes, dynamics — then write songs their creatures perform.
What they learn also unlocks decorations for their own Home Settlement garden.

Teach by doing: discover → experiment → succeed → understand → apply.

## Current source and scope

The authoritative source is [moonj74-glitch/pitchlings](https://github.com/moonj74-glitch/pitchlings).
Main is v0.1.1 (ChatGPT's bounded repair of Vibe's original build). Claude Code's working branch
`claude/adoring-bell-qnl0a6` carries Vibe's reviewed playtest work, the music-theory activities and
the complete activity park (PITCHLINGS PREDEPLOYv3); it is **not merged** yet. See `HANDOFF.md`
for the finite activity inventory and verification. The four original creatures and challenge
types are kept.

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
npm test             # node --test: 274 tests — park catalogue, awards, backup, game rules, theory, DSP, lifecycle, UI
npm run check        # tests + production build + static-output check (scripts/verify-dist.mjs)
```

`tests/park.test.js` checks the catalogue (every creature hosted, six groupings, all activities),
location migration, once-only awards and backup validation; `tests/parkGames.test.js` checks every
game's rules. `tests/settlement.test.js` checks
the garden rules and the migration of old world-coordinate buildings. `tests/theory.test.js` checks
spelled chords, key signatures for all 15 keys, the circle of fifths and Roman numerals.
Unit tests also cover pitch math, YIN pitch detection on synthesized signals, rhythm scoring,
saves, rewards, difficulty and challenge lifecycles. **These are not a real iPhone or live
microphone test** — see HANDOFF.md.

## How to play (mobile-first)

- **First time:** Penta, a star-shaped creature, meets you at the plaza and leads you to its bells
  (walk yourself, or tap **Walk with Penta**; **Skip** is always there). Your first echo earns 10 ⭐;
  win Penta's challenge and Penta walks with you. A free Flower Patch waits in your garden.
- **The world:** a small 3D island. From Tonic Plaza, paths lead to Pitch Grove (west), Rhythm
  Valley (east), Harmony Highlands (north, through the gate), Scale Caverns and Composition Kingdom
  (south-west and south-east) and your Home garden (south). Each region has its own ground colour
  and scenery (mushrooms, drums, columns, crystals, pennants, sunflowers).
- **It is alive:** creatures turn to you and play their tune as you come near (in a different key
  every time), you hear your footsteps and a soft breeze, and a new friend celebrates. A befriended
  creature walks behind you; choose which one in 📖 Creatures → **Walk with me**. The world goes
  silent whenever an activity is open, so nothing can give an answer away.
- **Walking:** drag anywhere on the screen like a joystick, or use the arrow keys / WASD. The avatar
  stays on the paths. When you stop where paths meet, a button for each way appears at the edge of
  the screen it leads to; it also stops at every station until you let go. Tap a station or a spot
  near a path to walk there.
- **🎪 The Bandstand** (beside the plaza): stop at the plaza and pick one of your saved songs
  from 🎼 Creature Composer; your creatures climb onto the stage and play it (the tune creature,
  the chord creature, and up to two more friends dancing), then take a bow. Walking off, opening
  any panel or **⏹ Stop** ends it at once. Like every tune in the world it plays in a new key each time.
- **Your garden in the world:** what you place on the 🏡 garden screen also stands on the fenced
  plot by the path to My Garden, as small 3D pieces.
- **Stations:** stand at one to see what it teaches, **▶ Play** (or Enter) and **🔊 Hear it**.
  Activities open as panels; closing one leaves you exactly where you were.
- **Bottom bar:** 🧭 Places (every activity — choose one and you walk there) · 📖 Creatures ·
  🏡 Garden (walks you home). Without WebGL the game falls back to the earlier park menus.
- **Note Names:** tap a note name and an octave (they only select — the line under them says
  "Your answer: C4"), then **✔ Check answer**. The verdict says Correct or Incorrect.
- **Every park game** has **🧭 Practice** (unscored, hints) and **🏆 Challenge** (3–5 rounds). A
  first visit to a one-game station starts a practice round straight away; the challenge is one tap
  from any practice result. Each round opens with one short line (the rest folds away under **How it
  works**), waits for you, says right or wrong, lets you compare by ear, and narrows hints on a miss;
  hinted wins are recorded separately. Winning (60 %+) befriends the creature once.
- **🗣️ Read aloud** (top bar, off until you turn it on) speaks instructions and results with the
  device's own voice. Nothing is sent anywhere. It stops when the microphone listens.
- **⭐ Stars:** each challenge won earns a star, up to three per game (the level rises with the
  first two). Station cards, game cards and 🧭 Places show how many you have.
- **🎶 Mixed jam** (top of 🧭 Places, once you have won two games): five quick rounds drawn from
  the games you have won, at your level in each. It pays a few stars once per jam and keeps your best.
- **Install it:** in Safari, Share → Add to Home Screen. It opens full screen and plays offline;
  progress stays on the device.
- **Pitch Grove:** Note Names, Starfall Landing (intervals, octave; Tritone Rift), Tuning Garden
  (cents), Chorus of Echoes (echo a call; weave a second voice), Sing It Back, Memory Stone.
- **Rhythm Valley:** Rhythm Tap-Back, Tempo Track (keep the beat; Allegro/Adagio dial), Meter March
  (strong beats; split the beat), Off-Beat Hop (the “and”; syncopated patterns), Pickup Path,
  Two-Hand Drums (2 against 3).
- **Harmony Highlands:** Chord Workshop, Homecoming (tonic; chord changes; key change; Picardy
  third), Harmony Hall, Circle of Fifths. **Scale Caverns:** Crystal Stairs, Mode Lanterns.
- **Composition Kingdom:** Creature Composer (write a tune and chords, creatures perform, save and
  edit up to 8 songs) and Dynamics Stage (loud/soft fader; staccato and legato).
- **⚙️ Settings:** sound, microphone and singing range, **🎧 tap timing** (tap along for ten seconds
  so headphone delay does not make rhythm games unfair), how cents work, Note Names mode, and
  **backup**: save a backup file or copy its text, restore from a file or pasted text (an invalid
  backup never touches your progress; a restore keeps a copy of what it replaced).

## Project layout

Presentation and game logic are separate: `src/art` and `src/shell` draw and handle taps;
`src/game`, `src/park`, `src/core` and `src/audio` hold the rules. Changing the art cannot break
the learning.

```
index.html            UI shell (map, settlement, HUD, overlays)
styles.css            all styling (mobile-first, safe-area aware, reduced-motion aware)
server.js             zero-dep static server (serves dist/ if built)
src/
  main.js             wires the music engine to the 3D world (park view = no-WebGL fallback)
  world/paths.js      pure: the path network, constrained walking, junction choices, routes
  world/scene.js      three.js island, paths, fences, planting, landmarks (incl. the Bandstand), stations, signs
  world/garden3d.js   the garden plot in the world: 3D models of the garden pieces, merged per material
  world/creature3d.js modelled 3D creatures from each creature's look
  world/worldView.js  renderer, avatar, follow camera, input, station prompt, direction buttons
  world/worldAudio.js world sound on its own channel (bed, footsteps, creature tunes, fanfare, Bandstand concerts)
  world/follow.js     pure: the first-time guide's route and the walking companion's trail
  world/portraits.js  pictures of the 3D creatures for cards and panels
  ui/speech.js        read-aloud (Web Speech API, on-device)
  offline.js          registers the offline worker (built from sw-template.js by vite.config.js)
e2e/                  browser checks (Playwright): npm run e2e — see e2e/README.md
public/               home-screen manifest and icons
  park/catalog.js     pure: zones -> activities -> modes (the finite inventory), location migration
  park/progress.js    pure: once-only awards, practice stats, theory-goal creatures, songs
  park/backup.js      pure: backup export/import validation and safe restore
  park/gameHost.js    shared Practice -> Challenge -> results host for the park games
  park/games/         the 12 game engines + logic.js (pure rules) + kit.js (pads, bells, timing)
  park/composer.js    Creature Composer
  park/songs.js       pure: the player's songs as timed notes, chords and beats; who plays at the Bandstand
  park/demos.js       creature and activity sound demonstrations
  park/settings.js    settings + backup screen
  map/places.js       legacy: illustrated-map places, kept to migrate older saved locations
  art/chunky.js       pure SVG: chunky creatures, musical props, zone landmarks
  art/landmarks.js, art/items.js   garden cottage and decorations
  shell/              DOM presentation: parkView (park, zones, activity list), settlementView, overlays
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

All code, art and tunes are original (hand-written SVG/CSS and modelled-in-code 3D, synthesized sound). One runtime library: three.js (MIT) for the 3D world.
