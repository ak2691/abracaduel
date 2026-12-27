// The Bots page (Dec 26, owner's pick "Face off"): your window against the bot's, each with the three classes as small
// signs under its name, then the level and Start battle. The camera waits for the fight.
import { memo } from 'react'
import './bots.css'
import { Motes } from './Motes'
import { LEVELS, LEVEL_NAME, type Bot } from './bots'
import { CLASS_META, type ClassId } from './classes'
import { CLASS_IDS } from './protocol'
import { Peek } from './arena25/Peek'
import { windowOf } from './arena25/faces'

const look = (c: ClassId) => ({ '--c': CLASS_META[c].color, '--sign': `url(${CLASS_META[c].sign})` }) as React.CSSProperties

function Side({ who, cls, onPick }: { who: string; cls: ClassId; onPick: (c: ClassId) => void }) {
  return (
    <section className="bot-win win25" style={{ ...look(cls), ...windowOf(cls) }} aria-label={who}>
      <Peek cls={cls} />
      <h2>{who}</h2>
      <i className="sign" aria-hidden="true" />
      <h3>{CLASS_META[cls].name}</h3>
      <div className="bot-swap" role="group" aria-label={`${who}: class`}>
        {CLASS_IDS.map((c) => (
          <button key={c} className={c === cls ? 'on' : ''} style={look(c)} aria-label={CLASS_META[c].name} aria-pressed={c === cls} onClick={() => onPick(c)}>
            <i className="sign" aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  )
}

export const BotsPage = memo(function BotsPage(props: {
  value: Bot
  onPick: (b: Bot) => void
  cls: ClassId // yours
  setCls: (c: ClassId) => void
  onStart: () => void
}) {
  const { value, onPick, cls, setCls, onStart } = props
  return (
    <div className="bots-page">
      <div className="bots-in">
        <div className="bot-wins">
          <Side who="You" cls={cls} onPick={setCls} />
          <Side who="Bot" cls={value.cls} onPick={(c) => onPick({ ...value, cls: c })} />
        </div>
        <div className="bot-levels" role="group" aria-label="Level">
          {LEVELS.map((level) => (
            <button key={level} className={value.level === level ? 'on' : ''} aria-pressed={value.level === level} onClick={() => onPick({ ...value, level })}>
              {LEVEL_NAME[level]}
            </button>
          ))}
        </div>
        <button className="bot-start" onClick={onStart}>Start battle</button>
      </div>
      <Motes n={34} />
    </div>
  )
})
