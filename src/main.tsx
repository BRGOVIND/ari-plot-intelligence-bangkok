import {createRoot} from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque/wght.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/noto-sans-thai/thai-700.css'
import '@fontsource/noto-sans-thai/latin-700.css'
import {App} from './App'
import './styles.css'
const mount=()=>createRoot(document.getElementById('root')!).render(<App/>)
if(location.pathname==='/'){
  const fonts=Promise.all([
    document.fonts.load('700 128px "Bricolage Grotesque Variable"','What can this plot become?'),
    document.fonts.load('700 128px "Noto Sans Thai"','ที่ดินนี้จะเป็นอะไรได้บ้าง?'),
  ])
  Promise.race([fonts,new Promise(resolve=>setTimeout(resolve,1000))]).finally(mount)
}else mount()
