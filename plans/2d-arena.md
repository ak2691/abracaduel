# 2D Arena Plan

Replace the live 3D fight canvas with a lightweight 2D `<canvas>` (`Arena2D`) over the split-screen duel. Keep 3D still portraits (`wizardStill.ts`) for Wardrobe, Bots, and Results.

## Scope & Modes
- **1v1 is the core and ranked mode.**
- **2v2 (optional, Custom-only later):**
  - Landscape / desktop: horizontal split on each side (you top, ally bottom) so spells angle up/down to show targets.
  - Portrait / phone: vertical split on each side (left/right) so spells travel cleanly toward the targeted half.

## HUD & Layout
- **Power chips:** left-side vertical rail on your half, sized compactly for phones (portrait & landscape) so the center and bottom drawing area stays clear.
- **Controls dock:** available in 2D fights (Reset, Dummy attacks, Dummy settings, Home, Menu) without overlapping the drawing area.
- **Tutorial Wisp:** anchored to the training dummy's half (`.duel-side.opp`) so it never covers your camera or stroke.

## Phases
1. **Core 2D Fight & Drawing:** live camera stroke + fade, readied spell badge, parry ring, left-side power chips rail, controls dock, Wisp on dummy side.
2. **Elementalist 2D FX:** distinct per-element/tier projectiles (Fire comet, Ice shards, Lightning bolt, Earth boulder, Water wave, combos), arced lobs, snap-drops, counter flashes, curved side shields (Glacier, Guard, Aegis).
3. **Summoner 2D Visuals:** familiars perched in an arc on their owner's half with HP rings, attack pulses, stance badges, Raven link tether, and Pack Rally/Intercept waves.
4. **Enchanter 2D Visuals:** Hex Bomb countdown ring, Blight/Jinx/Siphon/Rage auras, Verdict drop & detonation, Aegis barrier + stored counter.
5. **Default Switch & Cleanup:** make 2D the default fight renderer (keep `?3d` as an opt-in dev flag if needed).
