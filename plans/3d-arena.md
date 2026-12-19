# 3D Arena (removed Dec 19, 2026)

History only. The game is 2D now (`plans/2d-arena.md`); none of the code below exists any more.

3D is the game's only fight view across Training, Tutorial, Bots, and Online (1v1 / 2v2). The 2D arena, Duo Tower, and early 3D prototypes (`arena3d.html`, `hud3d.html`, `mocks/arena3d/`) have been removed.

## Architecture
- **Fight view:** `apps/web/src/arena3d/view.ts` (`Arena3D`) mounted by `Arena3DView.tsx` inside `SpellPage.tsx`. Draws on its own `requestAnimationFrame` from refs; the 25 ms fight tick never re-renders the canvas.
- **Models & Blender pipeline:** solid props and bodies (familiars, phoenix, reaper, skull, wave, meteor, slabs, volcano, headstone, greatsword, enchanter pieces) are built by scripts in `blender/` into `spellModels.glb` and `familiarModels.glb` (vertex colours, no textures). Moving light, lightning, fire, clouds, shields, and particles stay code (`spellFx.ts`, `enchanterFx.ts`, `familiarFx.ts`, `forces.ts`).
- **Wizards & Bots:** `wizardModel.ts` (Wardrobe looks via `wizardLooks.ts`, packed over the wire with `packLook`) and `botModels.ts` (all 13 tower bots + training dummies). Pages outside fights show still renders (`wizardStill.ts`) and map backdrops (`public/backdrops/room-*.webp`), never live three.js.
- **Maps (`arenaMaps.ts`):** Skyreach Tower, Frozen Lake, Ember Ledge, Moonlit Graveyard (~10–12 draw calls, <8k triangles each).
- **HUD:** Corners layout (you top-left, foe(s) top-right, power chips under your bar, no foe power meters, status icons on name rows + body particle effects).
- **Performance rules:** 4 pooled bolt lights (avoid shader rebuilds), prewarmed shaders at fight start, reused geometry/materials, hand tracking stays on main thread (lowest input latency; `?fps` shows per-part timings).

## Active Dev Harnesses
- `view3d.html` (`viewTest.ts`): drive real `Arena3D` without a camera (`__cast`, `__set`, `__pack`, `__order`, `__step`).
- `bots3d.html` (`botsMock.ts`): inspect all 13 bots and regenerate `public/bots/<id>.webp` via `__faces()`.
- `spells3d.html`, `maps3d.html`, `wizards3d.html`: visual inspection for spell VFX, map lighting, and wizard outfits.

## Next
- Phone performance check after deploying.
- Online clock conversion reminder: anything new with an absolute timestamp must be converted in `online.ts` `onState`.
- Per-class bot stances/personalities once per-class AI is built.
