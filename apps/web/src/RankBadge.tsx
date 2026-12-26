// Rank badges, on profiles, results, rooms and name search. In their own file so those pages don't load Play.
import { memo } from 'react'
import { PLACEMENTS, TIERS, rankOf } from './ranks'

/** A tier badge (Nov 28): a rune sigil, picked over the shield ("Breaking the seal", plans/mockups/rank-sigils.html).
 *  Inside: a magic circle in the tier's color whose shape gains a side each tier (triangle, square, pentagon,
 *  hexagon, octagon), an inner ring from Apprentice, runes from Mage. Outside, the climb shows as points breaking
 *  out of the circle: 4 small (Apprentice), 4 long (Mage), 8 (High Mage), 16 in two lengths (Archmage). The
 *  division (1-3) is that many marks at the top. Before placement: a dashed grey circle. No animation. */
export function RankBadge({ rating, size = 34 }: { rating: number | null; size?: number }) {
  const r = rating === null ? null : rankOf(rating)
  const ink = '#15132e'
  const C = 50
  if (!r)
    return (
      <svg className="rank-badge" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
        <circle cx={C} cy={C} r="30" fill={ink} stroke="#8a87c0" strokeWidth="5" strokeDasharray="8 7" />
        {/* Unranked or in placements (Dec 4): a question mark, clearer than a dot. */}
        <text x={C} y={C} textAnchor="middle" dominantBaseline="central" fontSize="34" fontWeight="700" fill="#8a87c0" fontFamily="var(--title, inherit)">?</text>
      </svg>
    )
  const t = TIERS.findIndex((x) => x.name === r.tier)
  const pt = (a: number, rad: number) => [C + rad * Math.cos(a), C + rad * Math.sin(a)]
  const path = (ps: number[][]) => ps.map(([x, y], k) => `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + ' Z'
  const sides = [3, 4, 5, 6, 8][t]
  const shape = path(Array.from({ length: sides }, (_, k) => pt(-Math.PI / 2 + (k * 2 * Math.PI) / sides, 17)))
  // Points breaking out of the circle: [count, outer radius, half width (radians), turn].
  const all: [number, number, number, number][][] = [
    [],
    [[4, 37, 0.12, -Math.PI / 4]],
    [[4, 42, 0.14, -Math.PI / 2]],
    [[8, 43, 0.1, -Math.PI / 2]],
    [[8, 39, 0.12, -Math.PI / 2 + Math.PI / 8], [8, 48, 0.1, -Math.PI / 2]],
  ]
  const sets = all[t]
  const spikes = sets.flatMap(([n, out, w, turn]) =>
    Array.from({ length: n }, (_, k) => {
      const a = turn + (k * 2 * Math.PI) / n
      return path([pt(a - w, 30), pt(a, out), pt(a + w, 30)])
    }),
  )
  const runes = t >= 2 ? Array.from({ length: 8 }, (_, k) => pt(Math.PI / 8 + (k * Math.PI) / 4, 26)) : [] // off the top, where the division marks go
  const marks = Array.from({ length: r.division }, (_, k) => (k - (r.division - 1) / 2) * 0.26)
  return (
    <svg className="rank-badge" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      {spikes.map((d, k) => (
        <path key={k} d={d} fill={r.color} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      ))}
      <circle cx={C} cy={C} r="30" fill={ink} stroke={r.color} strokeWidth="5" />
      {t >= 1 && <circle cx={C} cy={C} r="22" fill="none" stroke={r.color} strokeWidth="2.5" />}
      <path d={shape} fill="none" stroke={r.color} strokeWidth="3.2" strokeLinejoin="round" />
      {runes.map(([x, y], k) => (
        <circle key={k} cx={x} cy={y} r={t >= 4 ? 2.8 : 2} fill={r.color} />
      ))}
      <circle cx={C} cy={C} r={4 + t} fill={r.color} />
      {marks.map((a, k) => {
        const [x1, y1] = [C + 20 * Math.sin(a), C - 20 * Math.cos(a)]
        const [x2, y2] = [C + 26 * Math.sin(a), C - 26 * Math.cos(a)]
        return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fffaf0" strokeWidth="3.2" strokeLinecap="round" />
      })}
    </svg>
  )
}

/** After a Ranked match: the change, your tier, and how far to the next division (mockup 6). */
export const RatedCard = memo(function RatedCard({ rated }: { rated: { before: number; after: number; games: number; won: boolean } }) {
  const diff = rated.after - rated.before
  const placing = rated.games < PLACEMENTS
  const r = rankOf(rated.after)
  return (
    <div className="rated-card">
      {placing ? (
        <b className="rated-title">Placement {rated.games} of {PLACEMENTS}</b>
      ) : (
        <span className="rated-tier">
          <RankBadge rating={rated.after} size={40} />
          <b className="rated-title">{r.label}</b>
        </span>
      )}
      <b className={`rated-diff ${diff >= 0 ? 'up' : 'down'}`}>{diff >= 0 ? `+${diff}` : diff}</b>
      <span className="play-line dim">
        {placing
          ? `${PLACEMENTS - rated.games} more to see your rank.`
          : r.next
            ? `${rated.after.toLocaleString()} rating. ${r.next - rated.after} more to the next division.`
            : `${rated.after.toLocaleString()} rating. The top division.`}
      </span>
    </div>
  )
})
