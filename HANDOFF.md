# Pitchlings — a tap counts from when it landed (candidate, December 21, 2026)

Branch `claude/prg-r5-pitchlings-tap-time`, from the frozen Round 5 candidate `a7a386d`. Not merged, not published.

- **The fault:** every drum game read the clock when the page got round to handling a tap. When the page paused, a tap on the
  beat was scored as late. Now the browser's own time for the tap is used (`src/core/tapTime.js`). If a browser gives no time,
  or one that makes no sense, the old way is used.
- **Where:** all tap pads, both keys of the two-hand drums, the original Rhythm challenge and the tap timing check.
- **Not changed:** what counts as a pass, the lessons, the saved-game format and any saved tap allowance. Checking tap timing
  again is a choice; Settings says so under a saved allowance.
- **Not tested here:** a real iPhone or iPad. That needs a person: play Keep the beat and the two-hand drums.
- **Held keys (follow-up, branch `claude/prg-r5-pitchlings-held-key`):** holding Space or Enter past the last tap used to press
  the button that appears, so the result was skipped. That button now waits for a new key press (`src/core/heldKey.js`).

---

# Pitchlings — GAME DAY v1: the Bandstand and the 3D garden (on v0.7.0)

Dates: November 24 – December 4, 2026. Same branch, `claude/adoring-bell-qnl0a6`, on top of
`21f55ec`. Pushed to the branch with Jason's go-ahead. Nothing merged, deployed or published; no PR.
This finishes two of the three unbuilt features in the v10 proposal. The third, a real singing
test, needs a physical phone and a real voice, so it can't be done here.

## What changed for the player

- **The Bandstand** 🎪 stands just south of Tonic Plaza, on the path to My Garden. Tap **Play**
  to pick a song. The list starts with the bandstand's own short tune, "Plaza Welcome", followed by
  every song you saved in the Creature Composer. Tap **Perform** and the panel closes. The song's
  creatures appear on the bandstand and hop on their notes while the song plays around them. To
  stop it, tap **Stop**, walk away, or open any panel; it also stops when the song ends. Until you
  have musical friends, two guests (Arpeggio and Harmony) play the bandstand's tune. With no saved
  song, the panel offers a "Walk to the Creature Composer" button.
- **The 3D garden.** Whatever you place on the My Garden screen now also stands on a plot beside
  the garden path, using the original 3D decoration models from the first island build. You still
  buy, place and move things on the garden screen. The plot follows changes as soon as you leave
  that screen.
- **Composer timing fix (a bug).** A saved song used to play its tune twice as fast as its chords,
  so chords 3 and 4 came after the tune and were cut off. Now each step is one beat and each bar
  of four steps has one chord. Saved songs therefore play at half their old speed, at the tempo
  the slider shows. The composer and the bandstand now share this timing (`src/park/song.js`).
- The composer's save message now says where songs go: "Your friends can play it at the 🎪
  Bandstand by Tonic Plaza."
- On the map: My Garden moved a little further south (past the bandstand), its platform is on the
  east side next to the plot, the cottage moved to make room, and at My Garden the camera leans
  toward the plot.

## New decisions (Jason to judge)

- Where the Bandstand is, and that walking from the plaza to the garden now stops there.
- "Plaza Welcome", a new original 16-note tune, as the bandstand's own song.
- Each performance is in a **random key**, like every tune in the world.
- **No reward** for performing. It's a place to listen, not a test.
- The performers are the song's chosen voices (the composer's voice choices), or two befriended
  musical creatures for the bandstand's tune.
- The 3D garden only shows things; editing stays on the 2D screen.
- The composer timing fix changes how fast existing saved songs sound.

## Verification

Evidence kinds: **unit** (Node tests), **browser** (headless Chromium driving the real build,
iPhone 13 emulation, software WebGL). **No physical phone.**

| Check | Kind | Result |
|---|---|---|
| `npm test` (320 tests, 7 new in `tests/bandstand.test.js`): song timing, key change, odd saved songs skipped, song list, route plaza → Bandstand → garden, plot clear of every path, garden merged into ≤ 12 draw calls | unit | pass |
| `npm run check` (tests, build, `verify:dist`) | unit/build | pass, 307 kB gzipped (budget 350) |
| `e2e/bandstand.cjs` (new): 3D garden shows 3 then 4 decorations; panel lists 3 songs; performers and world-channel sound; Stop, walking away and a panel each stop the song; a song ends by itself; nothing paid; reload keeps everything; no page errors | browser | pass |
| `e2e/stations.cjs` (every station, now with the Bandstand) | browser | pass |
| `e2e` newplayer (portrait, landscape, small phone, desktop), regression (17 checks), perf (incl. graphics-context loss), sound | browser | pass |
| `e2e` keyboard (walk down to My Garden, Enter opens it, focus and Escape in panels) | browser | pass |

The new Bandstand stop changed two browser scripts. Holding ↓ from the plaza now stops at the
Bandstand, so the keyboard walks in `regression.cjs` and `keyboard.cjs` press ↓ again until they
reach My Garden. `bandstand.cjs` waits for the Stop card rather than a fixed time, because the
first frame with the performers is slow under software rendering on this busy PC.

Pictures: `e2e/out/bandstand-performing.png`, `garden-3d.png`, `bandstand-panel.png`,
`bandstand-card.png`.

## Not done / limits

- No physical-phone pass, and no real singing test.
- The holds are unchanged: the "read what you hear" rhythm lesson, and pitched staff and
  key-signature work, both wait for Jason.
- No hosting or preview link.

---

# Pitchlings — phone layout pass on v0.7.0 (no new code number yet)

