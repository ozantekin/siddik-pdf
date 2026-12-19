import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Test kancası (yalnızca geliştirme): E2E/tarayıcı denemeleri için dosya yükleme.
if (import.meta.env.DEV) {
  void import('./file-ops').then((m) => {
    ;(window as unknown as { __loadFile: typeof m.loadFile }).__loadFile = m.loadFile
  })
}
