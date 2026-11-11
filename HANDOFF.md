# Pitchlings — complete activity park (PITCHLINGS PREDEPLOYv3 build, IN PROGRESS)

Date: November 11, 2026. Branch `claude/adoring-bell-qnl0a6`. Started from `9e4d529` (code `e04b53b`,
v0.3.0). Main unchanged at `43e3a7c`; PR #1 untouched; nothing deployed; existing playtest untouched.

**Continuation record (update at every milestone).**

- **M1 done:** the illustrated night map is replaced by a compact daytime music park in the Little
  Doctors style (chunky shaded SVG creatures and landmarks, white cards, teal/coral/yellow). Park view
  = six big zone entrances on short paths (Pitch Grove, Rhythm Valley, Harmony Highlands, Scale
  Caverns, Composition Kingdom, Home Settlement); zone view = large activity stations (creature +
  teaching line + ▶ Play + 🔊 Hear it); an always-visible dock (Park · All activities · Creatures ·
  Garden; a left rail on landscape phones); Continue button; ⚙️ Settings with backup export/import.
  Travel is a 0.3 s hop, skipped by any tap/key, instant with reduced motion.
  Verified in headless Chromium: Note Names → 5 rounds → Arpeggio befriended + stars → Back to the
  park (zone view, Arpeggio awake) → full restart keeps it.
- **Data:** `src/park/catalog.js` (zones → activities → modes, the finite inventory),
  `src/park/progress.js` (once-only awards per run id, practice separate, theory-goal creatures),
  `src/park/backup.js`. Save gains `games`, `park`, `compositions` (sanitised in `migrate`).
  `state.location` now holds a zone id; `zoneForLocation()` maps map/3D-era ids.
- **Creatures:** all 23 defined and hosted by a mode (4 originals, Crescendo/Syncopation/Octave/
  Tonic, Syncopuff/Dorian Grayfox/Picardy Tortoise/Anacrusis Ant, and the 11 former FUTURE_CONCEPTS).
- **M2 done (code):** 12 game engines in `src/park/games/*` (21 game modes) on a shared host
  (`gameHost.js`: Practice first → optional Challenge → results; once-only awards), and the
  Creature Composer (`composer.js`). Pure rules in `games/logic.js` (unit-tested). Each game calls
  `r.probe()` with its round's answer — a no-op unless an automated test installs
  `window.__pitchlingsProbe`. Smoke pass: every mode opens in practice and challenge without errors.
- **Next (M3):** browser win-through of every mode, inventory table, restart/duplicate/backup checks.

---

# Pitchlings — deployment-ready checkpoint (PITCHLINGS PREDEPLOYv1)

Date: November 9, 2026. Branch `claude/adoring-bell-qnl0a6`, verified code commit `e04b53b`.
Main unchanged at `43e3a7c`; draft PR #1 left open and unmerged; nothing deployed.
**Deployment instructions: `docs/DEPLOY_HANDOFF.md`.**

- Browser acceptance (headless Chromium, 5 screen sizes, full journey, 18 functional checks)
  found and fixed: collapsed Workshop quest list and squashed rhythm staff at 320 px; settlement
  opening on the cottage only on short phones; overlays not behaving as dialogs (focus, inert
  background, Escape); map animation load (30 fps at 6× CPU throttle → 60; paused under panels).
- Added `npm run check` (tests + build + `scripts/verify-dist.mjs` static-output check).
- `npm test` 253/253; build 4 files, ~201 kB; no backend; relative paths; HTTPS for the mic.
- No new work handed to Vibe: its polish is integrated and nothing needed a separate review.
- Remaining: real-iPhone Safari test (not done by anyone yet); garden tile-size judgement.

---

# Pitchlings — Vibe's polish integrated (PITCHLINGS VIBEPOLISHv3, preserved)

Date: November 9, 2026. Branch `claude/adoring-bell-qnl0a6`. Main unchanged at `43e3a7c`; nothing deployed.

