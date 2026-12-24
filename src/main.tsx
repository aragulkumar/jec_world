import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/instrument-sans'
import './styles.css'
import { App } from './App'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { SceneMessage } from './ui/SceneMessage'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary fallback={<SceneMessage error title="Something went wrong" text="JEC World could not be shown." />}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
