# 3D arena

Goal (Dec 6): 3D becomes the game's only fight view and the 2D arena is removed. 2D stays only until 3D covers every mode.

The fight rules stay the same. Only how the fight is shown changes: you see your wizard in a 3D arena, and it
casts with your hands. You should be able to play watching the arena, not your camera.

## Where we are (Dec 7): base approved
The user is happy with this as the base. Change it only on request; build new 3D work on top of it.

- **Training runs in 3D** (`src/arena3d/view.ts`, `Arena3DView.tsx`, mounted from `SpellPage.tsx` when mode is
  `dummy`). One or two dummies, the real fight, your real input. Other modes are still 2D.
- It draws on its own animation frame from refs (latest snapshot, your ink). The 25 ms fight tick never re-renders it.
- In 3D mode the 2D opponent half, flying 2D bolts and the 2D effects on your camera are off.
- `zones3d()` in the console (dev only) gives each drawing area's screen rectangle.
- Older mocks: `mocks/arena3d/` (mouse only, `arena3d-mock` launch config) and the playable 2v2 mock
  `apps/web/arena3d.html` (`src/arena3d/main.ts`, with a `?perf` readout). Both are superseded by Training.
- Input code is shared: `src/handInput.ts` (push, pull, fist, open hand, hand split).

## Why
- Watching your own wizard cast with your real hands is the hook for demos and clips.
- 2v2 reads better in 3D: who's on which team and who is targeting whom comes from where people stand.

## Camera and characters
- Third person, behind the shoulder on the side away from your drawing hand. Right-handed: character lower left, your drawing frame in front of it toward the centre. Left-handed: the mirror image (not built).
- The camera never moves. Each wizard stands on its own rune circle (players stay in place).
- Your webcam sits in the bottom-left corner. It shows only your hand skeletons: no drawing, ready glow, PUSH label or pull-back ring: the drawing shows only in the arena (Dec 7), so there is one place to look.

## Hands and motions
- Your wizard's drawing hand follows your fingertip. That data stays on your device.
- Other players' wizards play fixed motions driven by what was recognized. Nothing new goes over the network, so the privacy policy doesn't change.
- Motions: the signing hand pushes forward on a throw; both hands thrust out on a parry (also on a missed one); both hands draw back to the chest during a Lob's pull back, further the longer it's held.
- **Charge marker:** while charged or ready, a shape for the element spins over the signing hand, so a charge doesn't rely on colour. Fire a flame, Ice a crystal, Water a drop, Earth a block, Lightning a bolt, Angelic a halo, Unholy a spiked ball; a combo shows the mixed elements' shapes. Hidden under Shroud. These are placeholders until the art direction.

## Drawings
- No canvas boxes: strokes float in the air in front of the caster. A box reads as "use a mouse here".
- **Size (Dec 7):** your drawing frame is your camera box: same size on screen, same crop and shape (4:3), so a drawing looks identical in both. It's pinned on screen in front of your wizard (`MY_SCREEN`, about 46% across, 68% down; it may touch the dummy's drawing, which is fine since frames are invisible). An opponent's is square, 85% of your camera frame's width (`FOE_SCALE`), in front of their body. Bot shapes are shrunk to about the span a person draws (`BOT_SPAN`).
- **Line:** the same width share of the frame as the camera's stroke, for everyone, so gaps between lines match what you see on your camera. A thin dark edge keeps it readable on the arena.
- **Pointer:** your fingertip shows on your drawing area whenever the drawing hand is seen: a white ring with the pen up, a filled dot in the charge colour while drawing. It scales with the line.
- Drawing areas are invisible, so yours brushing an opponent's is acceptable (rare, and no frame shows). Keep them from covering whole bodies. `zones3d()` in the console (dev) gives their screen rectangles; without a camera, `window.__box` and `window.__camPx` stand in for the camera box.

