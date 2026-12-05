# Pitchlings — handoff to a new chat (PITCHLINGS HANDOFFv1)

Written November 16, 2026 by Claude Code (cloud session), for a new Claude Code chat on Jason's own
computer. Read this first, then `HANDOFF.md` (newest section on top) and `README.md`.

## 1. What Pitchlings is

A mobile-first music-learning game for the web. The player walks a small 3D island along fenced
paths and visits **21 activity stations**. Each station teaches part of music: pitch, intervals,
tuning, rhythm, tempo, meter, syncopation, harmony, scales, modes, dynamics and composing. Winning
a station's 🏆 challenge befriends its creature (23 creatures). The player can also decorate a
garden, write songs, and collect stars.

- **Owner and judge of everything:** Jason Moon. He plays and decides; the AI builds.
- **Teaching rules that never change:** practice comes before assessment. Silence, denied
  microphone access or failed playback are never scored. Hinted (assisted) and unaided results are
  kept separate. Rewards are given once per run. The microphone stays on the device: nothing is
  recorded or uploaded.
- **Look and feel:** bright, chunky, friendly. Short instructions, one big button, and creatures
  as the stars. All art and sound are original: modelled in code, plus synthesized audio.

## 2. Where it is

- **Repository:** https://github.com/moonj74-glitch/pitchlings
- **Newest branch (December 5, 2026):** `claude/pitchlings-dec5` — v0.8.0, the Bandstand and the
  garden in the world (see the top of `HANDOFF.md`). It is built on the branch below.
- **Working branch until December 4:** `claude/adoring-bell-qnl0a6`.
  - Head is `e7434a9` (records); the code checkpoint is **`72f444a` = v0.7.0**.
- **`main`:** `43e3a7c`, an old version. Nothing from this branch has been merged. Do not merge
  without Jason's explicit go-ahead.
- **No pull request exists.** Don't open one unless Jason asks.
- **Last playable build delivered to Jason:** `pitchlings-v0.7.0-72f444a-dist.zip`
  - SHA-256 `fab44e641f544722ad62d6fd433d95bb5358de6b6f3cf93588384228bffa7bd0`
  - It is the built `dist/` folder, 14 files.

## 3. Getting it running on this computer

Needs Node 22 (the cloud sessions used 22.23) and Git.

```
git clone https://github.com/moonj74-glitch/pitchlings.git
cd pitchlings
git checkout claude/adoring-bell-qnl0a6
npm install
npm test            # 313 unit tests, ~2 s
npm run build       # writes dist/
npm run serve       # http://localhost:8080 (serves dist/ when built)
npm run check       # tests + build + dist verification (size budget, relative paths, no secrets)
npm run dev         # Vite dev server (no offline worker in dev)
```

To open it on a phone on the same Wi-Fi, use the computer's LAN address on port 8080. The server
prints a hint about this. Microphone and offline features need https or localhost, so on a phone
over plain http some features are limited.

**Browser checks (`e2e/`).** These drive the real game in headless Chromium. Playwright is not
a project dependency (it was preinstalled in the cloud), so on this computer run once:

```
npm install --no-save playwright
npx playwright install chromium
npm run build
npm run e2e                     # all 24 scripts, about an hour (software 3D is slow)
npm run e2e -- newplayer sound  # only some
```

The runner starts its own server on a free port. It writes logs and screenshots to `e2e/out/`
(not committed) and prints one ✓/✗ line per script. `e2e/README.md` says what each script checks.
On a machine with a real graphics card it will be faster.

## 4. How the code is laid out

- **Stack:** vanilla JavaScript ES modules, Vite 8 (`base: './'`), Node `node --test` for unit
  tests.
- **Runtime dependency:** three.js 0.187.0 only. It is loaded as its own chunk behind the title
  screen.

