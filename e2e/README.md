# Browser checks

These drive the real game in headless Chromium (software WebGL) with Playwright, the way a
player would: walking, tapping, answering, and reading what the game saved.

    npm run build
    npm run e2e                     # everything, about an hour
    npm run e2e -- newplayer sound  # only some

The runner starts its own server for `dist/`, runs one script at a time, and writes logs and
screenshots to `e2e/out/` (not committed). Each line of the summary is ✓ or ✗ with its log.
Playwright and its Chromium must already be installed (they are in Claude Code cloud sessions).

| Script | What it checks |
|---|---|
| `newplayer` | Penta's welcome, the first win and gift, the challenge, the walking friend, the garden gift, reload, read-aloud, Skip, an existing save, choosing a companion |
| `sound` | the world's own sound channel is on while walking and silent in every activity, in the background and with Sound off |
| `starfall` | all eight steps fit on screen; the first-timer demo scores nothing |
| `fold` | what each game shows before any scrolling (measurement, read the log) |
| `modes` | all 22 park game modes: practice, a won challenge, the creature, the way back |
| `regression` | original challenges (simulated microphone), microphone denial, theory, garden, composer, lost and duplicate runs, cancel, background, restart, backups, old saves, keyboard, touch targets |
| `stations` | every station: walk there, its card, Play, the right panel, back to the same spot |
| `journey`, `phone`, `keyboard`, `answer` | walking by keys, drag and buttons; the Note Names answer flow |
| `timing` | the tap-along timing check saves the right allowance, stops if Settings closes, and a late tapper then wins a timing game |
| `tap-time` | real touch, mouse and keys count from when the tap landed, even while the page is frozen; uneven, early and late players still miss; held keys count once; the timing check and a saved allowance keep working |
| `held-key` | holding Space or Enter past the end of a round leaves the result on screen; a new key press, click or tap goes on |
| `perf` | draw calls and triangles per frame at four places; the 3D view survives losing its graphics context, and offers a reload if it does not come back |
| `offline` | manifest and icons load, the offline worker caches every file, and with no connection the game starts, walks and opens an activity |
| `jam` | the mixed jam unlocks after two games are won, draws its rounds from them, pays once, pays nothing if closed part-way, and leaves stars and creatures alone |
| `bandstand` | the plaza Bandstand lists its own tune and your saved songs; Perform puts the song's creatures on the bandstand and plays it on the world channel; Stop, walking away, a panel and the song's end each stop it; nothing is paid. The 3D garden shows what is placed and follows the garden screen; a reload keeps both |
| `regions` | pictures of each region (not a test) |

Simulated microphone and a speech recorder stand in for real hardware. None of this replaces
playing on a real phone with real ears.
