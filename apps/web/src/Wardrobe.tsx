// Wardrobe (Dec 12, redesigned): dress your wizard floating freely in full-bleed 3D space with elemental RPG controls.
// The look is saved on this device (localStorage) and worn in every 3D fight. Online, it's sent to the server for the
// players in your room to see, and never stored there (PrivacyPage).
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { PageTop } from './HomeCorner'
import { ELEMS, ELEM_COLOR, ELEM_NAME, EYES, GLOVE_STYLES, WizardModel, type Elem, type Look } from './arena3d/wizardModel'
import { EYE_COLORS, GLOVE_COLORS, PALETTES, PRESETS, loadMyLook, randomLook, saveMyLook } from './arena3d/wizardLooks'

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
type Pose = 'idle' | 'charge'

/** Crisp inline SVG elemental emblems (self-hosted, zero external requests). */
function ElemIcon({ el }: { el: Elem }) {
  return (
    <svg className="wd-ic" viewBox="0 0 20 20" aria-hidden="true">
      {el === 'F' && <path d="M10.5 2C10.8 6 7 7.6 7 11.4a3 3 0 0 0 6 0c0-1.6-.8-2.9-.5-4.3 2 1.3 3.5 3.6 3.5 6.1A6 6 0 0 1 4 13.2C4 8.5 7.7 6 10.5 2Z" fill="currentColor" />}
      {el === 'I' && <path d="M10 1.8 14.5 10 10 18.2 5.5 10 10 1.8Zm0 3.3L7.6 10 10 14.9 12.4 10 10 5.1Z" fill="currentColor" />}
      {el === 'W' && <path d="M10 2.2C10 2.2 4.6 8.6 4.6 12.6a5.4 5.4 0 0 0 10.8 0C15.4 8.6 10 2.2 10 2.2Z" fill="currentColor" />}
      {el === 'E' && <path d="M10 2.4 16.8 6.4v7.2L10 17.6 3.2 13.6V6.4L10 2.4Zm0 2.1L5.2 7.3v5.4L10 15.5l4.8-2.8V7.3L10 4.5Z" fill="currentColor" />}
      {el === 'L' && <path d="M11.6 1.8 4.4 11h4.7l-.8 7.2 7.3-9.3h-4.7l.7-7.1Z" fill="currentColor" />}
      {el === 'A' && <path d="M10 3.2c4 0 7.2 1.4 7.2 3.2S14 9.6 10 9.6 2.8 8.2 2.8 6.4 6 3.2 10 3.2Zm0 2c-2.6 0-4.6.6-4.6 1.2s2 1.2 4.6 1.2 4.6-.6 4.6-1.2-2-1.2-4.6-1.2Zm0 5.6 1.5 2.7 2.7 1.5-2.7 1.5L10 19.2l-1.5-2.7-2.7-1.5 2.7-1.5L10 10.8Z" fill="currentColor" />}
      {el === 'U' && <path d="M10 2.2 11.7 6.3 16 5.6 13.7 9.4 17.2 12 12.8 12.7 13.4 17.2 10 14.3 6.6 17.2 7.2 12.7 2.8 12 6.3 9.4 4 5.6 8.3 6.3 10 2.2Z" fill="currentColor" />}
    </svg>
  )
}

