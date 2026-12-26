# Training hand models

How to train a network that reads hand signs from MediaPipe's 21 points, and what wastes time. Written Dec 14, 2026,
after the Summoner signs failed on a real camera and were rebuilt. Background on each model, dataset and problem
letter is in `Recognition.md`.

**The main lesson:** the data was the problem, not the network. The same kind of small network went from missing 97%
of real fists to reading them all once its training hands came from real people.

## What went wrong the first time

The first Summoner model was trained on a hand drawn in code and posed into each sign. Its own test said about 100%,
because the test hands came from the same code. On real people's fists:

| | First model | Rebuilt |
|---|---|---|
| Real fists (ASL S) read as golem | 3% | 100% |
| Real fists read as "none" | 97% | 0% |

A high score on data you generated only shows that the model learned your generator.

## Steps that work

1. **Pick a sign the camera can tell apart.** Compare it with an open 5 (pen up and cancel in the game) and every other
   sign, including how people do it lazily. Hold it 20 times in a row too: if it's tiring, players will stop making it properly. If one thumb or one finger gap is the only difference, pick another sign.
2. **Track a photo of it before making any data.** Put it through `ml/check_signs.py` and look at the points. They
   often don't match what you see: a claw comes out as short fanned fingers with no hooks, and fingertips
   touching the thumb come out side by side.
3. **Start every sample from a real tracked hand.** In order of preference:
   - a real letter that already is the sign (fist = S/A/T/M/N, raven = L or D, pack = V)
   - real parts joined from the **same signer** (dragon = their I with the index finger from their D or L)
   - a real palm with its fingers bent, keeping that person's bone lengths (claw, and most of fairy)
4. **Vary what real people vary:** finger spread, thumb position, palm width, wrist tilt, a small turn of the hand.
   Add a mirrored copy of every sample, since the left hand signs when the right one draws.
5. **Build a "none" class from close calls:** other letters, an open 5, a 4, relaxed hands, and hands halfway between
   letters. Remove any halfway hands that land among the real signs.
6. **Test on people the model never saw** (ASL-HG signers P3 and P8), and on their **untouched real letters**.
7. **Run `check_signs.py`, train with 2 or 3 seeds, then try it on a live camera.** Only then is it done.

## Drawings too

The same rules hold for the spell-shape networks. Two mistakes to avoid:

- **The guide and the training data must show the same drawing.** Raven's guide said one thing and its data had another,
  so players who followed the guide were rejected about 70% of the time, while the model's own test said 99%.
- **Train on messy strokes.** Round the corners, stretch them wide and narrow, and move the corners around. Treat the
  wrong-count drawings the same way, or the model learns that messy means wrong.

## Don't

- **Don't train on a drawn or made-up skeleton.**
- **Don't trust one overall score.** Read every sign's row. Overall accuracy can rise while one sign breaks.
- **Don't count "best guess" as a pass.** The game acts at 75% (`CHARGE_PROB`), so score it there. Fairy could be the
  best guess and still never fire.
- **Don't use MediaPipe's depth for these signs.** It's a guess, and a webcam's is on a different scale from the photos'.
  With it, fairy fell to 49-74% on a reference picture. (The letter model does still use depth.)
- **Don't give two signs the same hand.** A claw whose thumb touches the index finger is fairy, so claw
  samples leave it out. ASL E sits between fist and fairy, so it's in neither.
- **Don't put look-alikes in "none".** ASL K is left out because it looks like a V with the thumb in between. A real
  sign filed under "none" teaches the model to reject it.
- **Don't flood the "none" class.** In the letter model, 17,000 rows of it dropped look-alike letters by 20-40 points.
  Cap it or give it less weight.
- **Don't mix coordinates.** Points must be in true pixel proportions (`trueShape()` in the app, `to_true()` in training),
  or the same hand changes shape between a phone and a laptop.
- **Don't train only as far as players should go.** Train past it. With tilts up to 32 degrees, one tester's real O hands
  all read as "none" at 40. Training up to 50 fixed it and cost the other signs nothing.
- **Don't reach for a bigger network first.** Look at the data, next to a tracked photo.
- **Don't keep retraining a sign that is too close to another.** Pack was a Vulcan split. With the thumb out it was one
  finger gap from an open 5, so the fix was a different sign.

## When a sign fails on a live camera

| What you see | Likely cause | Fix |
|---|---|---|
| Never read, though its test score is high | Training hands don't look like tracked ones | Compare them in `ml/preview/signs.png`, change the generator |
| Right, but too unsure | Missing variation, or "none" samples too close | Widen that sign's range, filter "none" further away |
| Works with one hand only | Not mirrored | Mirror the data, check both hands |
| Confused with another sign | The two sets overlap | Leave the in-between hands out of both |
| Fine in Python, wrong in the game | The code around the model | Check thresholds and the open-hand check |

Check the last one before retraining. A claw has its fingers out, so the game could take it for an open hand no matter
what the model said (`SpellPage.tsx` now skips the open-hand check for a sure claw).

## Commands

Run from `ml/`. The datasets are in `ml/data`, which isn't in git (sources are in `Recognition.md`).

```powershell
$env:SIGN_SEED=1; $env:SIGN_OUT="data/signs-test.json"; .venv/Scripts/python train_signs.py --cls summoner
.venv/Scripts/python check_signs.py data/signs-test.json wolf=claw.png fairy=tips.png
```

- `synth_summon_signs.py` makes the hands. This is the file to edit.
- `train_signs.py --cls summoner` trains (about 2 minutes on the GPU) and prints every sign for unseen people. Without
  `SIGN_OUT` it overwrites the game's model, so write to a test file and copy it over once it passes.
- `check_signs.py` scores photos as either hand, tilted wrists and an open 5, and draws the training hands.

**What to expect from a good model:** every sign 97% or better on unseen people, about 100% on real letters that match a
sign, an open 5 read as a sign about 0% of the time, 95% or better at a 40 degree tilt, and similar numbers on every seed.

## What these numbers don't prove

Claw and most of fairy are tested on posed hands, since no dataset has them, so their scores are optimistic. Real
recordings from several people would be the best next improvement. Until there are several people, use recordings for
testing only, because training on one person fits the model to them. The rebuilt model has **not been tested on a live
camera yet** (Dec 14).
