# 3D arena

Goal (Dec 6): 3D becomes the game's only fight view and the 2D arena is removed. **Done Dec 12.**

The fight rules stay the same. Only how the fight is shown changes: you see your wizard in a 3D arena, and it
casts with your hands. You should be able to play watching the arena, not your camera.

## Where we are (Dec 7): base approved
The user is happy with this as the base. Change it only on request; build new 3D work on top of it.

- **Training runs in 3D** (`src/arena3d/view.ts`, `Arena3DView.tsx`, mounted from `SpellPage.tsx` when mode is
  `dummy`). One or two dummies, the real fight, your real input. Every other mode followed by Dec 12.
- It draws on its own animation frame from refs (latest snapshot, your ink). The 25 ms fight tick never re-renders it.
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
- Your webcam sits in the bottom-right corner (Dec 12; your wizard is on the left). It shows only your hand skeletons: no drawing, ready glow, PUSH label or pull-back ring: the drawing shows only in the arena (Dec 7), so there is one place to look.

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
- Your own effects show in your HUD and on your wizard's body, not above your head.
- Body looks (Dec 8): chill frost, curse wisps, burning flames at the feet, static sparks, stars over the head (stagger, lockout, fizzle; red for silence), a Storm cloud overhead, Steam mist (white) or Shroud (grey), a brown ring for grounded, a rising green ring for regen or blessed, a robe tint for Soaked. Bubbles: Aegis gold (more solid as it stores), Twilight's guard lilac. Placeholders until the art direction.
- A reflected bolt has a white ring around it.
- Training's counter hint ("Counter with Fire") floats above the dummy's head.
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
1. **Missing in 3D Training:** done Dec 8 (body status looks for everyone, Aegis/guard bubbles, reflected-bolt ring, counter hint over the dummy's head). Untested in a real fight; tune after playing.
2. **Spell visuals:** in progress, mock at `apps/web/spells3d.html` (dev only). The five main charges are built from their 2D art:
   - **Fire:** a flame ball with a white-hot heart, embers and light smoke.
   - **Ice:** one long, thin, flat crystal shard that spins, with frost mist.
   - **Water:** a wobbling orb with a pale rim and falling droplets.
   - **Earth:** a tumbling faceted boulder with dust and pebbles.
   - **Lightning:** a jagged bolt, nearly still, with heavy spark spray as the main read. No re-cracking or blinking, for photosensitive players.

   Light and heavy differ by size. Paths are straight; only Earth arcs. Impacts add a shockwave ring and the target recoils.
   - **Primed marker** (Dec 11): three white sparks with short tails circle the spell's head when its effect will apply, each over a faint dark halo so it reads on bright spells too. Replaced the white cover (out of place, inconsistent across colours). In the game only Lightning's Static can drop off.
   - **Lightning:** thin crackling strands (fat lines) and a starburst head, re-formed every ~50–80 ms; brightness stays steady (no flashing).
   - **Signatures (mocked):** Meteor from a portal above the middle; textured Tidal Wave; Earthquake blocks punching up along a path; Frozen Prison (roof over the target from the cast, straight bars grow up into it); Thunderbolt cloud that strikes the moment it arrives.
   - **Combos (mocked):** Storm (three rain clouds striking in turn), Magma (vent erupts by the caster, mortar glob), Advancing Glacier (ice mountain grinding forward), Plasma (big magenta ball, crackling tendrils), Sunfire (phoenix rises from the ground, spits a sun), Gravestone (chained headstone, chains bind the target), Steam (white cloud sits on the target), Twilight (yin-yang disc spinning upright), Heal/Regen (rising light, pulses), Aegis (thin shell: gold while storing, white honeycomb when full, cracks past full, shatters), Doom (skull, reaper rises behind and swings unless they cast), Execute (spectral greatsword hangs over a ground mark, then drops), Shroud (violet cloud wraps the caster).
   - **Violet glow shell:** tried and too strong as the normal marker. Kept as an idea for a **Twilight buff** (spells that are buffed glow violet).
   - **Readability rule:** anything that comes from above stops in front of the target (not overhead), so the target sees the moment to parry.
   - **In the game (Dec 11):** the effects live in `arena3d/spellFx.ts`, shared by the mock and the game view. Each scripted effect plays in a frame that maps the mock's layout onto the real caster and target (any direction, 2v2 too), on a clock stretched so it lands exactly when the bolt does. Doom's reaper swings or breaks up from the real Doom status; Aegis is a shell driven by the Aegis status. Shaders are compiled at fight start. Thermal Shock: a 3D take on its 2D look (fire and ice swirling). Dev check without a camera: `view3d.html` (`__cast(el, shape, {by, to, fly})`, `__set(field, fid, value)`).
   - **Blender models (Dec 12):** solid things in spells are now Blender models, built by scripts in `blender/` (see its README) into one file, `arena3d/spellModels.glb`, loaded by `spellModels.ts`: Sunfire's phoenix and Doom's reaper (rigged, with baked animations), Doom's skull, Tidal Wave's breaker (its lip crashes over as it lands), Meteor, Earthquake's slabs, Magma's volcano, Gravestone's headstone and Execute's greatsword. **Still code:** lightning, plasma, fire, clouds, shields, particles, the ice cage and the glacier. Rule of thumb: a shape or a body goes in Blender, moving light stays in code.
   - **Next:** play-test in real fights and tune.
3. **Art direction** (mock options first): characters, rune circles, arena, charge marker shapes. Low-poly, self-hosted.
   - **Wizard character (in progress, Dec 11):** dev mock at `apps/web/wizards3d.html` (`arena3d/wizardModel.ts`, `arena3d/wizardsMock.ts`). One uniform storybook base model with a shadowed head, glowing eyes, and cuffed cartoon gloves (no faces, no skin, no ASL finger tracking on the hand — charging shows the floating elemental shape + aura over the hand). Seven mix-and-matchable elemental sets (Fire, Ice, Water, Earth, Lightning, Angelic, Unholy) covering robes, hats, hand-painted procedural cloth patterns, palettes, eye shapes/colours, and glove styles/colours, with vertex-shader cloth and hat-tip sway. Wired into the game Dec 12.
   - **Maps (first pass, Dec 12, awaiting review):** mock at `apps/web/maps3d.html` (dev only), maps in `arena3d/arenaMaps.ts`: Skyreach Tower, Frozen Lake, Ember Ledge, Moonlit Graveyard. Looks only: same platform and places on every map. Colour budget: mid-dark, low-saturation floor and sky in the play area; bright or saturated things (lava, aurora, moon) small and far out; light check in the mock (map alone from the game camera: average 24–33%, near-black under 1.5%, very bright under 0.5%). About 10–12 draws and under 8k triangles a map. Wired in Dec 12: random map per fight.
   - **Wizard (first pass, Dec 11, awaiting review):** storybook, Wizard101-like but simpler. Mock at `apps/web/wizards3d.html` (dev only), model in `arena3d/wizardModel.ts`: one base with swappable robe, hat, eyes, pattern, palette, skin, hair, beard, gloves; toon shading; cloth sway; 5-finger hands built from measured ASL hand proportions (handshape picker). Views: lineup, up close, in the arena (game camera), hands. Not wired into the game yet.
4. **Wired in (Dec 12):** maps (random per fight), wizard models in every fight (your look from the Wardrobe; foes get a school preset unlike yours; looks stay on the device), Effect particles setting (Low/Medium/High). Untested in a real camera fight.
5. **HUD redesign:** mock at `apps/web/hud3d.html` (dev only; A Corners, B Over heads, C Center). **Picked A Corners (Dec 12), built for 1v1:** you top-left, foe top-right, mirrored (its bar empties toward the middle); status icons on each name row; your power chips under your bar, no power for the foe; the foe's overhead icons are off in 1v1 (2v2 keeps them). Body looks (Dec 12): particles in the spells' style from the feet (`bodyStatus` in spellFx): burning embers and smoke, Static sparks plus a short spark spray about every 0.7 s (no flashing), chill frost motes, Soaked drips, curse wisps (Exposed, Doom, no-heal), regen/blessed sparkles, grounded dirt. Stars, Storm cloud, mist and bubbles stay. Icons are tinted in their body colour, a bit bigger in 3D. Power chips (Dec 12) replace your power row in 3D: number, fill with a 70% notch, sparks over the cutoff (charging element against its spell's cutoff, 70% until the shape is known; others at 100%). Team fights: foes stacked top-right with slimmer bars; no overhead icons anywhere. Teammate strips wait for 3D online teams. Not yet looked at on screen.
   - HP: bigger, clearer bars; place enemy HP near the enemy (or a fixed top slot) rather than the old 2D spot. Decide your own HP spot too.
   - Status: show both. Icons with countdowns stay, and every status also shows on the body (burning flames, Static sparks every so often, chill frost, and so on). Redo the icons to match the 3D look; replace the Dec 8 placeholder body looks.
   - Keep the Clean HUD rules: fixed slots, nothing covers drawings, readable at arm's length.
6. **Bots in 3D (1v1 done Dec 12):** Design how a bot fight looks in 3D (bot wizards on the maps, how their personality and level show) and design the bots themselves: a look per bot (Wardrobe parts plus extras), tying in with the oil portraits.
   - **Looks (Dec 12): picked B Storybook, all 13 mocked** at `apps/web/bots3d.html`; models in `arena3d/botModels.ts` (`makeBot(id)`). Each has its own outline: body shape, the portrait's hair/beard/hat, a prop, smoke auras on the top bots (Nyx, Gideon, Tamsin, Lady Glass, Archwizard). Shadowed faces with glowing eyes, like players. Pieces are merged per bot to keep draws down.
   - **In real fights (Dec 12):** Tower fights use the 3D arena from the countdown to the result; the Bots page is full screen, with the picked bot's model standing in the arena (`BotStage.tsx`). The foe is its bot's model, its drawing sits above `BotModel.top`, its line shows under its frame, and the only button is the menu (Home is inside). Each view frees its WebGL context when it closes. Untested with a live camera.
   - **Next:** level and personality showing in how they stand and move.
   - **Portraits (Dec 12):** each bot's portrait is its own model's face, saved in `public/bots/<id>.webp`. After changing a model, remake them with `__faces()` on `bots3d.html`. `oilPortraits.ts` is now only used by that dev page.
   - **Slow spell and parry (Dec 12, `forces.ts`):** holding a Slow spell gathers energy in the element's colour: a flame-shaped aura behind the wizard, rising embers, rings closing on its feet and an orb between its hands, all growing with the hold. The charge word shows what it's worth ("1.3x damage"). A parry throws up a curved wall of rushing air; one that misses is grey and tears apart.
   - **Training dummy (Dec 12):** its own model in Training and the tutorial: a stuffed sack tied to a post, with a bucket hat, stitched eyes and a target on its chest (`dummy` in botModels.ts; the second one, `dummy2`, has blue bands).
   - **3v3 is shelved (Dec 12):** 2v2 is the biggest fight for now.
7. **Tutorial in 3D (reworked Dec 12):** a small card above your camera shows the one move to make now (sign, draw, push), follows you live, says what went wrong, and moves on when you've done it; Skip passes a step. Casting is always on, so there's no "Try it" page. Steps: hands in view, light, heavy, signature, combo, parry, counter, power; then optional chapters. Upright phones: a strip under the health bars, because above the camera it would cover the drawings. The Status page went (the Spellbook has it). Tested with scripted casts; not yet with real hands.
8. **Spellbook:** stays as it is (information only).
9. **Other modes in 3D:** online matches done Dec 12 (1v1, 1v2, 2v2), from the setup countdown to the result. The Duo Tower was removed Dec 12 (bots, floors, page, server rooms and its plan), and the 2D arena's code, effects and styles went with it, plus the two settings only it used (health bar side, teammate view size).
   - **Teammate:** stands to your right with its back to you, its drawing over its head (smaller than a foe's). On upright phones it stands ahead, in the gap between the foes. Its frame is under yours, as the foes' stack is across from it.
   - **Aim:** the two aim zones sit on your camera box; whoever your spell would go to has a pulsing circle, your teammate too for heals.
   - **Knocked out:** the wizard falls on its back, its circle goes dark, its bar says OUT.
   - **Map:** everyone in a room gets the same one (worked out from the room code and match number). **Looks:** players wear their own Wardrobe look, sent with their seat as list positions (`packLook`; add new options at the end of each list) and never stored. New players get a random mix on their first visit (`loadMyLook`) and keep it, on that device, until they change it.
   - Buttons: forfeit and menu (Home is inside). Tested with scripted players on the local server, not with a live camera or over the internet.
10. **Layouts:** same layout for either hand (Dec 12): wizard left, camera bottom-right, buttons bottom-left, power centred. Foe drawings have their own readable size (`FOE_*` in view.ts), above their heads at every size; before this they followed the camera box and were tiny. Teammates' drawings: done Dec 12 (item 9).
11. **Online 2v2/3v3** with real teammates, once matchmaking supports teams.
12. **Phone check** after deploying. Desktop: the "Choppy?" GPU tip is in Settings (hybrid-GPU laptops).
13. **Performance audit (last):** go through the code (render loop, spell effects, maps, wizard models, HUD, hand tracking hand-off) and fix anything that costs frames without lowering quality.

**Custom room (Dec 12, "Face-off"):** `RoomPage.tsx`. Everyone stands in the arena, team against team, as still images only (no live 3D, so it can't lag): `public/backdrops/room-<map>.webp` and `room-<map>-tall.webp` are each map rendered without wizards (camera 34° at 0, 2.6, 12 looking at 0, 1.45, 0; tall: 0, 13, 16 looking at 0, 0.6, -1), and `arena3d/wizardStill.ts` draws each player's look once. If a map changes (or one is added), re-render its two images. The host picks the map (`MAP_IDS` in protocol.ts; Random by default); the server decides the one played (`field`), so everyone gets the same.

**Match found and results (Dec 12):** same still-picture style as the room. `wizardStill.ts` has three poses (stand, win, lose) that work on every outfit and bot; `ResultStage.tsx` shows both teams on the map they fought on, and the arena stops drawing once the results cover it. Match found shows you against a shadow (names stay hidden until the match starts).
**Online clocks:** the server's spell times are converted to the page's clock in `online.ts` `onState`. Anything new with an absolute time must be converted there too, or the arena won't draw it.
