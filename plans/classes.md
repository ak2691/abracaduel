# Classes (updated Dec 16, 2026)

All three classes — **Elementalist**, **Summoner**, and **Runesmith** (internal id `enchanter`, `plans/enchanter.md`) — are playable in Training and the Tutorial. Bots and online support for Summoner/Runesmith are next.

## Why
More content and different ways to play, without more charges on one wizard. Each class has a small set of charges and its own feel. Aim for three classes; more would mean more balancing for little that's distinct.

| Class | How it wins |
|---|---|
| **Elementalist** | Direct hits, combos, and Super timing mix-ups |
| **Runesmith** | Breakable Sigil chains: every rune attacks with the whole chain (newest strongest), plant Wide or fuse Tall, protect with Ward, Detonate/Snap-Pop with Verdict (`plans/enchanter.md`) |
| **Summoner** | Managing temporary familiars, their modes, and Pack commands |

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
- **The six combos follow one rule** (Dec 22, built): Fire mixes with everything, and the other four have one partner each.
  The spellbook shows it as a map, and in a fight the elements that can't join fade on the power chips after the first one.
  A second element with no combo is ignored. So the unused pairs below are a last resort.
- Playtest the five-element version first. If it feels flat, fill that gap with one of the unused pairs (Earth + Water,
  Earth + Lightning, Ice + Lightning, Ice + Water).

## Elementalist without counterspells (Dec 13)
- **Stops a cast:** Frozen Prison (stun), Earthquake (knocks the charge off, at any power since Dec 22),
  Thunderbolt and Storm (static fizzles throws), Plasma. Nothing new was added: too much CC isn't wanted on this class.
- **Defends with:** the parry, which also deals the damage back. Advancing Glacier can't be parried: its target breaks its
  30 HP of ice with any attack (Dec 14), and until then it blocks what they throw at its caster.
- Signatures could change later if combos turn out too safe.

## Summoner

**Decided**
- **Gems (Dec 14, user):** a gem floats in each slot with no familiar, so an empty board can still do something. A Rally
  throws each one at the target for 5, and a new one grows in its place.
- **No extra defence on an empty board, for now (Dec 14).** Tested against opponents who do nothing but stop casts
  (balance.md): the Summoner gets out as often as an Elementalist throwing a heavy. If playtests show players locked
  down, fix it for every class, e.g. a short time after a stop in which you can't be stopped again.
- **Who a familiar attacks (Dec 14):** whoever you aimed at when you called it. An order or a Rally aimed at someone else
  moves it to them, and it stays there. If its target goes out, it picks another. With two foes it faces its target while
  it waits.
- Familiars stand beside the wizard and act on their own. The player also commands them.
- More than one can be out. A hit on the wizard also hits them, and damage is never split.
- No Wand (user, Dec 14): the Summoner's only attacks are its familiars and the gems.
- The Raven can cancel a cast, and it can be baited. It must never be spammable (Dec 13).
- No minimum power to summon. Low power means a short life, low HP and weak damage.

**Controls (built)**

| You do | Result |
|---|---|
| Sign + its own drawing | Call it |
| Sign + light (line) | Order it to act now, at normal strength (Decided Dec 13: acting early is the whole benefit) |
| V sign, draw a line, open the hand, then move it | Pack: push = Rally, pull back = Intercept. Lift and drop do nothing |

**Pack (changed Dec 14, user).** It used to fire while the V was held, so bringing the hand back down after a lift also
set off a Rally. Now the line readies it and one hand move uses it up. Intercept moves the familiars in front of the
wizard. Rally costs 30% Pack power, like the others, with no minimum; everything it sends out is weaker at lower Pack power.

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

**What Pack power does.** Full is 100%. Every move costs 30% (about 10 s to come back) and can't go below 25%.

| Move | Pack power sets | Use it for |
|---|---|---|
| Rally | How hard every attack it sends hits | Both attacks right now: an opening, or cashing in a dying pair |
| Intercept | How long they stand guard (2.4 s at 100%) | Taking one big hit for you, and blocking its effects (Dec 19) |

**No Sacrifice (removed Dec 14, user).** It invited calling a familiar and throwing it away over and over, which isn't what
the class is about, and it let the Raven skip its recharge.

**Only two moves (Dec 14, user).** Surge went first: it did the same job as Rally and orders. Full Pack (a short-lived
third familiar) went next: by the time the third came the first two were nearly dead, yet everyone would chase it, and the
class should revolve around two. The Summoner is already harder to think through than the Elementalist, so lift and drop
stay empty. Also rejected for them: Sacrifice, Lie Low, Recall, Ambush, fast orders, Pass On, slowing down.

