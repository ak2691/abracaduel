# UI Design rules

How the game looks and reads on screen (updated Dec 16, 2026). Recognition notes are in `Recognition.md`; the smooth-overlay performance rule is in `CLAUDE.md`.

## UI text rules
- No "·" (middle dot) or "/" separators to cram two things into one label. One label says one thing.
- No extra explanatory tag-alongs next to a value. Keep on-screen text short.
- No "3 / 8" step fractions ("8 steps"). Descriptions are one effect line plus labeled number lines (MOBA tooltip style).

## Game look, not website look
- **No pills.** No fully rounded (`999px`) buttons, tags, chips or banners. Buttons are chunky rectangles with a bright hover and faint light edge (shared rules at the end of `redesign-pages.css`). Health and timer bars can stay round.
- **No small uppercase letter-spaced labels.** Use normal case in `var(--title)` (Barlow Condensed) or body font (Rubik).
- Buttons in the same row are the same size and shape; one primary action.
- Motion is short and eases out, and honours `prefers-reduced-motion`.
- Show, don't explain: use signs, drawings, icons, rings, and power chips with a short caption. Every number needs its meaning next to it.
- Spell drawings are always in their element/charge color.
- **Never clip letters.** Text with `overflow: hidden` or ellipsis needs `line-height >= 1.2` so descenders (g, y, p) aren't cut.
- Cards and tiles are square-cornered. No focus rings on text boxes (subtle background shift only), and don't select-all on click.

## Mobile check (every UI change)
- Check every UI change at phone size (375×812 portrait and short landscape) and desktop. Mobile wins when the two conflict.
- Text that matters in a fight (HP, charges, %, timers) stays readable at arm's length.
- Tap targets at least 24 px, 40 or more where there's room. Button text must never wrap. Test usernames with `WWWWWWWWWWWWWWWW` (16 chars).
- Nothing covers anything else, ever: not drawings, not HUD, not buttons.

## Clean HUD rules
- **Fights are 2.5D** (`apps/web/src/arena25/`); layout, team and status rules are in `docs/agent-rules.md`, which wins where this file differs.
- **Nothing appearing ever moves the HUD:** every HUD row has fixed height and fixed slots.
- **Only must-have info**, nothing hidden behind "+N", never rely on color alone.
- **Fight layout:** opponents across the top, your side along the bottom. Statuses show on the player's window (no icons), your power chips sit at the bottom of your window, and there are no foe power meters.
- **Static things keep their size:** health bars never shrink when icons or chips appear.
- **"Can't act" goes on your hand** (draining ring + short word).
- **The camera turns off on the results page** and back on for the next fight.
