# Pitchlings — notes for AI coding agents (Claude Code, Codex, Vibe)

Start with `docs/NEW_CHAT_HANDOFF.md`, then the newest section of `HANDOFF.md` and `README.md`.
They hold the scope, the holds and the rules (teaching rules, save protection, honest evidence labels).

## Paired GPT conversation

- This repository is paired with the ChatGPT conversation **"Pitchlings - Work"** in the ChatGPT
  project **"Video Games"**, overseen there by **"123 - Master Games & Software - Rebuild"**.
- Claude Code does most of the programming; GPT plans and reviews. GitHub is how the two sides see
  each other's work, so push your branch when you finish a milestone.
- Record every working session in `GPT-CLAUDE-LOG.md` (newest on top): what changed, what's next,
  and what you need from the other side.
- Before editing, fetch and check for commits GPT (or Vibe) pushed. Never overwrite or force-push
  over work you didn't make.

## Working line

- The current line is `claude/adoring-bell-qnl0a6` (`afb6de0`, GAME DAY v1) and branches built on it.
  `claude/pitchlings-dec5` duplicated the same features and is not to be merged or built on.

## Holds that stay in force

- Don't merge into `main`, deploy or publish without Jason's explicit go-ahead.
- Don't touch the existing playtest hosting targets named in `docs/NEW_CHAT_HANDOFF.md`.
- Run `npm run check` before each push and the relevant `npm run e2e` scripts for behaviour changes.
