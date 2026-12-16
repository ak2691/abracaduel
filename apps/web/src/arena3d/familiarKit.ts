// The familiars' Blender models (blender/build_familiars.py): shapes, skeletons and clips in one .glb. Painted like the
// spell models: vertex colours, no textures, and a colour's alpha is how much that spot glows. Fetched only once a
// Summoner is in the fight.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { SUMMON_CHARGES, type FamiliarId } from '../classes'
import url from './familiarModels.glb?url'

export const FAMILIARS: FamiliarId[] = ['wolf', 'dragon', 'golem', 'fairy', 'raven']

export interface Kit {
  root: THREE.Object3D // the skeleton and its mesh, front +z
  clips: { idle: THREE.AnimationClip; attack: THREE.AnimationClip }
}
const kits: Partial<Record<FamiliarId, Kit>> = {}
/** Loose pieces for attacks. These exist from the start, empty until the file is in. */
export const PIECE = { fangs: new THREE.BufferGeometry(), quill: new THREE.BufferGeometry() }

async function load() {
  const gltf = await new GLTFLoader().loadAsync(url)
  for (const [name, geo] of Object.entries(PIECE)) geo.copy((gltf.scene.getObjectByName(name) as THREE.Mesh).geometry)
  for (const id of FAMILIARS) {
    const clip = (c: string) => gltf.animations.find((a) => a.name === `${id}_${c}`)!
    kits[id] = { root: gltf.scene.getObjectByName(id)!, clips: { idle: clip('idle'), attack: clip('attack') } }
  }
}
let loading: Promise<void> | null = null
/** Starts the download (once). A failed one is tried again; the fight plays on without them meanwhile. */
export function needFamiliars(): Promise<void> {
  loading ??= load()
    .catch(() => new Promise((r) => setTimeout(r, 3000)).then(load))
    .catch(() => console.warn('Familiar models did not load'))
  return loading
}
export const kitOf = (id: FamiliarId) => kits[id]

/** One familiar's skin. `show`: how much of it is here (0..1); it appears from the ground up, its edge burning in its
 *  own colour, and leaves the same way. */
export interface FamiliarSkin {
  mat: THREE.MeshStandardMaterial
  show: { value: number }
}
/** How far each is lifted off its shadows, so it reads on dark maps (the spell models do the same). */
const LIFT: Record<FamiliarId, number> = { wolf: 0.3, dragon: 0.4, golem: 0.38, fairy: 0.4, raven: 0.6 }
export function familiarSkin(id: FamiliarId): FamiliarSkin {
  // The golem is cut stone, flat-faced like the Earth spells' rocks.
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: id === 'golem', side: id === 'golem' ? THREE.FrontSide : THREE.DoubleSide, emissive: 0xffffff })
  const show = { value: 1 }
  const lift = { value: LIFT[id] }
  const edge = { value: new THREE.Color(SUMMON_CHARGES[id].color) }
  mat.onBeforeCompile = (s) => {
    s.uniforms.uShow = show
    s.uniforms.uEdge = edge
    s.uniforms.uLift = lift
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', 'vAt = transformed;\n#include <project_vertex>')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float uShow, uLift; uniform vec3 uEdge;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float gone = -1.0;
        if (uShow < 1.0) {
          gone = vAt.y * 0.4 + 0.09 * (sin(vAt.x * 23.0 + vAt.y * 9.0) + sin(vAt.z * 19.0 - vAt.y * 13.0) + 2.0) - uShow * 1.35;
          if (gone > 0.0) discard;
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance = vColor.rgb * (uLift + vColor.a * 1.2 * emissive.r) + (gone > -0.05 ? uEdge * 1.3 : vec3(0.0));`,
      )
  }
  mat.customProgramCacheKey = () => 'familiar'
  return { mat, show }
}
