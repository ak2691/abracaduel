# Classes (Dec 13, 2026)

A first **Summoner** is playable in Training (Dummy settings, Class), on the `classes` branch. Bots, online and real art aren't built. Hexer is parked: nothing moves to it yet.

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
- Elements belong to the Elementalist.
- **No counterspells, as a trial (Decided Dec 13).** They were a forced stun that only made sense between two
  Elementalists, and each class would have needed its own matching chart. Casts are stopped by each kit's own spells
  instead. The switch is `COUNTERS_ON` in `spells.ts`; `true` brings everything back, bots and guides included.
- Other classes may use custom hand signs instead of ASL letters, with their own recognition model.

## How much setup each class needs
Decided Dec 13, least to most:
- **Elementalist:** almost none. Cast as much as you can, go fast, find combos.
- **Hexer:** in between. Some things need setting up, but its spells still come straight from the wizard.
- **Summoner:** the most, and the hardest class: slower, more to organize and plan, and heavier hits for it. Attacks
  take two casts (call, then order).

More setup means a bigger reward and a longer weak moment. No class should simply beat another because of this.
Compare classes against an Elementalist **without Angelic and Unholy**, in case those move.

## Super (Decided Dec 13)
- The slow spell is called **super** again. Elementalist only, at today's strength (up to 1.5x damage at a 2 s hold).
- It suits a class built on chaining: throw a super, then a fast spell so both land together.
- Summoner doesn't get it. The Dragon is already a charged attack, and familiars already make hits overlap.

## Elementalist without Angelic and Unholy (trial, Dec 13)
Switched off with `MAGIC_ON` in `spells.ts`, the three combos that mix them included. Nothing is deleted or moved to
another class. Reason: with no counterspells, nothing punished a heal and bot fights dragged on.
- **Keeps:** chill (next hit harder), Soaked (next Lightning harder), static, Grounded, Frozen Prison's stun, supers,
  six combos (Magma, Storm, Glacier, Steam, Thermal Shock, Plasma).
- **Loses:** Execute (the payoff for any effect), Doom, Shroud, Heal and its cleanse, Regen, Aegis, Twilight, Grave, Sunfire.
- **Biggest gap:** a payoff. Burn in particular would set up nothing.
- Playtest the five-element version first. If it feels flat, fill that gap with one of the unused pairs (Earth + Water,
  Earth + Lightning, Ice + Lightning, Ice + Water).

## Elementalist without counterspells (Dec 13)
- **Stops a cast:** Frozen Prison (stun), Earthquake (knocks the charge off, now from 70% Earth power instead of 100%),
  Thunderbolt and Storm (static fizzles throws), Plasma. Nothing new was added: too much CC isn't wanted on this class.
- **Defends with:** the parry, which also deals the damage back. Advancing Glacier can be parried now, since only a
  counterspell used to stop it.
- Signatures could change later if combos turn out too safe.

## Summoner

**Decided**
- Familiars stand beside the wizard and act on their own. The player also commands them.
- More than one can be out. A hit on the wizard also hits them, and damage is never split.
- The Summoner has a spell of its own, weaker than other classes' attacks.
- The Raven can cancel a cast, and it can be baited. It must never be spammable (Dec 13).
- No minimum power to summon. Low power means a short life, low HP and weak damage.

**Controls (built)**

| You do | Result |
|---|---|
| Sign + its own drawing | Call it |
| Sign + light (line) | Order it to act now, at normal strength (Decided Dec 13: acting early is the whole benefit) |
| V sign, draw a line, open the hand, then move it | Pack: drop = Rally, lift = Surge, pull back = Intercept, push = Sacrifice |

**Pack (changed Dec 14, user).** It used to fire while the V was held, so bringing the hand back down after a Surge also
set off a Rally. Now the line readies it and one hand move uses it up. Intercept moves the familiars in front of the
wizard; Surge puts a pale column of wind around them.

**Signs and drawings (Dec 14)**

| Charge | Sign | Drawing |
|---|---|---|
| Wolf | Claw | Fangs (W) |
| Dragon | Horns | Wings (M) |
| Golem | Fist | Diamond |
| Fairy | Fingertips to thumb | Bowtie |
| Raven | L | Z, either way round |
| Pack | V | Line, then a hand move |

Raven was a shaka, which is tiring to hold, with a V and flick that was hard to draw.

**Life**

Life is a familiar's HP, time left and strength in one number. It starts at its letter's power.

