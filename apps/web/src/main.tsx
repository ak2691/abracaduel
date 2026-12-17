import { loadMyLook } from './arena3d/wizardLooks'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/barlow-condensed/500.css'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/barlow-condensed/800.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource/rubik/400.css'
import '@fontsource/rubik/500.css'
import '@fontsource/rubik/700.css'
import '@fontsource/rubik/900.css'
import './index.css'

document.documentElement.dataset.theme = 'cartoon'
// Preload (Nov 30): the sign and hand pictures the Tutorial and Spellbook show, fetched in the background once the
// page is idle, so they're ready (and cached) before those pages open instead of filling in one by one.
const PRELOAD = [...'ACEFHILUW'].map((l) => `/asl/${l}.png`).concat(['claw', 'horns', 'fist', 'tips', 'l', 'v'].map((s) => `/hands/sign-${s}.png`), ['/hands/asl-five.png', '/hands/asl-one.png'])
const preload = () => {
  PRELOAD.forEach((src) => (new Image().src = src))
  loadMyLook() // a new player's wizard is picked on their first visit, and kept
  LADDER.forEach((b) => (new Image().src = `/bots/${b.id}.webp`)) // bot portraits: ready before the Bots page opens
}
if ('requestIdleCallback' in window) requestIdleCallback(preload, { timeout: 3000 })
else setTimeout(preload, 1500)
import './scrollHint'
import './redesign.css'
import './redesign-play.css'
import './redesign-pages.css'
import './redesign-profile.css'
import './landscape.css'
import App from './App.tsx'
import { LADDER } from './battle'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