## Aiming (2v2)
- Unchanged: once a spell is ready, the side of the frame your hand is on picks the target, and a push throws.
- Others see your aim only from your wizard's body turning toward the target. That's enough to read, and it leaves room to bait.
- Only you see which target you've picked: their rune circle pulses on your screen. Never sent to other players.
- No lines on the ground between players (they flashed constantly).

## Status effects
- On the body (frost for chill, wisps for curse, a bubble for a shield), plus small icons above opponents' heads with a seconds countdown.
- Your own effects show in your HUD, not above your head.
- **Parry timer aid:** a ring closes on your wizard as a parryable spell flies at you and turns white inside the parry window. Follows the Parry timer setting.

## Hits (Dec 7: burst + recoil)
- A bolt that lands makes a short glow burst in its colour, bigger with power, white-centred when it did its full effect. The target jolts back and its robe flashes.
- If a shield or guard takes it, the bubble flashes instead and the target doesn't jolt.
- A parried bolt pops in a small white burst.
- Cost: up to 12 pooled sprites sharing one texture, no particles, no camera shake.

## Power
- The seven element pools and the parry pool stay as they are. One shared mana pool was rejected: it slows the pace and takes away the reason to rotate elements.
- Other players' pools are never displayed. Power is read from the spell itself:
  - A trail is a little thinner and dimmer at low power; a bolt's size and light scale with power. Trails stay plain (no glow, no particles).
  - Whether a spell does its full effect shows only on the thrown spell: a white-hot core in a bright halo. Without it, the bolt is a flat, dim ball. Nothing animates (sparks were dropped Dec 6: too much motion, and they lagged).
  - Each spell is judged against its own cutoff: 70% for Lightning's static, counterspells, Tidal Wave's wash, Storm and Plasma; 100% for Earthquake's knockdown and Heal's curse clearing. Spells with no power-gated effect always show the core.
  - The spellbook lists each spell's cutoff, so players can learn what a missing core means.
- Your own exact percentages stay in your HUD.
- Rejected: rings showing every element's power, stepped pips, penalties for repeating an element.

## Risks
- **Performance (Dec 7):** the 3D scene costs under 1 ms a frame (24 draw calls). Fixed: per-bolt lights caused shader rebuilds (now 4 pooled lights). Hand tracking on the main thread is what drops frames (90–130 fps on 144 Hz); in a Web Worker the arena holds 144 but drawing lags behind the hand, so tracking stays on the main thread (`?workerhands` to compare). Drawing feel beats frame rate. A render worker (OffscreenCanvas) was also tried: drawing felt much worse and fps stayed ~100, since tracking and three.js share one GPU. Kept behind `?worker3d` only. The same dips happen in 2D: they come from tracking, not 3D. Tracker comparison on the user's laptop (Dec 7), page thread vs worker: page GPU 25 ms hand delay, 0 skipped, ~110 fps; worker GPU ~10 reads/s, 60–80 ms; worker CPU 12–16 reads/s, 50–60 ms, 2–4 skipped, 144 fps. Decision: page thread stays (delay matters most). One read costs ~15 ms of MediaPipe itself, even with no 3D. Webcams drop to ~15 fps in dim light, which halves reads. `?fps` shows the per-part readout.
- **Performance:** hand tracking plus a 3D scene. Assume phones keep up like desktops for now; test on a phone after deploying.
- **Readability:** thickness differences between close power levels are hard to see. The white core carries the cutoff read, which is the one that matters.

## Next steps
1. **Missing in 3D Training:** shield and reflect visuals, your own status looks, the dummy hint aid.
2. **Other modes in 3D:** 1v1 online, Tower, duo. Then remove the 2D arena (no long-term toggle).
3. **Layouts:** mirror for left-handed players; phone and portrait sizes.
4. **Art direction** (mock options first): characters, rune circles, arena, charge marker shapes. Low-poly, self-hosted.
5. **Online 2v2** with a real teammate, once matchmaking supports teams.
6. **Phone check** after deploying.
