# Runesmith — Sigil Chains (Redesign — Dec 21, 2026)

*(Display name: **Runesmith**. Keeps internal id `'enchanter'`, `ENCHANTER_CHARGES`, and existing ML sign/shape models so recognition and protocols stay compatible.)*

## Core Identity: Breakable Sigil Chains
Abracaduel's three classes each have a distinct core loop:
- **Elementalist:** Direct hits, speed mix-ups (Snap/Arc/Super), and 2-element combos.
- **Summoner:** Autonomous temporary board (2 familiars that act on their own timers + links).
- **Runesmith:** Breakable **Sigils (crystals)** planted on your field that never fade or attack on their own. Every rune you plant attacks with the whole chain, the newest strongest (Dec 22). Protect them with Parry/Ward, stack them Wide (multiplier) or Tall (durability), and Detonate them in a chain reaction.

## Core Rules
- **Max 3 Sigils** on your field at once (4 with **Fortify**). No "1 per type" restriction — power wear naturally rewards mixing, while doubling up is legal.
- **48 HP per Sigil**. Any unblocked direct hit on you damages your **front (oldest) Sigil** (at most 1 Sigil shattered per hit; no overflow). Parry or Ward Aegis protects your Sigils.
- **Wide vs. Tall (Push vs. Pull on the 4 Sigil charges):**
  - **Push (Plant / Wide):** Attacks (below) and adds a new 48 HP Sigil to the chain; on a full chain the oldest drops off. Raises the **Chain Multiplier** (`1.0× / 1.5× / 1.95× / 2.4×` for 1 / 2 / 3 / 4 Sigils).
  - **Pull (Fuse / Tall):** Attacks too, and fuses that rune into your **newest Sigil** (+24 HP, one fuse per Sigil; Dec 22, was the oldest and 2). Does not raise the Chain Multiplier, but you lose no rune for it. A fused rune counts for half when set off, and a Shatter never does more than 340 (Dec 22).