- **PR #3** (`vibe/visual-polish-08d041`, head `244e35f`) reviewed and merged with a normal merge
  commit (`601d41b`). All changes were inside Vibe's brief; music engine, save format and place ids
  untouched. Accepted: filter-free region glows and overlays, creature personality animations,
  befriending celebration, collection portraits, 96 × 48 px garden tiles with nearest-tile taps
  and a drag guard, iPhone SE / iPad / reduced-motion layout, 23 tests.
- **Review fixes (this commit):**
  - garden clicks without a recorded pointer-down (VoiceOver, Switch Control, scripted activation)
    were silently ignored, and a cancelled scroll left a stale pointer-down that could reject the next
    real tap; now only a positively seen drag or long press is rejected (`acceptClick`, tested);
  - the travel sparkle added one element every frame and drew over the avatar; now about 14 per
    second, behind the avatar;
  - the garden is wider than a phone at the new tile size and opened at its left edge, hiding the
    cottage; it now opens centred;
  - creature shadows rendered as black blobs in the collection book and place card (my earlier bug),
    and portraits disappeared on swatches of their own body colour; both fixed.
- **Verification:** `npm test` 251/251, `npm run build` passes. Real headless Chromium at 390 × 844:
  full journey with an old 3D-era save (travel, skip, befriend Arpeggio through five note-ID rounds,
  Workshop in the saved key, settlement place/move/remove, reload identical); real finger tap places
  on a 96 × 48 px tile; Arpeggio gets the `celebrate` burst after befriending; collection shows three
  SVG portraits; rhythm, singing (fake mic released on close), Hall, Observatory open; no page errors.
- **Decision for Jason's iPhone test:** Vibe's bigger garden tiles are much better tap targets but
  make the garden wider than a phone, so its outer corners need a short sideways swipe. If that
  feels fiddly, the alternative is smaller tiles that fit the screen.

---

# Pitchlings — illustrated storybook world (PITCHLINGS VISUALv2, preserved)

Date: November 9, 2026. Branch `claude/adoring-bell-qnl0a6`. **Not merged; nothing deployed.**
Main is unchanged at `43e3a7c`.

## What changed

| Commit | Work |
| --- | --- |
| `a9fc99a` (fast-forward) | Vibe's `vibe/mobile-usability-08d041` merged after review: 44 px targets, scrolling piano strip, readable staff widths, reload/recovery tests. |
| `7fb5d0d` | Review fix to Vibe's piano: a touch plays on lift without movement, so scrolling the strip never adds or removes a Workshop note. |
| `346dd2a` | **The 3D island is gone.** Illustrated 2.5D storybook map (HTML/CSS/SVG, no engine), tap a place to travel along winding paths, place card with one start button, creatures that sleep until befriended, isometric Home Settlement with migration. three.js removed (app JS 655 kB → 159 kB). |
| (this commit) | Avatar stands beside a place instead of covering its creature; docs and Vibe's brief. |

Presentation and logic are separate: `src/map` (pure places/paths/routes), `src/art` (pure SVG),
`src/shell` (DOM). The music engine (`src/game`, `src/core`, `src/audio`, `src/ui/theory`) was not
changed except the save sanitiser below. Removed with the 3D world (still in Git history):
`src/world/*`, `src/game/building.js`, and their tests.

## Save migration (documented)

- **Location:** 3D-era trail stops map to places — `plaza`/`plot` → `settlement`, `shrine-0..3` →
  `arpeggio`, `staccato`, `legato`, `fermata`, `circle` → `observatory`; unknown → `settlement`.
- **Buildings** (`src/game/settlement.js`, `migratePlacements`): each `{ id, itemId, x, z, rotY }`
  gains `cell: [col, row]` on a 7 × 7 garden. Inside the old Home Plot fence (centre −18, 20;
  16 × 14 m) → same relative cell; anywhere else → nearest free cell to the clamped position;
  collisions → nearest free cell; board full → `stored: true` (shown in the tray, placeable later).
  Nothing is deleted; original `x`, `z`, `rotY` stay in the save. Running it twice changes nothing.
- **Storage fix:** the loader used to drop any placement without `x`/`z`; grid placements and
  stored items now survive reload (found in a browser run, regression-tested).

