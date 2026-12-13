# Classes (Dec 13, 2026), not built

Design only. Work happens on its own branch. **Summoner comes first.** Hexer is parked: nothing moves to it yet.

## Why
More content and different ways to play, without more charges on one wizard. Each class has a small set of charges
and its own feel. Aim for three classes; more would mean more balancing for little that's distinct.

| Class | How it wins |
|---|---|
| **Elementalist** | Direct hits. Today's game, unchanged for now |
| **Summoner** | Managing familiars that fight beside it |
| **Hexer** (parked) | Effects over time, setups and payoffs |

## Rules for every class (Decided)
- Everyone can parry. Beyond that, each class defends in its own way.
- Elements and element counterspells belong to the Elementalist.
- Other classes may use custom hand signs instead of ASL letters, with their own recognition model.

## Summoner

**Decided**
- Familiars stand beside the wizard and act on their own. The player also commands them.
- More than one can be out. A hit on the wizard also hits them, and damage is never split.
- The Summoner has a spell of its own, weaker than other classes' attacks.
- Guard is one quick cancel that can be baited.
- No minimum power to summon. Low power means a short life, low HP and weak damage.

**Controls (proposed)**

| You do | Result |
|---|---|
| Sign + its own drawing | Summon it, in Attack mode |
| Sign + heavy (H) | Switch between Attack and Guard |
| Sign + light (line) | Order it to act now |

- **Attack mode:** small attacks on its own. An order strikes right away, harder.
- **Guard mode:** no attacks; it waits. An order tries to cancel the opponent's cast. Hit or miss, it goes back to
  Attack, so another guard needs another H. It never triggers by itself.

**Life (proposed; numbers are starting guesses)**

Life is a familiar's HP, time left and damage in one number. It starts at its letter's power.

| Event | Life |
|---|---|
| Being out | -6% per second |
| Direct hit on the wizard | -1.5% per damage |
| Switch or order | -15% |
| Reaches 0 | It leaves |

| Power when summoned | Time if left alone | Direct damage to kill it | Damage it deals |
|---|---|---|---|
| 100% | about 17 s | 67 | Full |
| 50% | about 8 s | 33 | Half |
| 25% | about 4 s | 17 | A quarter |

- Summoning spends that letter's power down to the 25% floor. It recovers only once the familiar is gone.
- A guard costs 30% (switch + order) plus drawing time, so it needs about 50% life. No extra rule.
- Two out at most, sharing one small attack about every 3 s. A second adds options, not double damage.
- While the wizard is stunned, familiars stop too, so a landed counterspell stays a real opening.

**Watch**
- A full-power familiar is strong in every way at once: the opening summon could decide fights.
- Parrying passively behind familiars should lose to steady attacks.
- Early rushes: before the first summon there's only parry and the weak spell.
- Switching modes may feel like a chore. If so, drop modes and keep summon + order.

**Open**
- Which familiars, their jobs, signs and drawings.
- What exactly Guard cancels, and how long the opponent is locked afterward.
- What the Summoner's own spell is.
- Familiar combos (idea: two familiars spend all their remaining life on one big move).
- How an Elementalist counterspells a Summoner: familiar signs aren't in the element cycle.
- How bots use and answer familiars (`plans/ai-new-spells.md`). Settle before building bots.

**Signs**
- The sign model learns from 21 points per hand, not pictures. Record real hands, from several people; renders of a
  rigged Blender hand can add angles.
- Don't call custom signs ASL. Have a fluent signer check them.
- For a first test, use shapes the model already knows (V, W, Y).

**Build order (proposed)**
1. `spells.ts`: each fighter has a class that decides its charges and drawings. Elementalist plays as today.
2. `combat.ts`: familiars, modes, life, the shared attack timer. Attacks use normal bolts, so parries work.
3. Training with two placeholder familiars, then playtest before going further.
4. Bots.
5. Online (familiar life must be sent in a form that holds still between casts, like `powerEnds`), then art.

## Parked: Hexer
Ideas only, not thought through. Don't build or move anything.
- Doom, Execute, poison, traps: effects on timers that set up a payoff.
- Unholy, and maybe Angelic, could move here from the Elementalist. Undecided; both stay where they are.
- Element combos stay with the Elementalist.