Dates: November 21–22, 2026. Branch `claude/adoring-bell-qnl0a6` on top of `c295aa1`: first pass
`307dc87` (pushed to the branch on November 22 with Jason's go-ahead), then a second landscape
pass, committed after it. Nothing merged, deployed or published. Only layout and the game panel changed
(`styles.css`, `src/park/gameHost.js`, `src/park/games/tuning.js`); no rules, scores, saves or sounds.

## What changed

- **Phones in portrait:** Homecoming's eight bells sit in two rows of four on phones up to 440 px
  wide (one row made them 40 px wide on an iPhone and ran 32 px off a 320 px screen); Tritone Rift's
  13 stones wrap instead of running 15 px off the edge at 320 px; Mode Lantern arrows are 44 px tall
  (were 40); Tuning's slider, fine steps and **In tune!** sit together under the flower.
- **Hints are seen.** A round's hint ("Crack! …", "Higher than step 3", "Too wide") now scrolls into
  view; before, only the final verdict did, and on a 320 px phone the hint could be below the screen.
  Every new game screen opens scrolled to the top.
- **Phone landscape: two columns** (instruction, Play and answer buttons left; the picture right),
  as Starfall already did, for Tuning, Dynamics (both), Echo, Weave, Homecoming bells, Picardy,
  Crystal Stairs, Mode Lanterns, Tempo (all three), Tritone Rift, Pickup, Off-beat (both), Meter
  (both) and Polyrhythm. In the rhythm games the **tap pad now stays on screen while you play**; in
  v0.7.0 it was partly below the screen in Tempo keep, Off-beat, Meter and Polyrhythm. The pad is
  84 px tall there (was 130). Crystal Stairs' crystals are 30 px wide there so all eight fit (they
  were clipped inside their box).
- **Second landscape pass:** Crystal Stairs' **Play my scale** sits above the crystals and Mode
  Lanterns' "now" label under the lanterns, so their last buttons are on screen; tighter gaps in
  Tuning and the Tempo dial; Weave's "beat 1" labels sit beside the note names; an empty hint line
  takes no room in landscape (it appears and scrolls into view when there is a hint).

## Decisions (Jason to judge)

- Two rows of four Homecoming bells on phones in portrait and in landscape.
- The two-column landscape layout, and the shorter tap pad in landscape.

## Verification

Headless Chromium (software rendering) driving the real build; **no physical phone**. "Old" is the
same check on a build of `c295aa1`.

| Check | Size | Old → now |
|---|---|---|
| `e2e/fold.cjs`, 22 modes: start control on screen | iPhone 13 portrait / 320×568 / iPhone 13 landscape | 22, 22, 21 → 22, 22, 22 |
| same: every control on screen | same | 21, 20, 13 → 21, 20, 21 |
| same: modes with a tap target under 44 px | same | 2, 3, 1 → 0, 1 (Mode Lanterns at 320 px), 0 |
| same: total scroll needed, all 22 modes | same | 228, 543, 2477 px → 228, 425, 68 px |
| Tap pad (or Dynamics fader) fully on screen after pressing Play: Tempo keep, Off-beat ×2, Meter ×2, Polyrhythm (2 pads), Dynamics ×2 | iPhone 13 landscape | 0/9 → 9/9 |
| First screen, practice and challenge, 22 modes: instruction and first control on screen, nothing off the sides | 320×568, 390×844, 844×390, 568×320 | 176/176 |
| Crystal Stairs wrong step: hint on screen, Undo still on screen, next round starts at the top | 320×568, 390×664 | pass |
| `npm run check`: 313 unit tests, build, dist verification — 11 files, 1032 kB (303 kB gzipped; budget 350 kB) | — | pass |
| `npm run e2e -- starfall fold modes regression jam phone` (12 scripts, including all 22 modes won through and the 17 regression checks) | browser / emulated | 12/12 pass |
| `npm run e2e -- timing` (tap calibration, closing mid-round, Tempo with late taps) | browser | pass |

## Limits

- Not tried on a real phone.
- Still scrolling in iPhone landscape: Weave 48 px (five rows of 44 px bells cannot fit the 226 px
  panel; 19 of its 23 controls are on screen, the lowest row needs a scroll), Tuning 8 px, Tempo dial
  5 px, Crystal Stairs 2 px. Everything else fits.
- Starfall's steps (30 px wide at 320 px) and the lantern faces (35 px at 320 px) are under 44 px
  wide: eight across cannot be wider there. Their height is 44 px or more.
- The two-row bells and the landscape columns use CSS `:has()`; phones older than about 2023 keep
  the old layout.


# Pitchlings — reasons to come back, trust on a real phone, housekeeping (PITCHLINGS PREDEPLOYv12)

Date: November 15, 2026. Branch `claude/adoring-bell-qnl0a6`, built from `4307663` (code `97e39e1`,
v0.6.0) to **v0.7.0**. Candidate code checkpoint: **`72f444a`**. Jason asked for any improvement
that could be made while ChatGPT was down ("if you can improve this in any way, please do now"),
before he has played v0.6.0. This build takes on items 4–6 of the v10 proposal. Nothing was
merged, deployed or published; both existing previews are untouched.

## What changed

