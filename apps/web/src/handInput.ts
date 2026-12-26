// Hand input for the fight screen: palm push/pull, hand shapes, which hand signs.
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import type { Handed } from './trackers'
import type { Hand } from './recognition'
import { getPushGrowth } from './settings'

const PUSH_EVEN = 0.6 // a push grows the palm's width and length each by at least this share of the push size
/** The palm, measured for push detection, in 3D (the tracker's depth estimate, on x's scale): its size
 *  (three edges: wrist, index knuckle, pinky knuckle), its width (knuckle to knuckle) and its length (wrist
 *  to middle knuckle). On screen alone, turning the hand edge-on shrinks it and turning back "grows" it. */
export type PalmSample = { t: number; s: number; w: number; l: number; o: number; y: number }
export function palmSample(h: NormalizedLandmark[], W: number, H: number, t: number): PalmSample {
  const e = (a: number, b: number) => Math.hypot((h[a].x - h[b].x) * W, (h[a].y - h[b].y) * H, (h[a].z - h[b].z) * W)
  // o: how far the fingers are out (each tip vs its knuckle, from the wrist), the same at any distance.
  const o = [[8, 5], [12, 9], [16, 13], [20, 17]].reduce((t, [tip, mcp]) => t + e(tip, 0) / Math.max(1e-6, e(mcp, 0)), 0) / 4
  return { t, s: (e(0, 5) + e(0, 17) + e(5, 17)) / 3, w: e(5, 17), l: e(0, 9), o, y: h[9].y * H }
}
// Nov 30: opening a letter into a 5 (fast) spreads the knuckles and read as a push. A real push keeps the hand's
// shape and only grows: the fingers' reach (o) must stay within SHAPE_STEADY across the window.
const SHAPE_STEADY = 0.1
const steady = (buf: PalmSample[]) => Math.max(...buf.map((x) => x.o)) / Math.min(...buf.map((x) => x.o)) <= 1 + SHAPE_STEADY
export const growth = (buf: PalmSample[], k: 's' | 'w' | 'l') => (buf.length > 1 ? buf[buf.length - 1][k] / Math.min(...buf.map((x) => x[k])) : 1)
/** A push: the palm grew by the chosen size within PUSH_WINDOW_MS, and evenly. Coming closer grows its
 *  width and its length together; a turn mostly changes one (side to side: the width; a tilt: the length). */
export function isPush(buf: PalmSample[]) {
  const g = getPushGrowth()
  const each = 1 + (g - 1) * PUSH_EVEN
  return growth(buf, 's') >= g && growth(buf, 'w') >= each && growth(buf, 'l') >= each && steady(buf)
}
/** An upward push (Arc): a push whose hand also rose by at least 45% of its palm length. */
export function isUpPush(buf: PalmSample[]) {
  if (buf.length < 2) return false
  return buf[0].y - buf[buf.length - 1].y >= 0.45 * buf[0].l
}
const DROP_LEVEL = 0.6 // a drop changes the palm's size by less than this share of a push
/** The hand dropped by at least 55% of its palm length (a fast throw), without also coming closer or
 *  going back: a hand often sinks while it pulls back or pushes, and those are other moves. */