## Verification

- `npm test` **227/227**; `npm run build` passes.
- New tests: `map` (every place to every place on continuous winding paths, routes symmetric,
  paths wind and stay on the page, travel timing, legacy locations), `settlement` (migration of
  inside/outside/colliding/overflowing placements, idempotent, economy, move/remove, locks, draw
  order, save/reload of grid placements), updated `mobileReliability` and `uiTargets`.
- **Real browser: headless Chromium, 390 × 844 touch (and 844 × 390), desktop Linux:**
  - an old 3D-era save loads at the right place, with buildings on sensible tiles;
  - tap-to-travel animates along the path (second tap arrives in under 50 ms);
  - Arpeggio befriended through five note-ID rounds wakes up on the map and in the card;
  - the Chord Workshop opens in the saved key; rhythm notation lights during playback;
  - the fake-mic singing challenge releases the mic on close;
  - Harmony Hall, the Observatory and the collection book open;
  - the settlement places a decoration by a real finger tap, then moves and removes;
  - back on the map the garden shows the decorations; reload keeps location, creatures, placements,
    shards, stats and theory progress exactly;
  - no page errors.
  - Found and fixed in these runs: pins offset from landmarks, solid observatory ring, HUD covering
    the settlement's Map button, decorations lost on reload, settlement sky seam, avatar covering
    creatures.

## Still unverified / limitations

- Nothing on a real iPhone yet: Safari rendering, animation smoothness, scrolling feel, tap accuracy.
- Settlement tiles are about 52 × 26 px on a 390 px phone (below the 44 px guideline); taps work
  because tiles touch, but Vibe's brief asks for a better touch target.
- One SVG blur filter (region glows) may cost frames on older iPhones; brief asks Vibe to measure.
- The collection book still uses emoji swatches, not the new creature drawings.
- Only the four catchable creatures have bespoke drawings; future creatures fall back to a blob.

## Collaboration

Vibe's brief: `docs/VIBE_BRIEF.md` (branch `vibe/visual-polish-08d041`; owns `src/art`,
`src/shell`, the ILLUSTRATED WORLD CSS; not the music engine or save format). Claude reviews and
merges Vibe's branch into this one. Until then Claude will not edit `src/art`, `src/shell` or that
CSS section, to avoid conflicts.

## Next step

Jason's look on an iPhone after a private deploy, Vibe's polish branch, then (if approved) the
creature drawings in the collection book and creatures performing progressions at the settlement.

---

# Pitchlings — guided trails and interactive music theory (PITCHLINGS CLAUDEv2, preserved)

> Superseded for presentation: the 3D island, trail bar and fixed camera described below were
> replaced by the illustrated map in `346dd2a`. The music-theory activities stand unchanged.

Date: November 9, 2026. Branch `claude/adoring-bell-qnl0a6`, continuing from `2a44aeb`.
**Not merged; nothing deployed.** Main is unchanged at `43e3a7c`.

## What changed, in the order built

| Commit | Work |
| --- | --- |
| `f797c8f` | **Guided trails replace free-roam.** Joystick, keyboard movement, camera drag/orbit, compass/Go menu, camera-reset button and `src/world/input.js` removed. Trail bar of named stops; one tap walks there along the trail (13 m/s), a second tap arrives at once; a stop card holds the one button that starts that stop's activity. Fixed-angle follow camera (never rotates); frames the whole Home Plot when building. Strict trail-only routing. Three new pavilions. Saved `location`. |
| `05d78cb` | **Theory core.** Spelled notes/intervals/chords/keys (`src/core/theory.js`), treble-staff renderer (`src/game/staff.js`), piano component, `theory` save record with migration, four theory-earned buildables. |
| `9148f3c` | **Chord Workshop.** Raise/lower/remove/add real notes, live sound, renaming, change marking on tiles + piano + staff, 16 tiered transformations, discoveries, Chord Book, hints, rewards. |
| `20aa1e8` | **Harmony Hall.** Seven diatonic chords by numeral with the stacked-thirds reason for case, 7ths, positions with Root/Bass/Position/Function kept separate, progression builder with presets, substitutions and cadences. |
| `0eca0f9` | **Circle of Fifths.** Interactive circle with diatonic wedge, key signature, scale, relative minor, neighbours, I–IV–V, links into Workshop and Hall with the same key. |

