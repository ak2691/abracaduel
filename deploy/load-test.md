# Load test on the Lightsail server

How many fights can the live server hold? `server/loadtest.ts` (already in the image) opens fake players in
custom rooms. Each one casts a Fire light every 2–4 s, sending the same messages a real browser sends.

**Why run it on the server itself:** the server allows 50 sockets per address, and 100 matches means 200
sockets. Connections from the machine itself have no cap. The catch: the fake players use some of the same
CPU, so real capacity is a bit *higher* than what you measure.

**Safe for real players:** test rooms are private custom rooms, so nobody gets matched into them. Keep each run
at **60 s or less**. A fight lasts longer than that, so no test match finishes and nothing is saved to the
database. Avoid peak hours anyway, since a run that overloads the server lags real fights too.

## Before you start

Deploy the Dec 6 changes first (push `main`, let GitHub Actions deploy). Older images have a load test that
never starts a fight, and a join limit that stops it at 40 rooms a minute.

For comparison, on a desktop PC (Dec 6), 100 matches (200 players) for 30 s gave a median reply of 2.4 ms and
p95 8.0 ms, at about 0.2 KB/s per player on the wire.

## Steps

1. SSH in (Lightsail → instance → Connect using SSH), then go to the deploy folder:
   ```bash
   cd ~/asl
   ```
2. In a **second** SSH window, watch CPU and memory while the test runs:
   ```bash
   docker stats
   ```
3. Start small. 25 matches (50 players), 60 s:
   ```bash
   docker compose exec app node_modules/.bin/tsx loadtest.ts 25 2 60 ws://localhost:8787/ws
   ```
4. Then 50, then 100 matches (stop climbing if step 5 says it's struggling):
   ```bash
   docker compose exec app node_modules/.bin/tsx loadtest.ts 50 2 60 ws://localhost:8787/ws
   docker compose exec app node_modules/.bin/tsx loadtest.ts 100 2 60 ws://localhost:8787/ws
   ```
   2v2 instead (4 players a room): change the `2` to `4`.
5. Read the result. The test prints:
   - `reply time (sign -> state)`: **median under ~20 ms and p95 under ~50 ms is healthy.** Over ~100 ms,
     players will feel lag.
   - `Mbit/s out of the server`: compare with the plan's transfer (2 TB a month is about 6 Mbit/s nonstop).

   In `docker stats`, watch the **app** row. CPU near 200% means both cores are full. Memory near the 1 GB
   limit means it's time for the 2 GB plan.

## Optional: the server's own view

For CPU, event-loop lag and refused sockets, as the server sees them every 10 s, turn on stats. This
**restarts the game**, which kicks anyone playing, so do it when nobody is on:
```bash
echo STATS=1 >> .env && docker compose up -d app
docker compose logs -f app      # the "stats:" lines; loop lag p99 over ~50 ms = overloaded
```
Turn it off afterwards: remove the `STATS=1` line from `.env`, then `docker compose up -d app` again.

## What to send back

The three printed lines for each size you ran, plus the app's peak CPU and memory from `docker stats`.
