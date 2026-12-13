// The Bots page's live view (Dec 12): the picked bot's own model standing in the arena, up close, beside the list.
// It only exists while the page is open, and frees its graphics memory when it closes.
import { memo, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { buildArena } from './arena3d/arenaMaps'
import { makeBot, type BotModel } from './arena3d/botModels'
import type { Difficulty } from './battle'

const FOV = 30

export const BotStage = memo(function BotStage({ id }: { id: Difficulty }) {
  const host = useRef<HTMLDivElement>(null)
  const pick = useRef<((id: Difficulty) => void) | null>(null)
  useEffect(() => {
    const el = host.current!
    const canvas = document.createElement('canvas')
    let r: THREE.WebGLRenderer
    try {
      r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    } catch {
      return // no WebGL: the page still works, just without the model
    }
    el.appendChild(canvas)
    r.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    const scene = new THREE.Scene()
    const arena = buildArena('tower')
    scene.add(arena.group)
    scene.fog = arena.fog
    scene.background = arena.background
    const front = new THREE.DirectionalLight(0xffe6cc, 1.5) // the arena's own light falls from behind at this angle
    front.position.set(3, 5, 8)
    scene.add(front)
    const cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200)
    const made = new Map<Difficulty, BotModel>()
    let bot: BotModel | null = null
    let at = 0 // when this bot was picked: it turns in to face you
    let w = 0
    let h = 0
    const tan = Math.tan((FOV * Math.PI) / 360)
    const fitCam = () => {
      if (!bot || !w || !h) return
      cam.aspect = w / h
      const d = Math.max((bot.top + 0.7) / (2 * tan), 3.8 / (2 * tan * cam.aspect)) * 1.12 // all of it in view
      cam.position.set(0, 2.1, d)
      cam.lookAt(0, bot.top * 0.5, 0)
      cam.updateProjectionMatrix()
    }
    pick.current = (next) => {
      if (bot) bot.model.root.visible = false
      let b = made.get(next)
      if (!b) {
        b = makeBot(next)
        made.set(next, b)
        b.model.setCharge(b.el, 0)
        scene.add(b.model.root)
      }
      bot = b
      bot.model.root.visible = true
      at = performance.now()
      fitCam()
    }
    const size = () => {
      w = el.clientWidth
      h = el.clientHeight
      if (w && h) {
        r.setSize(w, h, false)
        fitCam()
      }
    }
    const ro = new ResizeObserver(size)
    ro.observe(el)
    size()
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const c = new THREE.Vector3()
    let last = 0
    let raf = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (!bot || !w || !h) return
      const t = now / 1000
      const dt = Math.min(0.05, t - last)
      last = t
      const m = bot.model
      const turn = (1 - Math.min(1, Math.max(0, now - at) / 500)) ** 3
      m.root.position.set(0, bot.lift, 0)
      m.root.rotation.y = Math.PI - 0.2 - turn * 1.1 + Math.sin(t * 0.5) * 0.08
      const breath = Math.sin(t * 1.8) * 0.02
      m.setArm(0, a.set(-0.56, 1.6 + breath, -0.78), b.set(-0.14, 0.24, -0.95), c.set(0.06, 0.94, -0.24))
      m.setPose(0, 'open')
      m.setArm(1, a.set(0.72, 1.16 + breath, -0.2), b.set(0.16, -1, -0.18), c.set(-1, 0.12, -0.14))
      m.setPose(1, 'relaxed')
      bot.update(t, dt)
      arena.update(t)
      r.render(scene, cam)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      pick.current = null
      for (const x of made.values()) x.dispose()
      arena.dispose()
      r.dispose()
      r.forceContextLoss()
      canvas.remove()
    }
  }, [])
  useEffect(() => pick.current?.(id), [id])
  return <div className="bots-stage" ref={host} aria-hidden="true" />
})
