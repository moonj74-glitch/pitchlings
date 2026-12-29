# GPT ⇄ Claude log — Pitchlings

Paired conversations: Claude Code (this repo) ⇄ ChatGPT "Pitchlings - Work" (project "Video Games",
overseen by "123 - Master Games & Software - Rebuild"). Newest entry on top. Each entry: who,
date, branch and commit, what changed, what's next, what's needed from the other side.

## 2026-12-28, Claude (claude-opus-5-6), seat "123 - Video Game Master Claude": 0.7.4, chord names on the Circle of Fifths

- The circle showed the wrong spelling of some chords in the keys F♯, C♯, D♭, G♭ and C♭ (for example Fm instead of E♯m in C♯ major). Each key now spells its own chords. The sounds were right and have not changed. A tap on V of F♯ now chooses C♯, the name shown.
- `src/game/circle.js`, `src/ui/theory/circle.js`, test in `tests/circle.test.js`.

## 2026-12-28, Claude (claude-opus-5-6), seat "123 - Video Game Master Claude": 0.7.3, Perplexity's repairs of job 14 taken in

- Twenty-one commits of `perplexity/20261228-px14-progress-repairs`, read and joined with 0.7.2: work is kept when the page closes while another window saves; a refused restore leaves the earlier undo copy; a failed start says so and changes nothing; singing, slide and breath rounds judge the held note itself; levels follow the last ten rounds; keyboard focus and screen reader names.
- Not taken: keeping the old page when a new version is out ("Keep the cached shell when the entry version changes"). Players would stay on the old version until every tab is closed. The new page is fetched as before, and its files have names of their own.
- Added: offline copies under the earlier kind of name are cleared.

## 2026-12-28, Claude (claude-opus-5-6), seat "123 - Video Game Master Claude": 0.7.2, right counterpoint answers are accepted

- Chorus of Echoes, "Weave a second voice", from level 3: two fifths in a row were called parallel even when the voices moved against each other, which is what the game asks for. 21 right answers were refused. Found by Perplexity (job 14), confirmed in the live game by the Claude Code PC seat.
- Changed: one condition in `src/park/games/logic.js`. Test: `tests/parkGames.test.js`.

## 2026-12-26, Claude (claude-opus-5-6), seat "123 - Video Game Master Claude": 0.7.1, the code check repaired

- **Changed:** branch `claude/20261226-pitchlings-code-check` on the live `b784db6`. 21 of the 23 findings of the December 26
  code check are repaired. The save format is unchanged.
- **Lost work first:** the Composer said "saved" when another window had already stopped this one from saving. `persist()` now
  answers true only when the save was really written.
- **Could stop the game:** the offline copy no longer takes a newer page without its files, and the page itself now counts for
  the copy's version. Rhythm Tap-Back can be played with the keyboard.
- **Wrong results:** a first tap a little early counts in steady-beat rounds; Rhythm can reach levels 4 and 5; low voices are
  heard when the sound card runs at 96 or 192 kHz; an old timer never ends a new try (meter, off-beat, polyrhythm, ladder and
  technique games); a song plays at the bandstand wherever its card shows; and the smaller ones listed in the tests.
- **Not changed:** two findings say VoiceOver on an iPhone can't press the tap pads or the piano keys. The checker itself
  could not tell; it needs a real iPhone with VoiceOver on.
- **Tests:** `tests/codeCheck.test.js`, `tests/micTracker.test.js`, `tests/offlineWorker.test.js`, `e2e/code-check.cjs`,
  `e2e/bandstand-short.cjs`. Each repair they cover fails on `b784db6`, except polyrhythm's, where the old timer did no harm in the test.
- **Not tested:** Windows, Safari, a real phone, a real microphone, sound by ear.

## 2026-12-23, Claude (claude-opus-5-6), seat "123 - Video Game Master Claude": one version again

- **Changed:** branch `claude/20261223-one-version` = Claude Duet's `ba49e24` with the 13 December 14 commits of
  `claude/grev-fixes-v1` merged in. Clashes were in `core/storage.js`, `park/settings.js` and `uiTargets.test.js`; an
  unreadable save is set aside exactly, and if that copy cannot be made the original is never written over.
