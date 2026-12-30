# Agent rules

Rules for any AI agent working on this repo, grouped by task. These are the owner's decisions. Read the section for your task before starting, and the linked plan files where named.

## Working with the owner

- **Short and high-level.** Specs, docs and answers stay brief. Give detail or code only when asked. Say power in pips when talking too.
- **Ask about design choices** instead of guessing. Offer a few reasoned options and recommend one.
- **Ideas are decisions, not rule piles.** The owner prefers a few fully worked-out ideas over long lists, and wants a whole system thought through (principles, visuals, counterplay) before content is added.
- **Designs come from references.** Unreferenced styling reads as AI-made to the owner. Look at real games in the genre, and be honest about what you actually saw.
- **Playtests beat sims.** The owner tries things on a real camera and phone. Numbers and looks not yet tried that way are first guesses, so say so.
- **Keep this file current.** A new rule or decision goes into its section here (short, no personal info), because not every agent has the same memory. Say that you added it.

## Always

- **Git: local only.** Local commands such as `git worktree`, `status` and `diff` are fine. Never commit, and never push or create a branch on GitHub (`gh` included) without asking the owner first. Suggest the commands and a commit message, and let the owner run them. **A push to main deploys the live game.** **Never add a Co-Authored-By line or any AI credit** to a commit message, suggested ones included.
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
7. **Open balance questions:** expert Summoners lose to both other classes, and real H and combo drawing times are unmeasured.

- **Nothing aimed at a foe is instant** (Dec 19). It flies or settles on them over its flight time, can be parried, and only then takes effect.
- **The Runesmith (internal id `enchanter`) has no standalone light attack** (Dec 19–21): its only `line` is Verdict (`Detonate` Push / `Snap-Pop` Drop).

- **Every option needs a clear reason to pick it** (Dec 21, owner). Before finishing a class change, test plans that are made to use each option against plans that don't. Taking an option away says nothing if the sim hardly used it. Fix must-picks as well as useless options.
- **Runesmith: building is attacking** (Dec 22, owner). Every rune planted or fused attacks with the whole chain, the newest rune strongest and each older one at half of the one after it. No single hit may take a player from full HP to zero (a Shatter is capped at 340 of 350). Never let planting forever beat using Shatter: test a plan that never uses Spark after any change.
- **Every class has some control over the other player** (Dec 22, owner), not only damage. The Elementalist is the main control class: none of its effects need a minimum power, only the pips to cast it. The Runesmith's is a Shatter of three or more runes with Thorn.
- **Status effects work on every class.** The Runesmith casts through `enchanterCommand`, not `cast`, so an effect that stops or weakens throws must be checked there too (Steam and static did nothing to it until Dec 21).

### Design principles
- Skill comes from fast reads and learnable patterns, not arithmetic. If an answer can be computed, the game shows it.
- Depth comes from decisions and tactics (information, commitment, trade-offs), not new reflex or physical input.
- Timing skill must emerge naturally. No bonuses for hitting a fixed window. Rejected: perfect charge, clash, feints.
- Every defensive stop must create an opening (a parry reflects, a counter gives a window). Pure deletion is unfun.
- No mechanics that speed up power recovery (Channel was built and removed). One exception, the owner's own: the Fairy's Recharge, because it takes up a familiar slot.
- Work a system out fully (principles, visuals, counterplay) before adding content or code.

