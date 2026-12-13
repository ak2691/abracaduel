// Seamless, organically sculpted cartoon mage glove (Surface Nets over a smooth-union SDF + GPU SkinnedMesh).
// Built ONCE at module load (~10 ms) and shared by every wizard:
// - Single watertight mesh from wrist through tapered palm, thenar thumb pad, webbed knuckles, and 5 tapered digits
//   (zero blocky box palm, zero "sausages slapped onto a palm", smooth analytic SDF normals).
// - Lightweight 11-bone rig (palm + 2 joints per digit) for smooth easing between relaxed, open, and point poses.
import * as THREE from 'three'

export type HandPose = 'relaxed' | 'open' | 'point'

type Vec3 = [number, number, number]
type DigitSpec = {
  base: Vec3
  mid: Vec3
  tip: Vec3
  rBase: number
  rMid: number
  rTip: number
  isThumb?: boolean
}

// Canonical RIGHT hand (+x = thumb side, +y = toward fingertips, +z = out of palm).
// Fingers are slightly fanned open in the bind pose so adjacent fingers stay cleanly separated while
// smooth-union (smin) with the palm sculpts natural knuckle fillets and thumb webbing.
const DIGITS_R: DigitSpec[] = [
  // Index
  { base: [0.25, 0.83, 0.01], mid: [0.29, 1.2, 0.03], tip: [0.32, 1.52, 0.07], rBase: 0.102, rMid: 0.088, rTip: 0.076 },
  // Middle
  { base: [0.07, 0.88, 0.0], mid: [0.08, 1.28, 0.02], tip: [0.085, 1.63, 0.06], rBase: 0.104, rMid: 0.09, rTip: 0.078 },
  // Ring
  { base: [-0.11, 0.84, 0.01], mid: [-0.13, 1.21, 0.03], tip: [-0.15, 1.53, 0.07], rBase: 0.098, rMid: 0.085, rTip: 0.074 },
  // Pinky
  { base: [-0.27, 0.74, 0.02], mid: [-0.33, 1.03, 0.04], tip: [-0.37, 1.29, 0.08], rBase: 0.088, rMid: 0.076, rTip: 0.066 },
  // Thumb (only proximal + distal phalanges protrude past the palm's thenar mound!)
  { base: [0.32, 0.42, 0.1], mid: [0.51, 0.64, 0.19], tip: [0.58, 0.87, 0.28], rBase: 0.125, rMid: 0.105, rTip: 0.09, isThumb: true },
]

// ---------- SDF math ----------
function sdTaper(px: number, py: number, pz: number, a: Vec3, b: Vec3, ra: number, rb: number): number {
  const pax = px - a[0]
  const pay = py - a[1]
  const paz = pz - a[2]
  const bax = b[0] - a[0]
  const bay = b[1] - a[1]
  const baz = b[2] - a[2]
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz)))
  const dx = pax - bax * h
  const dy = pay - bay * h
  const dz = paz - baz * h
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h)
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/** Evaluates the canonical right-hand glove SDF at (x, y, z). Negative = inside. */
function sdfRightHand(x: number, y: number, z: number): number {
  // Compact rounded wrist root seated cleanly inside the wrist joint so bending the wrist never pokes out behind the cuff.
  let palm = sdTaper(x, y, z, [0, -0.02, 0], [0, 0.18, 0], 0.23, 0.24)

  // 4 smoothly merged metacarpal volumes form an organic tapered palm wedge with an arched knuckle line.
  const m0 = sdTaper(x, y, z, [0.11, 0.16, 0.0], [0.24, 0.78, 0.01], 0.16, 0.145)
  const m1 = sdTaper(x, y, z, [0.02, 0.16, -0.015], [0.07, 0.83, -0.005], 0.168, 0.148)
  const m2 = sdTaper(x, y, z, [-0.07, 0.16, -0.01], [-0.1, 0.79, 0.0], 0.162, 0.142)
  const m3 = sdTaper(x, y, z, [-0.14, 0.16, 0.015], [-0.25, 0.7, 0.02], 0.155, 0.132)
  palm = smin(palm, m0, 0.13)
  palm = smin(palm, m1, 0.13)
  palm = smin(palm, m2, 0.13)
  palm = smin(palm, m3, 0.13)

  // Thenar eminence (fleshy teardrop thumb mound on the radial palm side).
  const thenar = sdTaper(x, y, z, [0.13, 0.16, 0.05], [0.31, 0.43, 0.1], 0.168, 0.148)
  palm = smin(palm, thenar, 0.13)

  // Hard min across the 4 fingers keeps crisp separation between adjacent fingers;
  // smooth-union with the palm creates natural webbed knuckle fillets!
  let fingers = 1e9
  for (let i = 0; i < 4; i++) {
    const d = DIGITS_R[i]
    const seg1 = sdTaper(x, y, z, d.base, d.mid, d.rBase, d.rMid)
    const seg2 = sdTaper(x, y, z, d.mid, d.tip, d.rMid, d.rTip)
    const df = smin(seg1, seg2, 0.04)
    if (df < fingers) fingers = df
  }
  let hand = smin(palm, fingers, 0.085)

  // Thumb: smooth-unioned into the palm/thenar pad to sculpt a natural thumb web.
  const th = DIGITS_R[4]
  const t1 = sdTaper(x, y, z, th.base, th.mid, th.rBase, th.rMid)
  const t2 = sdTaper(x, y, z, th.mid, th.tip, th.rMid, th.rTip)
  const thumb = smin(t1, t2, 0.05)
  hand = smin(hand, thumb, 0.095)

  return hand
}