Jason's examples all work as written: A major → A minor by lowering C♯ to C; → A7 by adding
G; → Amaj7 by adding G♯; → Asus4 (C♯ raised and respelled D); → A5 by removing C♯; A minor → Am7
by adding G. C major's chords read I C, ii Dm, iii Em, IV F, V G, vi Am, vii° B°, and change with the key.

Settlement tie-ins (kept small on purpose): major→minor unlocks 🔔 Chord Chimes; a seventh
chord unlocks the 🗼 Seventh Tower; a V → I progression unlocks the 🌉 Cadence Bridge; six keys
explored on the circle unlock the 🏮 Fifths Lantern. Shards for first completions and discoveries.

## Verification (November 9, 2026)

- `npm test`: **218/218 pass**; `npm run build` passes. New suites: `theory` (all 15 keys,
  signatures, circle order and relative minors, every chord type on every root, inversions,
  numerals), `staff`, `workshop` (every transformation solvable from every root, spelled the usual
  way), `harmony`, `circle`, `navigation` (no free movement, fixed camera direction while walking
  every way, frame-rate-independent walking, skip, freeze), `trails` (every stop to every stop on
  the real island along obstacle-free trail corridors), storage migration of `theory`/`location`.
- **Real browser: headless Chromium, SwiftShader WebGL, 390×844 touch viewport (plus 844×390),
  desktop Linux.** Visited all nine stops (camera direction identical at every stop); second
  tap skips the walk; tapping the current stop's chip does not start anything; every original
  challenge opens from its stop and closes cleanly; backgrounding closes an open theory activity;
  Workshop transformations above performed with real buttons and keys, with the sounded MIDI
  notes checked (A–C–E = 69 72 76 after lowering C♯); Hall: V in A = E3 + E4 G♯4 B4, V⁶ has G♯ in
  the bass, ii–V–I named authentic and unlocking the bridge, swap to vi named deceptive, E♭ key
  respells everything; Circle: A shows 3 sharps and the D/A/E + Bm/F♯m/C♯m wedge, F♯ ↔ G♭ flip
  respells neighbours (C♯ / D♭, C♭); links open the Workshop in the same key; Chord Chimes earned
  and placed; an old main-format save keeps creature, building, stats and range; reload restores
  the stop. No page errors.
- Found and fixed during browser runs: tapping the chip of the stop you stand at started its
  activity (now chips only travel); walking too slow (raised); "here" chip unreadable over grass;
  the landscape stop card covered the view; staff too wide in landscape.
- A Playwright quirk, not a game bug: pulsing elements (the "walking to" chip) are never "stable",
  so the harness taps them with `force`.

## Still unverified (needs Jason on a real iPhone)

Safari rendering and frame rate of the island with the new camera; how the trail bar, stop card,
piano keys (two octaves on a phone) and circle feel under real fingers; sound quality and timing
of chord playback on the device; that chord changes are easy to hear on phone speakers (headphones
recommended); live microphone singing (unchanged since the last pass, still unverified on device).

## Next step

Jason's iPhone pass on this branch, after a private deploy by whoever manages the playtest
hosting. Then, if approved: chord inversions in the Workshop (move notes into the bass and watch
the Roman numeral stay the same), seventh-chord positions in progressions, short optional
discover-by-doing lessons that string the three places together, and creatures performing the
player's progressions at the Home Plot.

---

# Pitchlings — iPhone playtest repairs (Claude Code review of Vibe PR #1, preserved)

> Superseded for navigation: the compass/tap-to-walk/free camera described below was replaced by
> guided trails in `f797c8f` at Jason's direction. The note-ID, rhythm and building repairs stand.

Date: November 8, 2026. Working branch: `claude/adoring-bell-qnl0a6`, built on Vibe's
`vibe/iphone-playtest-fixes-08d041` (`1d3212d`), which is built on main `43e3a7c`.
**Not merged to main.** Main is unchanged at `43e3a7c`.