### Classes
- There are three classes: **Elementalist** (direct hits, combos, fast), **Summoner** (autonomous familiars, modes, Pack), and **Runesmith** (internal id `enchanter`; breakable Sigil chains — plant Wide or fuse Tall, protect with Ward Aegis/Fortify, and trigger with Verdict Detonate/Snap-Pop; `plans/enchanter.md`). Design docs: `plans/classes.md`.
- **Runesmith, in two sentences** (Dec 22, owner): casting a rune attacks with every rune you have, and newer ones count more. Spark (Shatter, Chip) counts every rune the same, and only how many you have matters. Don't add rules that blur the two, or a damage bonus with no reason a player could guess.
- **Combos stay at six** (Dec 22, owner): Fire mixes with every element, and the other four have one partner each (Water + Lightning, Ice + Earth). A pair that makes no combo is never accepted, so nobody gets stuck on it. Any new pair breaks this rule, so raise that before proposing one.
- Parry is shared. Each class otherwise defends its own way. Supers are Elementalist only. Counterspells are switched off as a trial (`COUNTERS_ON` in `spells.ts`), so control comes from each kit's own spells.
- Angelic and Unholy are leaving the Elementalist for the Enchanter. Aegis and Expose count as Enchanter-unique (Shroud replaced by Hex Mark Dec 15). Don't add new A/U content to the Elementalist.
- **Summoner:** it manages a temporary pack. Pack is Rally and Intercept only. Each familiar has two modes, picked when you call it: push for the first, pull for the second (Dec 20, `plans/classes.md`). A second mode is a different, more situational job, never a buff or a must-have. No switching while it's out, and no more attacks. Any new idea must beat "just call a fresh one". The modes were the owner's request; apart from the owner-approved Dec 21 rework, no Summoner balance changes until it has been playtested (watch the Raven link). There is no Wand: never count on it or mention it.
- **Bots stay simple** (Dec 19, four levels Dec 21): Easy, Medium, Hard and Insane per class (`bots.ts`). They cast random spells they have the power for, and levels differ only in speed. No strategy, reading or parries, and no names or faces. Insane, the top, is about the old ladder's 9th bot (never past its 10th): beatable, never an expert one. After changing a class, run `npm run sim:bots` in apps/web and retune its speeds (`AI Difficulty.md`). The old 13-bot ladder is gone.
- An order that does no damage needs a very strong reason (Dec 22, owner). Intercept can cover a teammate in 2v2; a parry can't.
- Never list or plan the Mirror spell or the Duo Tower. 2v2 means online players only.

## Hand signs, drawings and input

- Signs must be comfortable to repeat all fight. Never an open five-finger spread, or a flat open palm with the fingers together (same skeleton): that is the done/none sign. Rejected: shaka/Y, R. No wrist flicks or tilts (strain). One hand move uses up one readied spell.
- Camera limits: the palm faces the camera with the fingers visible. Use 2D moves, palm size (depth), finger counts, fist/open, pinch. Flat or edge-on hands don't track. No multi-hand overlapping signs, no head or lean movement, no lanes.
- Rejected input ideas: push speed tiers, the drawing flying as the projectile, fist bursts, finger-count shards, steering.
- Drawings: never relax the defining counts (Sunfire exactly 8 points, Plasma 3 petals, Meteor 4 spikes). Be lenient only on wobble, tilt and stroke order. Badly mangled signatures and combos must be rejected.
- Recognition is free signing: one model decides among all classes plus "none", with no target letter. Read `Recognition.md` before retraining. Check per-letter accuracy.
- Shape misreads: add the real strokes as labelled near-misses in `ml/synth_shapes.py` and retrain. Guide icons in `shapePaths.ts` must match the synth generators.
- Fight info never depends on sound (Deaf players). Sound only repeats what's on screen.
- **Sounds come from professional packs, not AI** (Dec 22, owner). Match the Elementalist sounds. The owner picks by ear, so offer a few options. Some sound sites ban AI tools from downloading (OpenGameArt, Kenney, Freesound): ask the owner to download from those. Earlier taste calls: a howl under 2 s, the Dragon's blast is a plain fireball, Heart sounds like a pulse, Echo is soft, and the set stays on the quiet side. Only packs that are free for commercial use with no credit required. No high-pitched dings, and no layer that repeats on every heavy hit. No squishy or wet hits, no vocal-sounding build-ups, no trailing swooshes, and creatures must sound like themselves (a bite chews, a dragon roars brightly). They are mixed by `packs.py` in the `sfx-gen` folder beside the repo.

## UI, text and pages

