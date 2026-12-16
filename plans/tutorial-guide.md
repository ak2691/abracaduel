# Guided tutorial (Dec 16, direction A: floating wisp) — first version built

The user picked A over a mentor wizard and a spotlight-only guide. Today's tutorial is a manual you click through;
this one walks you through the game.

## Shape

- **Basics, one guided flow per class.** The wisp talks, then waits for you to do the thing. There's no Next button;
  a line with no task moves on after a few seconds, or when you tap the bubble.
- **Spellbook practice unlocks after the basics.** Today's "All spells" chapters become a spell list that sits on the
  right on desktop (a sheet on phones). Pick a spell, read its numbers, try it on the dummy. The old All lessons
  window goes; the Spellbook is the new home for every spell.
- **Effects and familiars carry over between steps.** Only a chapter's first step starts the fight fresh (built Dec 16).

## The wisp

- Built as layered CSS glow, not three.js (`Wisp.tsx`): the arena renders in a worker, and most targets are page UI.
  A 3D wisp would need worker messages every frame or a second WebGL canvas ([[performance-first]]).
- It floats near what it's explaining: your wizard, the dummy, a power chip, your parry ring, the crystals. A short
  bubble beside it holds 1–2 lines in the title font.
- It never covers the drawing frames ([[clean-hud]]). Every line is on screen, with no voice needed ([[no-sound-required]]).

## What each class's basics teach (draft, to confirm)

**All classes:** show your hands, sign, draw, open your hand, push. What your health bar and the dummy's mean.

**Elementalist:** light, heavy, signature. Power: each cast drains that element's chip, and low power hits softer.
Some spells need a minimum power. Parry: the ring around *your* wizard turns white, then you push both hands. The
window is 100 ms for a light, 150 ms for a heavy and 200 ms for a signature, and a parry sends the spell back.

**Summoner:** call a familiar and order it (Push/Pull). One familiar alone fades slower; two cost more and fade
faster. A third call replaces the weakest. Crystals. Rally and Intercept.

**Enchanter:** runes push a curse or pull a buff. Effects run on timers and combine (example: Blight then Hex Bomb).
Hasten and Time.

Each class ends with: "Want every spell? Open the Spellbook."

## Open questions (defaults used for now: one wisp, no name; finished basics saved in browser storage)

- Does the wisp have a name, and is it one wisp for all classes or one per class (fire spark, little wolf, rune)?
- Should finishing a class's basics be saved, so the Spellbook stays unlocked?
