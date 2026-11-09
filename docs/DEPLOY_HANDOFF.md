# Pitchlings — deployment handoff (private HTTPS preview)

Prepared by Claude Code, November 9, 2026 (PITCHLINGS PREDEPLOYv1). The build is finished and
verified; the next session only needs to **publish it as a separate private preview**. No
development, redesign or debugging should be required.

## 1. What to deploy

| | |
| --- | --- |
| Repository | `https://github.com/moonj74-glitch/pitchlings` |
| Branch | `claude/adoring-bell-qnl0a6` |
| Verified code commit | `e04b53b` (full SHA in `git log`; later commits on the branch, if any, are documentation only) |
| Do **not** use | `main` (`43e3a7c`, older 3D version) or open draft PR #1 (old Vibe branch) |
| Version | 0.3.0 (`package.json`) |

Check that nothing that affects the build changed after the verified commit — this must print nothing:

```bash
git diff e04b53b HEAD -- src index.html styles.css package.json package-lock.json vite.config.js
```

## 2. Build (exact commands)

Requirements: Node **22 LTS** (verified on 22.23.4; Vite 8 needs Node ≥ 20.19 or ≥ 22.12) and npm.

```bash
git clone https://github.com/moonj74-glitch/pitchlings
cd pitchlings
git checkout claude/adoring-bell-qnl0a6
npm ci              # reproducible install from package-lock.json (only dev tool: Vite)
npm run check       # 253 tests + production build + static-output check
```

Expected end of `npm run check`:

```
# pass 253
# fail 0
verify-dist: OK — 4 files, ~201 kB, relative paths, no external loads, no source maps, no secret-like strings.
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

## 7. Smoke test after publishing (about 10 minutes)

Use the preview URL in **Safari on an iPhone** (and optionally a desktop browser). Expected looks:
`docs/deploy-reference/0-title.png`, `1-map.png`, `2-settlement.png`.

1. Page loads with the PITCHLINGS title and a **▶ Play** button (not "Reload game"). Tap Play.
2. Welcome window appears (fresh origin). Close it. The illustrated night-sky island map shows
   winding paths, a river with bridges, sleeping creatures with "z" bubbles, and place labels.
3. Tap **Arpeggio**: the character walks there along the path (about a second; tapping again
   arrives at once). The bottom card says "Not befriended yet" with a **▶ Play** button.
4. Play note ID: tap Play the note, pick a wrong name and an octave — the wrong pick turns red and
   the choices narrow to 4 (Guided practice). A verdict with the answer and **Next round** appears
   and waits. Close (✖).
5. **Staccato**: play a rhythm round; notes on the staff light up with the clicks; tap it back.
6. **Legato**: tap Sing it now; Safari asks for the microphone (allow); singing shows the meter.
   Close ✖ — the orange/red microphone indicator in Safari must turn off.
7. **Chord Workshop**: lower the 3rd of the major chord — it sounds and is renamed minor.
8. **Harmony Hall** and **Circle of Fifths** open; on the circle choose A — "3 sharps".
9. **🔨** opens the Home Settlement garden: buy/place a Flower Patch on a glowing tile, tap it,
   Move, Remove. **🗺️ Map** returns to the map.
10. Reload the page and tap Play: you return to the same place with the same stars/creatures.
11. Background Safari during a challenge and come back: the challenge has closed, no sound plays.

Report the device, iOS version and any step that differs. Note anything that feels slow.

## 8. Expected appearance

A storybook island under a twilight sky (stars, moon, aurora) surrounded by sea: Home Settlement
cottage at the bottom; Pitch Grove (left) with Arpeggio's nest, Fermata's mossy stone and Legato's
moon pond; Rhythm Valley (right) with Staccato's drum hollow and a waterfall; Chord Workshop
cottage with a piano-key awning; Harmony Hall with columns and "I · IV · V"; the Circle of Fifths
Observatory with a turning ring of 12 dots on Starlight Peak. Creatures sleep until befriended,
then wake and move. The settlement is a floating isometric garden with a cottage and fence.

## 9. Verified before handoff (Claude Code, headless Chromium — not a real iPhone)

- Every destination opens its activity at 320 × 568, 390 × 844, 844 × 390, 820 × 1180 and
  1180 × 820; no horizontal page overflow; every visible button has an accessible name; no errors.
- Full journey with an old 3D-era save: migration, travel and skip, befriending (creature wakes,
  celebration), Workshop/Hall/Circle accuracy and shared key, settlement place/move/remove by
  real touch, a finger drag pans the garden without placing, reload identical.
- Note ID guided vs unaided kept separate; rhythm taps matching the audio clicks score 100 %;
  closing or backgrounding stops clicks, scoring and the (fake) microphone.
- Keyboard and dialogs: Enter travels and starts activities; overlays trap focus, Escape closes;
  reduced motion makes travel instant and stops animation.
- Performance under 4–6× CPU throttling: 60 fps median on the map; map animation pauses while an
  activity is open.
- Build served from a sub-folder works; fresh origin starts a new game.

## 10. Known limitations (not deployment blockers)

- **No real iPhone test yet**: Safari rendering, smoothness, touch feel, sound quality, and live
  singing accuracy (the pitch detector is verified only on synthetic audio).
- The settlement garden is wider than a phone at its large, easy-to-tap tile size; its corners need
  a short sideways swipe. Jason to judge whether smaller tiles that fit would be better.
- The production build keeps a small debug handle (`window.__pitchlings`) used by the browser
  tests; it holds no secrets.
- Only the four catchable creatures have illustrations; future creatures are listed in the
  collection as "coming soon".

## 11. Rollback

The existing playtest is untouched, so rollback is simply: stop sharing or remove the preview.
