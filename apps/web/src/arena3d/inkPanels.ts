// Shared 2D-canvas textures (burst glow, wizard rune circle) and air-drawing trail painter for Arena3D.
import * as THREE from 'three'
import type { Pt } from '../shapes'
import { mkCanvas } from './threeShared'

export const CAM_LINE = 10 // camera stroke width at 640px (matches SpellPage.tsx)

export const ctx2d = (c: HTMLCanvasElement | OffscreenCanvas) => c.getContext('2d') as CanvasRenderingContext2D

/** Soft radial glow sprite texture (shared by bursts and ki aura). */
export const burstTexture = (() => {
  let tex: THREE.Texture | null = null
  return () => {
    if (tex) return tex
    const c = mkCanvas(64, 64)
    const g = ctx2d(c)
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, 'rgba(255,255,255,1)')
    r.addColorStop(0.35, 'rgba(255,255,255,.75)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 64, 64)
    tex = new THREE.CanvasTexture(c)
    return tex
  }
})()

/** Single cached white rune ring texture, tinted per wizard via material.color. */
export const runeTexture = (() => {
  let tex: THREE.Texture | null = null
  return () => {
    if (tex) return tex
    const S = 384
    const c = mkCanvas(S, S)
    const g = ctx2d(c)
    const sc = S / 512
    g.scale(sc, sc)
    g.translate(256, 256)
    g.strokeStyle = '#ffffff'
    g.shadowColor = '#ffffff'
    g.shadowBlur = 16
    g.lineWidth = 6
    for (const r of [240, 200, 120]) {
      g.beginPath()
      g.arc(0, 0, r, 0, Math.PI * 2)
      g.stroke()
    }
    g.lineWidth = 4
    g.beginPath()
    for (let i = 0; i <= 5; i++) {
      const a = ((i * 4) / 5) * Math.PI - Math.PI / 2
      if (i) g.lineTo(Math.cos(a) * 200, Math.sin(a) * 200)
      else g.moveTo(Math.cos(a) * 200, Math.sin(a) * 200)
    }
    g.stroke()
    g.font = 'bold 26px serif'
    g.fillStyle = '#ffffff'
    g.textAlign = 'center'
    const glyphs = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊ'
    for (let i = 0; i < 16; i++) {
      g.save()
      g.rotate((i / 16) * Math.PI * 2)
      g.fillText(glyphs[i], 0, -212)
      g.restore()
    }
    tex = new THREE.CanvasTexture(c)
    return tex
  }
})()

/** Paint a spell stroke with a pale rim + dark outline so it reads over any background or robe. */
export function paintTrail(g: CanvasRenderingContext2D, W: number, pts: (Pt | null)[], col: string, pw: number, frac = CAM_LINE / 640, H = W) {
  const len = pts.length
  if (!len) return
  g.lineCap = g.lineJoin = 'round'
  const th = 0.8 + 0.2 * pw
  g.beginPath()
  for (let i = 0; i < len; i++) {
    const q = pts[i]
    if (!q) continue
    const x = q.x * W
    const y = q.y * H
    const prev = i ? pts[i - 1] : null
    if (!prev) g.moveTo(x, y)
    else {
      const next = i + 1 < len ? pts[i + 1] : null
      if (next) g.quadraticCurveTo(x, y, (x + next.x * W) * 0.5, (y + next.y * H) * 0.5)
      else g.lineTo(x, y)
    }
  }
  g.globalAlpha = 0.8
  g.strokeStyle = '#f4efff'
  g.lineWidth = W * frac * (th + 0.95)
  g.stroke()
  g.globalAlpha = 1
  g.strokeStyle = '#0a0519'
  g.lineWidth = W * frac * (th + 0.6)
  g.stroke()
  g.strokeStyle = col
  g.globalAlpha = 0.55 + 0.45 * pw
  g.lineWidth = W * frac * th
  g.stroke()
  g.globalAlpha = 1
}
