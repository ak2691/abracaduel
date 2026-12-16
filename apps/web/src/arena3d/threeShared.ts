import * as THREE from 'three'

/** Create an HTMLCanvasElement or OffscreenCanvas (safe inside renderWorker.ts). */
export function mkCanvas(w = 1, h = 1): HTMLCanvasElement {
  const c = (typeof document === 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas')) as HTMLCanvasElement
  c.width = w
  c.height = h
  return c
}

/** Shared 4-step toon gradient ramp (used by wizardModel.ts and arenaMaps.ts). */
export const TOON_RAMP = (() => {
  const d = new Uint8Array([92, 92, 92, 255, 162, 162, 162, 255, 224, 224, 224, 255, 255, 255, 255, 255])
  const t = new THREE.DataTexture(d, 4, 1)
  t.minFilter = THREE.NearestFilter
  t.magFilter = THREE.NearestFilter
  t.userData.cached = true
  t.needsUpdate = true
  return t
})()
