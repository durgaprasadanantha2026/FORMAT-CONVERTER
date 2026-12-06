import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './styles.css'

registerSW({ immediate: true })

// A springy pop on every press, delegated so new buttons pick it up too.
document.addEventListener(
  'pointerdown',
  (event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const button = target.closest('button, .pair-link, .related-link')
    if (!(button instanceof HTMLElement) || button.hasAttribute('disabled')) return
    // The basketball has its own drag feel; a scale pop would fight it.
    if (button.closest('.ball-holder')) return
    // Animate the standalone `scale` property so the hover lift and active
    // press keep their own `transform` instead of being overwritten.
    button
      .animate(
        [{ scale: '0.95' }, { scale: '1.03' }, { scale: '1' }],
        { duration: 280, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
      )
      .finished.catch(() => undefined)
  },
  { passive: true },
)

const container = document.getElementById('root')
if (!container) throw new Error('The app root element is missing from index.html.')

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