export function isDropDown(buf: PalmSample[]) {
  if (buf.length < 2) return false
  const even = 1 + (getPushGrowth() - 1) * DROP_LEVEL
  const k = buf[buf.length - 1].s / buf[0].s
  return buf[buf.length - 1].y - buf[0].y >= 0.55 * buf[0].l && k < even && k > 1 / even
}
/** The hand rose by at least 55% of its palm length (a slow throw). */
export function isLiftUp(buf: PalmSample[]) {
  if (buf.length < 2) return false
  return buf[0].y - buf[buf.length - 1].y >= 0.55 * buf[0].l
}
/** A quick flick straight up or down at the same distance: picks which familiar makes room for a call. */
export function flick(buf: PalmSample[]): 'up' | 'down' | null {
  if (buf.length < 2) return null
  const even = 1 + (getPushGrowth() - 1) * DROP_LEVEL
  const k = buf[buf.length - 1].s / buf[0].s
  if (k >= even || k <= 1 / even) return null // coming closer or going back: a push or a pull on its way
  const dy = (buf[buf.length - 1].y - buf[0].y) / buf[0].l
  return dy >= 0.55 ? 'down' : dy <= -0.55 ? 'up' : null
}
/** A pull: a push backwards (the palm shrank by the same share, evenly). Starts a charge (combat.ts LOB_PULL_MS). */
export function isPull(buf: PalmSample[]) {
  if (buf.length < 2) return false
  const g = getPushGrowth()
  const each = 1 + (g - 1) * PUSH_EVEN
  const shrink = (k: 's' | 'w' | 'l') => Math.max(...buf.map((x) => x[k])) / buf[buf.length - 1][k]
  return shrink('s') >= g && shrink('w') >= each && shrink('l') >= each && steady(buf)
}
/** All four fingers out (each tip well past its knuckle, from the wrist). Push samples are only compared
 *  within one hand shape: opening a letter into a 5 spreads the knuckles and reads as the palm "growing". */
export function handOpen(h: NormalizedLandmark[], W: number, H: number) {
  const d = (a: number, b: number) => Math.hypot((h[a].x - h[b].x) * W, (h[a].y - h[b].y) * H, (h[a].z - h[b].z) * W)
  return [[8, 5], [12, 9], [16, 13], [20, 17]].every(([tip, mcp]) => d(tip, 0) > 1.45 * d(mcp, 0))
}

const THUMB_OUT = 0.75 // thumb tip this far from the middle knuckle (palm sizes) = out

const dist = (a: NormalizedLandmark, b: NormalizedLandmark) => Math.hypot(a.x - b.x, a.y - b.y)

/** Thumb noticeably out to the side (as in L): not drawing. Tip-to-middle-knuckle, in palm sizes. */
function thumbOut(lm: NormalizedLandmark[]) {
  return dist(lm[4], lm[9]) / (dist(lm[0], lm[9]) || 1) > THUMB_OUT
}

/** Pen-up: an open hand. Default: all five fingers up (a "5" is no letter, so it can't be mistaken
 *  for a sign). (`easy`, any second finger up, is no longer offered.) */
/** Dec 16: a closed fist, every fingertip curled in closer to the wrist than its middle joint (the thumb doesn't matter). */
export function isFist(lm: NormalizedLandmark[]) {
  const w = lm[0]
  return [8, 12, 16, 20].every((tip) => dist(w, lm[tip]) < dist(w, lm[tip - 2]))
}
export function isOpen(lm: NormalizedLandmark[], easy: boolean) {
  const w = lm[0]
  const up = (tip: number) => dist(w, lm[tip]) > dist(w, lm[tip - 2]) * 1.15
  if (easy) return thumbOut(lm) || [12, 16, 20].some(up)
  return thumbOut(lm) && [8, 12, 16, 20].every(up)
}
// Two hands: the drawing hand's index tip is the pen, always. The signing hand works the pen: while
// you're charged, holding an element letter (or C) is pen down, an open hand (all five up) is pen up and
// finishes the drawing. Anything in between keeps the pen as it was. Then push to throw.
export type Wrist = { x: number; y: number } | null
const HANDED_SURE = 0.75 // MediaPipe's left/right label is trusted from this score up
const HANDED_LEARN = 30 // clear frames used to learn MediaPipe's label convention (then it's fixed)
/** MediaPipe labels hands as if the image were mirrored. Ours isn't, so its "Left" should be the player's
 *  right hand, but rather than trust that, it's learned: whenever both hands are clearly apart and
 *  uncrossed (the player's right hand on the left of the frame), each label is checked against its side. */
const handedVotes = { flipped: 0, straight: 0 }
/** Forgets the learned convention, so the next clear frames teach it again. For when the hands are about to come up
 *  uncrossed: the camera starting, or the drawing hand changing. Hands crossed while it was being learned would
 *  otherwise stay swapped until the page is reloaded. */
