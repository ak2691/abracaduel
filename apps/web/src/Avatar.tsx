// A player's picture: see avatarSigns.ts for the signs and their colours.
import { SIGN_COLOR, signOf, signPic } from './avatarSigns'

export function Avatar({ name, portrait, sign }: { name: string | null | undefined; portrait?: string | null; sign?: string }) {
  const s = sign ?? signOf(name, portrait)
  const c = s ? SIGN_COLOR[s] : '#8d8ba0'
  return (
    <span className="portrait avatar" style={{ '--c': c } as React.CSSProperties} aria-hidden="true">
      {s ? <i style={{ '--sign': `url(${signPic(s)})` } as React.CSSProperties} /> : <b>?</b>}
    </span>
  )
}