**Orders are a trade (user, Dec 14).** Left alone, a familiar does the most over its life. An order or a Rally gets
damage sooner and uses its life up faster, which pays off when it's about to die anyway. An order restarts its timer.

**Life**

Life is a familiar's HP, time left and strength in one number. It starts at its letter's power.

| Event | Life |
|---|---|
| Being out | -10% per second (Dragon and Fairy -7.5%) |
| Direct hit on the wizard | -1% per damage (Dragon -0.5%) |
| Order | -20% |
| Rally | -25% each |
| Reaches 0 | It leaves |

| Power when called | Time if left alone | Direct damage to kill it | Strength |
|---|---|---|---|
| 100% | 10 s (Dragon and Fairy 13.3 s) | 100 | Full |
| 50% | about 6 s | 50 | Half |
| 25% | about 3 s | 25 | A quarter |

- A call costs 45% power, which recovers only once the familiar is gone. (Dropping to the floor was too harsh: a
  second call was nearly worthless.)
- Two out at most, one of each. They share one action every 2 s.
- **Swap (Decided Dec 13):** a third replaces the one with the least life, which just leaves. A parting attack was tried
  and removed: it made orders (the light) pointless.
- **Lesson:** Dummy settings, Learn the familiars. 11 steps over the dummy; familiars don't tire in it.
- While the wizard is stunned, familiars stop too, so a landed stun stays a real opening.

**Links (Dec 14, user).** With two out, each gives the other something, just by being there, shown by a thread of light
in both colours. Wolf: its partner acts 25% more often. Golem: hits on you cost its partner 40% less life. Fairy: its partner
fades 30% slower, and its attacks set off dust without an order. Raven: each partner attack brings its cancel back 1.6 s
sooner. Dragon: nothing. They were tuned so no pair is favoured (all within 86 to 111% of the average pair, see balance.md),
and paid for by fading faster (10% a second, was 8%).

**Two modes per familiar (built Dec 20, replaces the Dec 15 stance flip)**

Push a familiar's call for its first mode, pull it for its second. Same sign, drawing, time and power. It keeps that mode
until it leaves. There is no flip, no fee and no remembered mode. Orders are push only; pulling one does nothing and
keeps it ready. Lessons let you call one that's already out, to swap its mode.