- **Names say what the thing does** (Dec 25, owner). A new player should get a spell, mode or status from its name alone: Shield, not Facet; Poisoned, not Blighted. Use one name for a thing everywhere, and never near-identical names for two things (Shield and Shield Up was rejected).
- **Power is said in pips, never percent** (Dec 22, owner). 1 pip is 25%, 4 is full. Costs and drains are whole or half pips; use `pips()` from `combat.ts`.
- **No visible scrollbars** in the arena's panels, and they open centered in the arena (Dec 19).
- **A readied spell shows as a circle of its color around the casting hand** (Dec 19). Nothing else marks it: no circle or label on the arena.
- **A spell's art and effects use its charge's color** (Dec 19): Doom is Time's yellow, not purple.
- **The fight's buttons are small symbols with no words** (Dec 24, owner; `.corner-btns` in `menus.css`), the same in every mode, never on anyone's camera or over a name, health, runes or familiars. 2.5D: the empty top left corner. Split screen: the top right corner, at the far end of a foe's window. Upright phones: two by two. At most two in a real match; Training has four (start, dummy, reset, menu).
- **Menus are built from `menus.css`** (Dec 24, owner): small flat tiles and italic titles. No slanted ends, no underline or coloured edges on buttons, no folded sections. Where the fight Menu leads (Spellbook, Quick chat, End match, Home) is a row of named tiles under its title, each symbol in its own colour (Dec 26; `.gm-go`). The dummy panel leaves the dummy in view.
- **The training dummy plays every class** (Dec 24, owner). A new spell, familiar or rune needs its move in `dummyKits.ts`, and `dummyMove` in `battle.ts` must be able to cast it.
- **Target rim, every mode** (Dec 21, owner): the row a foe's spell is aimed at gets a rim in that spell's colour from the cast until it lands or is parried (`TargetRim`): a dashed edge with no glow, so it never looks like a status (those are solid lines or glows). It stays steady: never ramp it toward impact or flash it at the parry window. It says who a spell is for, never when to parry. Two spells at once show two rings.
- **A player's drawing never zooms or slides while it grows** (Dec 22, owner): its size depends only on the two windows, never on the drawing.
- **A disconnect never stops the fight** (Dec 22, owner): it goes on, and that player's bar says so until they're back or out. They have 15 s to reconnect, and matches are one round for now.
- **No parry ring in online 1v1** (Dec 19, owner's choice). Only Training, the tutorial and 2v2 show it; in 1v1 you read the spell itself.
- **Menu buttons don't show explaining text on hover**, and nothing shifts when you hover (Dec 19). They only light up.
- **Never build a UI change first.** Show 2 or 3 named options (with mocks), recommend one, and wait for the user to pick. Only an exactly spelled-out small fix skips this.
- Read `UI Design.md` ("Game look", "Mobile check", "UI text rules") before styling.
- Design for phones first, then make the same change on desktop. Mobile wins when the two conflict: the phone may be the main way people play.
- Game look: no pills, no small uppercase letter-spaced labels. Use the title font (`var(--title)`) or the body font.
- Every clickable thing needs a visible hover: an instant brighter look with a faint light edge. Shared rules are at the end of `redesign-pages.css`.
- **The tutorial explains what each spell does** (Dec 21, owner): right before a familiar or rune is cast, a step of its own says what it does (close both fists to go on), so casting steps stay short. A new spell needs its line in `ABOUT` (`Tutorial.tsx`), with numbers taken from the rules.
- **The tutorial lets you do it** (owner, Dec 25): never only describe a move the player makes, give it a step they have to do (aiming at one of two dummies, and using Intercept on a teammate, were once just sentences). While they aim, every window they could pick stays in view.
- **Tutorial words must fit** (owner, Dec 24): no guide character (the wisp is gone), every line inside its window and clear of the arrows, never under 12 px, and a clear gap between that window and your health bar. Check a short screen too (375x640, 740x330).
- **Read or watch, never both** (Dec 21, owner): in the tutorial the dummy's window comes forward and holds the words and the hand picture while there's something to read (owner's pick, Dec 24). Once the right spell is out it goes back to its place so you can watch; the next step or a wrong cast brings the words back. Steps about the dummy itself (its health, a parry, catching its spell) leave it in place with one short line beside it. Your camera never changes size. Files: `Wisp.tsx`, `arena25/lesson25.css`.
- **Descriptions are plain sentences** (Dec 21, owner): say who does what to whom ("blocks 22 damage from the next hit you take"). No clipped "does X, then Y" lines, no "them" without saying your opponent, no made-up terms, and real numbers instead of odd fractions ("25 damage after 4 seconds", not "half a breath does 35%").
- Text boxes: don't select all on click, and no focus ring (a subtle background change only).
- Text style: no "·" or "/" joins, no tag-along explanations, no overexplaining the obvious, no "X it. Y it. Z it." slogans, no "3 / 8" step fractions ("8 steps"). Descriptions are one effect line plus labeled number lines (MOBA tooltip style).
- Test every username display with a 16-character name (WWWWWWWWWWWWWWWW). Button text must never wrap. Players are shown by their letter avatar (`Avatar.tsx`), and lobby news is a brief line that fades ("Rowan joined"), not an explanation.
- Fight HUD: show only must-have info. Nothing ever covers anything else, and the drawings least of all. Static things never change size. Never rely on color alone.
- **Every page looks like the game, never like a SaaS site** (Dec 19, owner). Use the Home band and Play tile parts: class or element colour panels, faint hatch, big tinted hand sign, heavy italic title. Pick from big tiles; no dropdowns, form-like modals or plain grey button rows. Class colours and signs come from `CLASS_META`. Fun, not overbearing.
- **The fight HUD scales with the player's window, not the screen** (Dec 19, owner): health bars shrink the most, names less, power chips the least. Sizes are the `--bar`, `--st`, `--nm`, `--chip` variables at the end of `App.css`; never set fixed sizes for these.
- **Menu pages are never fully still** (Dec 19, owner): keep the drifting specks (`<Motes />`) on every full-page screen outside a fight.
- **No coloured line along one edge** (Dec 26, owner): no line under a button, tile or card, and none down its left side. A picked one gets a brighter fill or an edge all the way round.
- **The drawing hand's button is tinted on that hand's half** (Dec 26, owner): left half for left, right half for right.
- **Before a fight, the windows say it** (Dec 26, owner): everyone else's window shows their class and whether they're ready; yours has your class and Ready along its bottom edge, so the middle stays clear for your hands. Ready appears only once your camera is on, against bots too. Then 3-2-1 over your own window.
- **The Bots page is a face off** (Dec 26, owner): your window and the bot's, small class signs under each, one row of levels, Start battle.
- **Power is always drawn as the power chip** (`PowerChip.tsx`): the sign with four quarters around its edge. Never bars or rectangles.
- **No hint line in Settings** (Dec 19, owner): nothing that appears or swaps text as you hover settings.
- **Team fights** use the 2.5D layout below (it replaced equal split-screen windows). Everyone shows health, statuses and their live drawing; power chips are yours only (familiars that are out do show). Layouts must not assume exactly 2 per team.
- Throwing or parrying without enough power fizzles you (same lockout) and the hand says OUT OF POWER.
- Intercept: the familiars' chips move to the middle of their side and grow, then go back. Keep them small.
- Something about to happen (Doom, Hex Bomb) shows as the frame's rim getting deeper and closer. Never a draining bar, a border clock or a number. Each warning looks its own and matches its theme, and effects on yourself (heals, lifesteal, Aegis) get a clear but small moment when they apply.
- Match found (Dec 26, owner's pick) puts every window where it will stand in the fight, using the fight's own layout rules, with Accept inside yours. Whoever hasn't accepted is grey with shut eyes. The windows slide in from their own sides, then hold still while the photo fades into the arena (`MatchOut` in `MatchFound.tsx`), so any change to the fight's window places must keep the two in line. The queue page never shows in between. It shows no opponent names until everyone accepts. The server sends no identity before then.
- New page design: research genre references, offer named directions, and let the owner pick. Don't style from defaults. Mock pages before building.
- Overlays on a running arena must stay smooth (recipe in CLAUDE.md).

## Art

- The game is 2D only. three.js and the 3D arena were removed Dec 19, 2026; don't add a 3D library back. Power shows on your own chips. Never show other players' pools.
- Performance comes first: cheap effects, reused geometry, a cost note on every proposal. Layouts must not assume exactly 2 per team.
- No wizard characters or 3D-rendered rooms on any page (Dec 19). Every page stands in front of one of five photos, dimmed (Dec 26, owner: drawn scenes looked AI-made on the pages, so never put them back there; `HomeBackdrop.tsx`, `public/backdrops`; the player picks one on Home, and `--photo` is the same picture for Bots, Match found and results). The fight keeps its drawn arenas.
- **Eyes never cover anything** (owner, Dec 26): a window's eyes stick up and out past its corners, so leave room for them. They may not touch the room code, words, buttons or another window's eyes, at any size. Check 320 to 430 px phones both ways up, tablet and desktop, with a full room of four.
- **Class windows on pages** (Dec 24): a tile or card that stands for a class or a player is that class's window from the fight, with its frame and eyes (`arena25/Peek.tsx`, class `win25`): Play's tiles, bots, room cards, results, the camera card. The mood says the state (ready = casting, away = out, lost = tears, not open yet = asleep). Leave room so eyes never touch each other, a title or the screen edge. Lists and dense pages (Home's bands, the Spellbook, settings) stay plain.
- **Keyboard and screen readers** (Dec 24): every page has one `h1` and its own tab title; opening a page or a menu moves focus into it, closing a menu puts it back (`useMenuFocus.ts`), and Esc closes any box. Never leave a button working behind another page. Tap targets at least 24 px, 40 where there's room.
- Spell art is SVG and CSS in code (`effects2d.tsx`, `classFx2d.tsx`, `fx2d.css`).
- Art style: big simple shapes, saturated colors, glow only on the magic. Spells sit halfway between painted and flat (Dec 21): a clean outline, with texture and shading only inside it (`FxFilters` in classFx2d.tsx). Never shred or blur an outline with noise; never leave a big flat fill. Compare with the Raven on /fx-preview.html. The Raven is the owner's favourite and Lightning is good as it is. The Fairy is a faceless glowing heart with wings.
- A landing shows what the spell does to them (burning, poisoned, drained), not just the projectile breaking. It plays on the frame of their half (top, floor, sides, rim), never in the middle, where they're drawing; only small, brief marks (Bite, Swoop, crystal shards) may cross it. Same for lasting effects like Steam's fog. Never sweep in from one side: on an upright phone the halves are stacked (Dec 21).
- For perf reports, first check which GPU `chrome://gpu` shows. Hybrid laptops often run Chrome on the Intel iGPU.
- **A readied spell is pulled into the palm** (Dec 23, owner): a drawing that worked goes into the casting hand; one that fizzled greys out right where it is and does nothing else. That difference is the signal, so never animate a failed one.
- **The finishing blow** (Dec 23, owner) plays only when the last spell has really landed and knocked them out, never while it can still be parried. It's the one effect allowed over the whole screen, since nobody is drawing.
- Parry feedback stays dim: the caught spell's colour at the hands, never white, and the spell itself visibly turns. Super ki is at most 14 streaks.
- A landing's freeze is picture only (100 ms at most). The fight, sounds and drawings never wait for it.

### The 2.5D fight (Dec 24)

- 2.5D in 2D tech (no 3D library): code in `apps/web/src/arena25/`.
- **Your camera is the priority** (owner): it takes most of the screen, and everyone else's window may be smaller, in 2v2 too.
- **Frames have a persona** (owner): an eye on each top corner, shaped by class, that watches, squeezes shut when hit, droops when nearly out and turns to X when knocked out. Your own window never sways, because you draw on it.
- **Everyone blinks** (owner, Dec 24): every class, in menus and fights, at random times, never less than about 2 seconds apart (`arena25/useBlink.ts`). A closed eye must still read as an eye: a light lid with a line across.
- **Training's bots are separate** (owner, Dec 24): Dummy 1, Dummy 2 and the teammate each have their own class, spells and pace.
- **The characters are cute and a bit silly, never serious** (owner, Dec 24): big shiny pupils and eyebrows (not eyelashes) that do the acting: angled in for a spell, worried when nearly out, and a face per class. Elementalist: all five elements, never just fire; the eyes, eyebrows and frame turn into what they're casting, one element per eye for a combo. Summoner: a hooded conjurer with sleepy lids and thin arched brows, never an animal. Runesmith: carved stone with one bushy brow up; the symbols are real runes the player draws (Thorn, Bulwark, Ember), never made-up ones. Code: `arena25/Eye.tsx`, `faces.ts`. At fight size an eye is 25 to 60 px, so keep shapes bold; eyebrows need a bright fill and an outline to show on every arena. Never let the screen's edge cut them.
- Every fight uses it (bots, Training, online, team fights, the tutorial): `.duel.d25`, `arena25/Stage.tsx`, `duel25.css`. Lesson text must match where things stand here (familiars and runes are next to your window).
- **Arenas** (owner's pick, Dec 24): six, all drawn in code (`arena25/paintArena.ts`), no photos: Ember Forge, Sea Ruins, Sky Isles, Moonlit Grove, Crystal Cavern, Wizard's Tower. Each match picks one at random; online the server picks, so everyone sees the same one (`ARENAS` in `server/index.ts` must match the count). **The windows must stand out** (owner): a map is a quiet backdrop. A few big flat shapes, middling-to-dark colours close to each other, strong shapes only at the far left and right, nothing bright or busy behind a window, no small texture, and never the same colour as a class's frame. Every frame has a dark line and a soft shadow round it. Painted once per match, never animated.
- **Colours** (owner): the frame is the class's, only the health bar is green or red. The Runesmith's frame is stone and teal, so its green is never read as a team.
- **A hit shakes their window** (owner, Dec 24), more for a bigger one, on dummies too (`hitOf`, `Frame25`). Yours only jolts.
- **No status icons in a fight** (owner, Dec 25): each status shows on the player's window itself, at every screen size, and nothing else says it. Strength shows as size (Chill's ice grows with its bonus), "can't act" as dizzy eyes. A new status needs its own picture in `StatusFx`, along the edges, clear of the middle and the spell buttons, and a line in the Spellbook on what to look for.
- **The strip above a window holds only the name, health, and runes or familiars** (owner, Dec 25). Never put anything else there, least of all something that can grow. A long name is cut short.
- **The frame shows what's being cast** (owner, Dec 24), for every class (`CAST_LOOK`): an element, a familiar (its colour, and ears, horns or wings for eyebrows) or a rune (its colour, and a picture of what the rune is on the stones, never its symbol: thorns, a shield, a heart, hot coals, an echoing crystal, a burst of sparks). A new charge needs a colour there, and an eyebrow in `Eye.tsx` unless it's a rune.
- **Eyes look at who a spell goes to** (owner, Dec 24): straight at where that window really is, measured (`gaze` in `Stage.tsx`), never a fixed direction per layout. At rest they look softly towards the other side. Yours do as soon as it's ready; everyone else's only once it's thrown, so eyes never give an aim away.
- **A spell that hits an Advancing Glacier stops on it** (owner, Dec 24): it breaks on the ice with the damage it did, the wall is knocked back and cracks as it wears down, and it shatters at zero. Nothing plays on the opponent behind it (`ice` on the bolt; `IceHit`, `IceWall`).
- **Knocked out** (owner): the window stops where it is and greys out. It never shrinks, tips or jitters.
- **Familiars and runes stand beside their owner's window.** Where there's no room beside it (your window on an upright phone, small 2v2 windows), they stand on its top edge. Your chips always show signs and power.
- **Your power chips are always at the bottom center of your window** (owner), in every mode, with no setting to move them. **Never show anyone else's power or pips**, opponent or teammate.
- **Team fights in 2.5D** (owner, Dec 25; replaces the equal, mirrored windows): your window is the biggest, your teammate's is a small 4:3 one on the other side of the screen, and foes' are big enough to read their drawings. Nobody stands where spells fly at someone else. On an upright phone your teammate stands at the side, and a spell between you and the foe on that side swings round them (`bendOf`). Spells fly between the real windows.
- **One centered arrangement on every screen** (owner, Dec 25): opponents far away across the top, your side near along the bottom. Alone you're in the middle; with a teammate you stand in your seat's corner and they in the other (on an upright phone, just above your camera to that side). Sideways phones and computers share one set of rules sized by the screen's height. The left player is on the left on all four screens, so whoever is straight across from you sees you straight across from them. Tried and rejected the same day: level side by side (no depth) and a diagonal (odd on upright phones, and different from the rest).
- **Health runs the whole width between the eyes, in every mode**, yours the thickest (owner, Dec 25). On an upright phone your runes or familiars stand in a row above it, always on the right.
- **After any layout change**, check 1v1, 1v2, 2v1 and 2v2 from both seats at 375x812, 375x660 (browser bars showing), 812x375 and 1440x810, with four runes and two familiars out, and trace a spell from each foe to each player.
- **No stretched windows** (owner, Dec 24): foes' windows are 4:3 in every mode and at every screen size, two of them too: set only `--foe-w`, never a height. In a 1v1 on a computer your window is about 3:2 like a camera picture (never a letterbox that crops your head and hands), centered, and your opponent's is about 4:3 and smaller. Sizes: `--cam-w`, `--cam-top`, `--foe-w` in `duel25.css`.
- **Left and right are the same for everyone** (owner, Dec 24): the lobby seat decides (`seat` in `FighterSpec`). If you stand on the left of your team, you see yourself on the left and your opponents see you on the left too. In Training you're on the left. Aiming follows the windows: left side of your camera, left window. On an upright phone your window is centered and your teammate stands on their own side.
- **No names on your camera while aiming** (owner, Dec 24): the side you're on lights up and so does the target's window (Pack: the foe a push hits and the one a pull protects). The tutorial explains aiming.
- **A called familiar travels to its place** (owner): it leaves your palm (theirs: the middle of their window), moves in its own way, and its chip appears only once it gets there. It never shows up in the middle of the screen and then again at the side. The Runesmith's runes do the same: a planted one sets as a crystal at the end of the chain, a fused one sinks into the crystal it joins.
- **Spells face the way they fly** (owner): into the picture or out of it, never sideways. A new spell with a face, point or tail needs two views in `arena25/depthArt.tsx`: its back flying away, its face coming at you. Round ones only need their tail left off (`OFF_CENTRE`). Check both at `/fx-preview.html?view=away` and `?view=front`. What's thrown at you comes straight at you (owner), never off to one side, and turns half see-through up close so it doesn't hide your hand. Sideways, a spell flies exactly along the line between the middles of the two windows, wherever your hand was, and its art is turned to point along that line; creatures, icebergs and clouds only lean.

## Already rejected (don't pitch again unless the owner brings it up)

- **Inputs:** push speed tiers, the drawing flying as the projectile, fist bursts, finger-count shards, swipes and steering, lanes or movement (head, lean or signing-hand position), wrist flicks, flat-palm raises, two-hand interlocking signs, disrupting the other player's drawing, long arm travel.
- **Mechanics:** faster power recovery (Channel), timing bonuses, perfect charge, clash, feints, one universal counterspell, an element-versus-familiar chart, a small damage tax on casting, switching a familiar's mode mid-life.
- **Summoner orders:** Sacrifice, Lie Low, Recall, Ambush, Surge, Full Pack, fast orders, Pass On, slow-down, one familiar only. Fairy modes Glow, Cleanse, Gift and Drowse.
- **Content and tech:** the Mirror spell, the Duo Tower, the Wand, three.js or any 3D, AI-generated sounds, the "rules-v2" combat rewrite.

## Branches

- Work happens on main. The 2.5D fight was merged into it on Dec 29, 2026.
- Accounts, ranked and parties are designed in `plans/accounts.md` (Google or Discord sign-in only, parties for 2v2, no free text with strangers). Keep main safe for testers.
