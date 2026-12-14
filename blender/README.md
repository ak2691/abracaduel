# Blender spell models

The solid spell models are built in Blender by scripts, so any of them can be changed and rebuilt. Needs Blender 3.6.

```
blender -b --factory-startup --python blender/build_spells.py
```

This writes `apps/web/src/arena3d/spellModels.glb` (about 20 seconds). Add `-- --look <folder>` to also save preview pictures.

- `rocks.py`: meteor, earthquake slabs, volcano, gravestone, greatsword, tidal wave
- `creatures.py`: skull and jaw, reaper (clips `lift`, `swing`), phoenix (clips `flap`, `spit`)
- `lib.py`: shared helpers (sculpting, baked shadows, rigs)

`apps/web/src/arena3d/spellModels.ts` loads the file; `spellFx.ts` plays the effects.

**Good to know**
- Front is -Y and up is +Z. No textures: paint and shadows are vertex colours, and a colour's alpha is how much it glows.
- Effects set each clip's time themselves, so a hit always lands with the bolt. If you change a clip's length or its strike frame, update the numbers in `spellFx.ts` (`spit` strikes at 0.77 s, `lift` is 2.5 s).
- To compare poses, open `spells3d.html` and run `__sheet([{ id: 'sunfire', ms: 1000 }])` in the console.

## Familiars

```
blender -b --factory-startup --python blender/build_familiars.py
```

Writes `apps/web/src/arena3d/familiarModels.glb` (about 30 seconds). Add `-- --look <folder>` for preview pictures, and `--only wolf,raven` to preview just those without touching the file.

- `familiars.py`: the five creatures, their rigs and clips (`<name>_idle`, `<name>_attack`), and the fangs and quill they attack with
- `glb.py`: shrinks the files (shared with the spells)

Same style as the phoenix and the spells: big simple shapes, a few large feathers or tufts, smooth bright vertex colours, glow only where the magic is. No textures or fine surface detail.

In the game, `familiarKit.ts` loads them (only when a Summoner is in the fight), `familiars.ts` moves the bodies and `familiarFx.ts` draws the attacks. To look at them, open `view3d.html?summoner` and use `__pack` and `__order` in the console.
