# Bot casting personality (Dec 5, plan only)

Builds on plans/ai-personalities.md (habits = *what* they cast). This adds *how* they cast, so each bot feels
like the person in its portrait. Everything here is something the player can see and read: no sound, no numbers.

## Five layers per bot
- **Rhythm:** the timing of their casts (steady, bursty, patient, sudden).
- **Hand:** how their drawings look and move on screen (speed, neatness, pauses, flourishes, mistakes).
- **Tell:** a small visible habit before their favorite move. Learning a bot = learning its tell. Tells get
  subtler up the ladder but never vanish.
- **Mood:** how they change as the fight swings (low HP, winning, losing).
- **Signature moment:** one thing only this bot does.

Rules: tells and moods change only *how* a bot plays, never its skill numbers (the difficulty curve in
balance.md stays). Every tell must be fair (shown early enough to react to at that floor's speed).

## Bots
| Bot | Rhythm | Hand | Tell | Mood | Signature |
|---|---|---|---|---|---|
| Old Bram | Slow and steady, like a metronome | Big, slow, wobbly strokes | Long wind-up before a wall | Low: speeds up a little ("now this is a fight") | Sometimes nods off: a long pause, then a startled fast cast |
| Pip | Bursts, then stalls | Fast and messy, overshoots lines, some fizzle | A flurry of tiny lights before a big one | Low: panics, more fizzles | Gets carried away: chains casts until one fizzles |
| Miss Hollis | Even and measured | Neat, precise, a little slow | Always chills first, then pauses one beat | Winning: slower and smugger | Corrects you: answers your favorite spell with its textbook counter |
| Brother Alden | Calm, unhurried | Smooth, round strokes | Heals early, before he needs it | You low: gets faster and "kinder" (pressure) | Heals himself right after hurting you |
| Morwen | Teasing: starts and stops | Draws one shape, turns it into another at the end | A curse is always drawn slowly, on purpose | You cursed: goes quiet and waits | The fake: half-draws Execute and drops it |
| Master Ito | Long pauses, then exactly-timed casts | Slow, calm, perfect lines | Stops drawing completely when he's about to counter | Never changes (his lesson is patience) | Waits out your whole drawing before answering |
| Nyx | Silent gaps, then sudden bursts | Hidden by Shroud, only the end shows | The arena goes still before a burst | Low: more Shroud | Two casts back to back from the dark |
| Proctor Vell | Strict, regular beats | Square, rigid strokes | Watches: stops casting while you draw long | Losing: more interrupts, less damage | Marks your mistakes: punishes the same slip twice |
| Rook | Showy, uneven | Fast with extra flourishes | Celebrates: a tiny pause after landing a hit | Losing: sloppy flourishes, misses | Shows off: casts a combo when a simple spell would do |
| Gideon | Very still, then instant | Short, sharp, minimal strokes | No tell when ready (his lesson is your own mistakes) | Never rattled | Strikes the moment you fizzle or get stunned |
| Tamsin | Changes with her side | Green side: flowing. Violet side: sharp and quick | The mask glows brighter before a style swap | Low: swaps sides more often | The swap: her whole rhythm and hand change at once |
| Lady Glass | Echoes yours | Draws your favorite spells back at you, in your rhythm | Hesitates once before copying | Low: copies faster and colder | Sure parry: the same spell three times in a row is always parried |
| The Archwizard | Calm and flawless | Unhurried, perfect | Barely any (a fraction of a second) | Never changes | Final phase at 25%: stillness, three-cast burst, slightly sharper after |

## Built (Dec 5)
- Rhythm + Hand for Bram, Pip, Hollis, Alden (apps/web/src/botHands.ts).
- Tells (battle.ts `tell`, `holdTells`), habit casts only, shrinking up the ladder (x1 at Bram to x0.45 at the
  top): Bram +700 ms wind-up before heavies; Pip's light right before his heavy drawn 40% faster; Hollis +350 ms
  beat before the hit after a chill; Morwen's curses drawn up to 40% slower; Nyx +450 ms stillness before Shroud;
  Ito holds while you're charged (existing); Vell holds still while you draw (up to 1.5 s); Rook +350 ms pause
  after landing a hit; Tamsin +500 ms on her first cast after a swap; Lady Glass holds while you charge your
  favorite element; Archwizard +150 ms; Gideon none; Alden's tell is his early heals (existing).
- Ladder sim (30 games/pair, quick): order kept vs no tells. Morwen < Alden and Nyx = Ito were already so.

- Hands and rhythms for all 13 (botHands.ts); Tamsin's hand and rhythm flip with each swap.
- Moods (battle.ts `mood`, recomputed from the base style each tick): Bram low quicker; Pip low faster, more misses,
  messier hand; Hollis winning slower; Alden faster when you're low; Morwen slower while you're cursed; Nyx and
  Lady Glass lean on their habit when low; Vell more interrupts when losing; Rook combos when winning, sloppy
  when losing; Tamsin swaps twice as often when low. Ito, Gideon, Archwizard: none.
- Signature moments: Bram nods off then draws the next one 30% faster; Hollis answers your fizzle at once; Alden
  heals right after hurting you (25%); Morwen fakes 40% more often; Nyx casts twice back to back after Shroud;
  Rook pauses after hits and shows off; Tamsin's swap changes her whole hand. Dropped (Dec 5, user): Lady Glass remembering
  across fights (everything stays fresh within a fight) and the Archwizard replaying other bots' moments (breaks
  as bots come and go). Added: Vell punishes the same kind of slip (fizzle, silence, lock, stagger) the second time, at once and big; Lady Glass always parries, perfectly timed, the same spell thrown a third time in a row; the Archwizard at 25% HP goes still ~1.2 s, casts three back to back, then stays a touch sharper (every x0.93, tell gone).

## Build order
1. Rhythm + Hand for the Apprentice bots (Bram, Pip, Hollis, Alden): the cheapest and most visible.
2. Tells for all bots, and check each one is readable at its floor's speed.
3. Moods and signature moments.
4. Playtest each tier before the next (as in ai-personalities.md).

## Open questions
- Does the bot's drawing show on screen the same way the player's does? If not, "Hand" needs that first.
- Dec 5 (user): drawing pace back to even speed for every bot; the uneven per-bot pace read as jitter. Hand shapes and rhythms stay.
- Dec 6: hands toned down (drift, overshoot, flourish about a third to half; Vell grid snap removed). Old values looked like bad drawing on purpose. Shape only, no timing change, so balance unchanged.
