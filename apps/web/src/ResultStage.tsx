// The end of a fight, on the map it was fought on (Dec 12): the winners stand with a hand raised, the losers are on
// their knees. Your team is on the left. Still pictures only.
import { memo } from 'react'
import { Still } from './Still'
import type { Look } from './arena3d/wizardModel'
import type { ModelId } from './arena3d/botModels'

export type Standing = { id: string; name: string; who: Look | ModelId }
/** Who fought, taken once when the fight ends (someone leaving afterwards stays in the picture). */
export type Podium = { map: string; won: boolean; you: Standing[]; foes: Standing[] }

/** Memoized: the fight page behind it redraws all the time; `podium` is the same object until the next result. */
export const ResultStage = memo(function ResultStage({ podium }: { podium: Podium }) {
  const team = (list: Standing[], side: 'left' | 'right', won: boolean) => (
    <div className={`fo-team ${side === 'left' ? 'one' : 'two'} ${won ? 'win' : 'lose'}`} role="group" aria-label={won ? 'Winners' : 'Losers'}>
      {list.map((s) => (
        <div key={s.id} className={`fo-seat ${s.id === 'player' ? 'mine' : ''}`}>
          <div className="fo-wiz">
            <i className="fo-ring" />
            <Still who={s.who} side={side} pose={won ? 'win' : 'lose'} />
          </div>
          <b className="fo-name" title={s.name}>{s.name}</b>
        </div>
      ))}
    </div>
  )
  return (
    <div className={`fo-stage ${podium.you.length + podium.foes.length > 2 ? 'teams' : 'duo'}`}>
      {team(podium.you, 'left', podium.won)}
      {team(podium.foes, 'right', !podium.won)}
    </div>
  )
})
