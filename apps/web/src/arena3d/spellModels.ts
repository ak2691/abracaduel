// The spell models made in Blender (blender/build_spells.py): one file, loaded once and shared by every fight.
// Solid things (rocks, the skull, the sword) are plain geometry. The reaper and the phoenix have a skeleton and
// baked animations, which effects play by setting the time themselves, so they always land exactly on the bolt.
// No textures: each model's paint and shadows are vertex colours, and a colour's alpha is how much that spot glows.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import url from './spellModels.glb?url'

const SOLIDS = ['meteor', 'slab0', 'slab1', 'slab2', 'volcano', 'gravestone', 'greatsword', 'wave', 'skull', 'jaw', 'hexbomb', 'crystal', 'glob', 'crescent', 'clock', 'clockhand', 'shackle'] as const
export type SolidName = (typeof SOLIDS)[number]
export type RigName = 'reaper' | 'phoenix'
/** The bones each clip moves. Blender writes every bone into every clip; kept apart, two clips can play at once. */
const NECK = /^(neck|head|jaw)/
const CLIPS: Record<RigName, Record<string, (bone: string) => boolean>> = {
  reaper: { lift: () => true, swing: () => true },
  phoenix: { flap: (b) => !NECK.test(b), spit: (b) => NECK.test(b) },
}

/** Each model's geometry. These exist from the start, empty until the file is in, so effects can use them right away. */
export const SOLID = Object.fromEntries(SOLIDS.map((n) => [n, new THREE.BufferGeometry()])) as Record<SolidName, THREE.BufferGeometry>
const rigs: Partial<Record<RigName, { root: THREE.Object3D; clips: THREE.AnimationClip[] }>> = {}

let ready = false
export const modelsReady = () => ready
async function load() {
  const gltf = await new GLTFLoader().loadAsync(url)
  for (const n of SOLIDS) {
    const g = (gltf.scene.getObjectByName(n) as THREE.Mesh).geometry
    // The wave's second shape goes in as a plain attribute: its own shader blends the two.
    const crash = g.morphAttributes.position?.[0]
    if (crash) g.setAttribute('aCrash', crash)
    g.morphAttributes = {}
    SOLID[n].copy(g)
  }
  for (const [name, clips] of Object.entries(CLIPS) as [RigName, (typeof CLIPS)[RigName]][]) {
    rigs[name] = {
      root: gltf.scene.getObjectByName(name)!,
      clips: Object.entries(clips).map(([c, keeps]) => {
        const clip = gltf.animations.find((a) => a.name === c)!.clone()
        clip.tracks = clip.tracks.filter((t) => keeps(t.name))
        return clip
      }),
    }
  }
  ready = true
}
/** Resolves once the models are in. A failed download is tried again; effects still play without them (particles, hits). */
export const whenModels: Promise<void> = load().catch(() => new Promise((r) => setTimeout(r, 3000)).then(load)).catch(() => console.warn('Spell models did not load'))

export class Rig {
  root = new THREE.Group()
  private bones = new Map<string, THREE.Object3D>()
  private mixer: THREE.AnimationMixer | null = null
  private actions = new Map<string, THREE.AnimationAction>()
  private meshes: THREE.SkinnedMesh[] = []
  constructor(name: RigName, mat: THREE.Material) {
    const src = rigs[name]
    if (!src) return
    const body = clone(src.root)
    body.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bones.set(o.name, o)
      const m = o as THREE.SkinnedMesh
      if (!m.isSkinnedMesh) return
      m.material = mat
      m.frustumCulled = false // its box is the rest pose's
      this.meshes.push(m)
    })
    this.root.add(body)
    this.mixer = new THREE.AnimationMixer(body)
    for (const c of src.clips) this.actions.set(c.name, this.mixer.clipAction(c))
  }
  /** Pose it: each clip at an exact time (seconds). Clips not named are off. */
  pose(at: Record<string, number>) {
    for (const [name, a] of this.actions) {
      const t = at[name]
      if (t === undefined) {
        a.stop()
        continue
      }
      if (!a.isRunning()) a.play()
      a.time = Math.max(0, Math.min(a.getClip().duration, t))
    }
    this.mixer?.update(0)
  }
  /** A bone's place in the space `root` sits in. Call after the root has moved this frame. */
  boneAt(name: string, out: THREE.Vector3) {
    const b = this.bones.get(name)
    if (!b) return out.copy(this.root.position)
    this.root.updateMatrixWorld(true)
    out.setFromMatrixPosition(b.matrixWorld)
    return this.root.parent ? this.root.parent.worldToLocal(out) : out
  }
  dispose() {
    this.mixer?.stopAllAction()
    for (const m of this.meshes) m.skeleton.dispose()
    this.root.removeFromParent()
  }
}

/** Painted models: lit by the map, lifted a little so they read on dark ones, with the glowing spots added on top. */
function painted(o: { glow: number; lift: number; flat?: boolean; double?: boolean; rough?: number }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.85, flatShading: !!o.flat, side: o.double ? THREE.DoubleSide : THREE.FrontSide })
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += vColor.rgb * (${o.lift.toFixed(2)} + vColor.a * ${o.glow.toFixed(2)});`,
    )
  }
  m.customProgramCacheKey = () => `painted${o.glow}/${o.lift}`
  return m
}
export const PAINTED = {
  hot: painted({ glow: 1.6, lift: 0.25 }), // meteor, volcano
  rock: painted({ glow: 0, lift: 0.22, flat: true }),
  stone: painted({ glow: 1.3, lift: 0.2 }),
  bone: painted({ glow: 0, lift: 0.18 }),
  steel: painted({ glow: 1.4, lift: 0.35, rough: 0.4 }),
  cloth: painted({ glow: 0.8, lift: 0.5, double: true, rough: 1 }),
  gem: painted({ glow: 1.3, lift: 0.45, flat: true, rough: 0.25 }), // Dec 16: the Enchanter's pieces
  ooze: painted({ glow: 1.1, lift: 0.3, rough: 0.3 }),
  iron: painted({ glow: 1.8, lift: 0.3, rough: 0.5 }),
}

/** The phoenix: feathers that glow from inside, with heat running out along them and their tips burning away. */
export function phoenixMat(uTime: { value: number }, noise: string) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })
  m.defines = { ...m.defines, USE_UV: '' }
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${noise}\nuniform float uTime;`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float feather = 1.0 - vUv.y; // (glTF flips v)
        float n = n3(vec3(vUv.x * 7.0 - uTime * 4.0, vViewPosition.xy * 5.0));
        if (feather > 0.5 && vUv.x + (n - 0.5) * 0.3 > 0.96) discard;
        float heat = feather * smoothstep(0.55, 0.9, n) * (0.3 + vUv.x);
        totalEmissiveRadiance += vColor.rgb * (0.75 + vColor.a * 0.5 + heat * 0.8) + feather * smoothstep(0.82, 0.95, vUv.x) * vec3(0.9, 0.35, 0.05);`,
      )
  }
  m.customProgramCacheKey = () => 'phoenix'
  return m
}