| Event | Life |
|---|---|
| Being out | -6% per second |
| Direct hit on the wizard | -1% per damage |
| Order | -10% |
| Reaches 0 | It leaves |

| Power when called | Time if left alone | Direct damage to kill it | Strength |
|---|---|---|---|
| 100% | about 17 s | 100 | Full |
| 50% | about 8 s | 50 | Half |
| 25% | about 4 s | 25 | A quarter |

- A call costs 45% power, which recovers only once the familiar is gone. (Dropping to the floor was too harsh: a
  second call was nearly worthless.)
- Two out at most, one of each. They share one action every 2 s.
- **Swap (Decided Dec 13):** a third replaces the one with the least life, which just leaves. A parting attack was tried
  and removed: it made orders (the light) pointless.
- **Lesson:** Dummy settings, Learn the familiars. 11 steps over the dummy; familiars don't tire in it.
- While the wizard is stunned, familiars stop too, so a landed stun stays a real opening.

**Familiars (accepted Dec 13, numbers to tune)**

Identity (Decided): a lasting ally that keeps acting and keeps demanding the opponent's attention. Test for each one:
what problem does the opponent have while it's out?

| Familiar | Keeps doing | When ordered | Their answer |
|---|---|---|---|
| **Wolf** | Bites for 10, then 16, then 24 as they land | Bites now | Parry one bite: back to the first. Or hit the Summoner |
| **Dragon** | Breathes in for 8 s, then blasts for up to 135 | Blasts now, but early is weak: half a breath does a quarter | Parry the blast, or kill it. Hitting it doesn't stop the breath |
| **Golem** | Puts up a stone: 30 off the next hit | Throws the stone for up to 52 | Break it with a light, then go heavy |
| **Fairy** | Dusts them, up to 3 | 1 dust now | Parry any of the Summoner's attacks: all dust gone |
| **Raven** | Pecks for 10 and drains 5% of ALL their power a second, for 3 s | Once its ring shows (4 s after its call or last strike): cancels the spell they're drawing or holding, locked 0.75 s. Before that: a peck | Parry the peck. Charge without drawing to bait the strike |

All of these scale with the familiar's life.

- **Dust:** a mark that does nothing alone. The Summoner's next hit uses all of it: +14 damage and +20 HP per dust.
  It fades after 8 s.
- The Dragon doesn't use the shared turns. Its breath grows while its life falls, so a full blast lands at about half life (about 70 damage).
- Healing only comes from landing hits, so hiding behind parries and a healer doesn't work.
- No pair has a special recipe: combos come from the jobs fitting together.

**Watch**
- Orders may be too strong (user, Dec 13). Simulated: see `plans/balance.md`.
- A full-power familiar is strong in every way at once: the opening summon could decide fights.
- Parrying passively behind familiars should lose to steady attacks.
- Early rushes: before the first summon there's only parry and the weak spell.
- Wolf + Fairy as the default pair; Golem + Fairy stalling; small attacks draining the opponent's parry power.

**Open**
- Whether these signs read well on a real hand. Only tested with debug buttons so far.
- Familiar combos (idea: two familiars spend all their remaining life on one big move).
- Burns don't hurt familiars, only direct hits do, so Fire is weaker against them than its damage suggests.
- How bots use and answer familiars (`plans/ai-new-spells.md`). Settle before building bots.

**Signs**
- Raven: L was a little confusing (user, Dec 13), R annoying, and the shaka uncomfortable. Back to L (user, Dec 14). The plan is still a unique sign per familiar, with letters left to the Elementalist.
- The sign model learns from 21 points per hand, not pictures. Record real hands, from several people; renders of a
  rigged Blender hand can add angles.
- Don't call custom signs ASL. Have a fluent signer check them.
- The first version uses shapes the model already knows.

**Next**
1. Playtest in Training with a real hand.
2. Bots: answer the questions in `plans/ai-new-spells.md` first.
3. Online: the server only accepts element signs today, and familiar life must be sent in a form that holds still
   between casts, like `powerEnds`.
4. Familiar models and all Summoner effects: first version built (Dec 13), from `blender/build_familiars.py` and `arena3d/familiarFx.ts`, `familiarMarks.ts`. Polish after playtesting.

## Parked: Hexer
Ideas only, not thought through. Don't build or move anything.
- Doom, Execute, poison, traps: effects on timers that set up a payoff.
- Unholy, and maybe Angelic, could move here from the Elementalist. Undecided; both are switched off for now.
- Element combos stay with the Elementalist.
