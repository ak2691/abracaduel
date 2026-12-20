// A power chip: a sign (or the parry shield) with its power as four quarters around the edge. The fight's power bar
// and the Spellbook's costs are the same chip.
import { CHIP_PATH } from './chipShape'

const GAP = 3.2
const SEG = 25 - GAP

/** `pips`: quarters lit, 0 to 4. No `sign`: the parry shield. */
export function PowerChip({ sign, name, color, pips, className = '', title }: { sign?: string; name: string; color: string; pips: number; className?: string; title?: string }) {
  return (
    <span className={`pchip ${className}`} title={title} style={{ '--el': color } as React.CSSProperties}>
      <svg className="pchip-ring" viewBox="0 0 48 48" aria-hidden="true">
        <path d={CHIP_PATH} fill="rgba(15, 13, 26, 0.9)" stroke="none" />
        {[0, 1, 2, 3].map((i) => {
          const start = i * 25 + GAP / 2
          const rem = Math.max(0, Math.min(1, pips - i))
          const len = SEG * rem
          return (
            <g key={i}>
              <path d={CHIP_PATH} pathLength={100} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={4.2} strokeDasharray={`${SEG} ${100 - SEG}`} strokeDashoffset={-start} />
              {len > 0 && <path d={CHIP_PATH} pathLength={100} fill="none" stroke={color} strokeWidth={4.6} strokeDasharray={`${len} ${100 - len}`} strokeDashoffset={-start} />}
            </g>
          )
        })}
      </svg>
      {sign ? (
        <span className="pchip-in">
          <img className="power-sign" src={sign} alt={name} />
        </span>
      ) : (
        <span className="pchip-in pchip-shield">
          <svg className="power-shield" viewBox="0 0 24 24" aria-label={name}>
            <path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z" />
          </svg>
        </span>
      )}
    </span>
  )
}
