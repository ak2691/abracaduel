# Runesmith pass (Dec 21, plans only — build when told)

## 1. Class audit through the chain lens

**Runesmith**
- Doc vs code mismatch: `enchanter.md` lists signs W / Fangs / F / E / ILY / One; `classes.ts` reads B / A / O / F / V / U. Settle one table.
- The front sigil is both shield and payload. A Tall (fused) front is what Snap-Pop wants *and* what the foe is chewing through. Good tension; keep it.
- Sigils lose HP *and* the Runesmith still takes the full hit. Chains break fast under pressure, so Ward is close to mandatory. Watch Aegis share in sims.
- Fuse names the rune but every fuse is just +24 HP. Either a fused rune adds its effect to that sigil's pop (as the table implies) or drop the "fuses its effect" wording.
- Veil's drain of 25% of every charge and Parry on Detonate is the one effect that can snowball. Cap it to once per Detonate (already) and check it isn't the default fourth sigil.
- Siphon healing "35% of the whole chain" makes 3-sigil chains with one Siphon the obvious best. Fine if Blight anti-heal is the answer; check the Summoner Fairy matchup.
- Empty-board Detonate (14 spark) is a near-free poke. Fine as long as it stays below a planted spark plus a Snap-Pop.

**Elementalist (vs chains)**
- Fast Snaps and combo hits are the natural chain-breakers: many small hits each chip the front sigil. That's the right counter. One shatter per hit means a single big Super can't wipe a chain, so the Elementalist's answer is volume, not burst. Good.
- Risk: Static / Earthquake cutoffs hit the Runesmith's power, and a Runesmith who can't Ward loses the whole board. Check the share of fights where a chain dies before its first Detonate.

**Summoner (vs chains)**
- Do familiar attacks count as direct hits on sigils? Code: yes, any `dealt > 0`. Wolf's many bites strip sigils fastest of anything in the game. Likely the Runesmith's worst matchup; sim it first.
- Detonate already hits familiars via `LIFE_HIT`. Big chains can wipe a pack in one pop, the mirror of the above. Both sides have a hard counter: okay if it's roughly even.
- Summoner balance freeze still applies: tune the Runesmith side only.

**Shared**
- Parry of Detonate is the big read of the fight. Snap-Pop is the mix-up (light speed, one sigil). That pair is the whole skill loop; nothing else needs adding.

## 2. New signs (one hand, palm front-on, comfortable to repeat)

| Charge | Now | Proposed | Why it fits |
|---|---|---|---|
| Fury (Blast) | F | **S** (fist) | Hammer on the anvil. Already in the model. |
| Blight (Venom) | B | **X** (hooked index) | A fang dripping. In the model. |
| Siphon (Leech) | O | **C** | A cupped hand drinking. In the model. |
| Veil (Amp) | V | **V** keep | Two prongs of a tuning fork. |
| Ward | A | **B** (flat palm) | A palm held up as a shield. In the model. |
| Verdict (Trigger) | U | **One** (index up) | The striking finger. Already used by the doc. |

All six exist in the free-signing model, so no sign retraining. Check per-letter accuracy for X and C before switching.

## 3. New drawings (all runes; counts strict, wobble loose)

| Charge | Now | Proposed | Shape |
|---|---|---|---|
| Fury | spike_bolt | **Hammer rune** | T with a flat head: 1 stem + 1 bar |
| Blight | tri_down | **Fang rune** | Two downward V points joined (a W turned to drips) — 2 points exactly |
| Siphon | fig8 | **Chalice rune** | U on a stem with a foot |
| Veil | closed_moon | **Eye rune** | Almond (two arcs) with a dot stroke |
| Ward | arch | **pierced_diamond** (exists) | A crystal behind a bar |
| Verdict | line | **line** keep | Speed is the point |

Rule: every Runesmith rune is made of straight lines and sharp corners (carved, not painted), so the class reads apart from Elementalist curves. New shapes need generators in `ml/synth_shapes.py`, guide icons in `shapePaths.ts`, a retrain and the Node smoke test. Do Ward first (shape already trained), then one new rune at a time.

## 4. Spell visuals (2D SVG/CSS in `classFx2d.tsx`, charge colour, cheap)

**The chain itself** (on your side of the arena, not over the drawings)
- Each sigil is a standing crystal shard in its charge colour with its rune carved on the face (the same path as the drawing, so players learn rune = crystal).
- Thin glowing chain links run crystal to crystal; link brightness = chain multiplier. 4th slot (Fortify) shows as an empty socket that appears.
- Front sigil: brighter rim. Fuses: small shards growing out of its base, in the fused rune's colour.
- Damage: cracks drawn across the face at 66% / 33% HP; shatter = 5 flat shards flying out + the link snapping.
- Cost: one SVG group per sigil, static paths, CSS transform only for idle bob. Cheap.

