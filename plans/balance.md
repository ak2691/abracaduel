# Balance plan (Nov 24, 2026), built Nov 24

Goal: winning takes variety. Mix lights and heavies (jab, then hook when there's an opening), use every element, defend as well as attack. Spamming one thing, or only attacking, or only defending, should lose.


## Rules

| Rule | Value |
|---|---|
| Wear | By element. Light and Angelic −15% power (Nov 25: Angelic was −30%); heavy, signature, Unholy −30%. Lower power = less damage and heals, floor 30% (Nov 24: was 40%). 30% recovers every 8 s (Nov 24: was 5 s; two elements alternated recovered fully). Damage only. |
| Combo wear | Hits at the average of its two elements' power, takes 30% off each. |
| Heavy | No wind-up. Stricter H (both posts full height, crossbar between): ~1.1 s to draw. |
| Parry windows | Light 100 ms, heavy 150, signature 200, combo 150 (Nov 25: tightened after a playtest; signatures were ~100% parryable when focused). Glacier can't be parried. |
| Flight times | Light 320 ms, heavy 700, signature 850, combo 900. |
| Reflection | First 50%, then 35%, then the chain ends. A reflection flies 1.5× faster and its re-parry window is 100 ms. |
| Static | Every pulse 0.5 s (Storm 0.35 s), gaps unchanged. |
| One-hand mode | Removed. Two hands only. |
| Wear meter | A rail of every element with its %, left-middle of your half; the opponent's on the right (2v2 cards: worn elements only). Your charge shows its power ("Fire 62%"). |

## Spell numbers (changes in bold)

| | Light | Heavy | Effect |
|---|---|---|---|
| Fire | 7 | **18** | burn 4 / 8 |
| Earth | 10 | **24** | |
| Water | 6 | **16** | heals half of what it deals |
| Lightning | 5 | **16** | static: 1 / **3** pulses |
| Ice | 5 | **12** | chill 25% / **50%** |

Signatures: Frozen Prison **24** + 1 s silence + **60%** chill. Tidal Wave heal **28**. Thunderbolt **28** (it was the weakest spell per second). Combos keep the ~30% buff already in place.

## Per-spell math

Cycle = sign to throw for a reliable (not fast) human. Value includes burn, half of Water's heal, and a rough damage-equivalent for chill, static, silence and knock-down.

| Spell | Value | Cycle | DPS (raw) |
|---|---|---|---|
| Light (any) | 8–11 | 1.1 s | 7–10 |
| Heavy (any) | 21–26 | 1.85 s | 11–14 |
| Signature | 48–53 (Thunderbolt 37) | 2.55 s | 19–21 (14.5) |
| Combo | 70–95 | 4.05 s | 17–23 |

The opponent's state decides what's worth throwing (average defender):

| Thrown at… | Light Fire | Heavy Fire | Meteor |
|---|---|---|---|
| An idle opponent (watching, hands free) | 9.5 DPS | 5.4 (35% countered, 25% parried) | 4.8 (42% / 37%) |
| A busy opponent (mid-drawing) | 9.9 | 11.8 (7% / 6%) | 15.4 (8% / 9%) |

Jab when they're idle, hook when they're busy or silenced. Combos are mostly safe from counters (they need C + two elements + circle) but are the hardest to draw: a new player misdraws ~45% of them.

Element loops (heavies back to back, no defense): Fire only 6.3 DPS, Fire/Earth 7.7, Fire/Earth/Water 13.6, all five about the same with the Lightning and Ice utility counted. A fixed loop is also easy for the opponent and the AI to read.

## Ladder

Simulated win rates (model: two fighters on the same rules, 120 fights each). Player types:
- **Day-1 spammer:** Heavy Fire only, no defense.
- **Day-2 attacker:** mixes attacks, slow, misdraws often, barely defends.
- **Week-1:** counters sometimes, parries some heavies, a few combos.
- **Decent** and **good:** faster and more reliable at everything.

| # | Opponent | Day-1 spammer | Day-2 attacker | Week-1 | Decent | Good |
|---|---|---|---|---|---|---|
| | *now* → *proposed* | | | | | |
| 1 | Pebble | 92 → 0% | 100 → 92% | 100% | 100% | 100% |
| 2 | Ember | 100 → 9% | 100 → 92% | 100% | 100% | 100% |
| 3 | Frost | 45 → 0% | 100 → 59% | 97% | 100% | 100% |
| 4 | Cleric | 0% | 88 → 66% | 99% | 100% | 100% |
| 5 | Hexer | 86 → 2% | 100 → 76% | 100% | 100% | 100% |
| 6 | Tide | 0% | 91 → 16% | 100 → 92% | 98% | 100% |
| 7 | Zealot | 0% | 88 → 0% | 100 → 67% | 85% | 100% |
| 8 | Warden | 0% | 82 → 2% | 99 → 62% | 79% | 100% |
| 9 | Adept | 3 → 0% | 79 → 0% | 100 → 39% | 100 → 72% | 99% |
| 10 | Magus | 0% | 13 → 0% | 93 → 12% | 99 → 47% | 100% |
| 11 | Archmage | 0% | 0% | 40 → 0% | 79 → 10% | 100 → 68% |
| 12 | Lich | 0% | 0% | 7 → 0% | 27 → 1% | 97 → 43% |
| 13 | Ascendant | 0% | 0% | 0% | 3 → 0% | 30 → 22% |

- 1–5: an attack-only player still gets through, but spam doesn't.
- 6–8: you need to defend (Week-1 wins about 60–90%).
- 9–10: you need to play well.
- 11–13: you need to be good. Ascendant is about 1 in 5 for a good player. Hard, not impossible.

### Proposed AI settings

Speed is the share of base cast time (lower = faster); wait is the pause between casts.

| # | Opponent | Speed | Wait | Counters | Spam counter | Parry tries (heavy / sig) | Notes |
|---|---|---|---|---|---|---|---|
| 1 | Pebble | 1.0 | 2.0 s | 5% | 25% | — | adds some lights and signatures |
| 2 | Ember | 0.95 | 1.8 s | 10% | 35% | — | adds signatures |
| 3 | Frost | 0.9 | 1.7 s | 20% | 50% | — | Thermal Shock 15% |
| 4 | Cleric | 0.9 | 1.6 s | 15% | 50% | 10% / 15% | Water + Ice; heals below 60%; first bot that parries |
| 5 | Hexer | 0.85 | 1.45 s | 25% | 55% | 12% / 15% | Earth + Lightning, plus curses |
| 6 | Tide | 0.8 | 1.3 s | 35% | 60% | 15% / 20% | Storm 17% |
| 7 | Zealot | 0.78 | 1.25 s | 35% | 60% | 18% / 20% | Fire + Earth, plus Angelic/Unholy |
| 8 | Warden | 0.75 | 1.15 s | 38% | 75% | 20% / 25% | first one that reads patterns |
| 9 | Adept | 0.68 | 0.95 s | 40% | 80% | 22% / 28% | |
| 10 | Magus | 0.62 | 0.8 s | 48% | 85% | 30% / 35% | |
| 11 | Archmage | 0.57 | 0.7 s | 56% | 90% | 42% / 46% | |
| 12 | Lich | 0.55 | 0.65 s | 60% | 92% | 45% / 50% | |
| 13 | Ascendant | 0.53 | 0.6 s | 66% | 95% | 50% / 55% | |

- **Single-element bots get a second element.** Wear would otherwise cripple them; Cleric, Hexer and Zealot keep their identity through their Angelic/Unholy spells.
- **Parry tries go up 1.6× against a spell you've thrown 3 times in a row.**
- **Parry aim goes from ~45% on a heavy at Cleric to ~75% at Ascendant,** following the bigger windows. Signatures are easier to parry than heavies, lights much harder.
- **Smart ones (Warden and up):**
  - Throw heavies and signatures when you're drawing or silenced, lights when you're idle.
  - Rotate toward their least-worn element.
  - Wait out your static pulses.
  - Skip a parry that would cost them a nearly finished heavy or signature.

## Caveats

- The model is rough. It values utility (chill, static, silence) in damage terms and leaves out Angelic/Unholy, Aegis and team play.
- It assumes AI cast times are ~1.55× a reliable human's, and it has no player who adapts mid-fight. Treat the ladder as a starting point.
- After building, rerun the in-game AI sim and playtest, especially rungs 6–8 and Ascendant.

## Defenses (Nov 24, later)

| | What it does | Best against |
|---|---|---|
| Parry | Sends their spell back at half power | Anything already flying |
| Interrupt | Their spell fizzles and they're locked out (no signing, drawing or throwing) for 0.75 s. A miss ("Whiffed") locks you out for 1 s. | Stopping a cast when you're sure |
| Counterspell | Stunned until your next spell hits them, at most 3 s | Signatures, combos, heals, reads |

Every stun (counterspell 3 s, Frozen Prison 1 s, Plasma 2 s) ends early when whoever stunned you hits you: one guaranteed follow-up, never a free chain.

Still open: loosen the circle (testers struggled to draw it) and show a big stun countdown on a stunned opponent.

## Playtest fixes (Nov 25)

- Advancing Glacier takes 6.5 s (was 5 s); no "Crushed!" text; its impact sound no longer plays after it's shattered (impact sounds now play on landing, so parried spells are silent too).
- AI drawing: per-combo times by complexity; signatures and combos barely speed up on harder rungs; combo letters and combo counters at human pace. See AI Difficulty.md.
- Intro bots show "Counter with X" (was computed but never shown).
- Open: audio dropping out under heavy fire, camera lag during Steam/Storm.
- Circle: needs 50% confidence (was 70%), and a closed loop that leans circle (30%+) counts when the drawing would otherwise fizzle.
- Training dummy: combos sign C and both letters 100 ms apart (longer at slower cast times), then draw; the cast-time setting lists combo times; the counter hint covers combos.
- Interrupts (Nov 25): landed = 0.75 s full lockout on them; missed = 1 s lockout on you ("Whiffed"). Missed counterspells have no extra cost. Re-holding the same letter after a throw recharges after 0.1 s (was 0.4 s).

## Rundown after wear passives, Plasma, Grave (Nov 24, late)

Cast time = sign + draw + ready, at a person's pace (sign 0.7 s, combo letters 1.2 s, ready 0.5 s; draw from
battle.ts DRAW_MS). "Value" = damage + heal + a rough worth for the effect. All fresh (100% power).

### Elements (light 1.8 s, heavy 3.0 s)
| El | Light | Heavy | Why it's viable |
|---|---|---|---|
| E | 10 | 24 | Hardest raw hits, no effect. The baseline. |
| F | 7+4 | 18+8 | Most damage over time; burn now worn too. |
| W | 6 (+3) | 16 (+8) | Lower hit, heals half. Best sustain. |
| L | 5 +1 pulse | 16 +3 pulses | Lowest hit; static stops their throws. Only at 70%+ power, so only the first L every ~5 s. |
| I | 5 +25% | 12 +50% | Lowest hit; chill boosts your next hit (scaled by wear). |
Heavies land at 8-9 value/s, lights 5.5-6/s but are hard to counter and wear half as much. Fine.

### Signatures (3.2-3.7 s)
| Spell | Value | /s | Note |
|---|---|---|---|
| Meteor | 50 | 13.5 | Most damage. |
| Tidal Wave | 25 + 28 heal | 15.6 | **Watch:** best swing of any signature. |
| Thunderbolt | 28 + 3 tight pulses | ~10 | Lockdown, not damage. |
| Earthquake | 38 + knockdown | ~12 | Wastes their sign. |
| Frozen Prison | 24 + 1 s silence + 60% chill | ~11 | Works on any element. |

### Combos (4.7-5.9 s)
| Combo | Value | /s | Note |
|---|---|---|---|
| Magma | 90 | 18.8 | The plain big one. Easy draw. |
| Glacier | 100 | 20.8 | Slow (8 s since Nov 28), only a combo counter stops it. |
| Storm | 75 + zaps | 15 | Punishes throwing. |
| Thermal | 60 + 50% chill | ~13.5 | Middle. |
| Steam | 32 + 6 s fog | ~11-13 | Only as good as their attack rate. **Weakest on paper.** |
| Twilight | 0 + 8 s x2 / x0.5 | ~20 if you follow up | Setup spell; worthless alone. |
| Sunfire | 75 + 55 heal | 22.8 | **Watch: biggest swing.** Hard draw (4.0 s) earns some of it; trim the burn to 45 if it dominates. |
| Plasma | 62 + interrupt + 50% cap | ~19-21 | Cap saves ~30-50 over ~8 s and kills their static. Now level with Magma for the hardest draw. |
| Grave | 34 + 10 s no-heal | 7 (no healer) / 16-20 (healer) | Situational now; easy draw no longer a free 42. |

### Unholy / Angelic
Doom (30 or a forced throw), Execute (15 + 30% missing, cap 60), Shroud (6 s, min 3 s), Heal 34, Regen 45,
Aegis 45. All worn by wear. No issues.

### Findings
1. **Sunfire** has the biggest swing (130). Watch it first.
2. **Tidal Wave** is the best signature by swing; Water overall is the sustain element. OK while counterable.
3. **Steam** is the weakest combo; consider STEAM_HIT 32 -> 40 if it goes unpicked.
4. Grave and Plasma now sit where intended.

### Practice AI check
Already handled: knockdowns (Plasma, Earthquake) restart its cast; Plasma's combo pick favors you mid-drawing
(it interrupts now); Grave favored after you heal; Warden and up pick fresher elements (power^3).
Gaps:
- **Frost-Zealot ignore wear**: random element, ~50% repeats with 2 elements, ~85% average power vs ~93%
  rotating. Makes them a bit softer; fix: give them `order: 'fresh'`.
- **Anti-light stoppers ignore the static cutoff**: it throws L line/heavy to stop your light spam even when its L
  is under 70% (no static). Fix: skip L stoppers when powerOf('enemy','L') < STATIC_CUTOFF.