function sdfNormal(x: number, y: number, z: number, side: 1 | -1): Vec3 {
  const e = 0.004
  const rx = x * side
  const gx = (sdfRightHand(rx + e, y, z) - sdfRightHand(rx - e, y, z)) * side
  const gy = sdfRightHand(rx, y + e, z) - sdfRightHand(rx, y - e, z)
  const gz = sdfRightHand(rx, y, z + e) - sdfRightHand(rx, y, z - e)
  const l = Math.hypot(gx, gy, gz) || 1
  return [gx / l, gy / l, gz / l]
}

// ---------- Surface Nets mesher ----------
const EDGE_CORNERS: [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
]
const CORNER_OFF: Vec3[] = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
]

function buildGloveGeo(side: 1 | -1): THREE.BufferGeometry {
  // Bounds cover the entire hand (mirrored cleanly in x for left hand).
  const minX = side === 1 ? -0.52 : -0.74
  const maxX = side === 1 ? 0.74 : 0.52
  const minY = -0.26
  const maxY = 1.76
  const minZ = -0.28
  const maxZ = 0.44
  const h = 0.044

  const nx = Math.ceil((maxX - minX) / h) + 1
  const ny = Math.ceil((maxY - minY) / h) + 1
  const nz = Math.ceil((maxZ - minZ) / h) + 1
  const strideY = nx
  const strideZ = nx * ny
  const field = new Float32Array(nx * ny * nz)

  for (let k = 0; k < nz; k++) {
    const z = minZ + k * h
    for (let j = 0; j < ny; j++) {
      const y = minY + j * h
      const base = k * strideZ + j * strideY
      for (let i = 0; i < nx; i++) {
        const x = minX + i * h
        field[base + i] = sdfRightHand(x * side, y, z)
      }
    }
  }

  // Create one vertex per surface-crossing cell at the average of its edge crossings, then project onto sdf=0.
  const cellVert = new Int32Array(nx * ny * nz).fill(-1)
  const verts: number[] = []
  const norms: number[] = []
  const vals = new Float32Array(8)

  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const c0 = k * strideZ + j * strideY + i
        vals[0] = field[c0]
        vals[1] = field[c0 + 1]
        vals[2] = field[c0 + strideY]
        vals[3] = field[c0 + strideY + 1]
        vals[4] = field[c0 + strideZ]
        vals[5] = field[c0 + strideZ + 1]
        vals[6] = field[c0 + strideZ + strideY]
        vals[7] = field[c0 + strideZ + strideY + 1]

        let mask = 0
        for (let b = 0; b < 8; b++) if (vals[b] < 0) mask |= 1 << b
        if (mask === 0 || mask === 255) continue

        let sx = 0
        let sy = 0
        let sz = 0
        let count = 0
        for (const [a, b] of EDGE_CORNERS) {
          const va = vals[a]
          const vb = vals[b]
          if ((va < 0) === (vb < 0)) continue
          const t = va / (va - vb)
          const ca = CORNER_OFF[a]
          const cb = CORNER_OFF[b]
          sx += ca[0] + (cb[0] - ca[0]) * t
          sy += ca[1] + (cb[1] - ca[1]) * t
          sz += ca[2] + (cb[2] - ca[2]) * t
          count++
        }
        let vx = minX + (i + sx / count) * h
        let vy = minY + (j + sy / count) * h
        let vz = minZ + (k + sz / count) * h

        // Project 1 Newton step onto the exact zero level-set for silky smooth geometry.
        const d0 = sdfRightHand(vx * side, vy, vz)
        const n0 = sdfNormal(vx, vy, vz, side)
        vx -= d0 * n0[0]
        vy -= d0 * n0[1]
        vz -= d0 * n0[2]
        const n1 = sdfNormal(vx, vy, vz, side)

        cellVert[c0] = verts.length / 3
        verts.push(vx, vy, vz)
        norms.push(n1[0], n1[1], n1[2])
      }
    }
  }

  // Emit quads across every sign-changing grid edge.
  const indices: number[] = []
  const emitQuad = (v0: number, v1: number, v2: number, v3: number, flip: boolean) => {
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return
    if (flip) indices.push(v0, v3, v2, v0, v2, v1)
    else indices.push(v0, v1, v2, v0, v2, v3)
  }

  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const c = k * strideZ + j * strideY + i
        const v = field[c] < 0
        // Edge along +x
        if (v !== field[c + 1] < 0) {
          emitQuad(
            cellVert[c - strideY - strideZ],
            cellVert[c - strideZ],
            cellVert[c],
            cellVert[c - strideY],
            !v,
          )
        }
        // Edge along +y
        if (v !== field[c + strideY] < 0) {
          emitQuad(
            cellVert[c - 1 - strideZ],
            cellVert[c - 1],
            cellVert[c],
            cellVert[c - strideZ],
            !v,
          )
        }
        // Edge along +z
        if (v !== field[c + strideZ] < 0) {
          emitQuad(
            cellVert[c - 1 - strideY],
            cellVert[c - strideY],
            cellVert[c],
            cellVert[c - 1],
            !v,
          )
        }
      }
    }
  }

  // Compute smooth skinning weights for the 11-bone skeleton (0=palm, 1+2*d=proximal, 2+2*d=distal).
  const nVerts = verts.length / 3
  const skinIndices = new Uint16Array(nVerts * 4)
  const skinWeights = new Float32Array(nVerts * 4)
  const ss = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }

  for (let vi = 0; vi < nVerts; vi++) {
    const rx = verts[vi * 3] * side
    const py = verts[vi * 3 + 1]
    const pz = verts[vi * 3 + 2]

    // Find closest digit chain.
    let bestD = -1
    let bestDist = 1e9
    for (let d = 0; d < DIGITS_R.length; d++) {
      const sp = DIGITS_R[d]
      const dist = Math.min(sdTaper(rx, py, pz, sp.base, sp.mid, sp.rBase, sp.rMid), sdTaper(rx, py, pz, sp.mid, sp.tip, sp.rMid, sp.rTip))
      if (dist < bestDist) {
        bestDist = dist
        bestD = d
      }
    }

    let wPalm = 1
    let wProx = 0
    let wDist = 0
    let bProx = 0
    let bDist = 0

    if (bestD >= 0 && bestDist < 0.14) {
      const sp = DIGITS_R[bestD]
      // Project onto proximal axis (base -> mid) to blend smoothly across the knuckle fillet and mid-joint.
      const bx = sp.mid[0] - sp.base[0]
      const by = sp.mid[1] - sp.base[1]
      const bz = sp.mid[2] - sp.base[2]
      const len = Math.hypot(bx, by, bz)
      const proj = ((rx - sp.base[0]) * bx + (py - sp.base[1]) * by + (pz - sp.base[2]) * bz) / len
      const wDigit = ss(-0.08, 0.12, proj) * (1 - ss(0.06, 0.14, bestDist))
      const wTip = ss(len * 0.72, len * 1.18, proj)
      wPalm = 1 - wDigit
      wProx = wDigit * (1 - wTip)
      wDist = wDigit * wTip
      bProx = 1 + bestD * 2
      bDist = 2 + bestD * 2
    }

    const sum = wPalm + wProx + wDist || 1
    skinIndices[vi * 4] = 0
    skinIndices[vi * 4 + 1] = bProx
    skinIndices[vi * 4 + 2] = bDist
    skinIndices[vi * 4 + 3] = 0
    skinWeights[vi * 4] = wPalm / sum
    skinWeights[vi * 4 + 1] = wProx / sum
    skinWeights[vi * 4 + 2] = wDist / sum
    skinWeights[vi * 4 + 3] = 0
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3))
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4))
  geo.setIndex(indices)
  return geo
}

