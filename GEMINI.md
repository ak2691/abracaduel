# Gemini: read this first

Before every task, read these files in full and follow them. They are the project's rules, not background.

@CLAUDE.md
@docs/agent-rules.md

## UI changes: never build first

For any change to how something looks (layout, styling, a new screen, menu, card or HUD piece):

1. Look at 2 or 3 references from similar games and say which ones you used.
2. Show 2 or 3 named options, each with a mock or a clear picture of how it looks on a phone and on desktop.
3. Recommend one and say why in a sentence.
4. Stop and wait for the user to pick. Do not edit code until they do.

Ask before you guess whenever the request leaves a real choice open. Small fixes the user spelled out exactly can skip the options.

## Before calling anything done

- Run `npm run lint --prefix apps/web` (zero errors) and `npx tsc -p tsconfig.app.json --noEmit` from `apps/web`.
- Check the change at phone size and desktop size.
- Never run git commands. The user commits.