- Combos and signatures don't check their own wear. Minor.
- It never targets *your* wear (e.g. Plasma when you're fresh). Fine below Lich; nice-to-have for Lich/Ascendant.

### Ladder (each rung vs the one before)
Gap between casts 2000 -> 600 ms and draw speed 1.0 -> 0.53 fall every rung, so raw pace always rises.
On top: Pebble alternates 2 elements; Ember never repeats and adds Lightning static; Frost adds chill + Thermal;
Cleric adds healing, Aegis, parrying (lower react than Frost, paid for by sustain); Hexer adds Unholy + Grave and
hints later; Tide 3 elements, circles, Storm; Zealot all magic, two combos; Warden reads you (25%) and stuns
your patterns, trades utility for that; Adept full ruleset, drops its own spell to counter; Magus capitalizes on
silences and rerolls; Archmage ramps and dodges; Lich punishes heals, reads 90%; Ascendant no mistakes, every
number above Lich. Two soft spots: Adept's smart 0.3 < Zealot's 0.4, and Tide = Zealot on spam counter (0.6);
both are covered by the faster pace.

### Applied after the rundown (Nov 24)
- **Sunfire** burn 55 -> 50 (heals what it burns): swing 130 -> 120, ~21/s. Still the top value, paid for by a
  hard draw, counterspells, and Grave (which stops its heal mid-burn, like any heal).
- **Steam**: no more 50% luck. Hit 32 -> 40; their next 2 attacks thrown within 6 s miss for sure (counted on the
  throw, so spells already flying land; counterspells get through). Worth ~40 + two of their throws: ~60-100
  over 5.5 s, 11-18/s. Below Magma, now a sure tempo/anti-big-spell pick. Two lights clear it (~3.6 s of theirs).
- **AI**: Frost-Zealot rotate elements (`fresh`); anti-light Lightning skipped under the static cutoff; smart
  bots clear Steam's misses with lights.

### Execute rework (Nov 24)
Old: 15 + 30% of missing HP, cap 60. At 350 HP it capped at 57% HP left and replaced Meteor all late game.
New: **30, or 60 if the target is cursed when it lands** (burning, chilled, static, Doomed, Exposed, fogged,
no-heal; not stuns, knockdowns or wear). Backfire on a counterspell: half (15 or 30).
- Only combo curses (Twilight 8 s, Steam 6 s, Grave 10 s, Sunfire 6 s, barely Magma/Storm) outlast Execute's
  ~4 s cast in 1v1, so "combo, then Execute" is the play; in 2v2 a teammate's curses count.
- Fresh and cursed: 60 vs Meteor 50, ~16.7/s: top signature (hardest draw), below combos (19-21/s).
- After Grave or Twilight (both wear Unholy): ~50, even with Meteor. A second Execute in the window: ~40.
- Watch: 2v2, where curses are near-constant. Fix if needed: cursed 60 -> 55.
- AI: favors Execute when you're cursed (more so when smart), avoids it when you're not.

### Wear recovery 8 s -> 10 s (Nov 24)
Recovers 30% per 10 s (3%/s). Heavies every ~3.3 s: two elements alternating sink toward ~50-60%; three in
rotation stay near full. Lightning static (70% cutoff) about once per 10 s per element. Plasma's 50% now takes
~17 s to clear (was ~13): stronger, watch it. Execute's second hit in a Grave window: ~38. Player text
talks in percentages: "takes 30% off" and "recovers 30% every 10 s".

### 10 s recovery check (Nov 24, simulated casts per bot, average power of its throws)
At 8 s, two elements alternating recovered exactly in time; at 10 s they sink to the floor. Two-element bots
collapse: Frost 75%, Cleric 56%, Hexer 40% (static only 9% of its Lightning), Zealot 36%. That breaks the
ladder (Zealot far weaker than Tide at 93%). Every other bot stays 91-97%.
Fix: a third element each: Frost I F W (97%), Cleric W I E (96%), Hexer E L I (92%, static 97%), Zealot F E W (91%).
Players: same rule. Two elements is now a losing rotation; three keeps you near full. Combos wear two at once,
so a combo player needs 4+ elements in play. Spell numbers themselves don't change.

### Hardest-draw buffs (Nov 24)
Real drawing time (user): Sunfire takes by far the longest, Plasma next.
- Sunfire burn 50 -> 55: swing back to 130, ~22.8/s. Top value, paid by the longest draw; Grave stops the heal.
- Glacier 95 -> 100: round number; still slow (6.5 s) and only a combo counterspell stops it.
- Plasma hit 42 -> 46 (not 50): with 10 s wear recovery its 50% cap now lasts ~17 s and is worth ~40-60 on
  its own. 46 + 20 burn + interrupt (~15) + cap (~50) = ~131 over ~5.9 s, ~22/s: level with Sunfire. At 50 it
  would be ~25/s, clearly the best combo.

### AI and dummy combo draw times ~2x signatures (Nov 24)
Humans drawing in the air to a camera are far slower than the old times assumed. Combo DRAW_MS (speed 1):
Grave 5.0, Glacier/Magma 5.2, Storm 5.6, Thermal 6.0, Steam/Twilight 6.2, Plasma 7.5, Sunfire 8.0 s (was
3.0-4.2; signatures stay 2.0-2.5). Full casts at speed 1 now ~6.7-9.7 s, so per-second combo values in this
file drop by about a third (about 1.5x slower): combos are big but slow, and far easier to see coming and counter.
Ladder order holds (every combo bot slows the same way); combo-heavy bots (Archmage up) lose a little pace.

### Ladder rework: three tiers, no dips (Nov 24)
Apprentice 1-4 (one mechanic each), Adept 5-9 (one system each), Master 10-13 (same kit, sharper; headline
trait on the tower: Magus Punisher, Archmage Dodger, Lich Mind reader, Ascendant Flawless).
Every skill number now holds or rises floor to floor: speed, gap, reaction, spam counter, parries, smarts,
stuns, reads, heals, dodges, drops, combo counters, circles; counter mistakes only fall (Pebble 30% -> Warden
15% -> Ascendant 0). Magic and combo rates and heal thresholds are personality, not difficulty.
Fixes: Pebble E W F, Ember F L I (3 elements each); Cleric react .2, Glacier at a low rate; Tide smart .32 and
Aegis; Zealot spam counter .65; Warden smart .42, circles .32; Adept smart .45, circles .35, mistakes .12.
Tower element dots now come from the bots' real settings (they had drifted).

### AI pacing: less waiting, slower drawing (Nov 24)
DRAW_MS light 600 -> 800, heavy 1800 -> 2400; every bot's wait between casts halved (Old Bram 2000 -> 1000 ...
Archmage 360, Lich 330, Ascendant 300). Time moves from idle to visible drawing you can react to.
Miss Hollis: the big hit (a heavy) starts the moment the chill is thrown, landing inside the 4 s chill (sim: 26 of
29 chills used by a hit, was ~0). Pip: Lightning while it has static, else its least-worn element; bursts of two
lights then a heavy; 70% less wait after a light. Sim vs an idle player (damage/s): Old Bram 5.1, Pip 3.5,
Miss Hollis 5.1, Brother Alden 4.2 (heals not counted). Pip's number is lower, but lights are near-impossible to
counter while Bram's heavies give ~3.6 s to counter: against a player who counters, Pip is the harder fight.

### AI drawing per floor (Nov 25)
Drawing time no longer comes from the speed setting (lines/heavies scaled fully, so the top was superhuman).
Per floor, easing geometrically from the bottom (Old Bram) to the top (The Archwizard):
heavy 4.0 -> 1.5 s, light a third of that (1.33 -> 0.5), signatures avg 5.5 -> 2.5 s (Meteor 6.25 -> 2.84),
combos ~10 -> ~6 s (Grave 9.2 / Sunfire 11.6 at the bottom, 5.5 / 7.0 at the top). Counter circles and quick
interrupts unchanged. Sim vs an idle player, damage/s: Old Bram 2.8, Pip 2.3, Miss Hollis 3.6, Brother Alden 3.1,
Morwen 3.4, Master Ito 3.6, Nyx 2.1 (Shroud casts), Proctor Vell 4.3, Rook 4.7, Gideon 5.2, Tamsin 5.2,
Lady Glass 5.8, The Archwizard 5.8. Heavy H check loosened (posts reach the top/bottom quarter, wider bands).

### Morwen and Nyx rework (Nov 25)
Vs a heavy spammer (sim, damage/s dealt / taken): Morwen was 2.3 / 4.4, below Brother Alden; Nyx 1.1 / 3.1.
Morwen (curser): Grave is the main setup (10 s), or an Ice light with an Execute started the moment it's thrown;
Execute drawn 55% faster and only thrown if a curse will still be on you when it lands; Doom only now and then.
Nyx (shadow): while Shrouded, quick hidden heavies (20% faster) instead of a slow signature.
After: Old Bram 2.5/3.9, Pip 2.0/4.4, Miss Hollis 2.7/4.6, Brother Alden 2.5/2.9, Morwen 3.2/4.3 (16 Executes in
6 min, all on a curse), Master Ito 2.3/3.1, Nyx 2.0/3.2, Proctor Vell 3.3/1.4. Watch: Nyx and Ito still trail Morwen.

### Doom buff and floor tuning (Nov 25)
Doom: only a spell at 70%+ power lifts it (a combo: its average power; counters always lift). Punishes the same
thing wear does; the AI throws its freshest element when Doomed.
Master Ito: when his counter lands, a quick heavy (30% faster draw) follows at once. Nyx: Shroud drawn 30% faster,
hidden heavies 35% faster, reacts .42. Rook reacts .5. The Archwizard's exam drops the slow styles (curser, combo).
Vs a heavy spammer, 16 sims per floor, net damage/s (dealt - taken): Old Bram -1.5, Pip -2.2, Miss Hollis -1.7,
Brother Alden -1.0, Morwen -0.9, Master Ito +0.3, Nyx -0.4, Proctor Vell +2.5, Rook +2.1, Gideon +3.2,
Tamsin +2.6, Lady Glass +3.9, The Archwizard +4.5. Small dips (Nyx/Ito, Rook/Vell, Tamsin/Gideon) are style
matchups vs this one player type (Vell's interrupts are built for heavy drawers), within ~0.6.

### Angelic wears half as fast (Nov 25)
Damage dodges wear by rotating elements; healing is all Angelic, so a second heal within 10 s was 70% and a third
40%. Now heal, regen and Aegis take 15% (like a light). Steady state: one Angelic spell every 5 s stays at
100% (was ~50%); every 2.5 s settles near 75%; spamming still sinks to the 30% floor. Heal amounts unchanged
(heal 34, regen 45 over 2.5 s, Aegis 45).
Check vs others: a heal every 5 s is ~6.8 HP/s, above most bots' damage/s (2-6) but it's a full draw that
deals nothing, and Grave (10 s no-heal), Lich (punishes heals) and interrupts answer it. Tidal Wave (Water) and
Sunfire heal on other elements and are unchanged. Cleric and other healer bots heal more often at full power:
small buff to those floors. Watch: a heal-every-5 s turtle against the low floors; if it stalls fights, trim
HEAL to 30 rather than bring back the full 30%.


### Heal 42 + cleanse (Nov 25)
Why: in an HP race a heal is worth its HP as damage, and two heavies of different elements in the same draw time
deal ~50 with effects, so heal 34 was never the right pick. Star heal 34 -> 42 and it now clears your burns,
chill and static. Not cleansed: Sunfire's leeching burn, Storm's damaging static (combo payoffs) and curses
(Doom, Grave, Exposed, fog), which stay the answers to healing.
Check vs others: 42 + a cleansed effect (a Fire heavy's 8 burn, a 50% chill before a heavy ~12, Thunderbolt
static ~15) is ~50-57 value, level with two fresh heavies (~50), still deals nothing and gives no pressure.
Grave still blocks it; Lich still punishes it. Regen (45 over 2.5 s) and Aegis unchanged; regen no longer the
better heal per draw. Tidal Wave (25 + 28 heal) is now less heal than a star but also hits: fine.
Healer bots (Cleric, Tide, Zealot, Warden up) heal 42 at healBelow: ~24% more per heal, small buff to those
floors; they don't yet heal on purpose to cleanse. Watch: Fire and Ice punch value drops a little vs a healer.

### Regen 60, bots cleanse (Nov 25)
After heal 42 + cleanse, regen (45 over 2.5 s, counterable mid-tick, no cleanse) lost to the star everywhere.
Regen 9 -> 12 per tick: 60 over 2.5 s. Two heals with two jobs: star = 42 now + cleanse; regen = most HP, but
delayed and a counterspell cuts off what's left. Regen ~43% more HP than the star, the same as before (45 vs 34).
Check vs others: 60 over ~hourglass draw + 2.5 s is still below two fresh heavies plus their effects once the
counter risk is counted, deals nothing; Grave blocks it, Lich punishes it. Healer bots' low-HP regen +33%: small
buff to Cleric/Tide/Zealot/Warden and up.
Bots: a healer that's burning, chilled or static and under 90% HP stars it off (chance 25% + 50% x smart,
shares the 6 s heal cooldown). Higher floors cleanse more; Fire/Ice/Lightning setups vs healers are a bit weaker.

### Heal clears every debuff, Grave reworked, Earthquake knockdown needs full Earth (Nov 25)
- Heal (star) now clears every debuff: all burns (Sunfire's and Plasma's too), chill, all static (Storm too),
  Doom, Exposed, Steam fog and Grave. Under a Grave it clears the Grave but heals 0 that time.
- Grave: was "no healing and no Angelic spells". Now: nothing heals them or gives them armor for 10 s (heal,
  regen, Tidal Wave, Water mend, Sunfire leech, Aegis). Other Angelic spells and the Angelic counterspell work.
  Answer to it: a Heal (no HP) to clear it, then heal normally.
- Earthquake: the knockdown (charge and readied spell lost) only happens at 100% Earth power. Worn Earth still
  hits 38 x power, no knockdown.
