# 2D Arena Plan

Replace the live 3D fight canvas with a lightweight 2D `<canvas>` (`Arena2D`) over the split-screen duel. Done: 2D is the only fight view, and three.js is gone (Dec 19).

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
5. **Default Switch & Cleanup:** make 2D the default fight renderer.

## Dec 18 (built)
- Elementalist: the old SVG art from `d84e493` (`effects2d.tsx`, `fx2d.css`).
- Familiars never appear in the arena. While one is out, its power chip shows its face, the ring shows its life, and a small cue shows what's next (Wolf bite count, Dragon breath fill, Raven strike flash, Golem stone, Fairy spark). The foe's familiars show the same way on their half, at the same chip position.
- Familiar and Enchanter spells have their own art (`classFx2d.tsx`): a bite clamps fangs shut, Dragon flame washes in, Golem rocks fall, fairy glitter drifts, Raven feathers and talon rakes. Statuses live on the frame (Hearthstone-style): Blight drips, Expose cracked corners, Jinx chains, Doom border clock, Hex Bomb fuse, Rage side flames, Siphon inner glow, dust glitter, Intercept stone rim.

## Dec 19 visual pass (built)
- **Warnings live on the frame.** Doom (violet smoke) and Hex Bomb (red heat in the corners) start faint, then deepen and close in. No bars, clocks or numbers. These replace Dec 18's border clock and fuse.
- A Hex Bomb going off no longer flies: the target's rim surges for the same 200 ms parry time, then it blows. (Team fights still show it flying at anyone but you.)
- **Aegis** is steel corner plates that light up as it stores damage. **Expose** is the same plates broken, thrown as an iron ballista bolt that splits a shield.
- **Self effects** come off the fight's own floats (`SelfFx`): a ring of colour on a self-cast, green sparks on any heal, red drops from their side first on lifesteal.
- Raven: Peck is small and beak-first, Swoop is the whole bird with gold talons. They had shared one cached picture.
- `/fx-preview.html` (dev only) shows every look side by side; `?t=180` freezes the landings.

## Dec 19: 3D removed
- Deleted `arena3d/`, its mock pages, the hand-tracking worker and the trial trackers; uninstalled `three`.
- Wizards and bots on pages are now saved images of the old models: `public/wizards` (7 looks) and `public/bots`, each with stand, win and lose poses.
- Settings that only changed 3D (trails, particles, frame cap) went too.
