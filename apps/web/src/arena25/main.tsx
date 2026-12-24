// Entry for the 2.5D test page (/arena25.html); see Page.tsx.
import { createRoot } from 'react-dom/client'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/rubik/500.css'
import '../index.css'
import '../App.css'
import '../fx2d.css'
import './arena25.css'
import { loadFxTextures } from '../fxTextures'
import { Page } from './Page'

loadFxTextures()
createRoot(document.getElementById('root')!).render(<Page />)
