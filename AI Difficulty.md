# Bots

Dec 21: there are twelve bots, Easy, Medium, Hard and Insane for each class (`apps/web/src/bots.ts`). They cast random spells their class has the power for. The only difference between levels is speed. They never parry, read you or plan.

Later on Dec 21 the classes were reworked (`plans/balance.md`). Summoner and Runesmith bots held. The Elementalist's got harder (heavies are stronger and cheaper), so Hard and Insane were slowed: average players win about 74% and 46% again. The table is from before the rework. After the Runesmith's Dec 22 change its bots held (average players beat Hard 79%, Insane 37%), so no speeds changed.

Player wins in the sim, averaged over the player's class (100 fights each, about +/-6 points):

| Player | Bot class | Easy | Medium | Hard | Insane |
|---|---|---|---|---|---|
| Beginner | Elementalist | 96% | 66% | 15% | 3% |
| | Summoner | 94% | 69% | 27% | 4% |
| | Runesmith | 93% | 64% | 30% | 5% |
| Average | Elementalist | 100% | 97% | 75% | 47% |
| | Summoner | 100% | 95% | 74% | 43% |
| | Runesmith | 99% | 95% | 76% | 40% |
| Skilled | Elementalist | 100% | 100% | 97% | 82% |
| | Summoner | 100% | 99% | 90% | 71% |
| | Runesmith | 100% | 98% | 93% | 69% |

**Against the old 13-bot ladder:** its floors were set by the same kind of table (`plans/balance.md`, Ladder). Medium is about floor 5 or 6, Hard about 6 or 7, Insane about 9 (a week-1 player won 39% there and a decent one 72%; on floor 10, 12% and 47%). The match is approximate: different sims, and those bots parried and countered while these only go faster.

**Speeds** (cast time as a share of the training dummy's, then the rest between casts):

| | Easy | Medium | Hard | Insane |
|---|---|---|---|---|
| Elementalist | 135%, 2.1 s | 102%, 1.25 s | 73%, 0.66 s | 56%, 0.42 s |
| Summoner | 150%, 2.4 s | 102%, 1.35 s | 72%, 0.7 s | 48%, 0.34 s |
| Runesmith | 150%, 2.4 s | 112%, 1.55 s | 88%, 1.05 s | 68%, 0.6 s |

**Spells:** the Elementalist throws 40% lights, 30% heavies, 20% signatures and 10% combos. The Summoner calls a familiar once it's rested (80% power: a tired one stays weak), then gives orders that will do something. The Runesmith plants, fuses, Tempers and raises Facet, and fires the chain once it's full, sometimes at two runes: Shatter four times in five, else Chip.

**After changing a class,** retune with `npm run sim:bots -- enchanter 60` (from `apps/web`; `PACE='85,1000;70,600'` tries other speeds). Playtests decide.