| Path | What it is |
|---|---|
| `index.html`, `styles.css` | page shell and all styling (mobile-first) |
| `src/main.js` | wires everything: engine, save, world, activities, dock, settings, read-aloud, jam, offline |
| `src/world/` | the 3D world: `paths.js` (path graph, constrained walking — pure), `scene.js` (island, paths, regions, landmarks, stations, static-mesh merging), `creature3d.js`, `worldView.js` (renderer, avatar, camera, input, HUD, guide, companion, quality steps, context loss), `worldAudio.js` (world sound channel), `follow.js` (guide/companion geometry — pure), `portraits.js` (3D creature pictures) |
| `src/park/` | `catalog.js` (zones → 21 activities → modes), `progress.js` (awards once per run, stars, jam — pure), `gameHost.js` (Practice → Challenge → results; mixed jam), `games/*` (12 park games + `logic.js` pure rules + `kit.js`), `composer.js`, `settings.js` (incl. tap timing), `backup.js`, `demos.js` |
| `src/game/` | the four original challenges (`challenges.js`: Note Names, Tap-Back, Sing It Back, Memory Stone), creatures data, rewards, rhythm/notation, garden (`settlement.js`) |
| `src/audio/engine.js` | synth engine (notes, ticks, sequences, rhythms; `withDestination` for the world channel) |
| `src/core/storage.js` | save `pitchlings.save.v1` in localStorage; `migrate()` sanitises every field |
| `src/ui/` | collection book, mic dialog, overlays, `speech.js` (read-aloud) |
| `src/offline.js`, `src/sw-template.js`, `vite.config.js` | offline worker generated at build time with the exact file list |
| `public/` | home-screen manifest and icons |
| `tests/` | unit tests (`npm test`) |
| `e2e/` | browser checks (`npm run e2e`) |
| `scripts/verify-dist.mjs` | dist checks (budget 350 kB gzipped; now 302 kB) |
| `docs/NEW_CHAT_HANDOFF.md` | this document — start here in a new chat |
| `HANDOFF.md` | the owner record: every build's changes, decisions, verification and limits — newest on top |
| `docs/DEPLOY_HANDOFF.md` | how a private preview would be published (only when Jason authorizes) |
| `docs/*-reference/` | reference screenshots per version |

**Test hooks for automation:**
- `window.__pitchlings` exposes `state`, `engine`, `launch`, `startJam`, `world` and more.
- `window.__pitchlingsProbe`, if defined, receives each round's answer.
- `?quality=high` pins full 3D quality for screenshots.

## 5. Where we are in the process

Versions so far, each with a section in `HANDOFF.md`:

| Version | What it was |
|---|---|
| v0.4.0 | Activity park (screen menus). Jason rejected the menus. |
| v0.5.0 | Walkable 3D world; Note Names answer repair (select, then ✔ Check answer). |
| v0.6.0 | Living world: world sound, the Penta guide and first win, walking companion, fewer words, Starfall staircase, read-aloud, 3D portraits, starter Flower Patch. |
| **v0.7.0 (current)** | Stars, mixed jam, tap-timing calibration, lighter 3D scene, graphics-context recovery, home-screen install and offline play, phone-landscape fit, browser tests moved into the repo. |

**Status:**
- v0.7.0 is built and verified in headless Chromium and emulated iPhone profiles: 313 unit tests
  and all 24 browser checks pass.
- **No one has played v0.6.0 or v0.7.0 on a real phone**, and no one has listened to them.
- Nothing is deployed for v0.5.0 or later.

**Waiting on Jason:**
1. Play v0.7.0 and say how it sounds and feels: Penta's walk, world sounds, Starfall, the jam,
   and tap timing.
2. Decide whether to authorize a **private preview link** for v0.7.0 on a **new** hosting
   target, so he can play on his iPhone. That is not done and needs his explicit go-ahead.
3. Judge the new decisions listed in `HANDOFF.md`, v0.6.0 and v0.7.0 sections. Examples: Penta
   as guide, the companion rules, the star rule, the jam's pay, the quality thresholds, the icon,
   and the offline caching.

**From the v10 proposal:**
- The bandstand (creatures perform your song at the plaza): **built in v0.8.0**.
- A 3D garden: **built in v0.8.0** as the garden plot in the world (placing still happens on the
  2D garden screen).
- A real singing test (singing has only a simulated microphone): **not built**.

**Known limits:**
- In phone landscape, a few controls below a game's picture still need a scroll (for example the
  Tuning slider).
- Starfall's steps are narrow on a 320 px phone (31 px wide).
- An installed (offline) copy updates only after every Pitchlings tab has been closed.

## 6. Rules to keep

**Hard limits:**
- Work on `claude/adoring-bell-qnl0a6`.
- Do not merge to `main`.
- Do not deploy or publish, and do not overwrite either existing playtest.
- Do not purchase assets or use paid generation without Jason's explicit go-ahead.
- Never force-push over others' work.
- **Do not use or overwrite** `.openai/hosting.json` project
  `appgprj_6af0d267453c8191804ee7629914fe27`. That is the original playtest at
  https://pitchlings-playtest.leanclover2.chatgpt.site/.
