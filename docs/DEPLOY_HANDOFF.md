# Pitchlings — deployment handoff (private HTTPS preview)

Prepared by Claude Code, November 9, 2026 (PITCHLINGS PREDEPLOYv1); updated November 11, 2026 for
the complete activity park (PITCHLINGS PREDEPLOYv4) and the walkable 3D world (PREDEPLOYv7), and
November 13, 2026 for the living world (PREDEPLOYv11).

> **Current candidate: v0.7.0** (stars, mixed jam, tap timing, lighter world, home-screen install
> and offline play; code commit in HANDOFF.md, top section). Expect `# pass 313` and `verify-dist: OK —
> 11 files`. Note that v0.7.0 includes an offline worker (`sw.js`): an installed or cached copy updates
> once every Pitchlings tab is closed. Earlier note for v0.6.0, still true:
>
> **v0.6.0, the living world** (code commit in HANDOFF.md, top section). The
> build steps below are unchanged; expect `# pass 307` and `verify-dist: OK — 5 files … gzipped`.
> The existing v0.4.0 preview (activity park) and the original playtest must not be overwritten: a
> v0.6.0 preview needs its own new target and Jason's authorization. The smoke test in section 7
> describes v0.4.0; for v0.6.0 also check: Penta greets a new player and **Walk with Penta** leads
> to the bells; world sound (footsteps, a creature's tune) is heard while walking and stops when an
> activity opens; walking (drag or arrows) and the direction buttons; a station's ▶ Play; Starfall's
> eight steps all on screen; 🗣️ read-aloud; Note Names' ✔ Check answer. The build is finished and verified in headless
Chromium; a deployment session only needs to **publish it as a separate private preview** — and
only when Jason authorizes that. This handoff itself authorizes no deployment.

## 1. What to deploy

| | |
| --- | --- |
| Repository | `https://github.com/moonj74-glitch/pitchlings` |
| Branch | `claude/adoring-bell-qnl0a6` |
| Verified code commit | `bbd33f6` (full SHA in `git log`; later commits on the branch, if any, are documentation only) |
| Do **not** use | `main` (`43e3a7c`, older 3D version) or open draft PR #1 (old Vibe branch) |
| Version | 0.4.0 (`package.json`) |

Check that nothing that affects the build changed after the verified commit — this must print nothing:

```bash
git diff bbd33f6 HEAD -- src index.html styles.css package.json package-lock.json vite.config.js
```

## 2. Build (exact commands)

Requirements: Node **22 LTS** (verified on 22.23.4; Vite 8 needs Node ≥ 20.19 or ≥ 22.12) and npm.

```bash
git clone https://github.com/moonj74-glitch/pitchlings
cd pitchlings
git checkout claude/adoring-bell-qnl0a6
npm ci              # reproducible install from package-lock.json (only dev tool: Vite)
npm run check       # 330 tests + production build + static-output check
```

Expected end of `npm run check`:

```
# pass 330
# fail 0
verify-dist: OK — 11 files, 1045 kB (307 kB gzipped), relative paths, no external loads, no source maps, no secret-like strings.
```

## 3. What gets published

- **Output directory: `dist/`** (the same directory `.openai/hosting.json` names). Publish its
  contents as-is: `index.html` and `assets/` (one JS bundle, one small loader, one CSS file).
  Asset file names carry content hashes and change with every build — that is expected.
- **Static files only. No backend, no database, no server code, no environment variables, no
  secrets.** Progress is saved in the player's browser (`localStorage`).
- **No routing rules needed.** It is a single page with no client-side routes. Paths are relative
  (`./assets/...`), so it works at a site root or in a sub-folder (verified under `/preview/`).
- `dist/` is git-ignored and must not be committed; build it in the deployment session.
- Optional local look before publishing: `npm run serve` → `http://localhost:8080` (serves `dist/`).

## 4. HTTPS and the microphone

The singing challenges use the microphone, which browsers allow only on a **secure origin**:
`https://…` (or `localhost` for local testing). Publish on HTTPS. A plain `http://` address or a
computer's LAN IP will load the game but singing will not get microphone access. All audio is
processed on the device; nothing is recorded or uploaded.

## 5. Keep it separate from the existing playtest

- `.openai/hosting.json` identifies the **existing** private playtest
  (`project_id appgprj_6af0d267453c8191804ee7629914fe27`). Publishing with that manifest unchanged
  may **replace the older playtest**. For a separate preview, publish `dist/` to a **new or
  separate preview target** (a separate project or preview channel). If the hosting tool requires
  a manifest edit to target another project, make it locally for the deploy and do not commit it.
- Do not delete, overwrite or clear the existing site or its data.
- Keep the preview private; do not make it public.

## 6. Saves do not move between addresses

Saved progress lives in each browser **per website address (origin)**. Consequences:

- The new preview starts as a **fresh game** on every device (it shows the welcome window).
- Progress on the old playtest stays on the old playtest and is not affected by the preview.
- There is no automatic transfer between the two addresses. Old-save *migration* (3D-era
  locations and buildings) is built in and tested, but it only applies to a save that already
  exists at the same address — e.g. if the preview later replaces the old site at its address.
- Clearing "Website Data" for the preview in Safari settings erases preview progress only.

## 7. Smoke test after publishing (about 15 minutes)

Use the preview URL in **Safari on an iPhone** (and optionally a desktop browser). Expected looks:
`docs/park-reference/*.png`.

1. Page loads with the PITCHLINGS title and a **▶ Play** button (not "Reload game"). Tap Play.
2. Welcome window appears (fresh origin). Close it. A daytime park shows six big entrances on
   short paths (Pitch Grove, Rhythm Valley, Harmony Highlands, Scale Caverns, Composition Kingdom,
   Home Settlement), sleeping creatures with "z", and a dock: Park · All activities · Creatures ·
   Garden (on a landscape phone the dock is a left rail).
3. Tap **Pitch Grove** (a short hop; tapping again arrives at once). Large stations appear.
   Tap **🔊 Hear it** on Starfall Landing: a sound plays and the creature moves.
4. **Note Names → ▶ Play**: pick a wrong name and an octave — red, choices narrow to 4, verdict
   waits for **Next round**. Close (✖): you are back in Pitch Grove.
5. **Starfall Landing → ▶ Play → 🧭 Practice → ▶ Drop the star**: tap a step; a verdict says
   right or wrong with listen buttons. **Done practising** returns to the modes.
6. **🎯 All activities → Tempo Track → Keep the beat going → Practice**: after 8 ticks, tap 8 beats.
7. **Sing It Back**: Safari asks for the microphone (allow); singing shows the cents meter.
   Close ✖ — the orange/red microphone indicator in Safari must turn off.
8. **Composition Kingdom → Creature Composer**: tap a few grid cells, **▶ Perform my song**, save.
9. **🏡 Garden**: buy/place a Flower Patch on a glowing tile; **‹ Back** returns to Home Settlement.
10. **⚙️ → 💾 Save a backup file**: Safari offers to save or share the file.
11. Reload the page and tap Play: **▶ Continue** names your last activity; stars and creatures kept.
12. Background Safari during a game and come back: the game has closed, no sound plays, and a
    message says the round was not scored.

Report the device, iOS version and any step that differs. Note anything that feels slow or hard
to tap.

## 8. Expected appearance

A bright cartoon park on a mint background (the Little Doctors palette: teal, coral, yellow, white
rounded cards). Each entrance is a chunky shaded landmark on a little island plot — a note tree,
a drum hut, a mountain hall, a crystal cave, a castle, a cottage — with its mascot creature in
front. Zone views list big white activity cards with the creature on a soft circle. Activities open
in deep-teal panels with large buttons.

## 9. Verified before handoff (Claude Code, headless Chromium — not a real iPhone)

See HANDOFF.md, "Finite activity inventory", for the per-activity results. In summary:
every one of the 22 park game modes was played through the interface at 390 × 844, 844 × 390 and
1280 × 800 (practice round with feedback, a challenge won, creature/reward granted, return to its
zone); the four original challenges (singing with a **simulated** microphone), the three theory
activities, garden, composer, restart, duplicate-award, cancel/background, backup export, invalid
import, fresh-profile restore, legacy-save migration, keyboard, reduced motion and touch-target
sizes at four screen sizes (including 320 × 568).

## 10. Known limitations (not deployment blockers)

- **No real iPhone test yet**: Safari rendering, touch feel, sound quality, and live singing
  accuracy (the pitch detector is verified only on synthetic audio; singing was accepted with a
  simulated microphone).
- Timing games were verified with exactly timed synthetic taps. Whether their tolerances feel fair
  to a real player is for Jason to judge.
- The bundle grew to ~344 kB (still one small static site).
- The production build keeps a small debug handle (`window.__pitchlings`) and an answer probe
  (`window.__pitchlingsProbe`, a no-op unless a test installs it); neither holds secrets.

## 11. Rollback

The existing playtest is untouched, so rollback is simply: stop sharing or remove the preview.
