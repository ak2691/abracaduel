# Agent rules

Rules for any AI agent working on this repo, grouped by task. These are the owner's decisions. Read the section for your task before starting, and the linked plan files where named.

## Always

- **No git.** Never run git or gh. Never commit or push. Suggest the commands and a commit message, and let the owner run them.
- **Keep it short.** Specs, docs and answers stay brief and high-level. Add detail or code only when asked.
- **Finish the job.** Run lint and typecheck (see CLAUDE.md), and check every UI change at phone size (375x812) and desktop size.
- **Plans before building.** When a design pass is going on, record the ideas in the plan file and build only when told.

## New or changed spell, ability or mechanic

1. **Justify it.** Give the problem it solves, exactly what it does, how it fits offense, defense and the meta, its counter or parry, its mental load, why it's fun, and a motion that fits the fantasy. Pitch a few reasoned ideas, not a list. Never invent systems the game doesn't have.
2. **Meta-fit check.** Cover the role it fills, how it compares to similar effects, setups and chains, counters, when it's weak, and what could become dominant.
3. **Balance check.** Compare it with everything else (value per cast second, combo band, counters) using the tables in `plans/balance.md`, and log the result there. A harder drawing earns more payoff.
4. **Bots.** Make sure the new spell is in `BotArena.pick` (`bots.ts`) and has a drawing time in `DRAW_MS` (`battle.ts`). Bots cast at random, so nothing else is needed (`plans/ai-new-spells.md` was for the old bots).
5. **New CC or cancel.** Simulate the share of casts stopped and the most in a row. A cancel must never be spammable or leave the opponent unable to cast.
6. **Sims are short.** About a minute each (`npm run sim:classes` in apps/web). Report the result and how noisy it is. Don't run more unless asked.

- **Nothing aimed at a foe is instant** (Dec 19). It flies or settles on them over its flight time, can be parried, and only then takes effect.
- **The Enchanter has no light attack** (Dec 19). Light Hex was removed; its only line is Verdict's Detonate.

### Design principles
- Skill comes from fast reads and learnable patterns, not arithmetic. If an answer can be computed, the game shows it.
- Depth comes from decisions and tactics (information, commitment, trade-offs), not new reflex or physical input.
- Timing skill must emerge naturally. No bonuses for hitting a fixed window. Rejected: perfect charge, clash, feints.
- Every defensive stop must create an opening (a parry reflects, a counter gives a window). Pure deletion is unfun.
- No mechanics that speed up power recovery (Channel was built and removed).
- Work a system out fully (principles, visuals, counterplay) before adding content or code.

### Classes
- There are three classes: Elementalist (direct hits, combos, fast), Summoner (familiars, slowest, most planning), and Enchanter (setups and curses; `plans/enchanter.md`). Design docs: `plans/classes.md`.
- Parry is shared. Each class otherwise defends its own way. Supers are Elementalist only.
- Angelic and Unholy are leaving the Elementalist for the Enchanter. Aegis and Expose count as Enchanter-unique (Shroud replaced by Hex Mark Dec 15). Don't add new A/U content to the Elementalist.
- **Summoner:** it manages a temporary pack. Pack is Rally and Intercept only. Each familiar can get choices of its own (the stance plan in `plans/classes.md`, Dec 15), but no more attacks. Any new idea must beat "just call a fresh one". Summoner stances were built Dec 15 at the owner's request; otherwise no Summoner balance changes until it has been playtested (watch the Raven link). There is no Wand: never count on it or mention it.
- **Bots stay simple** (Dec 19): Easy, Medium and Hard per class (`bots.ts`). They cast random spells, and levels differ only in speed. No strategy, reading or parries, and no names or faces. Hard is a moderate challenge, never an expert one. The old 13-bot ladder is gone.
- Never list or plan the Mirror spell or the Duo Tower. 2v2 means online players only.

## Hand signs, drawings and input

- Signs must be comfortable to repeat all fight. Rejected: shaka/Y, R. No wrist flicks or tilts (strain). One hand move uses up one readied spell.
- Camera limits: the palm faces the camera with the fingers visible. Use 2D moves, palm size (depth), finger counts, fist/open, pinch. Flat or edge-on hands don't track. No multi-hand overlapping signs, no head or lean movement, no lanes.
- Rejected input ideas: push speed tiers, the drawing flying as the projectile, fist bursts, finger-count shards, steering.
- Drawings: never relax the defining counts (Sunfire exactly 8 points, Plasma 3 petals, Meteor 4 spikes). Be lenient only on wobble, tilt and stroke order. Badly mangled signatures and combos must be rejected.
- Recognition is free signing: one model decides among all classes plus "none", with no target letter. Read `Recognition.md` before retraining. Check per-letter accuracy.
- Shape misreads: add the real strokes as labelled near-misses in `ml/synth_shapes.py` and retrain. Guide icons in `shapePaths.ts` must match the synth generators.
- Fight info never depends on sound (Deaf players). Sound only repeats what's on screen.

