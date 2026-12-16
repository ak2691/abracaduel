# Abracaduel: Tech Stack

What the project actually uses (updated Dec 16, 2026).

## Layout

| Folder | What |
| --- | --- |
| `apps/web` | The game: React 19 + TypeScript + Vite + Three.js (`arena3d/`). No UI or state libraries. |
| `server` | Online rooms, queues, accounts: Node + `ws`, run with `tsx`, Postgres (`pg`). Imports fight code straight from `apps/web/src`. |
| `blender` | Python scripts that build low-poly spell and familiar `.glb` models into `apps/web/src/arena3d/`. |
| `deploy` | Docker Compose, Caddy, backups for the production server (`deploy/README.md`). |
| `ml` | Python training scripts (PyTorch on GPU) for the letter, sign, and shape models. |
| `plans`, root `.md` files | Design notes (see `Overview.md`). |

## In the browser (everything runs on the player's device)

- **Hand tracking:** MediaPipe Hand Landmarker (`@mediapipe/tasks-vision`), two hands, every camera frame (`trackers.ts`). Points get One Euro smoothing and a bad-frame guard (`smoothing.ts`).
- **Signs:** small MLPs on hand landmarks in true pixel proportions (`recognition.ts`, `rules.ts`), with models per class in `public/models/` (`letters.json`, `summon_signs.json`, `enchanter_signs.json`).
- **Drawings:** order-independent stroke MLPs (`shapes.ts`, `public/models/*shapes*.json`), plus exact geometric counting rules for signatures/combos (Meteor spikes, Sunfire points, Plasma petals, Storm bumps).
- **Fight:** `combat.ts` is a pure simulation (no DOM, no timers; the caller passes the time), shared by the practice AI (`battle.ts`), dummies (`team.ts`), the server, and balance sims (`scripts/class-sim.ts`, `scripts/ladder-sim.ts`).
- **3D Arena & UI:** `arena3d/` (Three.js, `Arena3DView.tsx`, `view.ts`, `spellFx.ts`, `enchanterFx.ts`, `familiars.ts`, `wizardModel.ts`, `arenaMaps.ts`) renders all fights on its own animation frame from refs. `SpellPage.tsx` handles HUD and overlays (`redesign*.css`, self-hosted Barlow Condensed + Rubik fonts). Pages outside fights render 3D wizards as still images (`wizardStill.ts`).
- **Sound:** Web Audio (`sfx.ts`): recorded effects in `public/sfx`, plus impacts and pencil sound synthesized in code.

## Online

- One Node process holds rooms in memory and runs every fight; clients send actions, and the server sends each player the fight from their side (`teamView.ts`), diffed per field (`protocol.ts`).
- **Accounts:** optional Google sign-in (`server/auth.ts`), one `HttpOnly` session cookie; profiles, friends, match history, and Glicko-2 ratings (`server/glicko.ts`) in Postgres (`server/db.ts`, `server/social.ts`, `server/totals.ts`).
- **Hosting:** AWS Lightsail running Docker Compose (Caddy HTTPS, game image, Postgres), deployed via GitHub Actions with nightly S3 backups (`deploy/README.md`). Live at https://abracaduel.com.

## Checks

- Type check: `npx tsc --noEmit -p tsconfig.app.json` in `apps/web` (plain `-p .` checks nothing).
- Lint: `npm run lint --prefix apps/web` (CI fails on errors); build: `npm run build --prefix apps/web`.
- Sims: `npm run sim --prefix apps/web` (ladder), `npm run sim:classes --prefix apps/web` (class balance).
- UI changes: check phone size (375×812 portrait and short landscape) and desktop (`UI Design.md`).
- **Online strokes:** sent as drawn at ≤60 msg/s (`online.ts` `STROKE_HZ`); server allows 90 msg/s per socket, bursts of 150.