/** Mirrors the right-hand glove across X (flips positions, normals, and triangle winding) instead of re-meshing the SDF. */
function mirrorGloveGeo(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = src.clone()
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const norm = geo.getAttribute('normal') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, -pos.getX(i))
    norm.setX(i, -norm.getX(i))
  }
  const idx = geo.getIndex()
  if (idx) {
    const arr = idx.array as Uint16Array | Uint32Array
    for (let i = 0; i < arr.length; i += 3) {
      const t = arr[i + 1]
      arr[i + 1] = arr[i + 2]
      arr[i + 2] = t
    }
  }
  return geo
}

// Built lazily once and shared by every wizard instance.
let cachedR: THREE.BufferGeometry | null = null
let cachedL: THREE.BufferGeometry | null = null
const gloveGeo = (side: 1 | -1) => (side === 1 ? (cachedR ??= buildGloveGeo(1)) : (cachedL ??= mirrorGloveGeo((cachedR ??= buildGloveGeo(1)))))

// ---------- Pose definitions (relative bone rotations from the neutral open bind pose) ----------
type DigitAngles = { prox: number; dist: number; spread?: number }
type RigPose = { fingers: [DigitAngles, DigitAngles, DigitAngles, DigitAngles]; thumbIn: number; thumbBend: number }