## UI, text and pages

- **No visible scrollbars** in the arena's panels, and they open centered in the arena (Dec 19).
- **A readied spell shows as a circle of its color around the casting hand** (Dec 19). Nothing else marks it: no circle or label on the arena.
- **A spell's art and effects use its charge's color** (Dec 19): Doom is Time's yellow, not purple.
- **At most two buttons sit on the fight screen** (Dec 19). Training shows start/pause and Menu; everything else is a tile in the menu.
- **No parry ring in online 1v1** (Dec 19, owner's choice). Only Training, the tutorial and 2v2 show it; in 1v1 you read the spell itself.
- **Menu buttons don't show explaining text on hover**, and nothing shifts when you hover (Dec 19). They only light up.
- **Never build a UI change first.** Show 2 or 3 named options (with mocks), recommend one, and wait for the user to pick. Only an exactly spelled-out small fix skips this.
- Read `UI Design.md` ("Game look", "Mobile check", "UI text rules") before styling.
- Design for phones first, then make the same change on desktop. Mobile wins when the two conflict.
- Game look: no pills, no small uppercase letter-spaced labels. Use the title font (`var(--title)`) or the body font.
- Every clickable thing needs a visible hover: an instant brighter look with a faint light edge. Shared rules are at the end of `redesign-pages.css`.
- Text boxes: don't select all on click, and no focus ring (a subtle background change only).
- Text style: no "·" or "/" joins, no tag-along explanations, no overexplaining the obvious, no "X it. Y it. Z it." slogans, no "3 / 8" step fractions ("8 steps"). Descriptions are one effect line plus labeled number lines (MOBA tooltip style).
- Test every username display with a 16-character name (WWWWWWWWWWWWWWWW). Button text must never wrap.
- Fight HUD: show only must-have info. Nothing ever covers anything else, and the drawings least of all. Static things never change size. Never rely on color alone.
- **Every page looks like the game, never like a SaaS site** (Dec 19, owner). Use the Home band and Play tile parts: class or element colour panels, faint hatch, solid bottom line, big tinted hand sign, heavy italic title. Pick from big tiles; no dropdowns, form-like modals or plain grey button rows. Class colours and signs come from `CLASS_META`. Fun, not overbearing.
- **The fight HUD scales with the player's window, not the screen** (Dec 19, owner): health bars shrink the most, status icons and names less, power chips the least. Sizes are the `--bar`, `--st`, `--nm`, `--chip` variables at the end of `App.css`; never set fixed sizes for these.
- **Menu pages are never fully still** (Dec 19, owner): keep the drifting specks (`<Motes />`) on every full-page screen outside a fight.
- **Power is always drawn as the power chip** (`PowerChip.tsx`): the sign with four quarters around its edge. Never bars or rectangles.
- **No hint line in Settings** (Dec 19, owner): nothing that appears or swaps text as you hover settings.
- **Team fights are split screen** (Dec 19): each team gets half the window, cut into equal rows, one per player; you're the bottom row of your half, and a player alone on a side gets the whole half. Everyone shows HP, statuses and their live drawing; power chips are yours only (familiars that are out do show). Works for any team sizes.
- Throwing or parrying without enough power fizzles you (same lockout) and the hand says OUT OF POWER.
- Intercept: the familiars' chips move to the middle of their side and grow, then go back. Keep them small.
- Something about to happen (Doom, Hex Bomb) shows as the frame's rim getting deeper and closer. Never a draining bar, a border clock or a number.
- Match found shows no opponent names until everyone accepts. The server sends no identity before then.
- New page design: research genre references, offer named directions, and let the owner pick. Don't style from defaults. Mock pages before building.
- Overlays on a running arena must stay smooth (recipe in CLAUDE.md).

## Art

- The game is 2D only. three.js and the 3D arena were removed Dec 19, 2026; don't add a 3D library back. Power shows on your own chips. Never show other players' pools.
- Performance comes first: cheap effects, reused geometry, a cost note on every proposal. Layouts must not assume exactly 2 per team.
- No wizard characters or 3D-rendered rooms on any page (Dec 19). Bots, Match found, rooms and results use the player's background photo (`--photo`, set by `HomeBackdrop.tsx`) and sign portraits.
- Spell art is SVG and CSS in code (`effects2d.tsx`, `classFx2d.tsx`, `fx2d.css`).
- Art style: big simple shapes, saturated colors, glow only on the magic. No textures or fine detail.
- For perf reports, first check which GPU `chrome://gpu` shows. Hybrid laptops often run Chrome on the Intel iGPU.

## Branches

- Accounts, ranked and parties live on `usersandmatchmaking` (`plans/accounts.md`). Keep main safe for testers.
