# 4-Pip Power System Design

Replaces the `0–100` numeric power meter (and `25%` floor) with **4 discrete pips (8 half-pips)** displayed as 4 split quarters around each rounded-square hand-sign icon.

## Core Numbers
- **Pool:** `4.0` pips max (`8` half-pips), `0.0` pips min (no floor).
- **Scale:** `1.0` pip = `25%` power (`0.5` pip = `12.5%`).
- **Recharge:** **+0.5 pip every 4.0 s** (`1.0` pip / 8.0 s, empty → full in 32 s). Matches the old `3%/s` rate (`3.125%/s`) with a clean, learnable cadence. Grounded pauses recovery as before; Summoner familiar chips don't recover while that familiar is out.
- **No casting below cost:** if a charge has fewer pips than the spell's cost, the cast is refused (chip flashes red + brief "Low power" cue on hand—never feels like a tracking miss).

> **Dec 22, owner: the 3-pip "full effect" rule below is gone.** Every effect works at any power; damage still scales.

## Scaling & Full-Effect Threshold
- **Damage / strength:** scales with the pips you **had** at cast time (`4.0` = 100%, `3.0` = 75%, `2.0` = 50%, `1.0` = 25%, `0.5` = 12.5%).
- **Secondary effect cutoff ("Full effect"):** **≥ 3.0 pips** at cast time (3 of 4 quarters lit—replaces the old `70%` cutoff and the 3 white sparks). Below `3.0` pips, spells still deal scaled damage/healing, but secondary effects (Burn, Static, Quake knock, Tidal wash, Counter silence, etc.) don't trigger.

## Spell Costs (1:1 Translation from Current 15% / 30% System)

| Class | Action | Cost | Min to Cast | Full Effect |
| --- | --- | --- | --- | --- |
| **Elementalist** | Light (line) | `0.5` pip (was 15%) | `0.5` pip | ≥ `3.0` pips (75%, was 70%) |
| | Heavy | `0.5` pip (Dec 21, was 1) | `0.5` pip | ≥ `3.0` pips |
| | Signature | `1.5` pips (Dec 22, was 1) | `1.5` pips | ≥ `3.0` pips |
| | Combo (2 elements) | `1.0` pip each | `1.0` pip in both | ≥ `3.0` pips |
| | Counter / Interrupt | `1.0` pip | `1.0` pip | ≥ `3.0` pips (full silence) |
| | Snap-drop (fast throw) | `+0.5` pip extra | spell cost + `0.5` | same as spell |
| **Summoner** | Call Familiar | `1.0` pip (or remaining if `0.5`) | **`0.5` pip** (any pip) | scales life/HP with pips held (`0.5` = dies fast, `3.0+` = full) |
| | Pack (Rally / Intercept) | `1.0` pip | `1.0` pip | ≥ `3.0` pips |
| **Enchanter** | All spells (incl. Verdict) | `1.0` pip | `1.0` pip | ≥ `3.0` pips |
| **Shared** | Parry | `1.0` pip | `1.0` pip | reflects scaled by pips held |

## HUD Visuals (Rounded-Square Perimeter Quarters)
- **Shape:** 4 split quarters tracing a rounded square around each hand-sign icon (clockwise from top-center).
- **Half-pip:** fills half of its quarter (stops cleanly at the corner bend).
- **Full-effect cue:** 3+ quarters lit = immediately readable without extra sparks; charging chip gets its glowing element border.
- **Placement setting:** player choice in Settings — **Left**, **Right**, or **Bottom** (default **Bottom** on mobile, **Left** or **Bottom** on desktop).
