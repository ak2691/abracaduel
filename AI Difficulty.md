# Bots

Dec 19: there are nine bots, Easy, Medium and Hard for each class (`apps/web/src/bots.ts`). They cast random spells from their class. The only difference between levels is speed. They never parry, read you or plan.

| | Easy | Medium | Hard |
|---|---|---|---|
| Cast time (share of the training dummy's) | 130% | 85% | 65% |
| Rest between casts | 2 s | 1 s | 0.5 s |
| Beginner player wins (sim) | 88-100% | 54-96% | 21-58% |
| Average player wins (sim) | 100% | 100% | 88-100% |

Summoner bots run at 0.85x these times and Enchanter bots at 1.2x, so a level is about as hard in every class. The sim is rough (24 fights per cell); playtests decide.

**Spells:** the Elementalist throws 40% lights, 30% heavies, 20% signatures and 10% combos. The Summoner keeps two familiars out and orders them. The Enchanter curses three times for every buff, and sometimes sets off its Hex Bomb.

The old 13-bot ladder was deleted Dec 19.