const POSES: Record<HandPose, RigPose> = {
  // Natural softly curled cartoon glove at rest.
  relaxed: {
    fingers: [
      { prox: 0.42, dist: 0.48, spread: -0.04 },
      { prox: 0.5, dist: 0.55, spread: 0.0 },
      { prox: 0.58, dist: 0.6, spread: 0.03 },
      { prox: 0.65, dist: 0.62, spread: 0.06 },
    ],
    thumbIn: 0.32,
    thumbBend: 0.3,
  },
  // Open, gently cupped palm for holding a floating elemental charge or pushing.
  open: {
    fingers: [
      { prox: 0.14, dist: 0.16, spread: 0.05 },
      { prox: 0.16, dist: 0.18, spread: 0.01 },
      { prox: 0.2, dist: 0.2, spread: -0.02 },
      { prox: 0.24, dist: 0.22, spread: -0.06 },
    ],
    thumbIn: 0.1,
    thumbBend: 0.16,
  },
  // Crisp upward/forward drawing pointer: index straight, middle/ring/pinky tucked cleanly into palm.
  point: {
    fingers: [
      { prox: -0.05, dist: -0.04, spread: -0.02 },
      { prox: 1.25, dist: 1.15, spread: 0.02 },
      { prox: 1.32, dist: 1.18, spread: 0.04 },
      { prox: 1.32, dist: 1.15, spread: 0.06 },
    ],
    thumbIn: 0.62,
    thumbBend: 0.48,
  },
}

export type SculptedGlove = {
  mesh: THREE.SkinnedMesh
  /** Smoothly eases the glove skeleton toward `pose`. Call once per frame with dt (0 = snap). */
  setPose(pose: HandPose, dt: number): void
}

/** Creates a skinned seamless cartoon glove mesh for `side` (+1 right, -1 left). Caller adds `mesh` to a hand root. */
export function createSculptedGlove(side: 1 | -1, material: THREE.Material): SculptedGlove {
  const geo = gloveGeo(side)
  const bones: THREE.Bone[] = []
  const palm = new THREE.Bone()
  bones.push(palm)

  const proxBones: THREE.Bone[] = []
  const distBones: THREE.Bone[] = []
  for (const sp of DIGITS_R) {
    const p = new THREE.Bone()
    p.position.set(sp.base[0] * side, sp.base[1], sp.base[2])
    palm.add(p)
    const d = new THREE.Bone()
    d.position.set((sp.mid[0] - sp.base[0]) * side, sp.mid[1] - sp.base[1], sp.mid[2] - sp.base[2])
    p.add(d)
    bones.push(p, d)
    proxBones.push(p)
    distBones.push(d)
  }

  const mesh = new THREE.SkinnedMesh(geo, material)
  mesh.add(palm)
  mesh.bind(new THREE.Skeleton(bones))
  mesh.frustumCulled = false

  // Track current smoothed angles.
  const curProx = [0, 0, 0, 0]
  const curDist = [0, 0, 0, 0]
  const curSpread = [0, 0, 0, 0]
  let curThumbIn = 0
  let curThumbBend = 0

  const setPose = (pose: HandPose, dt: number) => {
    const target = POSES[pose]
    const k = dt > 0 ? Math.min(1, dt * 12) : 1
    for (let i = 0; i < 4; i++) {
      curProx[i] += (target.fingers[i].prox - curProx[i]) * k
      curDist[i] += (target.fingers[i].dist - curDist[i]) * k
      curSpread[i] += ((target.fingers[i].spread ?? 0) - curSpread[i]) * k
      proxBones[i].rotation.set(curProx[i], 0, -side * curSpread[i])
      distBones[i].rotation.set(curDist[i], 0, 0)
    }
    curThumbIn += (target.thumbIn - curThumbIn) * k
    curThumbBend += (target.thumbBend - curThumbBend) * k
    // Thumb opposes gently inward across the palm (+z and toward center -x*side).
    proxBones[4].rotation.set(curThumbIn * 0.65, side * -curThumbIn * 0.45, side * curThumbIn * 0.55)
    distBones[4].rotation.set(curThumbBend * 0.55, 0, side * curThumbBend * 0.45)
  }
  setPose('relaxed', 0)
  return { mesh, setPose }
}