Why: a flip cost about 2 s of casting (20% of a familiar's life) plus a 15% fee, so a second mode had to be clearly
better to be worth it, or nobody used it. Now the choice is made in the call itself and costs nothing extra.

| Familiar | Push | Pull | Pull it when |
|---|---|---|---|
| Wolf | Hunt: bites 8, 13, 19 every 2.5 s | Guard: bites whoever hits you for 14 (0.8 s CD; Order bites for 16; triggers links), and hits on you cost it no life | They land rapid hits |
| Dragon | Blast: up to 72 after 8 s | Spray: burn-focused breath (4 direct + 10 burn over 2 s every 2.5 s; Order 8 + 16 burn) | They parry Blasts or hide behind shields |
| Golem | Wall: 22 off the next hit, then a new stone | Rampart, the angry Golem (Dec 21): no stone. Up to 22 off every hit, for 2% of its life a point. Order throws for 5, +2 for each point blocked since the last throw, up to 60, then it's calm again. Dying loses the anger. Both players see it (red and cracks on its chip) | They attack a lot |
| Fairy | Dust: on them, +12 damage and +12 HP each when set off (Order adds 2 dust) | Recharge: every resting familiar gains half a pip each turn (4.5 s), up to 5 pips | You want your best familiars back sooner, or stronger, and can give up damage now |
| Raven | Cancel: the ring (4 s) cancels a cast for 12 damage, and pecks drain half a pip over 3 s | Drain: same pecks and ring; the ring order swoops (parryable) to take half a pip off every spell, Parry included, plus 5 damage (Dec 22) | They cast fast or turtle behind Parry |

- **Dec 21, later (current numbers, `plans/balance.md`):** Guard bites 14, order 16, and no life lost to hits. Drain's ring order does no damage. Cancel does 8 when it catches a cast. Familiars fade 10.5% a second (was 11.5%).
- **Dec 21 Summoner audit updates (earlier, some numbers replaced above):**
  - **Wolf Guard:** 2.5 s CD -> 0.8 s CD, 10 dmg, fires even when Golem/Intercept softens the hit, hooks Fairy Dust pop & Raven ring (1.5 s cap on Raven ring), Order = flat 13.
  - **Dragon Spray:** burn-focused (4 direct + 10 burn / 2 s every 2.5 s; Order = 8 direct + 16 burn) so it's distinct from Wolf Hunt.
  - **Raven Drain:** keeps 5%/s passive peck, gains its own 4 s ring (so `LINK.raven` works); Order swoops to strip 25% off Parry + held charge and Grounds 3 s.
  - **Fairy Push Order:** applies 2 dust (was 1) so ordering Fairy has a real payoff.
  - **Pack Intercept:** blocks 100% of the next direct hit + all effects (no damage cap; you take 0 HP), and your familiars absorb the hit's damage as life instead of you.

- **Recharge** (the owner's idea, replaced Mend and then Glow, which was just a second Golem). It adds to normal recovery,
  which still stops at 100%; only she goes past it. An overcharged familiar is called with 125% life and strength, which
  uses the overcharge up. She never recharges herself or a familiar that's out, so it can't keep one familiar out forever:
  she has to rest too. Orders and Rally give a turn now. Answers: Grounded stops it, the Raven drains it away, and you can
  press the Summoner while she does no damage. This is the one allowed exception to "nothing speeds up power recovery",
  because it costs one of the two slots.
- **A call costs 2 pips (50%)** (Dec 20, was 1.5), so calling the same familiar again soon hurts and refilling matters.
- **Who leaves:** with two out and a call readied, flick the open hand up for the left familiar on your power bar or down for
  the right one, then push or pull. No flick: the one with the least life leaves. A slash marks who leaves (only you see it).
- **Rule:** a second mode is a different job, never a must-have. With no fee left, each one has to be a little weaker or
  equal in general and better in its own case. Numbers in `balance.md` (Dec 20).
- **Shown:** a white mark at the bottom of the familiar's chip, for both players (shield, flame, wall, bolt, drop). First
  mode: no mark. Overcharge is a white line around the chip, resting or out.
- **Links** work the same in either mode.

**Familiars (accepted Dec 13, numbers to tune)**

Identity (Decided): a lasting ally that keeps acting and keeps demanding the opponent's attention. Test for each one:
what problem does the opponent have while it's out?

| Familiar | Keeps doing | When ordered | Their answer |
|---|---|---|---|
| **Wolf** | Bites every 2.5 s for 8, then 13, then 19 as they land | Bites now | Parry one bite: back to the first. Or hit the Summoner |
| **Dragon** | Breathes in for 8 s, then blasts for up to 72. Tougher than the rest: loses half as much life when you're hit | Blasts now, but early is weak: half a breath does about a third | Parry the blast, or kill it. Hitting it doesn't stop the breath |
| **Golem** | Puts up a stone: 22 off the next hit | Throws the stone for up to 36 | Break it with a light, then go heavy |
| **Fairy** | Dusts them, up to 3 | 1 dust now | Parry any of the Summoner's attacks: all dust gone |
| **Raven** | Pecks for 10 and drains 5% of ALL their power a second, for 3 s | Once its ring shows (4 s after its call or last strike): cancels the spell they're drawing or holding, locked 0.75 s. Before that: a peck | Parry the peck. Charge without drawing to bait the strike |

All of these scale with the familiar's life.

- **Dust:** a mark that does nothing alone. A gem, an order, the Golem's stone or the Dragon's blast uses all of it: +12 damage and +12 HP per dust.
  It fades after 8 s.
- The Dragon doesn't use the shared turns. Its breath grows while its life falls, and since Dec 14 it's tough enough to get one full blast off under normal pressure.
- Healing only comes from landing hits, so hiding behind parries and a healer doesn't work.
- No pair has a special recipe: combos come from the jobs fitting together.

**Watch**
- Orders may be too strong (user, Dec 13). Simulated: see `plans/balance.md`.
- A full-power familiar is strong in every way at once: the opening summon could decide fights.
- Parrying passively behind familiars should lose to steady attacks.
- Early rushes: before the first summon there's only parry and the gems.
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

## Next
1. Playtest all three classes in Training with a real hand.
2. Per-class bots: answer the questions in `plans/ai-new-spells.md` first.
3. Online: wire Summoner and Enchanter sign/shape models, `cls` seats, and `packCmd`/`enchCmd` into `server/index.ts` and `protocol.ts`.