## What Jason reported, and what this branch does about it

| Playtest problem | Outcome |
| --- | --- |
| Note ID: couldn't tell right from wrong; "one choice left" unclear | Fixed. Instant marking on every answer, a verdict with target, pick, interval and listen buttons, and an explicit Next / See results. Replay wording no longer looks like attempts. |
| Wants teaching, not punishment (no perfect pitch) | Guided practice 12 → 4 → 2 with the answer always present; Test myself stays unaided. Hinted wins recorded separately. |
| Navigation too hard | Trail travel via a compass Go-to menu, tap-to-walk, trails kept clear, calmer camera, building kept to the Home Plot. |
| Beat game is good; wants notation | Original beat game restored exactly; correct rhythm notation added and synced to the audio clock. |

## Vibe's PR #1: accepted, modified, rejected

**Accepted as-is or nearly:** verdict panel and Next/See-results button; replay relabel; guided
vs unaided modes and the 12 → 4 → 2 sizes; `settings.noteIdMode` and the `assisted` stat with
migration; tap-to-travel with marker and stuck detection; shrine beacons and light pillars;
glowing trails; compass maths (`compassAngleDeg`, verified); 5.5 m shrine radius; notation
highlight-on-play and tap-to-green ideas.

**Modified (defects found in review or in the browser):**
- Note ID auto-advanced after 4–5 s even with a Next button; removed. Rounds wait for Next.
- No listening comparison after a round; added (answer, your pick, both in turn) plus a
  plain-language interval.
- Hints could re-offer an already-wrong pitch class, and the 2-choice hint could draw from
  choices the 4-choice hint had already hidden (browser run showed 1 live choice). Fixed.
- Mode could change between rounds, so a "Test myself" run could be part-assisted. Now fixed
  for the whole challenge after the first answer.
- Assisted wins extended the streak and raised difficulty. Difficulty now follows unaided
  accuracy only; streak counts unaided wins. Rarity still weights hinted wins at half.
- Round dots were always green for past rounds; now right / hinted / missed.
- Notation drew every value as the same quarter-note head (no flags, beams or dots), rests
  had wrong glyphs (a quarter rest drawn as a half/whole-rest block), noteheads and stems
  were dark on the dark panel, and highlights used setTimeout from queueing time. Rewritten:
  real values, beams by beat, ties at mid-bar, correct rest glyphs, percussion clef,
  accessible text, light symbols, highlights from the audio clock plus output latency.
