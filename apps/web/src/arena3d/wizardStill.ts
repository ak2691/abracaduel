// A wizard as a plain picture (Dec 12), for pages that show one without running any 3D: it's drawn once, saved as an
// image, and the graphics memory is freed. Each look is drawn once per visit.
import * as THREE from 'three'
import { ELEMS, WizardModel, type Look } from './wizardModel'
import { PALETTES, packLook } from './wizardLooks'
import type { BotModel, ModelId } from './botModels'

const W = 600 // wide enough for a spade or a ring of fire at the side
const H = 800
const DIST = 12
const VIEW = 4.9 // world height in the picture: the tallest hat fits
const MID = 2.2
/** How far each side turns toward the other team (radians; left side, then right side). */
export const TURN = { left: 0.38, right: -0.38 }

/** win: one hand high with its element lit above it, the other on the hip. lose: on its knees, head down. */
export type StillPose = 'stand' | 'win' | 'lose'
type Job = { who: Look | ModelId; turn: number; pose: StillPose; done: (url: string | null) => void }
const saved = new Map<string, Promise<string | null>>()
let jobs: Job[] = []

/** `who`: a player's look, or a bot. `turn`: which way it faces, in radians (above 0: to the picture's right).
 *  Null if this browser can't draw it. */
export function wizardStill(who: Look | ModelId, turn: number, pose: StillPose = 'stand'): Promise<string | null> {
  const key = `${typeof who === 'string' ? who : packLook(who)} ${turn} ${pose}`
  let p = saved.get(key)
  if (!p) {
    p = new Promise((done) => {
      jobs.push({ who, turn, pose, done })
      if (jobs.length === 1) setTimeout(() => void drawAll(), 0) // whoever else is in the room joins this batch
    })
    saved.set(key, p)
  }
  return p
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** Puts the model in its pose (its front is -z, its arms are 0 = its left, 1 = its right). Call after update(), then
 *  update() again: the arms follow on the next one. Returns the head's nod. */
function strike(m: WizardModel, pose: StillPose, raised: 0 | 1): number {
  for (const i of [0, 1] as const) {
    const s = i ? 1 : -1
    if (pose === 'win' && i === raised) {
      m.setArm(i, v(s * 0.92, 2.72, -0.3), v(s * 0.2, 1, -0.1), v(0, 0.1, -1))
      m.setPose(i, 'open')
    } else if (pose === 'win') {
      m.setArm(i, v(s * 0.66, 1.2, -0.3), v(-s, -0.45, -0.25), v(-s * 0.3, 0, 1))
      m.setPose(i, 'relaxed')
    } else if (pose === 'lose') {
      m.setArm(i, v(s * 0.5, 1.08, -0.62), v(s * 0.1, -1, -0.25), v(0, -0.2, 1))
      m.setPose(i, 'relaxed')
    } else {
      m.setArm(i, v(s * 0.72, 1.16, -0.16), v(s * 0.16, -1, -0.18), v(-s, 0.12, -0.14))
      m.setPose(i, 'relaxed')
    }
  }
  return pose === 'win' ? -0.16 : pose === 'lose' ? 0.5 : 0
}
/** How far a kneeling wizard sinks: the robe below the floor is cut off, so it spreads where the knees would be. */
const KNEEL = 0.72

async function drawAll() {
  const batch = jobs
  jobs = []
  // The bots are built from their own (big) file: only loaded when one is drawn.
  const makeBot = batch.some((j) => typeof j.who === 'string') ? (await import('./botModels')).makeBot : null
  let r: THREE.WebGLRenderer | null = null
  try {
    r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  } catch {
    /* no WebGL: names still show */
  }
  if (r) {
    r.setSize(W, H, false)
    const scene = new THREE.Scene()
    const sun = new THREE.DirectionalLight(0xffe6c8, 1.8)
    sun.position.set(3, 5, 7)
    scene.add(new THREE.HemisphereLight(0xd8d0ff, 0x4a3e50, 1.7), sun)
    const cam = new THREE.PerspectiveCamera((2 * Math.atan(VIEW / 2 / DIST) * 180) / Math.PI, W / H, 0.1, 50)
    cam.position.set(0, MID + 0.6, DIST)
    cam.lookAt(0, MID, 0)
    r.clippingPlanes = [new THREE.Plane(v(0, 1, 0), 0)]
    for (const j of batch) {
      const bot: BotModel | null = typeof j.who === 'string' ? makeBot!(j.who) : null
      const m = bot ? bot.model : new WizardModel(j.who as Look, 3)
      const size = bot && bot.top > 4.3 ? 4.3 / bot.top : 1 // the tallest bots are drawn smaller, to fit the picture
      const g = new THREE.Group()
      g.add(m.root)
      g.scale.setScalar(size)
      m.root.position.y = bot?.lift ?? 0
      g.rotation.y = Math.PI + j.turn
      const raised = j.turn > 0 ? 0 : 1 // the arm away from the other team, so it never crosses the hat's brim
      const nod = strike(m, j.pose, raised)
      if (j.pose === 'win') m.setCharge(bot ? bot.el : (ELEMS.find((e) => PALETTES[e][0] === (j.who as Look).main) ?? null), raised)
      const pose = () => (bot ? bot.update(1, 0.5) : m.update(1, 0.5))
      pose()
      pose()
      m.head.rotation.x += nod
      if (j.pose === 'lose') {
        g.position.y = -KNEEL * size
        g.rotation.order = 'YXZ'
        g.rotation.x = -0.16
      }
      scene.add(g)
      r.render(scene, cam)
      const blob = await new Promise<Blob | null>((ok) => r!.domElement.toBlob(ok, 'image/webp', 0.9))
      g.removeFromParent()
      if (bot) bot.dispose()
      else m.dispose()
      j.done(blob && URL.createObjectURL(blob))
    }
    r.dispose()
    r.forceContextLoss()
  } else for (const j of batch) j.done(null)
}