/** Full-bleed 3D wizard stage: spans the entire viewport with zero container cutoff; offsets frustum cleanly away from the drawer. */
function Stage({ look, pose }: { look: Look; pose: Pose }) {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<{ set: (l: Look) => void; pose: Pose; el: Elem } | null>(null)
  useEffect(() => {
    const el = host.current!
    const canvas = document.createElement('canvas')
    el.appendChild(canvas)
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight(0xc8c0ff, 0x3a2e40, 1.3))
    const sun = new THREE.DirectionalLight(0xffe6c8, 1.4)
    sun.position.set(3, 6, -5)
    scene.add(sun)
    const rimLight = new THREE.DirectionalLight(0x88b4ff, 0.55)
    rimLight.position.set(-4, 4, 5)
    scene.add(rimLight)

    // Floating arcane dais under the wizard, rim-tinted to the active trim color.
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.72, 0.28, 40), new THREE.MeshLambertMaterial({ color: 0x453d58 }))
    dais.position.y = -0.14
    const rimMat = new THREE.MeshBasicMaterial({ color: 0xd9a93c })
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.042, 8, 60), rimMat)
    rim.rotation.x = Math.PI / 2
    rim.position.y = 0.01
    scene.add(dais, rim)

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50)
    camera.position.set(1.6, 2.65, -8.4)
    const controls = new OrbitControls(camera, canvas)
    controls.target.set(0, 1.88, 0)
    controls.enablePan = false
    controls.enableDamping = true
    controls.minDistance = 4.2
    controls.maxDistance = 11.5
    controls.minPolarAngle = 0.55
    controls.maxPolarAngle = 1.75
    controls.update()

    let model: WizardModel | null = null
    const v1 = new THREE.Vector3()
    const v2 = new THREE.Vector3()
    const v3 = new THREE.Vector3()
    api.current = {
      pose: 'idle',
      el: 'W',
      set(l) {
        if (model) {
          scene.remove(model.root)
          model.dispose()
        }
        model = new WizardModel(l, 7)
        rimMat.color.set(l.trim)
        this.el = l.robe
        scene.add(model.root)
      },
    }

    const resize = () => {
      const w = Math.max(1, el.clientWidth)
      const h = Math.max(1, el.clientHeight)
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      // Shift the projection smoothly into the open space beside (desktop) or above (mobile) the floating drawer.
      // Phones sideways get the desktop layout too: the drawer down the right side (landscape.css).
      const sideways = h <= 500 && w > h
      if (w >= 900 || sideways) {
        camera.fov = sideways ? 40 : 34
        const drawer = sideways ? Math.min(440, w * 0.54) : Math.min(440, w * 0.36)
        camera.setViewOffset(w, h, drawer * 0.5, -18, w, h)
      } else {
        camera.fov = 62
        camera.setViewOffset(w, h, 0, h * 0.205, w, h)
      }
      camera.updateProjectionMatrix()
    }
    let resizeRaf = 0
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRaf)
      resizeRaf = requestAnimationFrame(resize)
    })
    ro.observe(el)
    resize()

    let raf = 0
    let last = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const t = now / 1000
      const dt = Math.min(0.05, (now - (last || now)) / 1000)
      last = now
      controls.update()
      if (model) {
        const charge = api.current?.pose === 'charge'
        for (const i of [0, 1] as const) {
          const s = i ? 1 : -1
          if (charge && i === 0) {
            model.setArm(0, v1.set(-0.56, 1.66 + Math.sin(t * 1.8) * 0.02, -0.78), v2.set(-0.14, 0.24, -0.95), v3.set(0.06, 0.94, -0.24))
            model.setPose(0, 'open')
          } else if (charge) {
            model.setArm(1, v1.set(0.52 + Math.sin(t * 2.2) * 0.15, 1.66 + Math.sin(t * 4.4) * 0.1, -0.78), v2.set(-0.08, 0.78, -0.62), v3.set(-0.28, 0.56, -0.78))
            model.setPose(1, 'point')
          } else {
            model.setArm(i, v1.set(s * 0.72, 1.16 + Math.sin(t * 2 + i) * 0.025, -0.16), v2.set(s * 0.16, -1, -0.18), v3.set(-s, 0.12, -0.14))
            model.setPose(i, 'relaxed')
          }
        }
        model.setCharge(charge ? (api.current?.el ?? 'F') : null, 0)
        model.update(t, dt)
      }
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      cancelAnimationFrame(resizeRaf)
      ro.disconnect()
      controls.dispose()
      model?.dispose()
      dais.geometry.dispose()
      ;(dais.material as THREE.Material).dispose()
      rim.geometry.dispose()
      rimMat.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
      api.current = null
    }
  }, [])
  useEffect(() => api.current?.set(look), [look])
  useEffect(() => {
    if (api.current) api.current.pose = pose
  }, [pose])
  return <div className="wd-stage" ref={host} />
}

function Section({ title, swatches, children }: { title: string; swatches?: boolean; children: React.ReactNode }) {
  return (
    <section className="wd-sec">
      <h3 className="wd-head">{title}</h3>
      <div className={swatches ? 'wd-opts wd-swatches' : 'wd-opts'}>{children}</div>
    </section>
  )
}