- Compass hid at shrines (so the menu couldn't be opened there) and overlapped the
  objective banner on phones. Fixed. It is now a button for the Go-to menu.
- Camera auto-swung back behind the avatar while standing still, undoing a look-around.
  Now it follows only while moving and waits 1.2 s after a drag.
- Trail glow discs were drawn over the stones and hid them; trails ran through trees and
  rocks; straight-line tap travel stopped at the first tree. Fixed with a trail graph.

**Rejected:** Vibe's new rest-bearing rhythm pools (`patternTokensForLevel`). They changed
the beat game Jason liked; clicks have no length, so "eighth + eighth rest" sounded the same
as a quarter while the staff showed a difference nobody could hear or be scored on; and
trailing rests could leave a round with one scored interval. `src/game/rhythm.js` is
byte-identical to main again. Rests remain supported in the notation module for future use.

**Pre-existing bugs fixed while here:** the build palette wrapped into a vertical column over
a phone screen (now a bottom strip); building could happen anywhere, including on trails (now
inside the Home Plot fence; earlier saved items elsewhere are kept).

## Verification (November 8, 2026)

- `npm test`: **178/178 pass** (Vibe's branch: 147/147 reproduced before changes).
- `npm run build`: passes.
- **Real browser, desktop Linux, headless Chromium with SwiftShader software WebGL, 390×844
  touch viewport.** This is the first time the 3D game has actually rendered in a test browser.
  Checked: the game boots and renders; Go-to travel reaches all four shrines (about 5–6 s each)
  and shows the ✨ button; note ID in Guided practice (4 → 2 narrowing, verdict, listen buttons,
  no auto-advance after 6 s, Next); Test myself (one answer, no dimming, verdict, mode locked in
  round 2); rhythm notation, with highlights landing 0–1 ms from each click on the audio clock;
  backgrounding mid-rhythm closes the challenge without scoring; singing with Chromium's fake
  microphone (one live track during the challenge, zero after close); build mode walks to the
  plot, places inside the fence and refuses outside it; an old main-format save keeps creatures,
  resources, buildings, vocal range and stats, and gains `assisted: 0`; reload keeps everything.
  No page errors.
- Not meaningful in that environment: frame rate (software GPU, about 20 fps) and tap-back
  timing (the harness taps are not human-timed, so a 36% score there says nothing about the game).

## Still unverified (needs Jason on a real iPhone)

Safari rendering and frame rate; touch feel of tap-to-walk vs camera drag; whether the portrait
camera change (25% farther back, aimed slightly ahead) feels better; the Go-to menu and build strip
at the real safe-area insets; live microphone singing accuracy (synthetic audio is not a voice
test); real speaker/headphone sync of the notation highlight; that the beat game still *feels*
the same (its code is unchanged). Suggested pass: open the private playtest link in Safari, use the
compass to visit all four shrines, play note ID once in each mode, play rhythm once, build one item,
reload.

## Next step

Jason's iPhone pass on this branch. The private playtest Site (`.openai/hosting.json`) serves
whatever was last deployed from main, so this branch must first be deployed there privately by
whoever manages that hosting (Claude Code did not deploy anything). If it holds up, open a PR from `claude/adoring-bell-qnl0a6`
to `main` (it contains Vibe's five commits plus these), review, merge, and close PR #1 as
superseded. Optional and on hold until Jason approves: a short skippable "read what you hear"
rhythm-reading lesson using the notation module, and pitched staff/key-signature work (the
measure/duration layer in `notation.js` is meter-aware and renderer-separable for that).

---

# Pitchlings — v0.1.1 repair handoff (previous pass, preserved)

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

## Vibe branch vibe/mobile-usability-08d041 (on top of 380aa9b)

Mobile usability + reliability pass, 3 commits:
- `8b06d00` Piano: MIN_WHITE_KEY_PX=36 scrollable strip (keys were ~15-22px
  wide on a phone), instant touch response via pointerdown with click
  double-fire guard; tests/piano.test.js.
- `7a0a49e` Layout: >=44px touch targets everywhere, notation/staff scroll at
  readable min-width, portrait toast/stop-card overlap fix, short-landscape
  tightening, circle wheel 92vw; tests/uiTargets.test.js pins the CSS.
- latest: save/reload/recovery regression tests (tests/mobileReliability.test.js)
  + throttled trail-bar hint when tapping empty ground.
236/236 tests, build OK. Still unverified on a real iPhone (no browser here).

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

## Vibe branch vibe/visual-polish-08d041 (on top of 56ce5f9)

Visual polish inside the brief's ownership (src/art, src/shell, styles.css
world section, index.html shell; ui/ui.js touched only for the collection
portrait swap). Commits:
- `b51f512` Settlement garden tiles are real ~96x48px targets (svg renders at
  full 740px min-width, pans on phones) + nearest-tile tap selection; no
  invisible hitboxes; 7x7 model, rules, blueprints, saves untouched.
  tests/settlementView.test.js.
- `874fe69` Creature personality animations per concept (noteSteps/hopBurst/
  glide/holdStill), befriending celebration burst, sparkle travel trail,
  collection book shows real SVG portraits, Starlight Peak map label added.
  tests/art.test.js.
- `cbaeec4` Beauty/perf/responsive: blur filter replaced by radial-gradient
  region glows, shoreline foam, vignette, no backdrop-filter on overlays,
  iPad starry-gutter card, 320px SE layout, reduced-motion widened.
  tests/worldBeauty.test.js.
246/246 tests pass, vite build OK (160 kB JS / 57 kB gzip). Still unverified
on a real iPhone (no browser in the build environment).