**Reasons to come back**
- **Stars.** Each challenge won earns a star, up to three per game; the level rises with the first
  two wins. Stars show on the station card in the world, on each game card ("win again for the
  next star"), on the results, and as a count beside every activity in 🧭 Places.
- **🎶 Mixed jam** (top of Places, once two park games are won): five quick rounds drawn from the
  games you have won, at your level in each, as many different games as possible. It pays 2 ⭐ and
  1 🎵 per correct round (+3 ⭐ for a jam without hints), once per jam, and keeps your best. It never
  changes a game's stars, wins or creatures.

**Trust on a real phone**
- **🎧 Tap timing** in Settings: tap along with a steady click for ten seconds; the typical delay is
  saved and every rhythm game allows for it (including the original Tap-Back). Too few or uneven
  taps save nothing; closing Settings or switching apps stops it.
- **Lighter 3D world.** Ground, paths, landmarks and platforms are merged at load (263 → 191 draw
  calls, 219k → 172k triangles at the plaza). If frames keep taking over 30 ms while walking, the
  view steps down — sharpness first, then shadows — and never steps back up.
- **Lost graphics context.** If the phone takes the 3D context away, drawing pauses and resumes when
  it returns; if it does not come back within four seconds, a card offers a reload (progress is
  already saved).
- **Install to the home screen and play offline.** Manifest and icons; an offline worker written at
  build time caches every file. A new version waits until every Pitchlings tab is closed. It stores
  nothing about the player and sends nothing.
- **Phone landscape.** Slimmer game header, and the instruction, then the start button, then the
  game: the first control is on screen in 21 of 22 games in iPhone landscape (was 14).

**Housekeeping**
- **Browser checks are in the repository** (`e2e/`, `npm run e2e`), with a runner that starts its
  own server and prints one ✓/✗ line per script. New checks: timing, perf (draw calls and context
  loss), offline, jam.
- Places list sentences ended in two full stops — fixed.

## New decisions in this build (Jason to judge)

- Star rule: one per challenge won, three per game at most; the original challenges count their
  successes.
- The jam: where it lives (Places), when it unlocks (two park games won), its length (5), its pay,
  and that it leaves stars and creatures alone. The original four challenges and theory are not in it.
- Tap timing: 100 beats a minute, 4 count-in clicks and 16 to tap; allowance kept between −80 and
  400 ms.
- Quality steps and the 30 ms threshold; the four-second wait before offering a reload.
- The home-screen icon (two notes and a star on teal) and name "Pitchlings".
- Offline caching strategy (page fresh when online, built files from the cache).

## Not done from items 4–6

- **Bandstand** (your creatures perform your song at the plaza) — not built.
- **A real singing test** — needs a real voice and microphone; still simulated only.
- **3D garden** — the garden is still the 2D screen.

## Verification on this candidate

Evidence kinds: **unit** = Node tests; **browser** = headless Chromium with software WebGL driving
the real interface; **emulated** = Playwright iPhone 13 portrait/landscape profiles — not a
physical phone; **simulated microphone** = scripted pitch tracker. **No physical device was used,
and nobody listened to this build.** Every check below ran on code `72f444a` with `npm run e2e`
(24 scripts, all ✓).

| Check | Kind | Result |
|---|---|---|
| Unit suite, 313 tests (was 309): tap-timing rule and clamp, stars, jam picking / paying once / save field | unit | pass |
| `npm run check`: tests, build, dist verification — 11 files, 1027 kB (302 kB gzipped; budget 350 kB) | unit / build | pass |
| New-player journey, Skip, existing save, companion choice, read-aloud | emulated iPhone 13 portrait and landscape; browser 320×568 and 1280×800 | pass ×4 |
| All 22 park game modes won through | browser 390×844 | 22/22 |
| Original challenges (simulated microphone), mic denial, theory, garden, composer, lost/duplicate runs, cancel, background, restart, backups, legacy save, keyboard, touch targets | browser | 17/17 checks |
| All 21 stations, walking journeys, Note Names answer flow, world sound channel, Starfall at three sizes | browser / emulated | pass |
| First control on screen when a game opens | emulated portrait 22/22; 320×568 22/22; emulated landscape 21/22 (was 14) | measured |
| **Tap timing**: a player tapping 200 ms late gets 200 ms saved; closing Settings part-way stops the clicks and keeps the old value; that late tapper then wins the Tempo challenge | browser 390×844 | pass |
| **Lighter world**: 191 draw calls and 172k triangles at the plaza (were 263 and 219k); quality steps down on slow frames | emulated portrait | measured |
| **Lost graphics context**: drawing stops, resumes when restored; a reload card when it does not come back | browser | pass |
| **Offline**: manifest and icons load, worker caches every file, offline the game starts, keeps progress, walks and opens an activity | browser 390×844 | pass |
| **Mixed jam**: unlocks with two games won, five rounds from them, +13 ⭐ once for a perfect jam, best kept, nothing if closed part-way, stars and creatures untouched | emulated portrait | pass |
| Physical iPhone, real speaker, real microphone, real voice, home-screen install on iOS | physical | **not performed** |

## Limits

- **Not tried on a real phone.** That includes home-screen install, whether the offline copy updates
  smoothly on iOS, the tap-timing feel with real Bluetooth headphones, and real frame rates.
- In phone landscape, Dynamics' optional "Hear it played" button and some controls under the
  picture (for example the Tuning slider) still need a scroll after starting.
- The offline worker means an installed copy updates the next time every Pitchlings tab has been
  closed; a hosted preview would behave the same way.

# Pitchlings — a living world, fewer words, a real first five minutes (PITCHLINGS PREDEPLOYv10 proposal → v11 return)

Date: November 13, 2026. Branch `claude/adoring-bell-qnl0a6`, built from `d224bdd` (code `df4f55f`,
v0.5.0) to **v0.6.0**. Candidate code checkpoint: **`97e39e1`** (v0.6.0). Jason approved items 1–3 of
the v10 proposal as one build ("Do it"); items 4–6 (reasons to come back, real-phone trust,
housekeeping) wait until Jason has played this. Nothing was merged, deployed or published; both
existing previews are untouched.

## What changed

**1. The world feels alive**

- **Sound in the world**, on its own channel: a soft breeze with the odd bird (no pitch), footsteps,
  each creature's tune as you come within about nine metres, and a fanfare when a creature becomes
  your friend. The channel shuts the moment any panel covers the world, when the tab goes to the
  background, and when the Sound switch is off; activity launch also silences anything still ringing.
- **Creatures are the stars.** The camera is closer and lower, and moves in to frame you and the
  creature at a station. Creatures turn to face you, hop when you arrive, and a new friend spins in
  a burst of stars. **One befriended creature walks behind you** (newest by default; choose in
  📖 Creatures → 🚶 Walk with me). It waits on its own platform when you are at its station.
- **Sign clutter is gone.** Only the nearest station shows its name; the boards at a crossing show
  only while you are walking, and give way to one button per path, placed at the edge of the screen
  that path leads to.
- **Each region has its own look**: its own ground colour, plus mushrooms (Pitch Grove), drums and
  boulders (Rhythm Valley), columns and lavender (Harmony Highlands), glowing crystals (Scale
  Caverns), pennants and roses (Composition Kingdom), sunflowers (home), and a few low hills.

**2. Fewer words, faster to the fun**

- Every round opens with **one short line** (longest now 14 words; Starfall's was 45). The rest
  folds away under **How it works**. Mode cards say what you do in one line.
- **Starfall Landing**: the eight steps are a staircase rising to the right, so step 1 (home) is
  always on screen (in phone landscape the words and button sit beside it). A first-timer's one big
  button is **👀 Show me**, a five-second demo, which then becomes **▶ Drop the star**. The demo
  uses a different step from the one being asked.
- A first visit to a one-game station **starts a practice round at once**; **🏆 Challenge** is one tap
  from any practice result.
- **🗣️ Read aloud** in the top bar (off until tapped) speaks instructions and results with the
  device's own voice. It stops when the microphone listens.
- The **3D creature** you met in the world is the picture on station cards, mode cards, results and
  in the Creatures book.

**3. A real first five minutes**

- A brand-new player is met at the plaza by **Penta** (the Pentatonic creature) instead of a text
  box: "Hi! I'm Penta. Drag anywhere to walk — follow me to my bells!" Penta walks a few steps
  ahead and waits if you wander; **🚶 Walk with Penta** does the walking for you; **Skip** ends it.
- At the bells, **▶ Play** goes straight into an echo round (three bells, lights on, no microphone).
  The first correct echo earns **10 ⭐** once. Penta's card then offers the **🏆 Challenge**; winning
  it makes Penta a friend who walks with you, and the card offers **🏡 Walk to My Garden**.
- The garden is no longer an empty, unaffordable field: a **free Flower Patch** is waiting, and
  the stars from the first few minutes buy a second piece.

## New decisions in this build (Jason to judge)

- **Penta as the guide**, its nickname and lines, its route (plaza → West Fork → Pitch Grove →
  Chorus of Echoes), the 10 ⭐ gift (only on the guided path; Skip forgoes it), and that the guide
  appears only for a player with no friends who has not been greeted.
- **Companion rules**: newest friend by default, chosen in the Creatures book, about half size,
  follows your trail a step and a half behind, stays on its platform at its own station.
- **World sound**: what plays and when; each creature's tune at most once every 14 seconds,
  **moved to a different key every time** (up to five half steps either way) and the fanfare and
  Penta's hello in random keys, so the world never hands out a fixed reference note before a
  note-naming or singing round. The bed has no pitch.
- **Camera**: closer and lower, frames the station, leans slightly ahead when walking, and slides
  clear of the card in phone landscape. Reduced-motion devices get no lean and no celebration spin.
- **Tall landmarks moved** north of their paths (note tree, drum hut, crystal cave, castle), so
  nothing tall stands between the camera and the walker.
- **Starter Flower Patch**: free, once, to anyone whose garden and inventory are both empty — that
  includes an existing player who never bought anything. Nobody loses anything.
- **The welcome text box is gone in the 3D world** (Penta replaces it). Its two notices moved to
  the title screen in two short lines: the microphone is used only on the device and never
  recorded or sent; progress saves on the device and backups are in Settings. The microphone dialog
  and Settings still say the same before any microphone use.
- **Straight-to-practice** on a first visit to a one-game station, and **Done** on a practice result
  closing a one-game station back to walking.
- **Starfall staircase**: each step is the full height of its column but narrower than before
  (about 40 px wide on an iPhone 13 profile, 31 px on a 320 px phone; 46–186 px tall).
- The **wording** of every shortened instruction and mode card.
- Read-aloud uses the browser's built-in speech; which voice it gets depends on the device.

## Save and safety

New save fields `world.greeted`, `world.gift`, `world.companion` and `settings.readAloud`, all
sanitised on load; older saves gain safe defaults and keep everything else. No existing key was
renamed or removed. Scoring rules are unchanged: nothing is scored on silence, denied microphone or
failed playback; practice, the demo and the guide never award a creature; assisted and unaided
results stay separate; awards are once per run. The microphone is untouched by this build.

## Verification on this candidate

Evidence kinds: **unit** = Node tests; **browser** = headless Chromium with software WebGL (about
3–5 frames a second) driving the real interface; **emulated** = Playwright iPhone 13 portrait or
landscape device profiles (touch, size, pixel ratio) — not a physical phone; **simulated
microphone** = the pitch tracker replaced by a scripted one. **No physical device was used, and
nobody has listened to this build**: sound checks read the audio graph, they do not judge how it
sounds.

The full pass ran on code `6c4ed69`. One change came after it (`97e39e1`: station cards ended in
two full stops); the world-facing scripts marked † were run again on `97e39e1`.

| Check | Kind | Result |
|---|---|---|
| Unit suite, 309 tests (was 292). New: guide target and route, gift once, guide stays ahead / waits / never walks back, companion trail and choice, direction buttons never collide, regions, world channel routing and silence, every creature tune changes key in full, read-aloud text and switch, new save fields, every round's instruction ≤ 14 words, every mode card ≤ 12 words, station card sentence | unit | pass |
| `npm run check`: tests, build, dist verification — 5 files, 985 kB (277 kB gzipped; budget 350 kB) | unit / build | pass |
| **New-player journey**: greeting with no text box → drag to walk (guide stays ahead) → Walk with Penta → arrive → ▶ Play goes straight into an echo round with no menu, world sound off → first correct echo +10 ⭐, second echo no second gift → thank-you card → 🏆 Challenge from the card, all rounds won → Penta befriended, 3D portrait on results → card offers the garden → Penta walks behind you (under 2 m) → garden: free Flower Patch owned and placed for 0 ⭐ → reload: no guide, friend, stars, garden and position kept, no second gift | emulated iPhone 13 portrait † and landscape †; browser 320×568 and 1280×800 | pass ×4 |
| **Skip**: guide ends for good, card clears, no gift stars, Flower Patch still given | same four | pass |
| **Existing save** (2 friends, 37 ⭐, a Bell Tower): no guide, nothing added or removed, newest friend walks; choosing Octave in the Creatures book changes and saves the companion; all 23 creatures show a 3D portrait | same four | pass |
| **Read-aloud**: off by default; on speaks its confirmation and a game's instruction ("Tap the stone where ONE is, the first strong beat."); off again; setting saved | same four (speech engine replaced by a recorder; no voice was heard) | pass |
| **World sound channel** †: open while walking; every creature-tune note on the way goes through it; closed (gain 0) in Note Names with no world sound for 6 s; reopens on close; closed by a park game, theory, composer, Creatures and Settings; closed in the background; the Sound switch mutes everything | browser 1280×800 (audio graph values) | pass |
| **All 22 game modes**: entry (mode card, or straight to practice at one-game stations), a correct practice round, every challenge round won, results, the same creature awarded as in v0.5.0, return to the same place | browser 390×844 | 22/22 |
| **First screen of each game** (22 modes): the instruction and the first control are on screen | emulated iPhone 13 portrait | 22/22; 20 need no scrolling at all |
| same | browser 320×568 | instruction 22/22; first control 20/22 (Weave a second voice and Crystal Stairs need a scroll) |
| same | emulated iPhone 13 landscape | instruction 22/22; first control 14/22 — phone landscape still scrolls in most games, as it did before this build |
| **Starfall** †: all eight steps and the button on screen without scrolling; demo runs about 5 s, shows a different step from the answer, scores nothing; a round is then answered | emulated portrait and landscape; browser 320×568 | pass |
| **Regression**: Note Names guided, Tap-Back, Sing It Back and Memory Stone (simulated microphone), microphone denial unscored, theory creatures, garden, composer save and edit, a lost run, a duplicate win, cancel, background during a timing game, restart identical, backup export / invalid import / fresh-profile restore, legacy save, keyboard walking with reduced motion, touch targets and overflow of the world HUD at four sizes | browser, simulated microphone | pass |
| **All 21 stations** †: Places → walk → card → Play → the right panel → close → same station and same camera | browser 1280×800 | 21/21 on `6c4ed69`. On `97e39e1`: 21/21 for station, card, panel and return; 20/21 for the camera reading — Off-Beat Hop was read while the camera was still settling in the slow test browser. Re-checked on its own: once settled, the camera is identical before, during and after the activity. |
| One continuous journey with reload †; phone-style drag, direction button and tap walking †; Note Names answer flow at three sizes | browser / emulated | pass |
| Physical iPhone, a real speaker, a real microphone, a real voice | physical | **not performed** |

## Limits and things not verified

- **No physical device and no listening.** How loud the breeze, footsteps and tunes are against
  each other, whether tunes come too often, and what the read-aloud voice sounds like on iOS are
  all Jason's to judge.
- **Frame rate on a real phone** with the added scenery was not measured (software rendering at
  3–5 frames a second says nothing about it). While a panel covers the world the 3D scene is now
  redrawn about once a second instead of every frame, to leave timing games the whole frame.
- **Phone landscape** still scrolls in most games (Starfall is fixed). On a 320 px wide phone two
  games need a scroll to reach the first control.
- **Narrow targets**: Starfall's steps are 40 px wide on an iPhone 13 profile and 31 px on a
  320 px phone (46–186 px tall). Unchanged from before: Tritone stones 43 px wide, Homecoming
  bells 40 px wide, Mode Lantern arrows 40 px tall.
- The browser test scripts still live outside the repository (item 6 of the proposal).

## Files

- Reference pictures of this build (emulated iPhone 13, half size): `docs/living-world-reference/`.
- Built runtime of `97e39e1`: `dist/` (5 files). SHA-256: `index.html` 97c29781…ac59e,
  `assets/index-D7rK-Ti-.js` c5b28250…69704, `assets/index-Daqqf4Z8.css` bd63b621…2c248,
  `assets/main-B7PnmjFi.js` e1c9dfd3…df0c8, `assets/worldView-DPDMGVUC.js` 9c6d34aa…ed57d.

## Waiting for Jason (not built)

Items 4–6 of the v10 proposal: reasons to come back, trust on a real phone, and housekeeping
(test scripts into the repo, 3D garden). Nothing from them is in this build.


# Pitchlings — walkable 3D world + repaired answers (PITCHLINGS PREDEPLOYv6 build → v7 return)

Date: November 11, 2026. Branch `claude/adoring-bell-qnl0a6`, built from `e1bfec3` (code `bbd33f6`,
v0.4.0) to **v0.5.0**. Candidate code checkpoint: **`df4f55f`** (v0.5.0). The v0.4.0 activity-park candidate stays
in history (`bbd33f6`) and in its separate private preview; nothing here was merged, deployed or
published, and neither playtest was touched.

## Jason's correction and what changed

- **Answers (confirmed defect fixed).** Note Names: tapping a note name or an octave only *selects*.
  A line under the choices says "Selected C. Choose an octave." → "Your answer: C4. Tap Check answer."
  and a large sticky **✔ Check answer** button scores it. Checking with a missing choice says what is
  missing, focuses it and uses no attempt. Verdicts say **Correct** / **Incorrect** in words, mark the
  grid, keep listen-and-compare and the explicit Next round / See results. Guided practice still
  narrows 12 → 4 → 2 and keeps the right part selected; Test myself stays one try with no hints.
  Double taps score once.
- **The main game is a walkable 3D world** (three.js), replacing the activity-park menus: an island with
  a plaza (4 ways), forks (3 ways), short fenced branches and one station per activity — 21 stations,
  each with a platform, its modelled creature (or a musical object) and a sign. Planting, landmarks
  (note tree, drum hut, hall on a hill, crystal cave, castle, cottage, fountain), signposts naming each
  direction, soft shadows, a calm fixed-angle follow camera.
- **Walking is real and constrained.** Arrow keys / WASD, or drag anywhere like a joystick. The avatar
  only moves along paths; sideways input does nothing; where two ways match the input it stops and
  arrow buttons name each way; it stops at each station until the input is released. Assists (they
  walk, never teleport): tap a station or near a path, junction arrow buttons, 🧭 Places list, 🏡
  Garden. Backgrounding or focus loss releases held movement.
- **Stations:** standing at one shows the activity, its creature, ▶ Play (or Enter) and 🔊 Hear it.
  Activities open as the existing panels; closing returns to the same avatar spot and camera.
- **Kept:** every catalogue activity and mode, the four original challenges, theory, composer,
  garden, collection, settings/backup, all save protections and migrations. New save field
  `world.node` (sanitised; older saves start at their region's junction). The park menus remain only
  as the fallback when a browser has no WebGL.
- **Size:** three.js is a separate chunk loaded behind the title screen; verify-dist now budgets the
  gzip download (266 kB of 350 kB).

## Decisions made in this build (Jason to judge)

The island layout, stations stopping the avatar, junction stop when two ways match equally, drag
anywhere as the joystick, fixed camera angle, the avatar design, and the 3D look of each creature are
new decisions in this build.

## Verification on this candidate

Evidence kinds: **unit** = Node tests; **mock** = Node DOM/clock mock; **browser** = headless Chromium
with software WebGL (~5 fps) driving the real interface; **emulated** = Playwright iPhone 13
portrait/landscape device profiles (touch, size, pixel ratio) — not a physical phone. No physical
device was used.

| Check | Kind | Result |
|---|---|---|
| Note Names: note-only selects (no submit), "Selected C. Choose an octave." | mock + browser 320×568, emulated iPhone portrait/landscape | pass |
| Octave tap only selects; "Your answer: C4. Tap Check answer." | mock + browser/emulated | pass |
| Incomplete Check explains, focuses the missing choice, uses no attempt | mock + browser/emulated | pass |
| Correct / Incorrect in words, marked grid, listen buttons, explicit Next | mock + browser/emulated | pass |
| Guided retry (narrowing 12→4, right part kept, hinted win separate) and unaided one-try | mock + browser | pass |
| Repeated Check scores once; selection after the verdict changes nothing | mock | pass |
| Check answer, selection line and verdict visible without scrolling at 320×568 and iPhone portrait/landscape | browser/emulated | pass |
| Path rules: constrained walking, sideways does nothing, junction stops when ambiguous, stations stop, dead ends, routes, saved positions | unit (10 tests) | pass |
| One continuous journey: start → hold ← to West Fork (stops; 3 named ways) → hold ↑ to Note Names → Play → C + Octave 4 + Check ×5 → Arpeggio befriended → Back → same station and camera → walk on to Starfall → reload → at Starfall, Arpeggio kept | browser 1280×800 | pass |
| Drag-to-walk (joystick) to East Fork, junction arrow button to Rhythm Valley, arrow to Off-Beat Hop, Play opens the game, close returns to the station, 🧭 Places walks to Note Names, answer + Check + verdict | emulated iPhone portrait, iPhone landscape, browser 320×568 | pass |
| All 21 stations: Places → walk → correct prompt → Play opens the right panel → close → same station, camera unchanged | browser 390×844 | 21/21 pass |
| All 22 park game modes: practice round, challenge won through the interface, reward, back to the world | browser 390×844 | 22/22 pass |
| Original challenges: Note Names, Rhythm Tap-Back (taps on heard clicks), Sing It Back + Memory Stone (**simulated microphone**), mic denied → retry, nothing scored | browser | pass |
| Theory creatures (Workshop → Triad, Hall → Harmony), Circle (A = 3 sharps), garden place + back to the world, composer save/perform/load/edit | browser | pass |
| Lost run (+2⭐ +1🎵, no creature), duplicate win (no second creature), cancel mid-round, background mid-game (sound stopped, "not scored") | browser | pass |
| Restart identical progress; **actual backup download**; invalid import refused with save unchanged; **fresh profile restore** matches (7 creatures) | browser (disposable profiles) | pass |
| Old 3D-era save: protected data intact, location → Pitch Grove, avatar starts at the Pitch Grove junction | browser (disposable profile) | pass |
| Keyboard: walk ↓ to the garden, Enter opens it; Enter at Note Names opens it with focus inside; Escape closes, still at the station | browser 1280×800 | pass |
| Reduced motion; touch targets ≥ 44 px, none off-screen, no overflow in the world HUD at 390×844, 844×390, 1280×800, 320×568 | browser | pass |
| `npm run check` | unit + build | 292 pass, 0 fail; verify-dist OK (5 files, 953 kB, 266 kB gzipped) |
| Page errors in every run | browser | none |

Run provenance: the 21-station and part-2 runs used code `ac0af4d`; the 22-mode, desktop journey and
phone runs used `e663aae` (adds full walking speed on slow frame rates); `df4f55f` only re-aims the
portrait camera and bumps the version, and the 320×568 and iPhone-portrait phone runs were repeated on it.

Fixed during verification: holding a key ran past stations (now each station holds until the input
is released); the station card's fade fought its centring; walking slowed on slow frame rates;
portrait camera put the avatar under the station card; duplicate signposts beside station signs.

## Reference screenshots

`docs/world-reference/*.png` — actual headless-Chromium / emulated-iPhone captures of this candidate
(junction, station, drag-walking, iPhone portrait/landscape, Note Names selection and verdict at
320 px, the 3D creatures).

## Not verified

- **No physical iPhone/Safari test** by anyone: real touch feel, frame rate on a phone GPU (headless
  software rendering ran at ~5 fps, so speed there means nothing), Safari's toolbars, real microphone,
  sound quality.
- Appearance, clarity, fun and musical feel are Jason's judgement.

---

# Pitchlings — complete activity park (PITCHLINGS PREDEPLOYv4 return)

Date: November 11, 2026. Branch `claude/adoring-bell-qnl0a6`. Built from `9e4d529` (code `e04b53b`, v0.3.0)
to **v0.4.0**. Code checkpoint: `bbd33f6` (see "Source checkpoint" below). Main unchanged at `43e3a7c`;
PR #1 untouched; nothing merged, deployed or published; the existing playtest is untouched.

## Independent Vibe review (PITCHLINGS VIBEREVIEWv1) — received November 11, 2026

Vibe reviewed exactly `bbd33f6` (confirmed `bbd33f6..2d2ca8c` is docs-only):
- Check 1 `npm ci && npm run check`: **PASS** (274/0, build OK, verify-dist OK, 344 kB).
- Check 2 interactive playthrough: **NOT PERFORMED** — no browser in Vibe's environment (loopback
  serve smoke only: HTML/JS/CSS 200, no external references). The browser evidence remains Claude's
  headless-Chromium runs below.
- Check 3 risk review (silence/failed audio, double awards, sound/mic after close or background,
  progress loss, 320 px targets, focus traps): **PASS at code level**.
- Check 4 musical correctness (spellings, modes, Picardy, tempo ranges, tritone, counterpoint):
  **PASS** by independent Node spot-checks.
- No defects found, so no `vibe/park-review-*` branch or PR (verified on the remote: none exists).
- Not tested by anyone yet: real iPhone/Safari, real microphone, Bluetooth latency, touch feel.

## What changed

- **Presentation replaced.** The night-sky illustrated map is gone. The first screen is a compact daytime
  music park in the Little Doctors style: six chunky landmark entrances on short paths, each with its
  mascot creature; zone views with large activity stations (creature, what it teaches, ▶ Play, 🔊 Hear it);
  an always-visible dock (Park · All activities · Creatures · Garden; a left rail on landscape phones);
  ▶ Continue; ⚙️ Settings with backup. Travel is a 0.3 s hop, skipped by any tap or key, instant with
  reduced motion. Exploration is optional: All activities and Continue launch directly.
- **Engines kept.** Audio engine (plus one addition: a sustained tone whose pitch/loudness can change),
  YIN pitch detection, rhythm scoring, note-ID logic, theory, notation, saves and migrations are unchanged
  in behaviour. The four original challenges and three theory activities run exactly as before.
- **Complete scope.** 21 activity entrances / 27 playable modes; all 23 creatures befriendable; no
  "coming soon" anywhere. Every park game starts with free Practice (unscored, hints) and an optional
  Challenge; rounds wait for the player, say right/wrong, offer listen-and-compare buttons and narrowing
  hints; hinted wins are stored separately.
- **Fixes found by the acceptance run:** a restored backup was overwritten by the page's own unload save
  (now frozen during restore); focus was lost after a win re-rendered the zone; Escape didn't return from
  a zone; the park games' "did the sound play" check had ~5 ms slack and could wrongly refuse a round on a
  busy device; backgrounding a park game gave no message.

## Decisions made in this build (not previously approved — Jason to judge)

No mechanics for Starfall Landing, Chorus of Echoes, Tuning Garden or the tempo/meter games existed in
any branch, document or earlier conversation, so these are **new decisions**:

- **Starfall Landing:** home note then the star's note; tap the ladder step where it landed (level 1 uses
  home/3rd/5th/octave; later all eight). *Tritone Rift*: build a named (later: heard) jump on a half-step
  stone grid; the tritone resolves outward when landed.
- **Tuning Garden:** bell and flower sound together; slide until the wobble (beating) stops. Practice shows
  a cents needle; in the challenge the needle is a hint. Level 3 adds "tune a half step above".
- **Chorus of Echoes:** five pentatonic bells sing a call to echo back (a miss shows where it went wrong);
  *Weave*: choose a low bell for each of four beats so every pair is consonant and the line moves its own
  way (level 3 also forbids parallel 5ths/octaves).
- **Tempo Track:** keep a beat going after 8 ticks stop (within 8 %, steady); *Allegro/Adagio dial*: turn
  the tempo until a looping tune matches the marking (numbers shown only in practice).
- **Meter March:** learn the loud ONE, then tap only ONE when accents stop; *Split the beat*: 2, 3 or 4
  even taps per beat.
- **Off-Beat Hop:** tap only on the "and" (Syncopation); *Puff patterns*: read and tap back syncopated
  rhythms (Syncopuff).
- **Pickup Path:** tap the stepping stone where ONE is; each try replays the tune accented there.
- **Two-Hand Drums:** play 2 against 3 on two pads (F/J keys); 3 against 4 at level 3.
- **Homecoming:** try endings on house bells and choose the tonic; tap each chord change; tap the key
  change then find the new home; *Picardy*: raise only the third of the last chord to brighten it.
- **Crystal Stairs:** build major, natural minor and pentatonic scales from whole/half steps (spelled).
- **Mode Lanterns:** raise/lower lanterns to turn major or natural minor into Dorian, Mixolydian, Lydian
  or Phrygian; the game names the mode actually built.
- **Dynamics Stage:** move a loudness fader to follow p<f, f>p, swells and subito; *Short or smooth*: tap
  for staccato dots, hold for legato lines.
- **Creature Composer:** 16-step tune on do–do plus one chord per bar (I ii iii IV V vi); befriended
  creatures perform (two guests until then); save/load/edit/delete up to 8 songs.
- **Creatures:** looks and behaviours for the 15 new creatures; Triad is befriended by three Chord Workshop
  transformations and Harmony by a completed Harmony Hall progression; Tonic lives in Harmony Highlands.
- **Awards:** park creatures are befriended once; repeat wins give stars and coins only (the four original
  challenges keep their existing repeat behaviour). Practice never awards. Success = 60 %.

## Finite activity inventory

Launch routes for every activity: its station's ▶ Play (or a mode chip) in its zone, 🎯 All activities,
and ▶ Continue. Return route for park games: results "‹ Back to <zone>" or ✖ → the same zone view;
original challenges: "‹ Back to the park"/✖ → zone; theory: ✖ → zone; garden: ‹ Back → Home Settlement.
Verification codes: **B-P/L/D** = browser (headless Chromium) — practice round with feedback, a challenge
won through the interface, reward granted, return route — at phone portrait 390×844 / phone landscape
844×390 / desktop 1280×800. **SIM-MIC** = simulated microphone. Unit tests listed in `tests/`.

| # | Zone | Activity · mode | Creature | Teaching interaction | Reward / progress | Verification |
|---|---|---|---|---|---|---|
| 1 | Pitch Grove | Note Names | Arpeggio | hear a note, pick name + octave; Guided narrows 12→4→2, Test myself has no hints | creature (rarity roll; repeats add copies, as before) + ⭐🎵; stats (assisted separate) | B-P: won 5/5; guided miss → 4 choices + hint badge; restart kept |
| 2 | Pitch Grove | Starfall Landing · Where did it land? | Octave | hear home + star; tap the ladder step (1–8, octave); miss → higher/lower hint | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 3 | Pitch Grove | Starfall Landing · Tritone Rift | Tritone | build a named/heard jump on half-step stones; tritone resolves | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 4 | Pitch Grove | Tuning Garden | Chromatic | slide the flower until the beating stops; cents shown after (needle = hint) | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 5 | Pitch Grove | Chorus of Echoes · Echo the call | Pentatonic | echo a 3–5 note call on five pentatonic bells; contour comparison | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 6 | Pitch Grove | Chorus of Echoes · Weave a second voice | Counterpoint | choose a low bell per beat: consonant pairs + contrary motion | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 7 | Pitch Grove | Sing It Back | Legato | hear a note, sing and hold it; cents meter | creature (rarity roll; repeats add copies, as before) + ⭐🎵; stats (assisted separate) | B-P SIM-MIC: won 4/4; mic denied → retry, nothing scored |
| 8 | Pitch Grove | Memory Stone | Fermata | sing a shown note from memory and hold it | creature (rarity roll; repeats add copies, as before) + ⭐🎵; stats (assisted separate) | B-P SIM-MIC: won 4/4 |
| 9 | Rhythm Valley | Rhythm Tap-Back | Staccato | hear a rhythm while the staff lights up, tap it back | creature (rarity roll; repeats add copies, as before) + ⭐🎵; stats (assisted separate) | B-P: won 4/4 with taps on the heard clicks |
| 10 | Rhythm Valley | Tempo Track · Keep the beat going | Tempo | continue a beat after 8 ticks stop; BPM + steadiness graph | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 11 | Rhythm Valley | Tempo Track · Allegro dial | Allegro | turn a tempo dial while a tune loops until it is allegro | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 12 | Rhythm Valley | Tempo Track · Adagio dial | Adagio | same dial, down to adagio | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 13 | Rhythm Valley | Meter March · Strong beats | — | learn the loud ONE, then tap only ONE in 2, 3, 4 (6/8 at level 3) | ⭐🎵, stats per mode | B P✔ L✔ D✔ |
| 14 | Rhythm Valley | Meter March · Split the beat | — | tap 2/3/4 even subdivisions per beat | ⭐🎵, stats per mode | B P✔ L✔ D✔ |
| 15 | Rhythm Valley | Off-Beat Hop · Hop on the “and” | Syncopation | tap only between the beats; on-beat taps flagged | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 16 | Rhythm Valley | Off-Beat Hop · Puff patterns | Syncopuff | read + tap back syncopated rhythms on the staff | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 17 | Rhythm Valley | Pickup Path | Anacrusis Ant | tap the stone where ONE falls; each try replays the accent there | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 18 | Rhythm Valley | Two-Hand Drums | Polyrhythm | two pads (F/J): 2 against 3 together | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 19 | Harmony Highlands | Chord Workshop | Triad | change chord notes, hear and see the new chord (16 quests) | unlocks + ⭐; Triad at 3 transformations | B-P: 3 quests via ▲▼✕ → Triad befriended on close |
| 20 | Harmony Highlands | Homecoming · Find home | Tonic | try endings on house bells; choose the tonic | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 21 | Harmony Highlands | Homecoming · Catch the chord change | — | tap each time the chord changes | ⭐🎵, stats per mode | B P✔ L✔ D✔ |
| 22 | Harmony Highlands | Homecoming · Catch the key change | Modulation | tap the modulation, then pick the new home | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 23 | Harmony Highlands | Homecoming · The bright ending | Picardy Tortoise | raise/lower chord notes; Picardy = raise only the third | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 24 | Harmony Highlands | Harmony Hall | Harmony | Roman numerals, positions, progressions, cadences | unlocks + ⭐; Harmony at 1 progression | B-P: preset progression played → Harmony befriended on close |
| 25 | Harmony Highlands | Circle of Fifths | — | keys, signatures, relative minors, neighbours | key visits; Fifths Lantern at 6 keys | B-P: A major shows 3 sharps |
| 26 | Scale Caverns | Crystal Stairs | — | build major/minor/pentatonic scales from W/H steps | ⭐🎵, stats per mode | B P✔ L✔ D✔ |
| 27 | Scale Caverns | Mode Lanterns | Dorian Grayfox | raise/lower lanterns to make Dorian etc.; names the mode built | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 28 | Composition Kingdom | Creature Composer | — (performers) | write tune + chords; creatures perform; save/load/edit | saved songs (8 max) | B-P: 4 notes, perform highlights, save; restart → load → edit → save changes (5 notes) |
| 29 | Composition Kingdom | Dynamics Stage · Follow the swell | Crescendo | move a loudness fader to follow p<f, f>p … | creature once + ⭐🎵; repeats ⭐🎵; fail +2⭐ +1🎵; stats per mode | B P✔ L✔ D✔ |
| 30 | Composition Kingdom | Dynamics Stage · Short or smooth | — | tap for staccato, hold for legato | ⭐🎵, stats per mode | B P✔ L✔ D✔ |
| 31 | Home Settlement | My Garden | — | buy, place, move, remove decorations; theory unlocks | decorations (blueprints) | B-P: placed 1, ‹ Back → 🏡 Home Settlement |

## Cross-cutting checks (headless Chromium, final build)

- **Restart:** after many activities, a full reload restored identical progress (species, stars, coins,
  garden, songs, per-mode results, quests, unlocks, location); ▶ Continue named the last activity.
- **No duplicate awards:** winning Pickup Path a second time added stars only (collection unchanged,
  plays = 2); a run is recorded once per run id (also unit-tested).
- **Wrong answers:** a lost Starfall challenge showed "higher/lower" hints, red verdicts with listen
  buttons, and paid only the practice reward (+2 ⭐ +1 🎵, no creature).
- **Cancel / background:** closing a challenge mid-round recorded nothing and silenced all sound;
  backgrounding during Tempo Track closed it, stopped all 7 scheduled sounds, said the round was not
  scored, and nothing played or scored afterwards.
- **Microphone:** permission denied → "Microphone unavailable … This round was not scored", a retry
  button, stats unchanged. Singing challenges won with a **simulated** microphone (fake pitch stream).
- **Backup:** export downloaded "Pitchlings backup 2026-11-11.json"; an invalid file was refused with
  "Your current progress is unchanged" (save byte-identical); a **fresh profile** restored it and matched
  the exported progress (7 creatures). A restore keeps a copy of the replaced save.
- **Legacy save:** a 3D-era save (location shrine-2, world-coordinate buildings, custom vocal range,
  Test-myself mode, key G, unlocks, achievements, stats) loaded with all of it intact; location became
  Pitch Grove; buildings moved onto the garden grid; an unknown retired item was kept untouched.
- **Keyboard:** Tab reaches a zone entrance, Enter opens it, Tab reaches ▶ Play, Enter opens the activity
  with focus inside; Escape closes it and focus returns to ▶ Play; Escape again returns to the park.
- **Reduced motion:** the zone opens instantly (no travel hop); animations are off.
- **Touch targets and overflow:** every visible button ≥ 44 × 44 px and no horizontal overflow on the park,
  a zone and a game at 390×844, 844×390, 1280×800 and 320×568.
- **Page errors:** none in any run.
- **Run provenance:** desktop and portrait runs of all 22 modes, the landscape Meter March retest and the
  part-2 checks used the final game code; the other 21 landscape mode passes ran on the build just
  before the four fixes in `7869e9f` (those fixes don't touch the game rounds). The part-2 checks were
  re-run after the last change (the cents explanation under the singing meter).
- **Unit tests:** `npm test` 274 pass, 0 fail (catalogue, awards, backup, every game's rules, theory,
  DSP, lifecycle, UI CSS guards).

## Not verified (needs Jason / a real device)

- **No physical iPhone test** by anyone: Safari rendering, touch feel, real microphone singing, audio
  latency on Bluetooth, sound quality, performance on an older phone.
- Live singing accuracy: the pitch detector is tested only on synthetic signals; singing challenges were
  accepted with a simulated microphone (fake pitch stream), plus a real permission-denied path.
- Timing games were won with exactly timed synthetic taps; whether tolerances feel fair is for Jason.
- Appearance, clarity, fun and musical feel are Jason's judgement.

## Source checkpoint

- Code verified: `bbd33f6` (all 22 modes ran on `7869e9f` game code; `bbd33f6` adds only the cents
  explanation under the singing meter, the version number and docs, and the part-2 checks — singing
  included — were re-run on it). Later commits, if any, are documentation only.
- `npm run check`: 274 tests pass; build OK; verify-dist OK — 4 files, 344 kB, relative paths, no external loads.
- Can Jason open it? **Not yet.** Nothing is deployed under this handoff. A separate private preview
  needs an authorized deployment session (`docs/DEPLOY_HANDOFF.md`); the existing playtest still shows
  the old 3D version and must not be overwritten.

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