export function resetHandedness() {
  handedVotes.flipped = handedVotes.straight = 0
}
const playerHandOf = (label: 'Left' | 'Right'): Hand => {
  const flipped = handedVotes.flipped >= handedVotes.straight
  return (label === 'Left') === flipped ? 'right' : 'left'
}
/** Which hand signs and which draws. The hand you set to draw always draws: MediaPipe says which hand is
 *  which (its left/right label). Only when it isn't sure (hands crossing, overlapping) does each hand keep
 *  its role by following where it was last frame; the next clear frame puts any mix-up right again.
 *  The video isn't mirrored, so the player's right hand is on the left of the frame (smaller x). */
export function splitHands(hands: NormalizedLandmark[][], handed: Handed[], signHand: Hand, prev: { sign: Wrist; draw: Wrist }) {
  const signLeftInFrame = signHand === 'right'
  const sure = (i: number) => (handed[i]?.label && handed[i].score >= HANDED_SURE ? handed[i].label : null)
  // Two "hands" on top of each other are one hand found twice (a ghost after a blur): keep the surer one.
  if (hands.length >= 2) {
    const c = (h: NormalizedLandmark[]) => ({ x: (h[0].x + h[9].x) / 2, y: (h[0].y + h[9].y) / 2 })
    const [p, q] = [c(hands[0]), c(hands[1])]
    const palm = Math.hypot(hands[0][0].x - hands[0][9].x, hands[0][0].y - hands[0][9].y)
    if (Math.hypot(p.x - q.x, p.y - q.y) < 0.6 * palm) {
      const keep = (handed[1]?.score ?? 0) > (handed[0]?.score ?? 0) ? 1 : 0
      hands = [hands[keep]]
      handed = [handed[keep]]
    }
  }
  if (hands.length >= 2) {
    const [ia, ib] = [0, 1].sort((p, q) => hands[p][0].x - hands[q][0].x) // ia: left of the frame
    const [a, b] = [hands[ia], hands[ib]]
    const la = sure(ia)
    const lb = sure(ib)
    // Learn the label convention from the first clear frames (hands well apart, labels disagree), then
    // keep it: crossing your hands to aim later can't unlearn it. Hands start uncrossed, so the hand on
    // the frame's left is the player's right.
    if (la && lb && la !== lb && b[0].x - a[0].x > 0.25 && handedVotes.flipped + handedVotes.straight < HANDED_LEARN) {
      if (la === 'Left') handedVotes.flipped++
      else handedVotes.straight++
    }
    if (la && lb && la !== lb) return playerHandOf(la) === signHand ? { sign: a, draw: b } : { sign: b, draw: a }
    if (la && !lb) return playerHandOf(la) === signHand ? { sign: a, draw: b } : { sign: b, draw: a }
    if (lb && !la) return playerHandOf(lb) === signHand ? { sign: b, draw: a } : { sign: a, draw: b }
    // Not sure which is which: follow where each hand was last frame.
    if (prev.sign && prev.draw) {
      const d = (h: NormalizedLandmark[], w: { x: number; y: number }) => Math.hypot(h[0].x - w.x, h[0].y - w.y)
      return d(a, prev.sign) + d(b, prev.draw) <= d(b, prev.sign) + d(a, prev.draw) ? { sign: a, draw: b } : { sign: b, draw: a }
    }
    return signLeftInFrame ? { sign: a, draw: b } : { sign: b, draw: a }
  }
  if (hands.length === 0) return { sign: null, draw: null }
  const h = hands[0]
  const l = sure(0)
  if (l) return playerHandOf(l) === signHand ? { sign: h, draw: null } : { sign: null, draw: h }
  const near = (w: Wrist) => (w ? Math.hypot(w.x - h[0].x, w.y - h[0].y) : Infinity)
  const ds = near(prev.sign)
  const dd = near(prev.draw)
  const isSign = Math.min(ds, dd) < 0.25 ? ds <= dd : signLeftInFrame === h[0].x < 0.5
  return isSign ? { sign: h, draw: null } : { sign: null, draw: h }
}
