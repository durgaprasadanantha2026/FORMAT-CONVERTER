import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import type { Theme } from '../lib/prefs'

const WAVE_PATH =
  'M0,150 C 160,54 312,252 470,168 C 636,80 762,246 940,158 C 1112,72 1268,224 1440,128'

interface ThemeWaveProps {
  target: Theme
  /** Called once the crest has covered the viewport, so the palette can swap unseen. */
  onSwitch: () => void
  /** Called when the sheet has travelled off the top of the viewport. */
  onDone: () => void
}

/**
 * A wavy sheet of the incoming palette rising from the bottom of the viewport.
 * The palette switches while the page is completely covered, then the wave
 * carries on upward and reveals the new theme.
 */
export function ThemeWave({ target, onSwitch, onDone }: ThemeWaveProps) {
  const switchRef = useRef(onSwitch)
  const doneRef = useRef(onDone)
  switchRef.current = onSwitch
  doneRef.current = onDone

  useEffect(() => {
    const switchTimer = window.setTimeout(() => switchRef.current(), 680)
    const doneTimer = window.setTimeout(() => doneRef.current(), 1250)
    return () => {
      window.clearTimeout(switchTimer)
      window.clearTimeout(doneTimer)
    }
  }, [])

  return (
    <motion.div
      className="wave-overlay"
      data-tone={target}
      initial={{ y: '100%' }}
      animate={{ y: '-100%' }}
      transition={{ duration: 1.15, ease: [0.66, 0, 0.34, 1] }}
      aria-hidden="true"
    >
      <svg className="wave-crest" viewBox="0 0 1440 320" preserveAspectRatio="none">
        <path className="wave-ghost" d={WAVE_PATH} />
        <path className="wave-fill" d={`${WAVE_PATH} L1440,320 L0,320 Z`} />
        <path className="wave-line" d={WAVE_PATH} />
      </svg>
      <div className="wave-body" />
    </motion.div>
  )
}