Check vs others: Heal is now the universal answer to setups (Doom, Twilight, Steam, Storm, Sunfire, Grave),
but it costs a full star draw that deals nothing and Grave turns one heal into 0 HP. Combo payoffs vs a healer
drop (Sunfire's burn, Storm's pulses, Twilight's window can be wiped mid-way): watch Zealot/Archmage pace.
Earthquake: spamming it loses the knockdown, so its value drops from ~38 + knockdown (~15) to 38 x power when
worn; at full Earth unchanged. Execute vs a healer: cursed bonus easier to wipe.
Bots: healers now star off any debuff (Grave, Doom, Exposed, fog too), same 6 s cooldown and chance.

### Cleanse needs full Angelic power; bot combos 9 s to 4 s (Nov 25)
- Heal's cleanse only happens at 100% Angelic power. A worn heal still heals (x power) but clears nothing, so a
  second heal within ~10 s can't keep you clean. Under a Grave a worn heal does nothing at all.
  Bots only heal to cleanse when their Angelic is fresh.
- Practice AI combo draw (average combo, before each combo's own size factor): was ~10 s to ~6 s geometric;
  now 9 s to 4 s, half geometric and half linear. Floors 1-13: 9.0, 8.5, 8.0, 7.5, 7.1, 6.7, 6.2, 5.8, 5.5,
  5.1, 4.7, 4.3, 4.0 s. Grave/Sunfire still differ from that by sqrt(their DRAW_MS / average).
Check vs others: combo bots (Archmage up) land combos ~25-35% sooner at the top, ~10% at the bottom. Still slower
than a signature (2.5-5.5 s) at every floor, still visible long enough to counter with C + two letters + circle.
With heal's cleanse limited, a combo's payoff is only wiped by a fresh heal. Watch: Archmage/Lich/Ascendant pace.

### Bots cash in their setups; waits vary by what was thrown (Nov 25)
Problem (user, vs Lady Glass): an Ice light, then a slow combo; the chill expired unused.
- New skill setupSense (chance to cash in its own setup): Apprentice 0, Hexer .3, Tide .35, Zealot .4,
  Warden .45, Adept .55, Magus .75, Archmage .85, Lich .95, Ascendant 1.
- Setups: any Ice attack or Frozen Prison (chill, 4 s after it lands), Thermal (chill), Twilight (Exposed, 8 s).
  Not counters or quick interrupts.
- On throwing one, the payoff starts at once (no wait): the first of Execute (if it has it), a signature, a
  heavy, a light, from its freshest non-Ice element, whose charge + draw + push + flight lands inside the
  window. Never a combo. Hand check: Master Ice light -> ~4.07 s window; heavy ~3-3.5 s fits, signature
  ~4.3 s mostly doesn't. Twilight's 8 s fits a signature at every Adept/Master floor.
- Waits between casts now depend on the last throw: x0.6 after a light, x1 heavy, x1.2 signature/Magic,
  x1.4 combo (then the usual +/-20% jitter). Average pace about the same; more rhythm.
Check vs others: chill's +25/50% and Twilight's double damage now actually get used on Adept/Master floors,
so those floors hit harder in bursts (a heavy at +50% after an Ice heavy). Counter play: the payoff is visible
(it starts at once, as a non-Ice element) and interruptible; a full-power heal clears the chill first.
Not simulated (no sim script saved); watch Adept tier (Hexer-Adept) for a difficulty jump.

### Heavy chill 5 s; Adept and up always cash in, after a reaction beat (Nov 25)
- Chill duration: Ice light and Thermal 4 s (unchanged); Ice heavy and Frozen Prison 5 s (was 4). Bonus
  unchanged (+25% light, +50% heavy, +60% Prison). For players too: Ice heavy -> heavy is now a real combo.
- Bots: setupSense (a chance) replaced by setupDelay: every Adept and Master bot follows up its own setup,
  after a reaction beat: Morwen 0.6 s, Ito 0.55, Nyx 0.5, Vell 0.45, Rook 0.4, Gideon 0.3, Tamsin 0.25,
  Lady Glass 0.2, Archwizard 0.15 s. Apprentice bots never do (Miss Hollis keeps her own chill habit).
- Fit check (window from the throw: flight + chill - 0.25 s slack): after an Ice heavy ~5.45 s, after an Ice
  light ~4.07 s. Morwen: 0.6 + heavy ~4.5 = 5.1 s fits after a heavy; after a light only a light fits.
  Rook: 0.4 + heavy ~3.7 = 4.1 s, heavy after a heavy easily, after a light just at the edge. Master: heavy
  or Execute after either; a signature after Twilight (8 s).
Check vs others: Adept floors get a steady chill->heavy rhythm (+50% on the follow-up). Readable: Ice first,
a beat, then a non-Ice heavy you can interrupt; a full-power heal clears the chill. Watch the floor 4 -> 5 jump.

### Faster Master signatures, smaller gap between signatures (Nov 25)
Practice AI signature draw: average 5.5 s (floor 1) to 2.0 s (floor 13), was 2.5 s at the top; each
signature now scales by sqrt(its size / average) like combos (was fully linear, so Meteor was 14% slower than
average and Heal 18% faster). Drawing time only (signing and the push come on top):
  floor:            1     5     9     10    11    12    13
  Meteor          5.86  4.18  2.99  2.75  2.52  2.32  2.13   (was 6.25 ... 2.84 at 13)
  Earthquake/Exec 5.74  4.10  2.93  2.69  2.47  2.27  2.09
  Thunder/Tidal   5.50  3.93  2.80  2.58  2.37  2.18  2.00
  Prison/Aegis    5.24  3.74  2.67  2.46  2.26  2.07  1.91
  Heal/Doom       4.97  3.55  2.53  2.33  2.14  1.97  1.81   (was 4.50 ... 2.05 at 13)
Check vs others: Master signatures land ~0.3-0.7 s sooner, still slower than a heavy (1.5-1.9 s) so still
readable and interruptible; punisher/Ito/Nyx speed-ups stack on top as before. Low floors: big signatures a
bit quicker, small ones (Heal, Doom) a bit slower; average unchanged. Twilight payoffs fit a signature more
often. Watch: Gideon-Archwizard pace and Meteor/Earthquake burst.

### Fastest heavy 1.2 s (Nov 25)
Practice AI heavy draw, floor 1 to 13 (geometric): 4.0, 3.62, 3.27, 2.96, 2.68, 2.42, 2.19, 1.98, 1.79, 1.62,
1.47, 1.33, 1.20 s (was 4.0 ... 1.5 at the top; floor 9 was 2.08). Lights are a third: 0.4 s at the top.
Keeps a ~0.8 s step to the average signature (2.0 s). Interrupt window vs the top heavy: ~1.2 s draw + 0.7 s
flight. Adept follow-ups fit more easily (Morwen heavy 2.68 s, was 2.88). Watch: Archwizard lights (0.4 s)
and whether Master heavies are still readable.

### Bot combos 8.5 s to 3.5 s (Nov 25)
Average combo draw, floors 1-13 (half geometric, half linear): 8.5, 7.99, 7.5, 7.03, 6.58, 6.14, 5.73, 5.32,
4.94, 4.56, 4.2, 3.84, 3.5 s (was 9.0 ... 4.0). Per combo (sqrt of its size), floor 1 / floor 13: Grave
7.8 / 3.2, Glacier and Magma 8.0 / 3.3, Storm 8.3 / 3.4, Thermal 8.6 / 3.5, Steam and Twilight 8.7 / 3.6,
Plasma 9.6 / 4.0, Sunfire 9.9 / 4.1 s. Still ~1.5 s slower than a signature (2.0 s) at the top, plus ~0.6 s of
signing three letters: readable and counterable. Watch Archmage-Archwizard combo pressure.

### Storm: four bumps (Nov 25)
Storm's drawing now has exactly four bumps (was three): it was barely slower to draw than Thunderbolt for a
combo. Bolt line lengths are free (only 3 lines matter). Bot Storm draw time scales up: DRAW_MS 5600 -> 6100,
so 8.6 s on floor 1, 3.6 s at the Archwizard (was 8.3 / 3.4). No damage change: a slightly longer draw makes
it a touch easier to see coming and counter. Watch: Tide (its only combo) and top combo bots.

### Storm drawn as fast as Magma (Nov 25)
User: four bumps and a 3-line bolt is a simple drawing, about Magma's difficulty. Bot DRAW_MS cloud 6100 -> 5200
(= Magma, Glacier): 8.0 s on floor 1, 3.3 s at the Archwizard (was 8.6 / 3.6). Magma unchanged. No damage
change; Storm (25 + 5 pulses of 10, throws in a pulse fizzle and cost 15) lands a little sooner, so its
pulses catch more throws. Watch Tide (Storm is its only combo).

### Parry reflects at full power, no lock on a landed parry (Nov 25)
User: 50% didn't pay for the risk (drop your cast, a miss takes the full hit and staggers, it can be sent back).
REFLECT_POWER [0.5, 0.35] -> [1, 0.5]; a third parry still destroys it. A landed parry no longer stops your
throws (PARRY_HIT_MS 500 removed, along with its "Parried" icon); a miss is unchanged (staggered). Vs all: big
hits (Meteor, Doom, Execute, combos) are now a real gamble for the caster against high-parry bots (Archmage,
Lich), but their windows are already light on reflects (1.5x speed, 100 ms window). Glacier stays unparryable.
Watch: the Lich's reparry (0.12) now returns 50% where it used to return 35%.

### Parry window 100 ms for every spell (Nov 25)
User: with full-power reflects, and heavies/signatures now flying slower (easy to read), the bigger windows
(heavy 150, signature 200, combo 150) made parrying them too easy. All now 100 ms, same as lights. Offsets the
reflect buff above; the user will playtest that it isn't too hard. Bots' parry rates unchanged (watch them).

### Parry wear, bots punish turtling (Nov 25)
User: pure parrying (no casting) did better vs the Archwizard than casting. No cooldowns (only stagger/stun).
Parry now has its own wear ('P', a "Parry" chip): each landed parry takes 30% (floor 30%, 30%
back every 10 s), multiplying the reflect: 100 -> 70 -> 40 -> 30%. Misses add none (stagger already punishes).
Bots with read > 0 (Warden up): if your parry is worn and you haven't attacked for 4 s, they bait with lights
(each parry wears you more) and throw signatures once your parry is at 70% or less; capitalize bots also throw
a signature while you're staggered; smart bots pick Glacier (unparryable) 3x as often. Vs all: casting is
unchanged, and a player who mixes parries in at most one per 10 s stays at full reflect.

### Worn parry lets damage through (Nov 25)
User idea. A parry at power p (parry wear) sends back p and the other (1 - p) of the spell lands on you at
once (effects scaled the same way, like a worn spell). Fresh parry: blocks everything. At the 30% floor: 70%
gets through, so turtling no longer means taking no damage. Bot bait (lights, then a signature at <= 70%) now
also deals real damage through the worn parry.

### Plasma caps parry wear too (Nov 25)
Plasma's overload (every element above 50% down to 50%) now includes parry: the target's next parry
reflects at most 50% and lets 50% through. Plasma (hardest combo) gains a real answer to a parry-heavy player.

### Worn parry leaks damage only (Nov 25)
What gets through a worn parry is now only the spell's direct hit (scaled); no burn, chill, static, silence,
charge knock-off, Plasma cap, Doom or curses. A landed parry wins the exchange. Twilight and Doom leak nothing.
Signature/combo hit numbers moved to SIG_HIT / COMBO_HIT tables (same values) so leak and land() agree.

### Missed parries wear too (Nov 25)
User: every push should cost, so spam-parrying is never free. A miss now takes 30% parry power (same as a
landed parry) on top of the stagger. Bots' turtle check (parry worn + no attack for 4 s) now also catches misses.

### Thermal and Steam draw faster for bots (Nov 26)
User: both easier to draw than their times said; Thermal easier than Steam. DRAW_MS thermo 6000 -> 5300, puff
6200 -> 5600 (COMBO_AVG still ~5900). Bots: Thermal 8.6 -> 8.1 s on floor 1, 3.5 -> 3.3 s at the top; Steam 8.7 ->
8.3 s, 3.6 -> 3.4 s. Dummy at 100%: 5.3 s and 5.6 s. Both land a little sooner; no damage change.

### Counterspells and interrupts wear, and need 70% power (Nov 26)
User: nothing should be spammable, and wear should be strategy: drain the element that beats yours, then they can't
stop you. Was: counters/interrupts added no wear. Now an interrupt takes 15%, a counterspell 30%
(combo counterspell: both its elements). Their stun/lock times never shrink (Silence 3 s, lock 0.75 s unchanged);
instead they need COUNTER_CUTOFF 70% power, judged before the cast (same cutoff as Static and Doom). Under it they
land and do nothing: an interrupt whiffs (you're locked 1 s), a counterspell misses. From fresh: 2 interrupts in a
row fine, the 3rd (at 55%) fails; one heavy (70%) still counters, two heavies (40%) can't. Smart/reading bots
skip counters too worn to work (and won't try to break a Glacier with worn Fire/Ice); intro bots still try and fail.
Watch: Lightning players can be drained of their Earth-counter, etc.; bots' counter rate drops after heavy attacking.

### Tower after the counter nerf: bots play the wear game (Nov 26)
User: counters/interrupts got a big nerf (testers found constant counters frustrating), so counter-heavy bots lost
strength. Not restored by countering more. Readers (read > 0: Warden up) now:
- exploit: if your element that beats one of theirs is under COUNTER_CUTOFF, they throw that element (chance
  lerp(0.5, 1, read)) and go big (signature, lerp(0.5, 0.9, read));
- reserve: they don't attack with the element that counters yours (your charge, else your last throw) if that
  would drop it under the cutoff (chance lerp(0.4, 0.9, smart)), picking their freshest other element.
No stat changes. Not measured (no bot-vs-player sim). Watch: Tide (counter habit, read 0: gets neither) and
Warden (interrupter: forced interrupts now whiff after 2 in a row) likely got easier; if so, give Tide read 0.1
or compensate with speed / comboRate rather than more counters.

### Tide and Warden buffed after the counter nerf (Nov 26)
Tide: read 0 -> 0.1 (now plays the wear game: exploits your worn counters, keeps its own), comboRate 0.17 -> 0.2.
Warden: every 1010 -> 960 ms (still slower than Adept 850), comboRate 0.12 -> 0.16. No counter changes. Unmeasured.

### Ladder sim tuning (Nov 26; plans/ladder-sim.md)
Old Bram every 1600 -> 2600, miss 0.3 -> 0.33, signatures 20% -> 5% (and the wall habit 15% -> 5%): he out-healed
Pip with Tidal Waves. Pip every 1460 -> 1300; his spam habit picks Lightning 35% of the time, not always (softest
lights). Brother Alden heals below 45% (was 60%: endless stalls). Morwen every 1230 -> 1060, comboRate 0.14 -> 0.18.
Master Ito back to read 0 and comboRate 0.17, every 1110 -> 1150. Nyx every 1090 -> 980, comboRate 0.17 -> 0.24,
heals below 25% (was 35%), Shroud at most every 10 s (was spending half its turns on it). Proctor Vell every
960 -> 1080 (earlier buff undone and then some), comboRate back to 0.12, read 0.25 -> 0.15. Archwizard every 570 -> 520, comboRate 0.26 -> 0.3.

### Smoothing the ladder jumps (Nov 26; plans/ladder-sim.md)
Proctor Vell every 1080 -> 1120, miss 0.15 -> 0.17, read 0.15 -> 0.1. Nyx comboCounter 0 -> 0.3 (she could never break
Vell's Glacier). Rook every 850 -> 800, comboCounter 0.1 -> 0.25, read 0.3 -> 0.35. Gideon every 730 -> 760.
Archwizard every 520 -> 500.

### Plasma and Sunfire draw faster for bots (Nov 26)
User: a bit faster. DRAW_MS plasma 7500 -> 6800, sun 8000 -> 7200 (COMBO_AVG left at 5900 so other combos keep
their times). Bots: Plasma 9.6 -> 9.1 s on floor 1, 3.9 -> 3.8 s at the top; Sunfire 9.9 -> 9.4 s, 4.1 -> 3.9 s.
Dummy at 100%: 6.8 s and 7.2 s. Both stay the slowest combos.

### Bot counters: less often, human pace (Nov 26)
User/testers: top floors countered almost every charge, near-instantly. All bots now:
- chance to counter a charge (not a heal or combo) capped at COUNTER_CHANCE_MAX 0.7; reading you raises it to at
  most lerp(react, 0.7, read) (was 0.9) or lerp(react, 0.65, read) for an expected element (was 0.8); counter
  habits lean to 0.8 (was 0.95); a reroll on the same long charge counts half (was a full new chance).
- reaction: never under COUNTER_REACT_MIN_MS 450 ms (was 250, only on the predicted path); predicted speedups
  softened (light guess x0.7, heavy x0.75, expected x0.75; were 0.45, 0.5, 0.6).
- counter circle: at least COUNTER_DRAW_MIN_MS 500 ms to draw (top bots drew it in ~0.2-0.4 s); the heavy-streak
  speedup bottoms at 0.8 (was 0.55).
Heals and combo counters unchanged. Ladder sim (30 games): order kept; Master Ito (counter habit) dropped under
Morwen, so every 1150 -> 1080 (now beats her 70%).

### Faster top-floor combos (Nov 26)
AI_DRAW.combo top 3500 -> 2700 ms: at the top, Grave (fastest) 3.2 -> 2.5 s to draw, Sunfire (slowest) 4.0 -> 3.0 s,
all in proportion (late in a fight ~10% faster still). Floor 1 unchanged; mid floors ~0.3 s quicker. Quick sim
(10 games, about +-16%): order within noise of earlier runs; no other changes.
Then top 2700 -> 3000 (user: signatures already fast): Grave 2.76 s, Sunfire 3.3 s at the top.

### Thermal Shock: the strongest chill (Nov 26)
User: a combo's chill was weaker and shorter than Frozen Prison's (+50% for 4 s vs +60% for 5 s). Now +75% for 6 s
(THERMAL.chill 0.5 -> 0.75, new chillMs 6000). Vs all: 38 hit + 22 burn = 60 alone (Magma 90); with a heavy Earth
follow-up (24 -> 42) about 102, so it beats Magma only if the follow-up lands in time: still a setup spell. Bots'
setup follow-up window uses the 6 s. Prison keeps its stun as its edge.

### Parry: one push catches every spell in its window (Nov 26)
User: against two foes, spells arriving together should both be parried if the push lands inside both windows.
`parry()` now reflects (or destroys) every parryable spell in its window at the push; a spell outside its window
just lands, no stagger. Parry wear: 30% per push, so a double parry is a bit stronger than two single
ones. 1v1 is unchanged (one spell in flight at you at a time). Checked in the browser with the real Combat:
40 ms apart, push 30 ms before the first: both reflected; 150 ms apart: first reflected, second lands.

## Nov 26: Counterspell is a null sign

The counterspell is now a circle with a diagonal line through it (25-65 degrees, through the middle, touching
both sides; a little past is fine), judged by a rule (`nullSign` in shapes.ts) instead of the network. The plain
circle and its closed-loop fallback are gone. Bots draw it a little slower: 900 ms (was 700), floor 650 ms (was
500). Against every other spell: counters land about 150-200 ms later, so heavies and signatures are a touch
safer to throw; quick interrupts (no drawing) are unchanged and become the relatively faster answer to lights.
No other shape passes the rule (plain circle, horizontal/vertical lines, half circle, hourglass, cage tested).

### Feints: bots bail, remember, punish and bait (Nov 27; plans/feints.md)
Every rung from Pip up: drops its counter when you drop yours, waits longer after you bait it, a quick light on
your fizzle, baits with heavies it drops late, and dodges only a counter that would land first. Dodge now from
Pip (3%) up; Rook 0 -> 15%, Gideon 5 -> 20%, Tamsin 15 -> 25%. Bots now start their stroke when drawing starts
(not at the sign), so dodges and baits read real drawings, in the sims too.
Ladder sim, 40 games, feints on / off (noise about +-15%): order kept. Morwen vs Brother Alden 50 / 35%, Gideon vs
Rook 93 / 80%, Lady Glass vs Tamsin 57 / 75% (gap narrowed: Tamsin's dodge and bail went up the most), Archwizard
vs Lady Glass 48 / 53% (near even before too). Duo sim, 48 games, reference table: every floor at or a little
under its 1v1 pair (floor 6 40 / 60%, floor 7 50 / 65%, the rest within noise). Scripted feinter (80% feints, 10 min)
vs Lady Glass: 17 of its counters bailed, 17 wasted; Old Bram: 0 bailed, 18 wasted.
Then Tamsin's dodge 0.25 -> 0.15 (back to before). Ladder sim, 60 games: Lady Glass vs Tamsin 68%, Archwizard vs
Lady Glass 67%, Tamsin vs Gideon 83%; order kept, every floor 48-98% over the one below.

## Nov 27: Shroud on a teammate
Shroud can now be aimed at a teammate (same zones as heals); no aim = yourself. 1v1 unchanged. Team modes: no stacking
(one Shroud timer per fighter, recast just resets it), same 6 s / min 3 s and draw time, so it trades your own cover for
theirs. Watch in 2v2: Shrouding a partner mid-heavy hides the throw; if parries feel impossible, cap it at 4 s on others.

## Nov 28: Advancing Glacier 6.5 s -> 8 s
Glacier now creeps 8 s before it lands (100 damage, unparryable, only a Fire + Ice combo counter stops it). Value per
cast second is unchanged (the creep isn't cast time), but the foe gets 1.5 s more to answer it: time to draw a combo
counter (a mixed counter takes about as long as a combo to draw), heal first, or race it with damage. It moves
further from Magma (90, lands at once) toward a slow, telegraphed threat; it still can't be parried, so it stays
the safest big hit against a strong parrier. Bots not retuned (on request).

### Quick interrupt removed (Nov 30)
The sign-and-push interrupt (no drawing) is gone: it erased long casts for almost no effort and was easy to abuse.
Stopping a spell now always costs a drawing (counterspell) or a timed parry. Check vs the rest: lights and heavies
are answered by parry; signatures and combos by counterspell, parry, Earthquake/Plasma knock-off; heals by
counterspell. Big casts get safer, so Shroud (hides your element from counterspells) still has a job. Bots now always
use the full counterspell (the "interrupter" habit circles mid-drawing instead).

### Soaked, Blessed, Glacier melts (Nov 30)
Fixes the gaps in `plans/sequences.md`. Water hits leave Soaked (4 s): the next Lightning hit +50%, and it's a
curse for Execute. Heal leaves Blessed (4 s): your next direct hit +30%. A plain Fire counterspell now shatters
Glacier. Check vs the rest: Water → Lightning heavy lands 24 + Water's 16 = 40 over two heavies, about Ice → Earth
(12 + 36 = 48), so it doesn't top the best setup. Blessed is capped by Heal's cost (Angelic power, a slow star
drawing). Glacier stays unparryable but now has a single-element answer, so it's a threat instead of a must-play.
Bots not retuned: they don't seek Soaked or Blessed yet.

### Glacier 6 s, status icons, bots use Soaked/Blessed (Nov 30)
Glacier creeps 6 s (was 8): a plain Fire counterspell now answers it, so it can be faster. Soaked and Blessed get
status icons (drop, sparkle). Bots: Lightning heavy (or Thunderbolt) into a soak, a heavy while Blessed, and smart
bots with Water and Lightning open with a Water light to set up the soak. Heal still heals in full; Blessed is extra.

### Supers (pull back, Nov 30, starting values, untested)
Pull the hand back with a heavy or bigger attack ready, hold, then push. It scales with the hold: under 250 ms a
plain throw; from 250 ms (k = 1/4) to 1 s (k = 1, full; Nov 30: was 750 ms) every number scales linearly. Full: ×1.5 damage and
burns (combos ×1.25; Nov 30: was ×1.4 / ×1.2, buffed for the 1 s hold; durations never longer), ×2 flight (heavy 700 → 1400 ms, signature 850 → 1700, combo 900 → 1800),
−60% power (normally −30%), parry window 200 ms (normally 100). At 250 ms: ×1.13, ×1.25 flight, −37.5% power,
125 ms window. Earth heavy at 500 ms: 30 dmg, 1050 ms flight; at 1 s: 36, 1400. Magma full: 113.
Getting hit while pulling changes nothing: the hold is the cost (damage taken, time for them to counterspell).
Attacks only: not for lights, counterspells, Angelic (heals, Regen, Aegis), Shroud, Twilight or Glacier (a 12 s
creep would just clutter the screen). Doom stays in. Two casts of one element at full: 150 + 40 = 190% vs 100 + 70 = 170%, so the payoff is timing, now with a range of flight speeds to line up. Wider parry window
(was 100 ms): a 1.4 s spell was hard to time with others in the air, and its job is landing alongside them. A parried
super comes back at normal strength. Online, the server times the pull itself and caps the hold the browser reports.
Training dummies pull back a random 250 ms to 1 s ("Supers" chance); bots don't use supers yet.

### Plasma cutoff (Dec 3)
Plasma's knockdown and power cap only happen when its two elements average 70% power or more (the hit and burn
still land, scaled). Rule: an on/off effect that can't scale needs a cutoff, like static (70%) and Earthquake (100%).
Check vs the rest: it's still the only combo that knocks down and caps; Earthquake needs full Earth, so a
mixed-power Plasma no longer out-disrupts it. Fire + Lightning spam can't keep it rolling.

### Steam soaks 30 damage, Plasma's drop scales (Dec 3)
Steam (from plans/spell-depth.md): attacks thrown in the fog miss until the misses add up to 30 damage (scaled by
Steam's power; each miss counts what it would have hit for), or 6 s pass. Was 2 attacks. Two lights (~12-20) no
longer clear it; one heavy plus a light usually does. Same scale as Aegis (45), but Steam blocks their throws.
Plasma: the power drop now scales with Plasma's power (full: down to 50%; at 70%: down to 65%). Knockdown and drop
still need 70%. Max HP left at 350: Steam's 30 is about what 2 average attacks did before, so fights shouldn't
get faster. Bots still clear fog with lights (now takes more of them).

### Parry windows by size, Plasma drop at any power (Dec 3)
Parry windows: light 100, heavy 150, signature 200 ms; combos stay 100 (hard to draw already, and a parried combo
is devastating, so they're worth throwing). Supers still widen toward 200 (signatures stay 200). Check: heavies
and signatures get parried more, which pushes toward lights and combos; watch if signatures stop being thrown.
Plasma's drop now works at any power (at 30%: down to 85%); only the knockdown needs 70%.

### Twilight, Soaked, Blessed scale their %, not their time (Dec 3)
Twilight always lasts 6 s (was 8 s, Dec 3 per plans/spell-depth.md); its guard (50%) and expose (100%) scale with its power (at 70%: 35% / 70%). Soaked
(+50%) and Blessed (+30%) scale with the power of the hit or Heal that left them; both still last 4 s. Check: a
weak Twilight used to be short but full strength, now long but weaker, about the same total value. Doom unchanged.

### Storm fizzle cutoff (Dec 3)
Like Lightning static: below 70% power Storm's pulses still hurt (scaled) but throws in a pulse don't fizzle or
get zapped. Check: a weak Storm is now pure damage (~25 + 50, scaled), below Magma; only a strong one locks throws.

### Power rule written down (Dec 3)
Raw numbers scale with power. On/off effects need 70% (strong ones 100%). Effects with a strength (chill, Twilight,
Soaked, Blessed, Steam's soak) scale the strength and keep their time; plain on/off-for-a-time effects (Prison,
Shroud, Grave) scale their time. Exceptions: Doom always lands (the curse is the spell); the counterspell stun is
all or nothing (70% to work); static pulse counts stay fixed (70% cutoff stops Lightning-spam setups).
Steam's fog now always lasts 6 s; only its 30 soak scales.

### Counterspells cost 15% (Dec 3)
A counterspell now takes 15% of its element's power (combo counterspell: 15% from each), was 30%. Why: countering
is a hard read under pressure and few players go for it; cheaper means more tries. Check: a fresh element can now
counter 3 times before dropping under the 70% cutoff (1.00 -> 0.85 -> 0.70 -> 0.55), was 2. Still costs the
drawing and the time.

### Big build: Lob, Grounded, Aegis reflect, Tidal wash, counter drain, floor 25% (Dec 3)
Built from plans/spell-depth.md (details and reasons there). Lob replaces Super: hold 0.5-2 s, flight x(1 + hold s),
window +50 to +200 ms, no damage boost, normal power cost; readied spells fade at 5 s (was 3). Earth: Grounded
(stops their power recovery 1.5/3/4 s) and damage 9/21 (was 10/24). Aegis: stores up to 45 of hits taken for 6 s,
push to send 80% back, Unholy counterspell shatters it onto the holder, stores nothing under Grave. Tidal Wave at
70%+ washes Blessed, Regen and Twilight guard. A landed counterspell drains their charged element 30%. Floor 25%.
Check vs the rest: Lob is pure timing, so supers' old +50% damage is gone (fights a little longer). Grounded is
small alone (~9% per element per heavy) but stacks with Plasma; watch Plasma -> Earth -> Glacier. Aegis full swing
~45 avoided + 36 back for one slow cast, vs a signature ~30-40: fair given the shatter risk. Bots not retuned.

## Dec 3: bots retuned for the new rules
- Bots release their own Aegis with an empty push: low-smart bots at the first stored hit, smart ones at 20+ or just before it fades (they release even mid-draw).
- Your Aegis: smart bots (0.3+) hold their next cast to let it fade instead of feeding it; otherwise a light feeds it the least.
- They won't recast Aegis while one is up, even when it's full.
- Lob, Grounded, counter cost and drain need no bot code: bots already lob by `lobPct` and pick elements by `powerOf`, which includes Grounded and drain.
- Headless check (30 games each, player throwing Earth heavies): cleric, tide and ascendant release almost every Aegis that stored anything, avg ~11 back; 0–1 lost to fading.

## Dec 3: Lob renamed Slow spell (player-facing)
- Text only; code keeps `lob` names. No damage buff: its value is breaking parry rhythm and staggering two hits so one parry cannot catch both (a second parry right after is at 70% parry power, 30% leaks).
- Opponent sees a hold ring on the drawing while you hold.

## Dec 4: only Unholy counterspells stop heals
- Was: a full counterspell of any element stopped a Heal charge or a ticking Regen. Now Unholy only (U already beats A, so stopping a held Heal charge is unchanged for Unholy; the change is that other elements no longer end a Regen or catch a Heal).
- Effect: Angelic sustain is harder to shut down; Unholy gains a clear job (anti-heal) alongside shattering Aegis. Watch: healer bots (cleric) and Regen-heavy players may stall longer; check if Regen needs a shorter duration.
- Bots: when countering a heal they now always sign U (was their freshest element).

## Dec 5: Tidal Wave also washes Shroud and a touched Aegis
- At 70%+ power it now washes Shrouded too, and an Aegis is washed away (what it stored is lost) if any of the Tidal hit went into it. An Aegis that was already full lets the hit through and stays.
- Check vs the rest: Water becomes the main answer to Angelic/Unholy buff play (Unholy still the anti-heal and Aegis shatter, which turns the stored damage onto the holder; Tidal only deletes it). Aegis holders should release before a Tidal lands or feed it with a light first. Shroud on a teammate can be read through after a Tidal. Bots not retuned.

## Dec 5: Channel built, then shelved and removed (plans/channel.md has why)
- Both palms up, no charge: element recovery 1.5× for 1 s, then 3×. Cap 100%, no overflow.
- Check vs the rest: 2 s channel = +7.5% per element over normal, ~+22% across 3 worn elements, for ~0.6 heavy not thrown. Small gain, only when worn. Earth Grounded blocks it (Earth gets a punish job); combos get a clear opening. Plasma -> Earth already freezes power, so a channel after that is wasted. Doesn't touch heals, Aegis or parry. Watch: passive starts if bots/players channel at range; if so, shorten the 3× stage or make it start later.

## Dec 5: Plasma flat drop built (plans/spell-depth.md)
- Cap at 50% -> flat −45% × Plasma's power (rounded to a whole %), to the 25% floor, on every element and parry. Spellbook and tutorial text updated. Bots not retuned.
- Check vs the rest: same as now against a fresh opponent (55% vs 50%: slightly weaker). Much stronger against a worn one (80% -> 35%, was 50%; 50% -> floor, was no change). Grows Plasma's role as the answer to players who overspend; Steam (soak) and Grave (no heals) don't touch power, so there's no overlap. Line to watch: Plasma -> Earth Grounded -> Glacier (floor for 3 s). Counterplay unchanged: Plasma is a slow combo; parry or counter it.

## Dec 5: bot casting personality (plans/bot-casting-personality.md)
- Rhythms keep the average gap; tells, moods and signature moments change how bots play, not their skill numbers.
- Ladder sim (40/pair, quick): order kept except Morwen vs Brother Alden, already under 50% before this (33-50% across
  runs), now ~25%. About 5 pts of the drop is Alden's heal-after-a-hit (kept at 25% chance). Morwen needs her own
  tuning pass (she should beat Alden); Nyx vs Ito sits near 50% with draws, also pre-existing.
- Morwen tuning (same day): every 1060 -> 890, speed 0.85 -> 0.81, miss 0.22 -> 0.16, utility 0.35 -> 0.25, smart
  0.3 -> 0.35, react 0.25 -> 0.33, reactMs [1100,1500] -> [1050,1400], spamCounter 0.55 -> 0.6, parry 0.12 -> 0.17,
  parrySig 0.15 -> 0.2, parryAim 0.34 -> 0.35. Sim (60/pair): Morwen vs Alden 25% -> 50%; Ito vs Morwen 60%.
  More Morwen would crowd Ito. Alden looks like the outlier (100% vs Hollis every run): a small Alden trim is
  the cleaner way past 50%.
- Alden trim (same day): every 1330 -> 1420, miss 0.24 -> 0.26, healBelow 0.45 -> 0.4, parry 0.1 -> 0.08, parrySig
  0.15 -> 0.12. Sim (100/pair): Morwen vs Alden 53%; Alden still beats Hollis 100% (his edge is heals/Aegis, not
  speed; a slower Alden at 1500 ms didn't change that and dropped Morwen's edge to noise).

- Dec 5: Vell repeat-slip punish, Lady Glass sure parry on 3rd repeat, Archwizard 25% final phase. Sim (30/pair, quick): order kept; Archwizard vs Lady Glass 53%, Lady Glass vs Tamsin 73%. Watch Archwizard > Glass margin in playtests.
- Dec 5: Archwizard every 500 -> 498 (slightly wider gap over Lady Glass). Sim 150 games: was 65% (the earlier 53% was noise at 30 games), now 71%.

## Dec 5: Aegis fires by itself, holds 25, breaks at 45
- Was: stored up to 45, a push sent 80% back (~81 value at most, more than any signature). Now: it holds up to 25 and fires it all back by itself after 6 s (push still fires it early); 45 taken in all breaks it, that hit does no damage and nothing comes back. Max ~44 blocked + 25 back; usual ~25 + 25.
- Check vs the rest: still the best pure defense, now below Earthquake/Meteor in total value. New read for the attacker: stop feeding it, or overfill to break it. Unholy shatter and Tidal wash unchanged. Bots no longer wait out an Aegis that holds something (it fires anyway).
- Sim (30/pair, quick): order kept; Morwen vs Alden 60%, Archwizard vs Lady Glass 53% (30 games: noisy, was 71% at 150).

## Dec 6: Aegis soaks all damage, not just direct hits
- Burns, curse ticks, Storm pulses and static zaps now go into the Aegis (stored, or break it) like a hit.
- Sim (40/pair): order kept except Morwen vs Brother Alden 38% (was 53-60%). Morwen's damage is mostly ticks,
  which Alden's Aegis now eats and sends back. Other floors unchanged within noise. Watch: Aegis vs cursers.
- Morwen tuned back: every 890 -> 850, speed 0.81 -> 0.79 (a bit faster casting and drawing). Sim (40/pair):
  Morwen vs Alden 57%, Ito vs Morwen 60%, Nyx vs Ito 65%. Order kept.

## Dec 6: a missed counterspell still hits for 6
- Was: a counterspell that missed (they dropped the charge, held another element, or it was cast under 70%) did nothing. Seeing the counter coming and dropping cost the defender only time, so a correct read lost the trade (15% power and a drawing for nothing). Now it hits for COUNTER_CHIP 6, scaled by power like any hit; landed counters unchanged (stun, drain, no chip). Like any hit from whoever stunned them, it ends that stun. Spellbook text updated.
- Check vs the rest: vs lights (5-9), a blind counter is a slower-to-draw light with a faster flight (240 ms vs 320), so it's never the better light; 6 sits under the light average for that reason. Vs drop-to-dodge: the defender now pays chip + the lost drawing, so the counter forces a response either way (the harassment role the Puyo comparison found missing). Vs parry: unchanged (counters use the heavy window, 150 ms); a parried counter now chips its caster if they aren't holding the beaten element. Vs Shroud: blind counters into a Shroud now chip, a small buff to guessing. Vs Aegis: the chip feeds it like any hit. Vs combos: a plain counter on a combo misses and chips. Mirror doesn't turn it (counters never did). Watch: bots that spam counters (spamCounter) gain a little chip.
- Sim (40/pair, quick): order kept, every floor over 50%. Morwen vs Alden 57%, Ito vs Morwen 57%, Nyx vs Ito 60%, Lady Glass vs Tamsin 65%, Archwizard vs Lady Glass 63%. Bots not retuned.

## Dec 11: Shroud hides statuses too
- Was: Shroud hid your charge, mix and readied spell. Now the other side gets nothing about you but HP, that you're Shrouded, and the spells you throw (bolts, cast log): no Aegis fill, burns, curses, countdowns, power cutoffs or floating numbers (`hideShrouded` in teamView.ts, on the server and in local fights).
- Check vs the rest: a buff to Shroud's info denial only; no damage or timing change. Vs Aegis: they can't tell if your Aegis is up or full, so it's harder to avoid feeding it (Aegis + Shroud is the combo to watch). Vs Doom/Grave/burns on you: they can't see their own debuffs' timers on you; the effects still land. Vs Tidal Wave's wash: unchanged (still clears Shroud). Bots: their reads already skip Shrouded players in most places; not retuned. Not simmed (no damage change).
- Same day, user's call: HP is hidden too. The other side keeps seeing the HP you had when the Shroud went up (`shroudHp`) until it ends or you hit 0. Reasoning: it's a sacrifice (a cast that does no damage), lasts 6 s (3 s at low power), and spamming it drains power. Nerf later if it dominates.

## Dec 12: Slow spells hit up to 1.5x as hard
- Was: no extra damage (Dec 3), so for most players 2 s of holding was worse than just casting again. Now the hold builds damage: x1.13 at 0.5 s, x1.25 at 1 s, x1.5 at 2 s. Direct hits, burns, Storm's pulses and Doom all get it; heals, durations and status strength don't. A parry sends it back without the extra. Same spells as before can be slowed (no lights, counterspells, Angelic, Shroud, Twilight, Glacier).
- Full hold, all damage: Earth heavy 21 -> 32, Fire heavy 26 -> 39, Meteor 50 -> 75, Execute 30 -> 45 (cursed 60 -> 90), Doom 30 -> 45, Storm 75 -> 113, Sunfire 75 -> 113, Magma 90 -> 136 (39% of 350 HP, the biggest single cast).
- Check vs the rest: one heavy's power cost for 1.5 heavies of damage, so it's the power-efficient choice, while casting twice is still more damage per second if your power holds. Counterplay is unchanged and real: 2 s standing still with a readied spell, a flight up to 3x slower, a parry window up to +200 ms, and everyone sees the energy gather. Watch: slowed Magma and Sunfire (the burn half can't be parried once it lands), and slowed Execute into an Earth light (90).
- Sim (40/pair, quick): order kept, every floor over 50%. Morwen vs Alden 75% (was 57%), Rook vs Vell 78%, Lady Glass vs Tamsin 75%, Archwizard vs Lady Glass 83% (was 63%). Bots not retuned; they slow 10-35% of their big spells, so the higher floors hit a little harder.

## Dec 13: Summoner, first numbers (Training only)
- Slow spell is called super again; nothing about it changed.
- How: crude scripted duels, each side casting on a fixed rhythm, the foe throwing only heavies and never parrying. 60 per plan. Guard and bait aren't in them, so this only says whether the numbers are in the right area.
- First guesses were far too weak (every Summoner plan lost, even parrying 30%). Raised: bites 6/9/12 -> 16/22/28, blast 45 -> 120 (8 s -> 6 s breath), stone 10 -> 20 and throw 20 -> 44, dust 4 dmg/5 HP -> 10/12, peck 2 -> 10, wand 5/15, one action every 3 s -> 2 s, life lost per damage 1.5% -> 1.25%, per order 15% -> 10%. A call costs 45% power instead of dropping to the floor.
- Result, parrying 30%: Golem + Wolf 67%, rotating all 58%, Wolf + Fairy 55%, Dragon + Fairy 33%, Raven + Wolf 32%, Golem + Dragon 15%, Wand alone 0%. Never parrying: every Summoner plan loses, while the same Elementalist script just wins.
- So the Summoner still looks weaker than the Elementalist. Only calling and parrying half wins 0 to 13%, so passive play isn't strong.
- Raven after that: its drain now takes 5% on top of what power recovers that second. Before, recovery hid most of it (93% left after 6 s).
- Vs the rest: hits that stun (Frozen Prison) stop the pack; heavies and combos kill familiars fastest (80 damage at full life); Golem weakens one big hit, so lights first. Elementalist rules are unchanged.

## Dec 13: A replaced familiar acts as it leaves
- Was: it just disappeared. Now it does its order once (Wolf bites 2x, Dragon blasts, Golem throws, Fairy adds 2 dust, Raven pecks, or cancels if on guard), at whatever life it has left.
- Same scripts, parrying 30%: rotating Wolf, Dragon, Golem, Fairy and Wand 57% -> 90%. Two-familiar plans never swap, so they're unchanged (Wolf + Fairy 55%). The Elementalist script still wins 100%.
- Watch: swapping may beat keeping a pair. If so, make the last action unordered strength (Wolf 1x, Fairy 1 dust) before touching the 45% call cost.
- Same day, user's call: the last action is normal strength, not order strength. Wolf 1x, Fairy 1 dust, a guarding Raven only pecks; Dragon (blast by breath) and Golem (throw, 44) are the same either way. Rotating all: 90% -> 87%, so most of the gain is the Dragon's and Golem's last hits. Next lever if it's still too strong: the Golem throws only if its stone is up.

## Dec 13: Parting attack removed; Summoner simulated properly
- A replaced familiar just leaves again: forcing an attack is what an order (the light) is for.
- New script: both sides spend real time signing and drawing, both parry 30% or 60% of hits, 80 duels a cell. The Summoner calls whichever familiar has the most power. Opponents: heavies only, lights only, and a full Elementalist (lights, heavies and signatures, no combos, supers or counterspells). The earlier scripts re-called drained familiars, so their numbers aren't comparable.

| Plan | Average | Vs full Elementalist, parry 30% / 60% |
|---|---|---|
| Full Elementalist (control) | 59% | 54% / 55% |
| Summoner, never orders | 61% | 15% / 54% |
| Summoner, orders when they pay off | 75% | 48% / 63% |

- Spamming orders is worse than well-timed ones (83% vs 88%, against simpler opponents). Wolf order 2x -> 1.5x, or order cost 10% -> 20% life, changed almost nothing (87%).
- Taking one familiar away from the good-orders plan: no Wolf 57%, no Raven 69%, others 75 to 79%. The Wolf carries the class.
- Softer numbers tried, not applied: bites 12/17/22, blast 100, dust 7 dmg/8 HP, peck 6 gives 57% average, but 25% / 43% vs the full Elementalist. One action every 2.5 s instead of 2 s gives 64%, 40% / 44%.
- Limits: no Guard, combos, supers, counterspells or bluffing, and 80 duels is about +/-10 points a cell.

## Dec 13: Wolf toned down, setup familiars hit harder
- Bites 16/22/28 -> 10/16/24 (ordered 32/44/56 -> 20/32/48). Blast 120 -> 135, stone throw 44 -> 52, dust 10 -> 14 damage. Why: Summoner is meant to be the slow, planned, heavy-hitting class, and the Wolf (the least setup) carried it.
- New opponent in the script: an Elementalist without Angelic and Unholy that uses lights, heavies, 1 s supers, signatures and the six element combos. Against itself it wins 49%. The 75% in the entry above was against simpler opponents. 200 duels a cell, both sides parrying 0 / 30 / 60%.

| Summoner plan | Before | After |
|---|---|---|
| Orders at good moments | 4 / 47 / 74%, average 42% | 3 / 45 / 72%, average 40% |
| Never orders | 0 / 34 / 62%, average 32% | 0 / 29 / 66%, average 32% |
| Good orders, no Wolf | 0 / 28 / 42%, average 23% | 2 / 44 / 56%, average 34% |

- Only weakening the Wolf (same bites, nothing raised) gave 37% average. Bigger raises (blast 150, throw 60, dust 16) gave 45%, not used: single orders would hit too hard.
- Watch: with no parries the Summoner almost never wins (3%); with many it's well ahead (72%). Skill at parrying decides this matchup more than the numbers do. Fairy and Golem still add little in scripts (the plan does as well without either).
- Limits: no counterspells, Guard or bluffing; about +/-7 points a cell.

## Dec 13: Small Golem and Fairy buff
- Golem's stone takes 20 -> 26 off the next hit. Fairy dust heals 12 -> 16 each. Damage unchanged, so orders don't hit harder.
- Same script as above, 400 duels a cell (about +/-5 points), parrying 0 / 30 / 60%:

| Summoner plan | Before | After |
|---|---|---|
| Good orders | 4 / 46 / 71%, average 40% | 5 / 54 / 74%, average 44% |
| Good orders, no Golem | average 43% | average 44% |
| Good orders, no Fairy | average 44% | average 43% |

- Both used to make the plan slightly worse; now they break even. Bigger buffs (stone 32, heal 20) gave 48%, not used.
- Vs the rest: a full-life stone now eats any single heavy (hardest is Earth's 21), so break it with a light first. Signatures, combos and supers still get through.

## Dec 13: Dragon and Wolf burst cut, Summoner made sturdier
- User playtest: once they're out, lights do 50 to 100 damage far too easily, and an early Dragon blast is a better Wolf. True: the blast grew evenly with the breath, so ordering it early cost nothing.
- Dragon: breath 6 -> 8 s, and damage now follows the breath squared (half a breath = a quarter). Wolf's ordered bite 2x -> 1.5x (15 / 24 / 36). To make up for it without damage: familiars lose 1.25% -> 1% life per damage, stone 26 -> 30, dust heal 16 -> 20.
- One order on a fresh Dragon, by time since the call: 2 s 40 -> 7, 4 s 68 -> 26, blast on its own 86 (at 6 s) -> 70 (at 8 s).

| Still dummy, lights drawn in about 1 s | Best 5 s | First 20 s |
|---|---|---|
| Elementalist, normal mix | 95 | 170 |
| Elementalist, only combos | 122 | 241 |
| Dragon + Wolf, before | 189 | 293 |
| Dragon + Wolf, after | 123 | 200 |

- Duels vs the Elementalist without Angelic and Unholy, 200 a cell, parrying 0 / 30 / 60%: good orders across all five 4 / 52 / 76% -> 4 / 50 / 74%. Always Dragon + Wolf first: average 21% -> 15%. It has no defense, so it loses to anyone who fights back.
- Limits: no Guard, counterspells or bluffing; about +/-7 points a cell.

## Dec 13: Orders have no bonus
- User's call: acting right away is already strong. Ordered bite 1.5x -> 1x, ordered dust 2 -> 1. Every order is now the normal action, just sooner.
- Still dummy, Dragon + Wolf: best 5 s 123 -> 105, first 20 s 195 -> 176 (Elementalist: normal mix 102 / 182, only combos 122 / 242).
- Duels vs the Elementalist without Angelic and Unholy, parrying 0 / 30 / 60%: good orders 1 / 45 / 68% (average 38%) -> 1 / 41 / 62% (34%). Never orders: 31%. 200 a cell, about +/-7 points, so orders now add little in scripts; their value is timing, which scripts play badly.
- Summoner is now a bit behind in duels. Not compensated yet: counterspells don't work on it at all, and fixing that changes the matchup.

## Dec 13: Counterspells off (trial)
- `COUNTERS_ON = false` in `spells.ts`. Advancing Glacier can now be parried (100 ms window). Earthquake knocks the charge off from 70% Earth power (was 100%). Bots whose habit was countering now set up, punish openings, or interrupt with their own stoppers.
- Each top bot against itself, all spells, 30 fights each:

| Bot | Length, with -> without | Healed by both | Combos, share of casts |
|---|---|---|---|
| Gideon | 124 -> 177 s | 396 -> 1141 | 3 -> 8% |
| Tamsin | 108 -> 169 s | 317 -> 1198 | 3 -> 7% |
| Lady Glass | 98 -> 144 s | 227 -> 1073 | 2 -> 6% |
| The Archwizard | 103 -> 113 s | 269 -> 834 | 2 -> 7% |

- The cause is healing: the Unholy counterspell was what punished it. With no Angelic or Unholy (40 fights each), it flips: Gideon 74 -> 59 s, Tamsin 71 -> 53 s, and combos about double.
- Stuns fell from about 5 a minute to under 1. Casts rose about 10%. Parries barely changed.
- Tower order still holds except Nyx, who now loses to Master Ito (wins 33%, was 63%, 60 fights). Not retuned while this is a trial.
- Summoner, good orders, vs the Elementalist without Angelic and Unholy at 0 / 30 / 60% parry: 1 / 45 / 71%, average 39% (was 34%; within noise).
- Limits: bots, not people. Heals are still unanswered.

## Dec 13: Angelic and Unholy off (trial)
- `MAGIC_ON = false` in `spells.ts`. Off: Heal, Regen, Aegis, Doom, Shroud, Execute, Twilight, Sunfire, Grave. Tidal Wave (28) and Water lights and heavies are the only heals left.
- Bots: Nyx and Morwen lived on curses. Nyx now punishes openings and throws Steam instead of Sunfire; Morwen chills, then goes heavy, with Glacier instead of Grave.
- Each top bot against itself, 30 fights each:

| Bot | As before Dec 13 | Counterspells off | Angelic and Unholy off too |
|---|---|---|---|
| Gideon | 124 s | 177 s | 63 s |
| Tamsin | 108 s | 169 s | 54 s |
| Lady Glass | 98 s | 144 s | 47 s |
| The Archwizard | 103 s | 113 s | 48 s |

- Healing falls to about 45 to 60 HP a fight. Combos are 9 to 12% of their casts, up from 2 to 3%.
- Tower: no floor loses to the one below. Nearly even: Morwen and Master Ito (56%), Nyx and Proctor Vell (50%). Big jump: Master Ito to Nyx (93%). 60 to 80 fights a pair.
- Watch: top fights are half as long as they were. If they feel too short, raise HP before touching spells.

## Dec 13: Raven's Guard became a strike that recharges
- Guard mode (an H first, then a light) is gone. The light strikes when the Raven's ring shows: 4 s after its call, then 4 s after each strike, hit or miss. An earlier order is a normal peck.
- Share of the opponent's casts stopped over 30 s, Raven alone, 60 runs each. "Reacting" = the order starts 0.3 s after they begin drawing.

| Their casts | No recharge, spammed | No recharge, reacting | 4 s, spammed | 4 s, reacting |
|---|---|---|---|---|
| Lights | 40% | 30% | 2% | 10% |
| Heavies | 62% | 59% | 10% | 12% |
| Signatures | 65% | 54% | 4% | 8% |
| Combos | 61% | 84% | 0% | 22% |

- With no recharge it could stop many casts in a row. At 4 s it never stopped two in a row. 6 s and 8 s were tried: 0 to 7%, too weak to bother with.
- Limits: the opponent never baits or parries, and the Raven works alone.

## Dec 14: Pack takes a line first; Raven's drawing is a Z
- Pack commands now cost a line and an open hand before the move, about as long as ordering one familiar. Rally still orders both for one cast, so it stays worth it with two out. Numbers unchanged.
- Surge and Intercept now show on the familiars before they pay off, so an opponent can read them: hold a big spell while the familiars stand in front, or spend a light on them.
- Raven's Z has three lines, like the V and flick before it, and one fewer than the other four. Not simulated, since no damage or timing number moved. Watch: Pack may feel slow in a rush.

## Dec 14: the fast throw is a drop of the hand
- Was: tilt the wrist 30 degrees to arm it, then push. Now: drop the open hand and it goes at once, no push (user: wrist flicks strain with repetition, and an armed spell could still be turned into a super).
- Same numbers: 0.7x flight for 15% extra power. Heavies, signatures and combos only, like the slow throw (lift).
- It comes out a little sooner than before, since there's no arming step. Not simulated. Watch: if fast becomes the default throw, raise the power cost. Offline only: the server still throws these as normal pushes.

## Dec 14: Advancing Glacier has ice to melt
- User's rule: 45 HP of ice, only Fire melts it, and it hits for 100 x the ice left. It also works as a shield: whatever its target throws at its caster stops on the ice. In 2v2 only its target can hit it or be blocked by it; their teammate's spells pass.
- No parry any more (was 100 ms). Two Glaciers pass each other. Spells already in the air when it's thrown aren't blocked.
- Fire counts hit and burn together: light 11, heavy 26, Meteor 50, Steam 40, Thermal 60, Plasma 66, Magma 90. The Dragon counts too. So a light cuts the hit to 76, a heavy to 42, and two heavies or one Meteor break it. Low power makes thinner ice (40%: 18 HP, hits for 40).
- Vs the rest: the only spell that both defends and threatens, for a slow drawing and 30% of Ice and Earth. An Elementalist always has an answer, unless Fire is worn down. Plasma or Fire-baiting first is the line to watch.
- Summoner's answers: the Dragon, Intercept, the Golem's stone. Without them it's blocked for 6 s and takes 100. Watch this one.
- Bots, floor vs floor below: no big shifts. Vell vs Nyx 57 -> 46% (160 games), now about even. Not retuned.

## Dec 14: any attack breaks Glacier's ice
- Fire only was too strong, and left the Summoner without an answer (user). Now every attack from its target takes its damage off the ice. Still 45 HP, still only its target, still no parry. Damage over time counts at once, so Fire stays the best at it.
- One heavy leaves it hitting for: Fire 42, Earth 53, Water and Lightning 64, Ice 73. Earthquake 16. Two heavies about break it. Storm, Thermal, Plasma and Magma break it outright.
- Summoner, familiar left alone, no orders: Wolf 100 -> 33, Raven 64, Dragon 100 (its breath came later), Fairy 100. The Golem's stone takes it to 75.
- Fairy dust and the Raven's strike do no damage, so the ice just stops them.
- Bots, 60 games a pair: every floor at or above the one below. Closest: Gideon vs Rook 52%, Vell vs Nyx 55%. This also includes the Rally and Raven healing changes made the same day.

## Dec 14: can a Summoner with an empty board be locked out?
- Script: opponents throw nothing but stoppers (Prison, Earthquake, Thunderbolt, Plasma in turn, real power loss), starting first. The Summoner only tries to call, with a 0.35 s pause after each stop. 60 runs a cell. Time until the first call goes out:

| Opponents | A stopper every | Parry | Wolf (1.9 s cast) | Dragon (2.6 s cast) | Elementalist heavy (1.9 s) |
|---|---|---|---|---|---|
| 1 | 2.6 s | 0% | 6.7 s | 7.6 s | 6.7 s |
| 1 | 1.9 s | 40% | 6.1 s | 7.0 s | 6.1 s |
| 2 | 2.6 s each | 0% | 6.8 s | 7.6 s | 6.8 s |
| 2 | 1.9 s each | 0% | 10 s | 28 s | 10 s |
| 2 | 1.9 s each | 40% | 9.6 s | 21 s | 9.6 s |

- 1v1 is fine: stoppers wear their own elements down, so gaps open. Two fast opponents can lock anyone, and some of those runs never got a spell out. It's the same for both classes at the same cast time, so it isn't a Summoner problem. A quick familiar is the way out.
- Limits: scripts, and stoppers thrown this fast are near the best a person can do.

## Dec 14: a tougher Dragon, a faster Wolf (all five compared, no Wand)
- User: the Dragon takes so long to build up that it dies first, so a Wolf is always better. True: at 7 damage a second or more it never got its full blast off by itself.
- Dragon: hits on the Summoner cost it half as much life (`HIT_LOSS`). Time, orders and Intercept cost it the same as the rest.
- Tried first: also fading 20% slower. Dragon + Fairy then reached 145 at 7 damage a second, against 123 for the next best pair, so that part was dropped.
- Wolf: bites every 3 s -> 2.5 s. With a working Dragon it was the weakest to leave out on its own. Bite damage stays: it was cut on Dec 13 because lights hurt too much.
- Worth of one call or pair = damage dealt + HP healed + damage the opponent lost to it. They parry 30%. "Played well" is the best of 40 random plans (orders, Rally, Sacrifice, no Surge or Intercept) for each order of calling.

| Damage the Summoner takes a second | 4 | 7 | 10 |
|---|---|---|---|
| Wolf | 39 | 38 | 32 |
| Dragon | 58 | 58 | 38 |
| Golem | 55 | 55 | 44 |
| Fairy (Rally's gems set the dust off) | 85 | 77 | 58 |
| Raven | 26 | 31 | 34 |
| Dragon + Fairy | 143 | 126 | 126 |
| Golem + Fairy | 134 | 123 | 110 |
| Dragon + Golem | 134 | 111 | 111 |
| Golem + Raven | 76 | 95 | 107 |
| Fairy + Raven | 92 | 93 | 90 |
| Dragon + Raven | 90 | 92 | 97 |
| Wolf + Fairy | 110 | 90 | 78 |
| Wolf + Golem | 87 | 87 | 85 |
| Wolf + Dragon | 103 | 86 | 66 |
| Wolf + Raven | 67 | 70 | 69 |

- The Raven scores low here because a cancel only counts the damage it stopped, not the power, time and opening the opponent lost. Not changed.
- Two familiars take two calls, so pairs aren't twice as good as one.
- Watch: Dragon with a Fairy or Golem is still among the best pairs. Next lever is the blast (72). Surge speeding up the breath isn't in these numbers.
- Limits: scripts, not duels against a real opponent.

## Dec 14: Summoner vs Elementalist duels; Dragon and Fairy fade slower (Glacier's cost rise here was undone, see next entry)
- New script: `npm run sim:classes` in apps/web. The real fight rules, both players with the same hands (cast speed, pauses, reactions, parries, misdraws, choices) at four skill levels. Each side searches for plans that beat the other's, then their best mixes fight 1000 duels. Two runs of the same numbers can differ by about 10 points.
- In those duels familiars were out 5 to 9 s, and time took 45 to 80% of their life. The Dragon got about one blast per call, and the Fairy left before its third dust. Both now fade 25% slower (`FADE`): 16.7 s untouched, the others 12.5 s.
- Advancing Glacier over and over beat the Summoner: the ice blocks the familiars and the Raven's cancel. It wins 0 to 3% between two good Elementalists. Now costs 45% of Ice and Earth instead of 30% (`GLACIER_WEAR`).

| Summoner wins | Beginner | Average | Skilled | Expert |
|---|---|---|---|---|
| Before both changes | 50% | 40% | 44% | 36% |
| After (average of 3 runs) | 48% | 47% | 43% | 39% |

- One skill level apart, the better player wins 88 to 95% either way.
- Against the ladder bots, which don't know how to fight familiars, the Summoner does better than the same hands as an Elementalist: 92 vs 81% (Vell), 85 vs 77% (Lady Glass), 90 vs 88% (Tamsin), each with its best plan. So it can feel strong until opponents learn the answers (Glacier, Plasma, stopping the calls). That's why it got no further buff.
- Tried, not used: every familiar fading 6% slower (52 to 56% for beginners), Glacier at 60% power (50 / 47 / 47 / 49%, the next step if experts struggle), the Raven flying over the ice (no clear change).
- Without the Raven the Summoner wins 14 to 27%, so it's the most important familiar. Without the Fairy, almost no change.
- Bots, after the Glacier change: every floor still at or above the one below (Vell vs Nyx 54% over 200 games).
- Wand removed from the code.
- Limits: scripts, no bluffing. Familiar drawing times are estimates, not measured on real hands.

## Dec 14: Glacier's ice 45 -> 30 HP, cost back to 30%
- User's call: keep the 30% cost, nerf it as a shield. Damage (100) and travel (6 s) are unchanged. Ice and damage already scale with power: at 50% it's 15 HP and hits for 50.
- One heavy now leaves it hitting for: Fire 13, Earth 30, Water and Lightning 47, Ice 60. The Golem's stone or a full Dragon blast breaks it outright; the Wolf needs two to four bites (ice does not make its next bite harder).
- Short test, 2 runs each, 400 duels a run (runs differ by 10 points or more, so only big gaps count):

| Summoner wins | Average | Expert |
|---|---|---|
| 45 HP | 32% | 42% |
| 30 HP (used) | 52% | 59% |
| 30 HP, 80 damage | 62% | 54% |
| 30 HP, 8 s travel | 59% | 63% |
| 20 HP | 49% | 68% |

- Slower travel isn't a clean nerf: it also shields for longer.
- `npm run sim:classes` now does a short search by default. For a careful one: `TRIES=30 npm run sim:classes -- all 8 1000`.
- Watch: the Summoner may now be slightly ahead at the top. Next lever is the familiars' fade time.

## Dec 14: Rally scales with Pack power
- Gems always did 5, and familiars acted at full strength whatever the Pack's power. Now both are multiplied by it (a gem does 5, then 4 from about 89% down).
- Still needs 70% Pack power and costs 15%, which takes 5 s to come back. Rallying as fast as possible fires 6 times in 20 s; two gems each time is about 50 damage if none are parried.
- Each Rally still takes 14% life off every familiar, so spamming it also burns the board.

## Dec 14: is Rally spam the best plan? (no change made)
- One of each familiar, so never two Wolves. Still target, an action every 1.6 s for 30 s, nobody hitting the Summoner, no parries. Damage:

| Pair | Leave them alone | Single orders | Only Rally | Orders and Rally mixed |
|---|---|---|---|---|
| Wolf + Dragon | 290 | 202 | 178 | 167 |
| Wolf + Raven | 144 | 141 | 141 | 172 |
| Wolf + Golem | 104 | 241 | 228 | 261 |
| Wolf + Fairy | 104 | 188 | 213 | 232 |

- Rally spam only beats single orders with the Fairy, by about 13%. At 30% cost it falls behind everywhere but Wolf + Dragon. Without the minimum, spam does the same or slightly less damage.
- Watch: ordering the Golem over and over (stone up, throw, stone up) gives the biggest 5 s burst, 141.

## Dec 14: orders trade life for speed (Rally, orders, Surge, Golem)
- User's rule: left alone, a familiar should do the most over its life. Ordering or rallying only gets it sooner, worth it when hits are about to kill it.
- Rally: no minimum, costs 30% Pack power (was 70% minimum, 15%). Order or Rally: 14 -> 18% life. Golem's throw 42 -> 36. Surge: fades 2x as fast (was 1.25x), since twice the actions for 1.25x the life was free damage.
- One call's whole worth (damage + healing + blocked, they parry 30%), alone / one order just before it dies / orders nonstop:

| | Nobody hits you | 7 damage a second | 14 a second |
|---|---|---|---|
| Wolf, 100% power | 45 / 45 / 34 | 20 / 25 / 28 | 14 / 18 / 21 |
| Dragon, 100% | 101 / 83 / 17 | 66 / 67 / 13 | 23 / 37 / 11 |
| Raven, 100% | 24 / 17 / 17 | 13 / 12 / 13 | 10 / 8 / 10 |
| Golem, 100% | 0 / 25 / 50 | 32 / 33 / 38 | 29 / 29 / 34 |
| Wolf, 70% | 24 / 24 / 17 | 10 / 14 / 15 | 7 / 10 / 11 |
| Dragon, 70% | 35 / 36 / 10 | 7 / 22 / 7 | 0 / 12 / 7 |

- The Golem is the exception on purpose: it does no damage by itself, so alone it's only worth what it blocks.
- The Raven's numbers leave out what a cancel is worth. The Fairy does nothing alone; it needs something to set the dust off.
- Classes, short runs (3 each, about 10 points of noise): Summoner wins 52% at average skill, 55% at expert. Beginner 58% and skilled 53% were measured just before the Surge change.

## Dec 14: Rally costs 25% life each (order 18%)
- Why (user): two attacks for one cast at the same life as two orders made single orders pointless.
- Single orders: cheaper in life, full strength whatever the Pack's power, pick which familiar acts and leave a Dragon's breath alone, and keep Pack power for Intercept, Surge and Sacrifice.
- Surge against Rally, per 30% Pack power: Surge uses about 58% life over 3.6 s for 7.2 s worth of actions (about three Wolf bites). Rally uses 25% for one action at once. Surge is the better deal; Rally is the one that can't be interrupted halfway.

## Dec 14: Sacrifice is a real sacrifice
- Hits: Wolf 45, Dragon 35 to 70 by breath, Golem 45 (and 22 off the next hit), Fairy 25 (and 25 HP), all times life left and Pack power. Raven: cancel and drain, as before; the cancel doesn't weaken with life. Was: Wolf 19, Dragon 18 to 63, Golem 36 or a 28 ward, Fairy 2 dust and 18 HP, whatever life was left, from the lowest-life one.
- All but the Raven's fly like a heavy and can be parried.
- One familiar at 100%, then one kind of action every 1.6 s, no parries. Damage by 3 s / 5 s / 12 s after the call:

| | Left alone | Orders | Rally | Sacrifice |
|---|---|---|---|---|
| Wolf | 8 / 21 / 78 | 21 / 40 / 59 | 26 / 44 / 65 | 47 / 47 / 47 |
| Dragon | 0 / 0 / 72 | 6 / 12 / 24 | 11 / 20 / 35 | 38 / 38 / 38 |
| Golem | 0 / 0 / 0 | 36 / 36 / 72 | 41 / 45 / 75 | 39 / 39 / 39 |

- Calling and sacrificing on repeat for 30 s: 197 damage. Orders with two out: 322. Leaving two alone: 242.
- Classes, short runs: 51% at average skill. Expert 66% (62% with Sacrifice never used, so it isn't the cause). Short searches flatter the Summoner, but experts may be ahead. Next lever: familiars' fade time.

## Dec 14: Sacrifice removed
- User's call: it invites summon, sacrifice, repeat. Orders and Rally already cash in a dying familiar, and a third call already swaps one out. Pack has three moves; dropping the hand does nothing for now.

## Dec 14: Full Pack replaces Surge
- Lift: 30% Pack power, then your next call within 6 s joins as a third. Three out fade 2.5x as fast.
- One use from a fresh pair, no parries, damage and healing 4.8 s later: lift, call, Rally against two Rallies: Wolf+Dragon+Golem 103 / 73, Wolf+Dragon+Fairy 118 / 73, Golem+Fairy+Wolf 115 / 106, Wolf+Raven+Golem 84 / 56, Dragon+Golem+Wolf 88 / 74. A bigger hit, but nothing for the first 3 s, so it can be stopped.
- Going for three whenever possible, 30 s, 30% parried, random familiars. Worth when not hit / at 7 damage a second: pair with orders 236 / 167, three with orders 183 / 141, always refilling three 103 / 105. At normal fade (1x) three is 239 / 154, so even without the fast fade it isn't better over time.
- Classes, 4 short runs each: Summoner wins 43% at average, 54% at expert (10 points of noise). The searched Summoners rarely use Full Pack (4% of casts at most).

## Dec 14: class duels with Full Pack
- The sim's Summoner now calls right after a lift and prefers Rally with three out. `BAN=full` takes the move away, `FULL=8` makes every plan use it a lot. Four short runs each, so single levels are off by 10 points or more.

| Summoner wins | Beginner | Average | Skilled | Expert | All |
|---|---|---|---|---|---|
| Uses it when it wants | 65% | 45% | 49% | 54% | 53% |
| Never | 59% | 42% | 48% | 63% | 53% |
| As often as it can | 64% | 51% | 55% | 45% | 53% |

- Full Pack doesn't change who wins overall. Left to choose, it's 5% of casts at most.
- Beginners: the Summoner was ahead in all 12 runs (51 to 73%). Likely because familiars keep acting while slow hands draw.

## Dec 14: Full Pack removed
- User's call: too big a change for the class and too much to think about, most of all in 2v2. Pack is Rally and Intercept. No other numbers changed, so "Never" in the table above is the class as it stands (53% overall, beginners 59%).

## Dec 14: pair links, tried in sims (off in the game: `LINK.on` in classes.ts)
- Rules: Wolf makes its partner act 40% more often. Golem: its partner loses 60% of the usual life to hits on you. Fairy: its partner fades at 70%, and its partner's attacks set off dust without an order. Raven: each partner attack brings its cancel back 1.6 s sooner. Dragon gives nothing, since Dragon pairs were already ahead.
- Pair test: one pair's whole life, 30% parried, the foe drawing half the time, a cancel worth 30. Score is the average of total worth and worth per second against the average pair, the better of left alone and orders. Not hit / 7 / 14 damage a second, then the mean:

| Pair | No links | Links |
|---|---|---|
| Wolf + Dragon | 131 / 105 / 75: 104% | 101 / 83 / 112: 99% |
| Wolf + Golem | 95 / 103 / 113: 104% | 90 / 122 / 121: 111% |
| Wolf + Fairy | 60 / 72 / 73: 68% | 116 / 87 / 76: 93% |
| Wolf + Raven | 89 / 96 / 97: 94% | 90 / 97 / 83: 90% |
| Dragon + Golem | 108 / 118 / 142: 123% | 96 / 104 / 127: 109% |
| Dragon + Fairy | 141 / 118 / 86: 115% | 115 / 101 / 90: 102% |
| Dragon + Raven | 120 / 115 / 121: 118% | 107 / 103 / 99: 103% |
| Golem + Fairy | 107 / 109 / 105: 107% | 97 / 109 / 101: 102% |
| Golem + Raven | 102 / 113 / 133: 116% | 96 / 106 / 113: 105% |
| Fairy + Raven | 47 / 51 / 54: 51% | 93 / 87 / 78: 86% |

- Spread of the means: 51 to 123% without links, 86 to 111% with them. The Fairy dust link does most of it. The first try (Wolf 25%, Dragon breath, Golem 50%, Fairy 70% fade only) left Fairy + Raven at 49%.
- Class duels, 3 short runs each: average 45% to 55%, expert 63% to 71% for the Summoner. Calls per familiar barely moved, so no familiar became the pick. Links are a buff overall, so they'd need a cut elsewhere (familiars fading a little faster, say) before going in.

## Dec 14: links on, familiars fade faster
- Links switched on with the numbers above. Familiars fade 10% a second (was 8%): 10 s from full, Dragon and Fairy 13.3 s.
- Class duels, 3 short runs each, links on: at 9% a second the Summoner won 55% average, 61% expert; at 10%, 43% and 64%, about where it was before links (45%, 63%). Kept 10%.
- Pair table at 10% fade, short run: 85 to 118% (Wolf + Golem highest, Fairy + Raven lowest). Ladder bots not rerun.

## Dec 14: class duels with links, and two cuts
- Five short runs a level with links on and 10% fade: Summoner wins 64% beginner, 45% average, 44% skilled, 61% expert. Too strong at both ends.
- Tried, three runs a level (beginner / average / skilled / expert):
  - Orders 22% life, Wolf bites every 2.8 s: 47 / 39 / 34 / 62
  - Orders 22%, Wolf link 25%: 45 / 42 / 37 / 53
  - Wolf link 25%: 44 / 37 / 47 / 64
  - **Orders 20%, Wolf link 25%: 55 / 40 / 44 / 48. Kept.** Each level is off by about 7 points.
- Why those two: beginners lean on familiars acting by themselves (the Wolf link speeds that up), experts on orders.
- Pairs afterwards, short run: 84 to 115% of the average pair (Wolf + Dragon lowest, Golem + Fairy highest).

## Dec 14: Enchanter rework (no class sims yet)
- Blight curse 6 s -> 10 s (healing halved instead of blocked), Expose 5 s -> 8 s, Jinx drain 50% -> 15%.
- Overclock -> Prolong (+4 s on Blight, Expose, Hex Bomb). Purge no longer gives +25% next hit.
- A clean parry of an Enchanter spell removes one curse.
- Node check: Blight, Expose, Jinx, then Execute = 16 + 20 + 32 + 72 damage. Not yet checked against the other classes.

## Dec 14: Enchanter class duels (rough: 1 round, 200 fights each)
| Enchanter wins vs | Beginner | Expert |
|---|---|---|
| Elementalist | 17% | 71% |
| Summoner | 6% | 98% |
- Experts win by looping Aegis (Pull), Shroud (Pull) and Light Hex; curses are barely used (Hex Bomb 3-4%). Beginners play curses into Execute and lose.
- Suspects: Light Hex is the same 11 on all six charges, so rotating charges dodges power loss; Aegis gives a free 12 counter-blast every cast; Shroud's +25% stacks on that.
- Not tuned yet.

## Dec 14: Enchanter fixes, class duels again (rough, 200 fights each)
| Change | Beginner vs Elem / Summ | Expert vs Elem / Summ |
|---|---|---|
| Before | 17 / 6 | 71 / 98 |
| Light Hex one shared power; Aegis no free +12 | 26 / 8 | 59 / 82 |
| + Shroud no +25%; Aegis 25 -> 18; Execute +16 -> +20 per curse | 27 / 9 | 54 / 77 |
| + Aegis 18 -> 12; Execute base 24 -> 12 (kept) | 14 / 6 | 37 / 54 |
- Experts still cast mostly Aegis and Shroud. Shroud only hides you from a person, so in the sim it's a free pause (a sim artifact).
- Beginners play curses into Execute and still lose badly. Not solved; may be the sim's slow beginner hands on long runes, worth a playtest before more cuts.
| + curse hits 16 -> 22, Hex Bomb 12 -> 16 (kept) | 34 / 15 | 41 / 61 |
- Beginners vs the Summoner stay low; Summoner beginners also beat Elementalist beginners (55%), and Summoner balance is frozen, so left for playtesting.

## Dec 15: Enchanter second audit (Hex Mark, Return, bomb reflect, Hasten grows bomb, Blight 6 s), rough: 1 round, 200 fights each
| Enchanter wins vs | Beginner | Expert |
|---|---|---|
| Elementalist | 23% (was 34) | 49% (was 41) |
| Summoner | 2% (was 15) | 24% (was 61) |
- Includes Gemini's Dec 15 changes too (Execute keeps timers, Blight 12 + poison), so not all of the drop is from this pass. Noise about +/-6.
- Not overtuned: the Enchanter got weaker, mostly against the Summoner. Hex Mark and Return are barely cast (0-3%); experts still lean on Aegis and Siphon.
- Suspect: Blight's curse 10 s -> 6 s (to match the poison at the 500 ms tick) makes curse stacks for Execute harder.
- Sim limits: bots never avoid a marked charge (flatters Mark) and the bot weights for Mark and Return are first guesses (may undersell them).
- **Is it Blight? (same settings)** Only Blight changed:

| Blight | Beginner vs Elem | Beginner vs Summ | Expert vs Summ |
|---|---|---|---|
| Curse 6 s, poison 24 over 6 s (now) | 23% | 2% | 24% |
| Curse 10 s, poison 24 over 6 s | 24% | 10% | 50% |
| Curse 10 s, poison 24 over 3 s (before) | 26% | 8% | 47% |
- Poison speed doesn't matter; the curse's length does, and only vs the Summoner: Execute needs curses that last long enough to stack, and Summoner fights are long and spread out. It's the Execute stacking window, not Blight's own power.
- Blight doesn't explain the beginner Elementalist drop (34 -> 23); that comes from another Dec 15 change (not yet isolated).

## Dec 15: Blight 10 s (20 poison over 10 s), one change at a time (rough, 1 round, 200 fights)
| Version | Beginner vs Elem | Beginner vs Summ | Expert vs Summ |
|---|---|---|---|
| Now (Blight 10 s, 20 over 10 s) | 16% | 8% | 21% |
| + Execute also counts Hex Bomb and Doom | 21% | | |
| Hex Mark off | 16% | | |
| Return off | 16% | | |
- Hex Mark and Return change nothing here: the bots barely cast them. They are not behind the drop.
- Run-to-run noise is much bigger than the +/-6 shown (that's only the final fights; the plan search itself swings). Expert vs Summoner has read 24, 50, 47 and 21 across near-identical setups, and its fights run 160-185 s with Aegis at 33-40% of casts: the search finds a stall, a sim artifact. Don't tune from the expert Summoner number.
- What holds across every run: beginner Enchanters lose (16-26% vs Elem, 2-10% vs Summ), as on Dec 14 before any of today's changes. Execute counting timers again may help beginners a little (+5, inside the noise).
- Left for playtesting rather than more sims.

## Dec 15: Enchanter tuning, 5 iterations (rough, 1 round, 200 fights each)
| # | Change (each on top of Blight 10 s) | Beg vs Elem | Exp vs Elem | Beg vs Summ | Exp vs Summ |
|---|---|---|---|---|---|
| 0 | none | 16 | (49) | 8 | 21 |
| 1 | Execute counts Hex Bomb and Doom, +20 -> +24 per curse | 31 | 57 | 13 | 49 |
| 2 | + curse hits: Expose and Jinx 22 -> 26, Blight 12 -> 14, Hex Bomb 16 -> 19; Mark 70% -> 75% | 37 | 55 | 16 | 48 |
| 3 | + Execute base 12 -> 16, Doom 30 -> 36, Light Hex 11 -> 12 | 34 | 73 | 20 | 23 |
| 4 | 2 + Execute base 16 only | 52 | 64 | 16 | 31 |
| 5 | 2 with Mark 80% (**kept**) | 32 | 55 | 16 | 48 |
- Kept #5: experts near even against both. Beginner vs Elementalist about a third.
- Not solved: beginner vs Summoner stays near 16%. Beginner Summoners also beat beginner Elementalists (55%), and Summoner balance is frozen, so part of it is the Summoner. Playtest before more.
- #3 and #4 show the noise: +4 Execute base moved beginner vs Elem 15 points. Expert Enchanters still lean on Aegis (30-38%) and Hex Mark (14-23%); bots never avoid a marked charge, so Mark may be weaker against people.

## Dec 15: Summoner stances built + Enchanter curse-end floor, 9 sim rounds (rough, 1 round, 200 fights each)
Stances on (flip with the familiar's sign + a line in the sim; real drawing not chosen). Enchanter: a Blight, Expose or Hex curse that runs out on its own hits once.

| # | Change | Ench v Elem beg/exp | Ench v Summ beg/exp | Summ v Elem beg/exp |
|---|---|---|---|---|
| 1 | stances on, curse end 8 | 37 / 55 | 18 / 64 | 57 / 70 |
| 2 | stances off (to compare) | 37 / 55 | 24 / 72 | 58 / 61 |
| 3 | Spray 12 -> 9, flip cost 0.10 -> 0.15, curse end 14 | 47 / 54 | 43 / 58 | 52 / 62 |
| 4 | 3 on another seed | 53 / 75 | 36 / 78 | 42 / 57 |
| 5 | + Aegis holds 9 (2 seeds avg) | 50 / 65 | 42 / 61 | |
| 6 | + Aegis breaks at 25 (was 45), holds 10 | 50 / 41 | 31 / 48 | |
| 7 | Aegis breaks at 35 | 50 / 43 | 41 / 40 | |
| 8 | Aegis breaks at 40 | 50 / 39 | 43 / 50 | |
| 9 | Aegis breaks at 43 (**kept**) | 50 / 51 | 41 / 57 | (47 / 60 from 3-4) |
- Rounds 5-9 average two seeds. Seeds disagree by up to 20 points at expert, so expert numbers are the shakiest.
- Stances add about 6-9 points to the Summoner, mostly experts. Expert Summoners vs Elementalists were already ~61% without them.
- The expert Enchanter stall was Aegis soaking up to 45 per cast (the cap only limits what it returns). The win rate flips sharply between 40 and 45, likely where big Elementalist spells land.
- Bots barely flip stances (1-7% of Summoner casts: Dragon Spray most, then Raven Drain, Golem Shelter). Whether stances are fun needs a playtest.

## Dec 15: do stances get used? (Summoner sims, stances on vs off, 3 rounds, 300 finals, seed 1)

Summoner win rate (stances on / off):

| vs | Beginner | Average | Skilled | Expert |
|---|---|---|---|---|
| Elementalist | 41 / 41 | 37 / 38 | 61 / 43 | 57 / 57 |
| Enchanter | 78 / 79 | 86 / 75 | 42 / 44 | 7 / 16 |

Flips as a share of all Summoner moves: under 4% at every level, nearly all Dragon Spray (0.8-3.5%). Raven Drain, Wolf Guard: 0-1.8%. Golem Shelter and Fairy Tend: 0-0.6%. The search never found a use for the support stances.
Read: stances change nothing measurable; Shelter and Tend are dead as built (the partner's life drains on a timer anyway, so saving some of it buys little).
Also seen: Expert Enchanter beats Expert Summoner 84-93% with Aegis spam (buff ward 43-49% of casts, 108-158 s fights). The Aegis stall is back in this matchup; earlier tuning (Enchanter as side A) didn't show it. Not tuned here.

## Dec 15: Rampart and Mend (replaced Shelter and Tend), same sim setup

Summoner win rate with the new stances (previous run in brackets): vs Elementalist 38 (41), 44 (37), 59 (61), 57 (57); vs Enchanter 80 (78), 94 (86), 46 (42), 7 (7). Within noise.
Flips are still under 3% of moves at every level; Rampart 0-0.4%, Mend 0.1-0.5%.
Smoke test: Rampart blocked 22 of a 30 hit, then only 16 (all the life it had left) with 14 going through, then it was gone. Mend healed 10 over 8 s (a full dust pop heals 36).
Read: the problem isn't which effect a stance has but the flip itself. A familiar is out about 5-7 s; a flip costs a full cast (~2.4 s) and 15% life, so the second stance runs for only a few seconds. Proposed fix: choose the stance as part of calling, or let a flip carry to that familiar's next call.

## Dec 15: stances carry over to the next call (same setup)

Summoner win rate (previous run in brackets): vs Elementalist 43 (38), 35 (44), 49 (59), 45 (57); vs Enchanter 83 (80), 86 (94), 92 (46), 10 (7).
Flips now get used where the bots are strong: Expert vs Elementalist about 12% of moves (all four B stances, about 3% each); Skilled vs Enchanter about 17% (Raven Drain 6%, Dragon Spray 5%, Golem Rampart 5%). Since one flip now lasts the fight, a few % of moves is a lot.
Skilled Summoner vs Enchanter jumped 46 to 92 using Drain + Spray + Rampart (Rampart also stops the Enchanter's curse hits from landing whole). Expert vs Elementalist fell 57 to 45 (the search's last round swung 76 to 46; likely noise, recheck).
Still unused: Fairy Mend (under 0.5%). Expert vs Enchanter is still the Aegis stall (10%).

## Dec 15: Enchanter Aegis stall fix

Two changes, Enchanter Aegis only (the Elementalist's is unchanged): the hit that breaks it lets its overflow through, and another can't be cast until 5 s after the last one ends (AEGIS_CD; up at most half the time).
Overflow alone did nothing vs Summoners (Expert: Aegis 71% of casts, 197 s fights; their hits are too small to break it). With the cooldown, Aegis falls to about 1% of casts and fights run 40-74 s.
Enchanter win rate (Enchanter as side A, 3 rounds, 300 finals): vs Elementalist 53 / 46 / 44 / 45 (beginner to expert), fair. vs Summoner 39 / 15 / 6 / 8: the stall was hiding that Summoner (with carried-over stances) beats Enchanter badly from Average up. Next: tune that matchup.

## Dec 15: Summoner vs Enchanter, Intercept cap

Skilled/Expert Summoners leaned on Intercept (31-41% of casts): it wiped one whole hit, and the Enchanter's damage comes in a few big hits (Execute 60-84, bomb pops).
Built: Intercept takes at most INTERCEPT_CAP (30) of a hit; the rest hits you. Enchanter win rate vs Summoner (beginner to expert): cap 30: 33 / 16 / 18 / 18; cap 20: 31 / 22 / 7 / 18 (was 39 / 15 / 6 / 8). Intercept use fell to 2-3% (one Skilled run at cap 20 still 30%). Kept at 30.
Still far off. Read: the Enchanter's answers are built for single casts. Jinx weakens one next hit (one 8-point bite vs a pack), Hex Mark and Doom target casts while a pack keeps attacking without casting. The fix is likely in how Jinx and Mark meet familiars, not more numbers.

## Dec 15: Jinx lasts 3 s (JINX_MS), and a stances-off check

Jinx now weakens every hit from the target for 3 s (was the next hit only). Enchanter win rate (beginner to expert): vs Summoner 33 / 13 / 19 / 9; vs Elementalist 48 / 40 / 39 / 40. No gain: the bots cast Jinx only 4-12% of the time.
Stances off (same build): Enchanter vs Summoner 39 / 13 / 14 / 14. So carried-over stances aren't the cause: the base Summoner beats the Enchanter.
Overall picture: Summoner vs Elementalist about even, Enchanter vs Elementalist 40-53, Summoner vs Enchanter 61-91 for the Summoner. The Enchanter is the weakest class, worst vs Summoner.

## Dec 15: Enchanter buff

Tried (Enchanter win rate vs Summoner / vs Elementalist, beginner to expert):
- Main hits +15% (Light 13, Blight 16, Bomb 22, Jinx 30, Expose 30): 32 28 16 12 / 57 50 45 46. Built.
- Execute 16 + 28 a curse: 21 31 15 8 / 46 34 44 46.
- Hex Bomb 10 + 10 a hit: 41 11 20 11 / 49 39 45 43.
Enchanter vs Elementalist is now fair. Vs Summoner it stays 12-32: damage isn't the gap there; the Summoner's pack outlasts single-target curses. Needs a design answer (Hex Mark on a familiar, or a curse that hits the pack), not numbers. Summoner balance freeze still holds.

## Dec 15: Hex Mark on familiars

Vs a Summoner, Mark lands on their strongest familiar for MARK_MS: it hits for MARK_CUT (0.8), fades 2x (MARK_FADE), and each of its turns curses the Summoner. Enchanter vs Summoner: 37 / 11 / 16 / 11 (was 32 / 28 / 16 / 12). No gain; bots cast Mark 5-11%.
Five changes in a row (Jinx 3 s, hits +15%, Execute, Bomb, familiar Mark) all leave this at 10-30%. The sim's Enchanter may just play this matchup badly; best checked by playtest before more changes.

## Dec 15: Summoner vs Enchanter, round 2 (Summoner nerfs allowed)

Tried (win rate of first class, beginner to expert):
- Familiars fade 20% faster: Ench vs Summ 47 38 25 20, but Summ vs Elem 31 24 36 47. Dropped (breaks the Elementalist matchup).
- Bites 7/11/16: Ench vs Summ 32 35 14 9. No help.
- Enchanter hits +30%: Ench vs Summ 32 25 16 18, Ench vs Elem 63 54 50 56.
- Intercept takes half a hit (share 0.5): Expert Intercept use fell from 32% to 1%, and with cap 20 Summ vs Elem stayed 48 59 41 45.
Built: Intercept takes half of one hit, at most 20 (INTERCEPT_CAP); Enchanter hits Light 14, Blight 17, Bomb 24, Jinx 32, Expose 32.
Check (seed 2): Ench vs Summ 37 31 32 26 (was 11-37); Ench vs Elem 54 43 51 57; Summ vs Elem 35 31 53 57.
Still Summoner-favoured from Skilled up, and the Summoner is now weak at Beginner/Average vs the Elementalist.

## Dec 15: why Summoner beats Enchanter (experiments, not built)

Seed 2, Ench vs Summ / Summ vs Elem, beginner to expert. Baseline: 37 31 32 26 / 35 31 53 57.
- Golem Wall halved (block 11): 41 27 22 23 / 53 29 46 58. Not the cause.
- Raven strike off: 38 22 22 20 / 53 33 44 47. Not the cause.
Earlier: Intercept fixed, Jinx, Mark-on-familiar, +25% hits, Execute and Bomb buffs each moved it a few points at most.
Read: it's the shape of the two kits. The pack deals damage on its own while the Summoner keeps casting (two damage sources), and every Enchanter tool hits one wizard. The Elementalist wins its fights fast with burst (about 37 s); the Enchanter has neither burst nor anything that reaches the pack.

## Dec 15: curses reach the pack (built)

Blight: while it lasts, the target's familiars fade 2x (BLIGHT_FADE). Hex Bomb pop: each familiar also loses its damage as life, like a hit on its wizard (BOMB_PACK 1).
Ench vs Summ (seed 2, beginner to expert): 72 30 44 52 (was 37 31 32 26). Stronger (fade 3x, pop 2x): 95 65 40 33, too much low down. Kept the base numbers.
Ench vs Elem unaffected (no pack). Beginner 72 and Average 30 are swingy; recheck after a playtest.

## Dec 16: a familiar alone fades slower (built)

Playtest (tutorial): a lone familiar was half gone before its partner arrived. A familiar out on its own now fades at ALONE_FADE 0.75 of the normal rate (about 13 s instead of 10 s); two out fade as before.
Summ vs Elem, average, 2 rounds x 200 (rough): base 40%, 0.6 gave 55% (too strong), 0.75 gave 40%. Kept 0.75.
Ench vs Summ at these short settings came out 0% with or without the change (the short run is broken for this matchup, not this change); recheck with the full run.
Tutorial and lessons: familiars lose no life at all (time, orders, hits), so new players have time to try each order; only a third call replaces one.
Full run, seed 2, after fixing the sim (its drawing-time table lacked the Enchanter's new drawings, so the sim Enchanter only cast Light Hex and lost every fight):
Ench vs Summ (beginner to expert): 44 45 38 58. Ench vs Elem: 51 52 60 59. Close to even overall; the Enchanter edges the Elementalist at skilled and expert. Most Enchanter buffs (Pull casts) are under 3% and Detonate is unused: the sim's weights rarely pick them, so they may be weak or just under-scripted.

## Dec 16: Blight's drawing is a plain triangle (built)

The line through the triangle is gone, so Blight draws a little faster (sim draw time 2000 → 1500 ms). Blight is a short
poison curse, not a burst, so drawing it a bit faster shouldn't upset balance. If the Enchanter starts pressuring too
hard, Blight is the first thing to look at. No sim run.

## Dec 19: Light Hex removed, Doom flies (built)

Light Hex is gone. Doom is now a parryable skull (0.85 s flight, no hit damage) instead of landing at once; a full parry
sends it back. Both make the Enchanter a little weaker on paper: no cheap chip or bomb stacking, and Doom has an answer.
Quick sim (200 fights each, no before run): beats the Elementalist 56% average, 73% expert; beats the Summoner 25% average.
The expert Elementalist and Summoner numbers are far from even. Nothing tuned; watch them in playtests.

## Dec 19: Intercept blocks effects, out of power fizzles you (built)

Intercept still takes half a hit (at most 20), but none of that hit's effects get through: burns, chill, static, Grounded,
freezes, knockdowns, power drain and curses. Doom has no hit, so it isn't intercepted. Throwing or parrying without the
power for it now costs the 0.5 s fizzle lockout and the charge, for every class.
Quick sim, average skill, 200 fights: Summoner beats Elementalist 59% before, 50% after (+/-7). Enchanter beats Summoner
24% before, 42% after. Both are closer to even. Beginner and expert weren't run.