- **Do not overwrite** the separate v0.4.0 preview at
  https://pitchlings-activity-park-v040.leanclover2.chatgpt.site/ (hosting
  `appgprj_6af48295832c8191bd36d7c321108bc2`).
- A new preview needs its own new target and Jason's authorization. GitHub is the source of
  truth.

**Protect players' data:**
- Protect existing creatures, collection, currencies, buildings, theory progress, settings,
  vocal range, achievements and original musical work.
- Keep legacy-save migration and the recovery from invalid saves and failed storage writes.
- Never clear real player data.
- Backgrounding or closing an activity must stop audio and microphone capture and prevent
  delayed rewards.

**Teaching rules:** keep everything listed in section 1.

**Process:**
- Commit in milestones and push the branch.
- Run `npm run check` before each push, and the relevant `npm run e2e` scripts for anything that
  changes behaviour.
- Add a new top section to `HANDOFF.md` for each build: what changed, new decisions, a
  verification table, limits and the checkpoint.

**Label evidence honestly:**
- **unit:** Node tests.
- **mock:** simulated DOM or clock.
- **browser:** headless Chromium.
- **emulation:** Playwright device profiles.
- **physical:** a real device.
- Never claim a physical-device pass that didn't happen.
- Name any invented mechanic as a new decision for Jason to judge.

## 7. How Jason works (reply conventions)

**Who is involved:**
- Jason works with several AIs. ChatGPT ("GPT Work") is the master planner that writes the build
  prompts.
- Claude Code builds.
- Vibe (and others) review.
- Jason passes material between them.

**Labels and replies:**
- Every prompt and handoff carries a short label, **`PITCHLINGS <STAGE>vN`**: PREDEPLOYv12 was
  the last build return, and this document is HANDOFFv1. A new or revised handoff advances the
  number.
- Start and end each reply with that label.
- When receiving a handoff, begin with "Received by: [your name]".
- End visible replies with two lines: the label, then "This goes to [recipient]". Use "This goes
  to Jason" unless told otherwise.
- Put any prompt meant for another AI in one copy box at the bottom. Put the same two lines above
  it, below it, and as its last two lines inside.
- A status-only reply says "Nothing to copy or download" and gives the next action.

**Execution:**
- When Jason or GPT sends an implementation prompt, do the work in that response. Don't stop at
  a plan.
- If something genuinely blocks you, name the blocker once and finish everything else.

**Writing style:**
- Plain, practical, warm, short.
- Jason isn't a programmer. Explain what changed for the player, not the code.

**Deliverables:**
- Give the real file with a checksum.
- Say plainly when a save or folder choice is his to do (ACTION REQUIRED).

## 8. Things learned the hard way

- **Software WebGL in headless Chromium is very slow** (3–5 frames a second).
  - Wait for movement and the camera to settle before measuring.
  - The quality steps will drop to their lowest level there; use `?quality=high` for screenshots.
  - Run timing games one at a time, never in parallel.
- **World sound runs on its own channel.** It must be silent whenever a panel covers the world.
  The world becomes `inert`, and a MutationObserver shuts the channel at once.
  - World tunes are moved to a random key each time, so no fixed reference pitch leaks into
    note-naming or singing rounds.
- **The main module loads after the page's `load` event** (behind the title screen). Anything
  that waits for `load` must also check `document.readyState`. This bit the offline worker
  registration.
- **Saving `state.world`:** update only `state.world.node`. Don't replace the object, which would
  wipe `greeted`, `gift` and `companion`.
- **Restoring a backup:** `freezeSaves` stops the page's unload save from overwriting the
  restored backup.
- **Size budget:** the dist budget counts every file, icons included. PNG icons are quantized to
  stay small.
- **Long background commands in the cloud** were stopped at their time limit. Locally, run long
  e2e passes in your own terminal.

## 9. A good first message for the new chat

> PITCHLINGS HANDOFFv1 — I'm continuing Pitchlings here. Clone github.com/moonj74-glitch/pitchlings,
> check out `claude/adoring-bell-qnl0a6`, and read `docs/NEW_CHAT_HANDOFF.md`, then the top of
> `HANDOFF.md` and `README.md`. Set it up so I can play it locally (npm install, npm test, npm run
> build, npm run serve) and tell me the address to open, including on my phone over Wi-Fi.
> Don't change code yet.
