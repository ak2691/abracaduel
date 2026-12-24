// The finishing blow: the last spell, once it has really hit and taken their last health, breaks open over the whole
// screen. The fight is over by then, so nobody is drawing and nothing is left to parry. The results wait for it.
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Bolt, CombatView, Fid } from './combat'
import { fxColor } from './classFx2d'
import { Impact, Projectile } from './effects2d'
import { HOLD_MS } from './fxTiming'

export const FINISH_MS = 1700

export interface FinishInfo {
  id: number
  to: Fid // who it finished
  color: string
  bolt: Bolt | null // null: something ticking (burn, poison) did it
}

/** What ended this fight. Null when nobody was knocked out (a forfeit, or a player gone for good). */
// eslint-disable-next-line react-refresh/only-export-components
export function finishOf(v: CombatView): FinishInfo | null {
  const lost = v.fighters.filter((f) => f.team !== v.over && v.hp[f.id] <= 0).map((f) => f.id)
  if (!lost.length || !v.over) return null
  const hurt = v.floats.filter((f) => lost.includes(f.side) && /^-\d/.test(f.text)).pop()
  const to = hurt?.side ?? lost[lost.length - 1]
  // The spell whose landing took the last health: a tick a moment later isn't its doing.
  const bolt = v.bolts.filter((b) => b.kind === 'hit' && b.landed && b.to === to && !b.iceAt && (!hurt || Math.abs(b.t + b.fly - hurt.t) < 150)).pop() ?? null
  return { id: bolt?.id ?? hurt?.id ?? 1, to, color: bolt ? fxColor(bolt) : (hurt?.color ?? '#ffffff'), bolt }
}

const SHARDS = 18

// The rays are drawn once, small, and scaled up: as one big CSS gradient they froze the screen for most of a second.
const RAY_PX = 640
function drawRays(c: HTMLCanvasElement | null, color: string) {
  const ctx = c?.getContext('2d')
  if (!ctx) return
  const R = RAY_PX / 2
  ctx.clearRect(0, 0, RAY_PX, RAY_PX)
  ctx.fillStyle = color
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * 2 * Math.PI + (i % 2) * 0.07
    const w = i % 2 ? 0.026 : 0.05
    ctx.beginPath()
    ctx.moveTo(R, R)
    ctx.arc(R, R, R, a - w, a + w)
    ctx.fill()
  }
  // Clear at the middle (the spell and its name are there), gone by the edge.
  const g = ctx.createRadialGradient(R, R, 0, R, R, R)
  g.addColorStop(0.05, 'transparent')
  g.addColorStop(0.12, '#000')
  g.addColorStop(0.95, 'transparent')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = g
  ctx.fillRect(0, 0, RAY_PX, RAY_PX)
  ctx.globalCompositeOperation = 'source-over'
}

/** `at`: the fight's own window (data-fid) is measured once, so it breaks open on the one who was hit. */
export const Finish = memo(function Finish({ info, deep = false }: { info: FinishInfo; deep?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<CSSProperties | null>(null)
  const [broke, setBroke] = useState(false)
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect()
    const pane = ref.current?.parentElement?.querySelector(`[data-fid="${info.to}"]`)?.getBoundingClientRect()
    if (!box || !pane) return
    const x = pane.left + pane.width / 2 - box.left
    const y = pane.top + pane.height * 0.46 - box.top
    // A stage centred on them and big enough to cover the whole screen from there.
    const w = 2 * Math.max(x, box.width - x)
    const h = 2 * Math.max(y, box.height - y)
    setStage({ left: x - w / 2, top: y - h / 2, width: w, height: h })
  }, [info])
  useEffect(() => {
    const t = setTimeout(() => setBroke(true), HOLD_MS)
    return () => clearTimeout(t)
  }, [])
  const b = info.bolt
  return (
    <div ref={ref} className="finish" style={{ color: info.color, '--hold': `${HOLD_MS}ms` } as CSSProperties} aria-hidden="true">
      <i className="fin-dim" />
      {stage && (
        <div className="fin-stage" style={stage}>
          <canvas className="fin-rays" width={RAY_PX} height={RAY_PX} ref={(c) => drawRays(c, info.color)} />
          <i className="fin-ring" />
          <i className="fin-ring late" />
          {/* The biggest version of whatever that spell does when it lands, whatever its size was. */}
          {broke && b && <Impact b={{ ...b, tier: 'signature', fly: 0, lobK: undefined }} />}
          {Array.from({ length: SHARDS }, (_, i) => {
            const a = (i / SHARDS) * 2 * Math.PI + (i % 3) * 0.12
            const d = 26 + ((i * 37) % 24)
            return <i key={i} className="fin-shard" style={{ '--dx': `${(Math.cos(a) * d).toFixed(1)}vmax`, '--dy': `${(Math.sin(a) * d).toFixed(1)}vmax`, '--rot': `${(a * 180) / Math.PI}deg`, '--s': `${18 + ((i * 29) % 34)}px` } as CSSProperties} />
          })}
          {b && <div className={`fin-art from-${b.from}`}><Projectile b={b} view={deep ? (b.from === 'enemy' ? 'front' : 'away') : undefined} /></div>}
          {b && <b className="fin-name">{b.name}</b>}
        </div>
      )}
    </div>
  )
})