**Plant (Push)**: the rune draws itself in light at the hand, slams into the ground as a crystal; the 9-dmg spark is a small chip flying off it.

**Fuse (Pull)**: a rune glyph flies back from the hand into the front crystal, which grows a shard and flashes.

**Detonate**: the links light up front to back in a quick ripple (~150 ms each), every crystal lifts off, and they fly as one braided bolt (colours twisted together, size by chain length). On landing, each rune's mark flashes on the foe in turn: Fury red burst, Venom green drips, Leech gold threads back to you, Veil violet ring that dims their chips.

**Snap-Pop**: only the front crystal snaps off with a sharp crack and flies fast and small; the chain's link to it sparks and the next crystal steps forward.

**Aegis**: blue crystal plates lock over the frame's corners (existing plates, recoloured to hexagonal slabs). **Fortify**: every crystal gets a blue band riveted round it and the 4th socket opens.

Parry reads: Detonate is big and slow, Snap-Pop small and fast — the size gap *is* the tell, no extra marker needed (fits the no-parry-ring 1v1 rule).

**Built Dec 21:** crystal chain HUD (`SigilChain` in `SpellHud.tsx`: carved crystals, chain links that glow with the multiplier, light draining with HP, cracks at 2/3 and 1/3, fuse shards at the base, Fortify band, shards burst when a sigil leaves), crystal projectiles (Plant chip, Snap-Pop, Detonate ring of the chain's crystals via `Bolt.runes`) and shard/ring impacts (`classFx2d.tsx`). Preview: `/fx-preview.html`. Also built: Plant/Fuse flourishes (the drawn rune flares by the chain edge, then sets or sinks in; `RuneCast` in `classFx2d.tsx`) and Aegis as Ward-blue hex crystal plates on the corners.

## 5. Order
1. Fix the sign table mismatch and the Fuse wording (small).
2. Chain visuals and Detonate/Snap-Pop art (biggest readability win).
3. Sign swap (no retrain).
4. New runes one at a time with retrains.
5. Short class sims: Runesmith vs Summoner (Wolf) first; log in `balance.md`.

## 6. Names, signs and drawings (Dec 21, names agreed; signs and drawings proposed)

Shown names (internal ids unchanged): Fury → **Ember**, Blight → **Thorn**, Siphon → **Vein**, Veil → **Echo**, Ward → **Bulwark** (Aegis → **Facet**, Fortify → **Temper**), Verdict → **Spark** (Detonate → **Shatter**, Snap-Pop → **Chip**). Sigil → **Rune** on screen.

Renamed Dec 25, since the names didn't explain themselves: Bulwark → **Shield**, Facet → **Shield Up**, Temper → **Strengthen**, Vein → **Heart**. Also the Golem's Rampart → **Payback**, Blighted → **Poisoned**, Staggered → **Missed parry**. Older notes use the old names.

Drawings are runes in the Elder Futhark style (public domain): straight strokes, sharp corners, carved rather than painted. Counts are strict; wobble is fine.

| Rune | Hand sign | Why the sign | Drawing | Strict count |
|---|---|---|---|---|
| **Ember** | **S**: a fist, palm facing out | A coal or a hammer head | **Torch**: one sideways V (`<`), like a flame lying on its side | 1 corner, 2 strokes of equal length |
| **Thorn** | **X**: index hooked, other fingers closed | The thorn itself | **Thorn**: a tall line with a sharp triangle on its right side, halfway up (þ) | 1 stem and 1 closed triangle |
| **Vein** | **C**: cupped hand | Holding blood | **Flow**: a tall line with a short stroke slanting down-right from the top (ᛚ) | 1 stem and 1 flag, the flag about a third as long |
| **Echo** | **V**: two fingers apart | A tuning fork | **Uruz** (Dec 21): a square arch, up, across, down (ᚢ, `uruz`). The bowtie was the Fairy's drawing | 2 legs, 1 top |
| **Bulwark** | **B**: flat palm, fingers together | A raised shield | **Ward**: a tall line with two arms rising from its middle (ᛉ) | 1 stem and 2 arms, 3 tips at the top |
| **Spark** | **1**: index finger up | The striking finger | **line**, kept | — |

- Each drawing gets its own silhouette: Ember is all angle, Thorn is a closed shape, Vein is a hook, Echo is crossed, Bulwark branches. Watch two near misses: Ember against Thorn's triangle, and Vein against a plain line (the flag's length decides it).
- The art carves the same path: crystal faces, the HUD chain, and the Plant/Fuse flourishes all use the rune you drew.
- Signs: all six are already in the free-signing model. Check per-letter accuracy for X and C, and S against A, before switching.
- Echo is `uruz` (Dec 21, trained and smoke-tested; it was `bowtie`, which the Fairy uses). The other four need generators in `ml/synth_shapes.py`, guide icons in `shapePaths.ts`, a retrain and the Node smoke test.