export function Wardrobe({ onHome }: { onHome: () => void }) {
  const [look, setLook] = useState<Look>(loadMyLook)
  const [pose, setPose] = useState<Pose>('idle')
  const set = (p: Partial<Look>) =>
    setLook((l) => {
      const n = { ...l, ...p }
      saveMyLook(n)
      return n
    })

  const randomize = () => set(randomLook())

  const elemChips = (value: string, on: (e: Elem) => void) =>
    ELEMS.map((e) => (
      <button
        key={e}
        className={`wd-btn${e === value ? ' on' : ''}`}
        style={{ '--el': ELEM_COLOR[e] } as React.CSSProperties}
        aria-pressed={e === value}
        onClick={() => on(e)}
      >
        <ElemIcon el={e} />
        <span>{ELEM_NAME[e]}</span>
      </button>
    ))

  const swatches = (value: string, colors: string[], on: (c: string) => void, label: string) =>
    colors.map((c) => (
      <button
        key={c}
        className={`wd-btn wd-sw${c === value ? ' on' : ''}`}
        style={{ '--sw': c } as React.CSSProperties}
        aria-label={`${label} ${c}`}
        aria-pressed={c === value}
        onClick={() => on(c)}
      >
        <i />
      </button>
    ))

  const school = ELEMS.find((e) => PALETTES[e][0] === look.main)
  const activeColor = ELEM_COLOR[look.robe]

  return (
    <main className="page wardrobe-page" style={{ '--wd-glow': activeColor } as React.CSSProperties}>
      <div className="wd-aura" aria-hidden="true" />
      <Stage look={look} pose={pose} />
      <PageTop low crumb="Wardrobe" color={activeColor} onBack={onHome} back="Home" />

      <div className="wd-stage-hud">
        <p className="wd-tip">Drag to turn</p>
        <div className="wd-pose" role="group" aria-label="Pose">
          <button className={`wd-btn${pose === 'idle' ? ' on' : ''}`} aria-pressed={pose === 'idle'} onClick={() => setPose('idle')}>
            Idle
          </button>
          <button className={`wd-btn${pose === 'charge' ? ' on' : ''}`} aria-pressed={pose === 'charge'} onClick={() => setPose('charge')}>
            Casting
          </button>
          <button className="wd-btn" onClick={randomize} title="Randomize outfit">
            Random
          </button>
        </div>
      </div>

      <aside className="wd-drawer" aria-label="Wizard customizer">
        <Section title="Start from">{elemChips(school ?? '', (e) => set({ ...PRESETS[e] }))}</Section>
        <Section title="Robe">{elemChips(look.robe, (e) => set({ robe: e }))}</Section>
        <Section title="Hat">{elemChips(look.hat, (e) => set({ hat: e }))}</Section>
        <Section title="Pattern">
          {elemChips(look.pattern, (e) => set({ pattern: e }))}
          <button
            className={`wd-btn${look.pattern === 'plain' ? ' on' : ''}`}
            aria-pressed={look.pattern === 'plain'}
            onClick={() => set({ pattern: 'plain' })}
          >
            <span>Plain</span>
          </button>
        </Section>
        <Section title="Colours">
          {ELEMS.map((e) => {
            const [c1, c2, c3] = PALETTES[e]
            return (
              <button
                key={e}
                className={`wd-btn wd-pal${school === e ? ' on' : ''}`}
                aria-pressed={school === e}
                aria-label={`${ELEM_NAME[e]} colours`}
                onClick={() => set({ main: c1, trim: c2, second: c3 })}
              >
                <span className="wd-strip" aria-hidden="true">
                  <i style={{ background: c1 }} />
                  <i style={{ background: c2 }} />
                  <i style={{ background: c3 }} />
                </span>
                <span>{ELEM_NAME[e]}</span>
              </button>
            )
          })}
        </Section>
        <Section title="Eyes">
          {EYES.map((e) => (
            <button key={e} className={`wd-btn${look.eyes === e ? ' on' : ''}`} aria-pressed={look.eyes === e} onClick={() => set({ eyes: e })}>
              {cap(e)}
            </button>
          ))}
        </Section>
        <Section title="Eye colour" swatches>{swatches(look.eyeColor, EYE_COLORS, (c) => set({ eyeColor: c }), 'Eye colour')}</Section>
        <Section title="Gloves">
          {GLOVE_STYLES.map((g) => (
            <button key={g} className={`wd-btn${look.gloveStyle === g ? ' on' : ''}`} aria-pressed={look.gloveStyle === g} onClick={() => set({ gloveStyle: g })}>
              {cap(g)}
            </button>
          ))}
        </Section>
        <Section title="Glove colour" swatches>{swatches(look.gloveColor, GLOVE_COLORS, (c) => set({ gloveColor: c }), 'Glove colour')}</Section>
      </aside>
    </main>
  )
}
