# Abracaduel: Overview

What the game is today, and where the details live (updated Dec 16, 2026).

## The game

A 3D real-time wizard duel cast with your hands in front of a webcam. **Sign with one hand to charge, draw a shape with the other hand's index finger, and move your open hand to cast.** Video never leaves the device.

- **Three classes** (`plans/classes.md`, `plans/enchanter.md`):
  - **Elementalist:** direct hits, speed/timing mix-ups (Super), and 2-element combos. ASL letters F Fire, I Ice, L Lightning, E Earth, W Water (+ C for combos). Angelic (A) and Unholy (U) are switched off on Elementalist (`MAGIC_ON` in `spells.ts`).
  - **Summoner:** calls temporary familiars (Wolf, Dragon, Golem, Fairy, Raven) with custom hand signs + drawings, orders them, flips stances (H), and uses Pack (V + line → push Rally, pull Intercept).
  - **Enchanter:** polarity casting across 6 charges (Blight, Ward, Time, Fury, Veil, Verdict) — push a rune for a Curse, pull for a Buff, push a line for Light Hex, or drop Verdict's line to Detonate.
- **Power:** each charge has a power %; casting drains it and it refills over time. Power shows on the spell visuals (primed sparks over the cutoff), never as foe meters.
- **Defense:** everyone can parry (push both hands just before a hit; bigger spells have a bigger window). Counterspells are switched off as a trial (`COUNTERS_ON` in `spells.ts`).
- **Super (Elementalist only):** pull back, hold, then push: up to 1.5× damage and a slower flight.
- Numbers live in `apps/web/src/combat.ts` and `apps/web/src/classes.ts`; the Spellbook and Tutorial read the same constants.

## Modes

- **Play:** Casual queue (1v1 or 2v2, parties of two), Ranked (switched off while rules settle), Custom rooms with a 4-letter code (up to 4 players, host sets HP and map). The server runs every online fight (`server/`).
- **Bots:** tower of 13 practice wizards (`AI Difficulty.md`, `apps/web/src/battle.ts`).
- **Training dummy:** one or two dummies, chosen class (Elementalist, Summoner, Enchanter), spells, speeds and aids.
- **Tutorial:** 3D interactive tutorial over the dummy covering Elementalist, Summoner, and Enchanter basics plus full spell chapters.
- **Accounts (optional):** Google sign-in, wizard name, friends, match history. Guests play everything except Ranked (`plans/accounts.md`).

## Team modes

- Aiming: while a spell is ready, the signing hand's screen zone picks the target. Heals go to the most hurt ally.
- A disconnected player has 15 s; forfeit is a team vote.

## Audience and respect

- Gamers, ASL learners and the curious, and fluent signers (likely the top players).
- Say what it is: "Cast spells with the ASL alphabet." It practices fingerspelling handshapes; it doesn't teach ASL as a language. Never add non-standard sign variants as game allowances (`Recognition.md`, "Palm-out H").

## Where things are

| What | Where |
| --- | --- |
| How it's built | `Tech Stack.md` |
| Recognition, retraining | `Recognition.md` |
| Training a hand model | `Training Hand Models.md` |
| UI look, HUD, mobile rules | `UI Design.md` |
| 3D arena & Blender pipeline | `plans/3d-arena.md`, `blender/README.md` |
| Classes & Enchanter design | `plans/classes.md`, `plans/enchanter.md` |
| Practice AI | `AI Difficulty.md`, `plans/ai-new-spells.md`, `apps/web/src/battle.ts` |
| Balance log | `plans/balance.md` |
| Ideas for later | `Future Plans.md` |
| Deploying | `deploy/README.md`, `server/README.md` |
| Privacy policy | `apps/web/src/PrivacyPage.tsx`, rules in `CLAUDE.md` |