### Signs v2 (custom, replaces the letter column above)
Every sign has the palm facing the camera with all fingers visible, a relaxed pose, no crossed fingers, and no wrist tilt.

| Rune | Sign | Hand shape | Fantasy |
|---|---|---|---|
| **Ember** | **Flame** | Index, middle and ring up together, thumb holding the pinky down (ASL W) | Three tongues of flame |
| **Thorn** | **Barb** | Index up and hooked at the top knuckle, the rest folded, thumb over them (ASL X) | The thorn itself |
| **Vein** | **Drop** | Thumb and index tips touching in a small ring, the other three up and relaxed | A drop of blood held up |
| **Echo** | **Fork** | Index and middle up and spread, the rest folded (ASL V) | A tuning fork |
| **Bulwark** | **Anvil** | Closed fist, thumb resting up along the side of the index (ASL A) | A solid block, an anvil |
| **Spark** | **Gap** | Index up, thumb out to the side, the rest folded (L-shape) | The gap a spark jumps |

- Each sign differs from the others by a clear feature: finger count, spread or together, hooked or straight, and a pinch ring or a thumb out. Never an open spread hand: that is the done/none sign.
- Drop and Gap are new and need sign samples. Flame, Barb, Fork and Anvil are already in the model. No flat open palm either: its skeleton is too close to the spread none sign.
- Overlap with other classes' signs is fine (A is already shared). Only distinctness within this class matters.

## 7. Chain HUD audit (Dec 21)
Checked desktop 1024 and 1280, phone portrait 375x812, phone landscape 812x375, and a 2v2-style row (layout only; chain markup injected into Training).
- Fixed: crystals shrank to ~16 px on phones → now 26–44 px wide. Runes were thin → now 30% bigger, white over a dark under-stroke. Temper's band covered the rune → moved to the crystal's foot. A hurt crystal went dark and lost its colour → its body and outline keep the rune's colour, and only the light drains. The foe's chain clipped at the screen edge in landscape → 16 px inset.
- New: Facet up puts a pale blue crystal pane around the whole chain (`shielded`), so it's plain the runes are covered too.
- What tells runes apart without colour: the carved rune. Fuse shards are colour only (too small for a glyph). Front: white inner rim, the bottom/outer end, and a gentle bob.
- Size: 4 runes vertical take about 210 px at phone size; horizontal in landscape and 2v2 about 150 px under the HP bar. Neither covers a drawing.
- Not checked: a real online 2v2 with four players, or a live fight with a camera.

## 8. Rune strip (Dec 21, replaces the side totem)
The chain is now a small row in the HUD, on the right of the health bar (its `status` grid area), in every layout (1v1, 2v2, portrait, landscape). The front rune is first, on the left. Crystals are 14–20 px wide (sized off `--st`), so four runes plus the multiplier take about 90 px on a phone and nothing sits on the camera. Facet shows as a thin blue frame round the strip. Checked at phone portrait and landscape in a 2v2 Training fight, and at desktop 1v1.


## 9. Thorn Shatter (built Dec 22)

- **Problem:** the only answer to a Runesmith was "hit faster", which everyone does anyway.
- **Rule:** a Shatter of three or more runes, one of them Thorn, knocks away the spell your opponent is preparing (signed, drawn or readied). It replaces that Shatter's 20 poison; the healing cut stays. Smaller Shatters keep the poison. Chip never does it.
- **No pip rule:** building three runes is the limit (sims in `balance.md`).
- **Counters:** parry it, break the chain below three, break Thorn when it's the oldest, or draw something short.
- **Watch:** Thorn in every chain. Thorn plans already did better than plans without it before this change, and still do. Against Elementalists a chain rarely reaches three.
- **Art:** crystal thorns stab in from the top edge instead of the poison, hold, and pull back out with shards of the spell. The words are "Spell torn away!" (`thorns` in `classFx2d.tsx`, `.st-knock.torn` in `fx2d.css`). Transforms only.
- **Not tried yet:** a live fight with a camera, or online.
