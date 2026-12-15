# Enchanter (Prototype Design — Dec 14, 2026)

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
| — **Push Forward** | Push open palm toward camera | **Curse** (signature rune) or **Light Hex** (`line`, any charge) |
| — **Pull Back** | Pull open palm toward yourself | **Buff** (signature rune only) |
| — **Drop Down** | Drop open palm down *(on **Verdict**)* | **Detonate** — pops active Hex Bomb, Aegis counter-blast, or Doom early |
| — **Lift Up *(2v2)*** | Lift open palm up *(planned for 2v2)* | Casts the **Pull (Buff)** version onto your teammate |

---

## 3. The 6 Charges (Signs, Drawings & Effects)

*(Prototype uses existing ASL signs and trained shapes so it's immediately playable in Training Dummy; dedicated Enchanter signs/shapes can be trained once the kit is locked.)*

| # | Charge | Sign (Prototype) | Drawing | **Push (Curse / Offense)** | **Pull (Buff)** |
|---|---|---|---|---|---|
| **1** | **Blight** | `B` *(4 fingers up, thumb across)* | **Star** (`star`) | **Blight** — 22 dmg + Poison DoT (15 dmg over 6s) + **-50% enemy healing** for 10s | **Siphon** — 5s **35% lifesteal** on your direct hits *(must attack to heal)* |
| **2** | **Ward** | `A` *(closed fist, thumb on side)* | **Shield** (`aegis`) | **Expose** — 22 dmg + foe takes **+30% damage** for 8s | **Aegis** — 5s shield storing up to 12 dmg, sent back as a counter-blast |
| **3** | **Time** | `O` *(fingers curved in an O)* | **Hourglass** (`hourglass`) | **Doom** — 3s clock: foe must cast ≥70% power or take **30 dmg** | **Prolong** — your Blight, Expose and Hex Bomb on the foe last **+4s** |
| **4** | **Fury** | `F` *(index+thumb OK, 3 up)* | **Flame** (`flame`) | **Hex Bomb** — 16 dmg + 5s bomb; **each hit you land adds +8 dmg** before a parryable pop | **Blood Rage** — pay **12 HP** for **+35% dmg** for 5s |
| **5** | **Veil** | `V` *(index + middle V)* | **Crescent** (`veil`) | **Jinx** — 22 dmg + cuts foe's next hit by **28%** & drains 15% of their held charge | **Shroud** — 5s stealth (hides HP/charges/drawings) |
| **6** | **Verdict** | `U` *(index + middle together)* | **Blade** (`blade`) *(or `line` for Detonate)* | **Execute** — parryable burst: **12 base + 20 per active Curse** on foe; consumes curses | **Purge** — cleanses curses on you + 12 HP |

- **`line` + Push** on any charge → **Light Hex** (11 dmg, fast parryable bolt to chip, break Glacier/Golem stone, or stack Hex Bomb).
- **Verdict `line` + Drop** → **Detonate** (pops Hex Bomb, Aegis counter-blast, or Doom early). A `line` does nothing else; a rune never Drops.

**Answering curses:** a full-power parry of any Enchanter spell also shakes off one curse (Expose, then Blight, then Jinx). Doom is lifted by a ≥70% cast; the Hex Bomb is parried when it goes off.

---

## 4. How Enchanter Is Played (Gameplan & Combos)
1. **Curse-Stack & Execute:** Layer 2–3 curses (**Blight**, **Expose**, **Jinx**, **Doom**) → cash them all out with **Execute** (`U` + `blade` + Push) for a 56–72+ dmg burst.
2. **Hex Bomb Rushdown:** Plant **Hex Bomb** (`F` + `flame` + Push) → spam fast **Light Hexes** (`line` + Push) to stack +8 dmg per hit → either let it pop or **Drop Verdict** (`U` + `line` + Drop) to **Detonate** early and catch their parry timing off-guard.
3. **Blood Rage + Siphon (Hemomancy):** Pop **Blood Rage** (`F` + `flame` + Pull, -12 HP for +35% dmg) + **Siphon** (`B` + `star` + Pull) so your boosted hits steal back the HP you spent.
4. **Ambush Execute:** Cast **Shroud** (`V` + `veil` + Pull) to hide your cast and gain +25% ambush damage, then throw a hidden **Execute** or **Expose**.
5. **Long Curse:** Stack **Blight** + **Expose** + **Hex Bomb**, **Pull Time (Prolong)** to keep them up, then **Execute**.

---

## 5. Dec 14 changes
- Angelic and Unholy are leaving the Elementalist, so Shroud, Aegis and Expose are the Enchanter's own.
- Curses last long enough to stack (Blight 10s, Expose 8s); Blight + Expose + Jinx into Execute lands 72 (Node test).
- Each Pull does its own thing: Overclock became Prolong, Purge lost its +25% (Shroud keeps the only next-hit bonus).
- Fewer special cases: no line Pull (Blood Rage is `flame` + Pull), Detonate is Verdict `line` + Drop only.
- A clean parry of an Enchanter spell shakes off one curse.
- Visuals are placeholders: plain coloured balls (Execute keeps its effect), status icons, body particles.
- Balance pass (class sims): Light Hex shares one power across charges, Aegis 25 -> 12 with no free +12, Shroud lost its +25%, Execute 24 + 16/curse -> 12 + 20/curse.
- Beginner pass: curse hits 16 -> 22 (Hex Bomb 12 -> 16).
