# Channel (power recovery stance) — SHELVED Dec 5 (built, then removed)

## Why it was shelved (Dec 5)
Don't rebuild without a new answer to these:
- Power management is a core skill: you read what's low and plan around fixed recovery timings. A way to speed
  recovery replaces planning with fixing it later.
- It undoes punishments: Plasma's power hit, counterspell drain and wear are meant to stick for a while.
- No middle ground: strong enough to matter skips resource play; weak enough not to breaks it is useless.
- Any easy pose (the 5 was tried) becomes the resting pose between throws, so it pays by default.
- Palms up was tried first: a front camera can't read it reliably.

## What it did
Hold **both hands open (a 5, palms to the camera), still**, while you have **no charge**. All your elements recover power faster
while you hold it. You can't do anything else while channeling.

- **Ramp:** 1.5× recovery for the first 1 s, then 3× after that (normal is 3%/s, so 4.5%/s, then 9%/s).
- **Cap 100%.** No overflow (it was considered and set aside until playtests ask for it).
- Elements only. Parry power recovers at the normal rate.

## Reading rules
- The pose is checked only when there's no charge. Any charge starting ends the channel right away, so it can't
  get in the way of signing.
- Both hands in a 5 (same open hand that drops a charge). Palms up was tried Dec 5 and dropped: hard to read from a front camera.
- Needs to be held still for ~0.3 s before it starts, so passing through the pose doesn't trigger it.

## Stops
- Getting hit, starting a charge, or a parry ends it, and the ramp starts over.
- **Grounded** (Earth) blocks all recovery, including the channel. That's Earth's built-in answer to it.
- The opponent sees it clearly (a glow that brightens when the ramp hits 3×). Must not cover the drawings.

## Why it's worth it
Normal recovery: 6% per element over 2 s. Channeling for 2 s: 4.5 + 9 = 13.5%, so +7.5% per element.
With 3 worn elements that's +22.5% total power, for ~0.6 of a heavy not thrown (a heavy costs 30%).
That's a small gain, and only when you're worn down. When you're near full it gives almost nothing.
Waiting longer pays more per second, but it also gives them more time to land a combo.

## Counters
Any hit (combos are the best punish), Earth's Grounded, and pressure in general. No new rule needed.

## Open
- Bots: when to channel (worn down, safe range) and when to punish someone else channeling.
- Tutorial line + Spellbook entry.

## Built (Dec 5)
- Engine: `Combat.channel()` in combat.ts (CHANNEL_RATE, CHANNEL_RAMP_MS); server message `channel`.
- Pose: `isOpen()` on both hands in SpellPage.tsx.
- Shows: a glow on your palms, a status icon (1.5×/3×) for both players, a Spellbook row.
- Bots don't channel yet.
