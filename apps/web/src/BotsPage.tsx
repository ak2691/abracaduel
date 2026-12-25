// The Bots page (Dec 19): a fighter select over the whole screen. One panel per class, its four levels inside; your own
// class and Start battle along the bottom. The camera waits for the fight.
import { memo } from 'react'
import './bots.css'
import { Motes } from './Motes'
import { LEVELS, LEVEL_NAME, type Bot } from './bots'
import { CLASS_META, type ClassId } from './classes'
import { CLASS_IDS } from './protocol'
import { Peek } from './arena25/Peek'
import { windowOf } from './arena25/faces'

const look = (c: ClassId) => ({ '--c': CLASS_META[c].color, '--sign': `url(${CLASS_META[c].sign})` }) as React.CSSProperties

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
        <h2>Pick a bot</h2>
        <div className="bot-panels">
          {CLASS_IDS.map((c) => (
            <section key={c} className={`bot-panel win25${value.cls === c ? ' on' : ''}`} style={{ ...look(c), ...windowOf(c) }} role="group" aria-label={`${CLASS_META[c].name} bots`}>
              <Peek cls={c} mood={value.cls === c ? 'cast' : 'calm'} />
              <i className="sign" aria-hidden="true" />
              <h3>{CLASS_META[c].name}</h3>
              <div className="bot-levels">
                {LEVELS.map((level, n) => {
                  const on = value.cls === c && value.level === level
                  return (
                    <button key={level} className={on ? 'on' : ''} aria-pressed={on} onClick={() => onPick({ cls: c, level })}>
                      <span>{LEVEL_NAME[level]}</span>
                      <span className="pips" aria-hidden="true">
                        {LEVELS.map((l, k) => <i key={l} className={k <= n ? 'lit' : ''} />)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
        <div className="bot-foot">
          <div className="bot-me" role="group" aria-label="Your class">
            <h3>You</h3>
            {CLASS_IDS.map((c) => (
              <button key={c} className={cls === c ? 'on' : ''} style={look(c)} aria-pressed={cls === c} onClick={() => setCls(c)}>
                <i className="sign" aria-hidden="true" />
                <span>{CLASS_META[c].name}</span>
              </button>
            ))}
          </div>
          <button className="bot-start" onClick={onStart}>Start battle</button>
        </div>
      </div>
      <Motes n={34} />
    </div>
  )
})