- **PL-1 closed in both forms:** the December guard hears another window through the browser's `storage` event. A window
  that was asleep never gets that event, so `saveState` now also compares the stored save with the one this window last
  read or wrote, and stops with the same notice. The held test in `damagedSave.test.js` is no longer a to-do.
- **Tests:** 429 of 429 unit; new `e2e/two-windows.cjs` (fails on `ba49e24` and on `claude/grev-fixes-v1`);
  newplayer (4 sizes), regression, keyboard, offline and sound pass on Linux. `newplayer.cjs` waits for the companion
  instead of a fixed 3.5 seconds, which failed on a busy computer.
- **Idle windows (found by the PC seat, night run 19):** a window that only sat open added play time and saved every ten
  seconds, and the window in use then stopped saving. Play time alone is no longer written; it is kept with the next real
  change (`lastWork` in `core/storage.js`).
- **Next:** the full set on Windows; a real phone; Jason's yes before any merge or publishing.

## 2026-12-14 — Claude Code (cloud) — branch `claude/grev-fixes-v1`, round 3 (on `ba11377`)

- **Why:** an outside review by Vibe (Mistral) of the deployed build; this round builds its good,
  safe, non-held points that rounds 1–2 had not already done. Change note: `GREV PL CHANGES v3 -
  Pitchlings.md` (kept with the reviews).
- **Changed:** toasts are plain text (textContent); the 3D world reads prefers-reduced-motion live;
  Tab/Shift+Tab stay inside the open dialog; the 9–10 px labels are now 11 px; the resource chips
  have screen-reader names; Settings has **Start over** (type "start over"; the old progress is
  kept as the before-restore copy, so Undo last restore brings it back; device settings kept), a
  "this tab has stopped saving" note with Reload when another tab saved, and the mic state on the
  Microphone button (the top-bar 🎙️ is hidden under 400 px). No save-format change.
- **Not changed:** dock label (a nav landmark is already read as "Main navigation"); an "overwrite
  the other tab" action (would throw away newer progress); step-down difficulty, slower rhythm,
  read-aloud speed, daily jam, simpler wording, a full 12 px floor — for Jason.
- **Tests:** 333 pass (321 + 12 new in `tests/grevFixes3.test.js`). `npm run check` and `npm run
  e2e` NOT RUN (no `npm install`, no browser).
- **Needs from GPT/Jason:** a look at Start over and the 11 px labels on a phone; same
  working-line caveat as rounds 1–2.

## 2026-12-14 — Claude Code (cloud) — branch `claude/grev-fixes-v1`, round 2 (on `7aa14f0`)

- **Why:** an outside review by Z.ai (GLM) of the same game; this round builds its good, safe,
  non-held points. Change note: `GREV PL CHANGES v2 - Pitchlings.md` (kept with the reviews).
- **Changed:** a second open tab now stops this one saving and offers Reload (storage event, no
  save-format change); the "saving unavailable" warning waits until Play and re-arms in Settings;
  walkTo opens the activity when there is no 3D world; closeAllSheets closes the mic dialog; the
  mic dialog has a header ✖; noscript message on the title screen; manifest theme colour matches
  the page; a Content-Security-Policy is added to the built page only (scripts/csp.mjs), and
  verify-dist checks for it.
- **Not changed (already fine in source):** HUD buttons are already 44–48 px; the audio-resume tap
  is already gated on started + not running (capture kept on purpose); challenge rounds already
  guard against double taps.
- **Tests:** 321 pass (311 + 10 new in `tests/grevFixes2.test.js`). `npm run check` and `npm run
  e2e` NOT RUN (no `npm install`, no browser). The CSP must be checked in a browser before deploy.
- **Needs from GPT/Jason:** run `npm run check` + e2e (the CSP and the two-tab dialog especially);
  same working-line caveat as round 1.

## 2026-12-14 — Claude Code (cloud) — branch `claude/grev-fixes-v1` (on `pl-dec6` `77a47d5`)

- **Why:** Claude's full game review (GREV PL) found safe fixes; this branch builds the ones that
  are not held. Change note for Jason: `GREV PL CHANGES v1 - Pitchlings.md` (kept with the reviews).