- **The attack (Dec 22, the owner's idea):** 7 damage plus the effects of every rune you have. The newest rune's effect is full, and each one further back is half of the one after it, so the planting order is your choice of attack. It is light and parryable. The numbers are `PLANT_*` and `FADE` in `classes.ts`; the code is `runeAttack` in `combat.ts`.
  - Ember +7 damage. Thorn 8 poison over 4 s and healing halved for up to 4 s. Vein heals 8 if it lands. Echo sends a second hit at 30% half a second behind (left out when it would do under 2 damage).
  - A Shatter of 3 or more runes with Thorn among them knocks away the spell the foe is preparing instead of poisoning (Dec 22, `runesmith-pass.md` 9).
  - Never using Spark loses: the fade and your foe breaking the oldest rune see to it. Keep that true (`plans/balance.md`, Dec 22).
- **Verdict (Trigger, fast `line` drawing):**
  - **Push (`Detonate`):** Fires all planted Sigils as one combined parryable heavy blast with the full Chain Multiplier + all effects. (Empty board: 14-dmg spark.)
  - **Drop / Lift (Chip):** Fires only your **oldest** (drop) or **newest** (lift) Sigil at light speed, for half a Shatter's Spark power, keeping the rest of your chain alive. The multiplier is always for the runes out right now (Dec 22, owner), so it drops with each Chip.
  - No Pull on Verdict.

## The 6 Charges (planned Runesmith names, signs & drawings)
Reference sheets in this folder: [runesmith-signs.jpg](runesmith-signs.jpg) and [runesmith-runes.jpg](runesmith-runes.jpg).

| Charge (internal id) | Sign *(palm to camera)* | Drawing | Role | Push | Pull / Drop |
|---|---|---|---|---|---|
| **Ember** (`fury`) | **Flame** *(index, middle, ring up, thumb over pinky — ASL W)* | `<` *(sideways V, two equal strokes)* | Core burst | Plant Blast Sigil (19 base dmg) | Fuse into the newest Sigil (+24 HP), attacking too |
| **Thorn** (`blight`) | **Fangs** *(index & middle hooked forward, thumb out to the side, ring & pinky curled)* | `þ` *(tall line + small closed triangle on side, either way for camera mirror)* | Poison & anti-heal | Plant Venom Rune (11 dmg + 20 poison over 4 s, -50% heal for 8 s) | Fuse into the newest Sigil (+24 HP), attacking too |
| **Vein** (`time`) | **Drop** *(thumb & index tips touching in a ring, other 3 up)* | `ᛚ` *(tall line + short top-right slant)* | Leech & sustain | Plant Leech Sigil (10 dmg + heals 35% of the *entire* chain's dealt damage) | Fuse into the newest Sigil (+24 HP), attacking too |
| **Echo** (`veil`) | **Fork** *(index & middle up and spread — ASL V)* | `ᚢ` *(square arch, `uruz`; was the Fairy's bowtie until Dec 21)* | Amp & drain | Plant Amp Sigil (11 dmg + +15% bonus to *entire* chain + drains 15% of enemy charges & Parry) | Fuse into the newest Sigil (+24 HP), attacking too |
| **Bulwark** (`ward`) | **Shield** *(closed fist — ASL A)* | `ᛉ` *(tall line with V arms rising from middle, 3 tips up)* | Protect / Expand | **Aegis:** 4 s shield (breaks at 24 scaled by power, but a full-power one stops the whole hit that breaks it; returns up to 10 if it doesn't break; no cooldown) | **Fortify:** doubles planted Sigils' HP, +50% damage while tempered (attacks too), and opens a 4th chain slot |
| **Spark** (`verdict`) | **Gap** *(index up, thumb out — L shape)* | `/` *(one fast straight line)* | Trigger | **Detonate:** fires entire chain with Chain Multiplier | *(Drop = **Snap-Pop** front Sigil; no Pull)* |

*(Trained & smoke-tested Dec 21: `enchanter_signs.json` 95.5–100% on unseen-signer real letters X/A/F/W/V/L with 0% false positives on D/U/C/B/O/Y; `enchanter_shapes.json` 99.9% on `ember`/`thorn`/`vein`/`uruz`/`bulwark` (retrained Dec 21 for `uruz`) + 18 explicit near-misses.)*

## HUD (`SigilChain` in `SpellHud.tsx`)
- One row to the right of the HP bar in every mode: oldest rune on the left, newest on the right, then the Shatter bonus.
- **Big to small** (Dec 22, owner's pick): the newest rune is the strongest, so it's the biggest (115%), then 100%, 85% and 70% (80% on phones, so it stays readable). Three take the same width as three normal ones. The old white outline on the oldest rune is gone: the oldest is the smallest, next to the HP bar.
- Fused runes show as small pips, HP as how full the crystal is plus cracks, and Facet as a pale blue frame around the row.

---

# Legacy Enchanter Notes (Dec 14–19, superseded by Sigil Chains above)

## 1. Core Identity: Where Enchanter Fits
Abracaduel's three classes sit on a **setup spectrum**:
- **Elementalist (Least setup):** Direct hits, speed/timing mix-ups (Super, Slow, Snap), and 2-element combos.
- **Enchanter (Middle — Direct Setup & Payoff):** Casts straight from the wizard's own hands (no minions), layering **offensive buffs** on itself and **curses/timers** on the opponent, then cashing them out for big payoffs.
- **Summoner (Most setup):** Indirect autonomous board (2 familiars + Links + Pack Rally/Intercept).

**Design philosophy:**
- **Offensive-first:** Every **Push** deals real damage *plus* applies a debuff/setup. Every **Pull** is an **offensive or tempo buff** (turning defense, HP, or stealth into damage—no passive stall-healing).
- **Split-second adaptability:** Each charge has **1 signature drawing** (plus a fast `line`). You decide at the moment of release whether to **Push** it as a Curse or **Pull** it as a Buff.
- **Resource parity:** 6 charges (`Blight`, `Ward`, `Time`, `Fury`, `Veil`, `Verdict`) + Parry, matching Elementalist and Summoner.

---

## 2. Hand Motions (Polarity Casting)
All motions keep all 5 fingers facing the camera with zero horizontal sweep:

| Step | Action | What It Does |
|---|---|---|
| **1. Sign** | Left hand holds one of the 6 signs | Charges that Enchanter slot (pen goes down when held) |
| **2. Draw** | Right index finger draws a `line` or the charge's **Signature Rune** | Readies the spell (`line` = fast cast; rune = full enchantment) |
| **3. Release** | Open your hand, then move it: | |
| — **Push Forward** | Push open palm toward camera | **Curse** (signature rune) |
| — **Pull Back** | Pull open palm toward yourself | **Buff** (signature rune only) |
| — **Drop Down** | Drop open palm down *(on **Verdict**)* | **Detonate** — pops active Hex Bomb, Aegis counter-blast, or Doom early |
| — **Lift Up *(2v2)*** | Lift open palm up *(planned for 2v2)* | Casts the **Pull (Buff)** version onto your teammate |

---

## 3. The 6 Charges (Signs, Drawings & Effects)

*(Prototype uses existing ASL signs and trained shapes so it's immediately playable in Training Dummy; dedicated Enchanter signs/shapes can be trained once the kit is locked.)*

| # | Charge | Sign (Prototype) | Drawing | **Push (Curse / Offense)** | **Pull (Buff)** |
|---|---|---|---|---|---|
| **1** | **Blight** | `B` *(4 fingers up, thumb across)* | **Star** (`star`) | **Blight** — 14 dmg + Poison DoT (20 dmg over 10s) + **-50% enemy healing**; the curse lasts 10s, the same as the poison | **Siphon** — 5s **35% lifesteal** on your direct hits *(must attack to heal)* |
| **2** | **Ward** | `A` *(closed fist, thumb on side)* | **Shield** (`aegis`) | **Expose** — 26 dmg + foe takes **+30% damage** for 8s | **Aegis** — 5s shield storing up to 12 dmg, sent back as a counter-blast |
| **3** | **Time** | `O` *(fingers curved in an O)* | **Hourglass** (`hourglass`) | **Doom** — a skull that flies; once it lands, 3s clock: foe must cast ≥70% power or take **30 dmg** | **Hasten** — triggers 2 instant Blight ticks, adds 1 stack to the Hex Bomb (+8, like a landed hit; fuse unchanged), cuts Doom clock by 1s |
| **4** | **Fury** | `F` *(index+thumb OK, 3 up)* | **Flame** (`flame`) | **Hex Bomb** — 19 dmg + 5s bomb; **each hit you land adds +8 dmg** before a parryable pop. A parried pop flies back at the Enchanter (parry steps 100/75/50%, damage cap to tune) | **Blood Rage** — pay **12 HP** for **+35% dmg** for 5s |
| **5** | **Veil** | `V` *(index + middle V)* | **Crescent** (`veil`) | **Jinx** — 26 dmg + cuts foe's next hit by **28%** & drains 15% of their held charge | **Hex Mark** *(replaces Shroud)* — a bolt that marks one of their charges (you pick: the one they're holding, else the one they cast last) for 15s. That charge does 20% less damage, and each cast of it puts a curse on them that counts toward Execute. One Mark at a time; parrying it stops it |
| **6** | **Verdict** | `U` *(index + middle together)* | **Blade** (`blade`) *(or `line` for Detonate)* | **Execute** — parryable burst: **12 base + 24 per curse** (Blight, Expose, Jinx, Hex Mark; uses them up) and +24 each for a ticking Hex Bomb or Doom (left ticking) | **Return** — lifts every debuff on you; your next hit (within 5s) carries them onto the foe. Nothing on you = nothing happens |

- **Light Hex removed (Dec 19, user: the Enchanter was never meant to have a light attack).** Older mentions below are history.
- **Verdict `line` + Drop** → **Detonate** (pops Hex Bomb, Aegis counter-blast, or Doom early). A `line` does nothing else; a rune never Drops.

**Answering curses:** a full-power parry of any Enchanter spell also shakes off one curse (Expose, then Blight, then Jinx). Doom is lifted by a ≥70% cast; the Hex Bomb is parried when it goes off.

---

## 4. How Enchanter Is Played (Gameplan & Combos)
1. **Curse-Stack & Execute:** Layer status curses (**Blight**, **Expose**, **Jinx**) → cash them out with **Execute** (`U` + `blade` + Push) for up to 72 dmg while keeping **Hex Bomb** and **Doom** ticking.
2. **Hex Bomb Rushdown:** Plant **Hex Bomb** (`F` + `flame` + Push) → stack it with **Hasten** (`O` + `hourglass` + Pull) → **Drop Verdict** (`U` + `line` + Drop) to **Detonate** early and beat their parry timing.
3. **Blood Rage + Siphon (Hemomancy):** Pop **Blood Rage** (`F` + `flame` + Pull, -12 HP for +35% dmg) + **Siphon** (`B` + `star` + Pull) so your boosted hits steal back the HP you spent.
4. **Mark the habit:** Pull **Hex Mark** (`V` + `veil` + Pull) on the charge they lean on. They either avoid it for 15s or feed your Execute. Or throw it just as they go for that charge, so the cast curses them as it goes out.
5. **Bomb Chicken:** keep stacking the Hex Bomb while they wait to parry the pop. Detonate early, or risk a big bomb coming back at you.
6. **Return to Sender:** after an Elementalist chills or stuns you, Pull **Return** (`U` + `blade` + Pull) and hand it back on your next hit.
7. **Clock Pressure:** Layer **Blight** + **Hex Bomb** + **Doom**, then **Pull Time (Hasten)** to snap 2 poison ticks, add a bomb stack (+8), and shave 1s off Doom at once.

---

## 6. Dec 15 second audit (Claude, user agreed)
- **Blight:** the curse and the poison both last 10s (20 poison; 6s was too short to stack curses for Execute against the Summoner), so what it shows matches what it does.
- **Hasten** grows the bomb (+1 stack) instead of halving its fuse. Detonate alone decides *when* it pops, and Hasten builds it.
- **Purge → Return:** the flat +8 made it a filler damage buff, undid the Dec 14 rule, and was dead against a Summoner. Return throws your debuffs back on your next hit. To check: what it carries against a Summoner (Raven drain? dust?).
- **Hex Bomb reflect:** a parried pop flies back. It gives stacking a risk and makes the timing of a Detonate a read. Cap the damage.
- **Shroud removed (user):** it was there for the counterspell era. With counterspells off, stops come only from the Raven or signature-level spells like Earthquake, so stealth had little purpose. Echo, Spite, Hex Mantle and a damage-only Seal were tried in discussion and turned down: Echo was an always-cast primer, the next three only punished being hit (Aegis and parry already do), and a Seal that only takes something away gives the Enchanter no payoff. **Hex Mark** replaces Shroud. It's the only effect in the game tied to one of the foe's charges. Used two ways: as a deterrent (mark their favourite), or as a trap (mark it just as they cast). Damage only: power and the 70% cutoffs (Static, Earthquake, Plasma) are untouched, so it never deletes an effect. To check: how fast Mark curses build Execute (cap or count it as its own curse type), Doom + Mark squeezing them from both sides, and Summoner with few calls.
- Before building: the `ai-new-spells.md` questions for Return, Hex Mark and the bomb reflect, plus a short class sim.

## 5b. Dec 15 audit & redesign (Gemini)
- **Blight** shifted from 22 hit + 15 DoT to **12 hit + 24 DoT** (4/s over 6s) so it plays like a true DoT setup instead of a 22-dmg bolt.
- **Prolong → Hasten (Time Pull):** instead of adding +4s (which delayed Hex Bomb), Time Pull now fast-forwards your active clocks (2 instant Blight ticks, halves Hex Bomb fuse + 8 dmg, cuts Doom by 1s).
- **Purge (Verdict Pull):** removed passive 12 HP heal (Siphon is now the sole heal); Purge cleanses debuffs on you and turns them into **+8 (+8 per cleansed debuff)** bonus damage on your next hit.
- **Execute vs. Detonate split:** Execute now consumes only status curses (**Blight, Expose, Jinx**), leaving timers (**Hex Bomb, Doom**) ticking for **Detonate** instead of wiping them.
- Removed stale "+25% ambush damage" note on Shroud.

---

## 5. Dec 14 changes (history)
- Angelic and Unholy are leaving the Elementalist, so Shroud, Aegis and Expose are the Enchanter's own.
- Curses last long enough to stack (Blight 10s, Expose 8s); Blight + Expose + Jinx into Execute lands 72 (Node test).
- Each Pull does its own thing: Overclock became Prolong, Purge lost its +25% (Shroud keeps the only next-hit bonus).
- Fewer special cases: no line Pull (Blood Rage is `flame` + Pull), Detonate is Verdict `line` + Drop only.
- A clean parry of an Enchanter spell shakes off one curse.
- Visuals are placeholders: plain coloured balls (Execute keeps its effect), status icons, body particles.
- Balance pass (class sims): Light Hex shares one power across charges, Aegis 25 -> 12 with no free +12, Shroud lost its +25%, Execute 24 + 16/curse -> 12 + 20/curse.
- Beginner pass: curse hits 16 -> 22 (Hex Bomb 12 -> 16).

## 7. Dec 15 tuning (5 sim rounds, see balance.md)
- Execute counts a ticking Hex Bomb and Doom again (without using them up), +24 per curse.
- Curse hits up: Blight 14, Expose 26, Jinx 26, Hex Bomb 19. Hex Mark cut 30% -> 20%.
- Experts now near even against both classes. Beginners still lose to the Summoner (about 16%): playtest first.

## 8. Dec 15: beginner floor and Aegis
- A Blight, Expose or Hex curse that runs out on its own (not cashed in or shaken off) hits once for 14, so players who don't cash in still get something. Execute is still far bigger.
- Aegis breaks at 43 (was 45) and holds 10 (was 12). Experts were looping it as a near-free 45-point shield.
- Sims after this: about even against both classes, beginners around 41-50%, experts 51-57% (see balance.md).


## Dec 15: answers to a pack

Blight makes the target's familiars fade 2x while it lasts; a Hex Bomb pop also hits every familiar (its damage as life, like a hit on its wizard). Hex Mark on a Summoner lands on their strongest familiar (hits softer, fades 2x, curses its summoner). Aegis: 5 s cooldown, and a breaking hit lets its overflow through. Jinx lasts 3 s.

## Dec 16: 3D visuals (removed Dec 19; the 2D art is in classFx2d.tsx)
- Bolts: Light Hex (orb in a spinning hexagon rune, charge colour), Blight (dripping green glob, poison splash), Expose (cyan crystal spear), Hex Bomb (lobbed bomb with a lit fuse), bomb pop (red blast and ground ring), Jinx (spinning violet crescent, light sucked in). Execute uses the existing sword.
- On the cursed wizard: Doom = gold clock over the head, hand sweeps once, turns orange in the last second; Hex Bomb = bomb by the shoulder, pulses faster as the fuse runs down, grows with stored damage; Expose = three cyan shards circling the chest; Jinx = violet shackle at the waist, motes draining down; Blight = green bubbles and drips.
- On the caster: Blood Rage = red flames off the shoulders; Siphon = green life spiralling in; Purge = orange ring held at chest height. A ring sweeps up the body when each starts.
- Dec 16 detail pass: Blender pieces in blender/enchant.py (riveted hex bomb, crystal spear, poison glob, carved crescent, gold clock frame and hand, chain shackle), built into spellModels.glb. Glows are a shared noise shader (wisps and streaks); rune circles are a shared glyph shader. Blight leaves a pool, Expose and Blood Rage put rune circles on the ground, Siphon and Purge hold one at the chest.
- Hasten: a gold rune circle whirls out from the foe when their Doom or Hex Bomb jumps ahead.
- Not yet: Hex Mark (no spell casts it in the current kit), Detonate's own flash.