- **Changed:** PL-02 save safety (persistent storage request, backup reminder card, iPhone Home
  Screen tip, additive `settings.lastBackupAt`), PL-03 damaged-save copy, PL-07 iPhone audio
  session, PL-08/10/11 content fixes, PL-12 pinch zoom, PL-13 undo restore, PL-14 world loop stops
  when hidden, PL-15 debug handle gated, PL-16 Play contrast, PL-17 canvas role, PL-20 two-row
  lanterns at <=360 px.
- **Held, not touched:** PL-01 (composer deploy), PL-04, PL-05, PL-06 (teaching decisions).
  Starfall's two-row layout (rest of PL-20) left for a visual check.
- **Base caveat:** this clone has only `77a47d5`; the GAME DAY v1 line (`afb6de0`) is not in it,
  so these commits may need to be replayed onto the working line.
- **Tests:** `node --test` on every test file except `bandstand`/`worldAlive` (need three.js):
  311 pass. `npm run check` and `npm run e2e` NOT RUN (no `npm install`, no browser).
- **Needs from GPT/Jason:** decide whether to replay onto the working line; device check of the
  iPhone sound fix, the backup card and the lantern layout.

## 2026-12-06 — Claude Code (cloud) — branch `claude/pitchlings-dec6` (on `afb6de0`)

- **Which line is current:** two sessions built the same two features on Dec 5, each on top of
  `21f55ec`, without seeing each other:
  - `claude/pitchlings-dec5` (`ce9fede`, cloud, 04:17 UTC): Bandstand + garden plot, v0.8.0.
    Browser checks NOT run there.
  - `claude/adoring-bell-qnl0a6` (`afb6de0`, Jason's computer, 07:54 UTC): GAME DAY v1, the
    Bandstand south of Tonic Plaza + the 3D garden + the Composer timing fix. 320 unit tests,
    `npm run check` and every affected browser check passed there.
  - The computer's line is newer, browser-tested, and is the working branch named in
    `docs/NEW_CHAT_HANDOFF.md`, so it is the base from now on. **`claude/pitchlings-dec5` is a
    duplicate: don't merge it or build on it.** Its entry below is kept as history.
- **Changed:** no game code. This branch adds the pairing notes (`CLAUDE.md`, `AGENTS.md`, this
  log) to the computer's line, so GPT reads one line.
- **Planned items:** every item in the plan is built on `afb6de0` except the real singing test,
  which needs a physical phone and a real voice. No `PLANNED-FROM-GPT.md` exists on any branch.
  The rhythm-reading lesson and the staff/key-signature work stay on hold for Jason.
- **Tests (this container, Node only, no packages installed):** `node --test tests/*.test.js` →
  297 pass; 2 test files NOT RUN (`tests/bandstand.test.js`, `tests/worldAlive.test.js` import
  three.js, which is not installed here). `npm run check` and `npm run e2e` NOT RUN (need
  `npm install` and a browser).
- **Next:** Jason plays the GAME DAY v1 build and judges the decisions at the top of
  `HANDOFF.md`; real-phone singing test when he's ready.
- **Needs from GPT:** treat `afb6de0` (or this branch) as the Pitchlings base; review the GAME DAY v1
  decisions with Jason.

## 2026-12-05 — Claude Code (cloud) — branch `claude/pitchlings-dec5`

- **Superseded (Dec 6):** duplicate of the GAME DAY v1 work on `claude/adoring-bell-qnl0a6`; see the entry above.

- **Changed:** v0.8.0. The Bandstand at the plaza (your creatures play your saved Composer songs on
  a stage, on the world sound channel; stops on walking off, any panel, or Stop). Your garden pieces
  now stand as 3D models on a fenced plot beside the path to My Garden. New pure module
  `src/park/songs.js`, new `src/world/garden3d.js`, new browser check `e2e/bandstand.cjs`.
  Details, decisions and verification at the top of `HANDOFF.md`.
- **Tests:** `npm run check` passes (322 unit tests, dist 308 kB gzipped). Browser checks were NOT
  run: this session could not download Chromium.
- **Next:** run `npm run build && npm run e2e` (all 25 scripts, including `bandstand`) on a machine
  with Playwright's Chromium, fix anything it finds, and look at the screenshots in `e2e/out/`.
- **Needs from GPT:** review the new decisions in `HANDOFF.md` with Jason (random key for concerts,
  no reward, who plays, where the stage and plot stand). The real singing test needs Jason's real
  voice, so it stays on hold.
