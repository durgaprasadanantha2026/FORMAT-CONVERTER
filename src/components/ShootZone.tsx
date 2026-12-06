import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, animate, motion, useAnimationControls, useMotionValue } from 'motion/react'
import type { DragEvent as ReactDragEvent, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { Icon } from './Icon'

interface ShootZoneProps {
  onFiles: (files: File[] | FileList) => void
  disabled?: boolean
}

const GRAVITY = 0.58
const MAX_SPEED = 34
const CAPTURE_RADIUS = 88
const MAX_FILES = 10

type Phase = 'idle' | 'drag' | 'fly' | 'score'

interface Goal {
  rimX: number
  rimY: number
  board: { left: number; right: number; top: number; bottom: number }
  bounds: { left: number; right: number; top: number; bottom: number }
}

interface DragState {
  id: number
  startX: number
  startY: number
  moved: number
  startedAt: number
  samples: { x: number; y: number; t: number }[]
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

/** Board, rim or net counts as a made shot, so a banked ball still drops in. */
function hitsGoal(goal: Goal, point: { x: number; y: number }, radius: number) {
  const pad = radius + 16
  const boardHit =
    point.x + pad > goal.board.left &&
    point.x - pad < goal.board.right &&
    point.y + pad > goal.board.top &&
    point.y - pad < goal.board.bottom
  const dx = point.x - goal.rimX
  const dy = (point.y - goal.rimY) * 1.35
  return boardHit || Math.hypot(dx, dy) < CAPTURE_RADIUS
}

function BasketballArt() {
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="ballShade" cx="34%" cy="28%" r="78%">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="52%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#b7410c" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="url(#ballShade)" />
      <g fill="none" stroke="#431407" strokeWidth="2.6" strokeLinecap="round" opacity="0.78">
        <path d="M4.5 50h91" />
        <path d="M50 4.5v91" />
        <path d="M16 15c15 11 24 24 27 37 3 14 0 28-9 39" />
        <path d="M84 15c-15 11-24 24-27 37-3 14 0 28 9 39" />
      </g>
      <circle cx="50" cy="50" r="45.5" fill="none" stroke="#7c2d12" strokeWidth="2" opacity="0.55" />
      <ellipse cx="33" cy="27" rx="13" ry="7" fill="#fff5e6" opacity="0.22" transform="rotate(-28 33 27)" />
    </svg>
  )
}

export function ShootZone({ onFiles, disabled }: ShootZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const courtRef = useRef<HTMLDivElement>(null)
  const holderRef = useRef<HTMLDivElement>(null)
  const rimRef = useRef<SVGEllipseElement>(null)
  const boardRef = useRef<SVGRectElement>(null)

  const pending = useRef<File[]>([])
  const [count, setCount] = useState(0)
  const [phase, setPhase] = useState<Phase>('idle')
  const [fileOver, setFileOver] = useState(false)
  const [added, setAdded] = useState<number | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const spin = useMotionValue(0)
  const scale = useMotionValue(1)
  const opacity = useMotionValue(1)
  const net = useAnimationControls()

  const pos = useRef({ x: 0, y: 0 })
  const vel = useRef({ x: 0, y: 0 })
  const rotation = useRef(0)
  const frame = useRef<number | null>(null)
  const lastTime = useRef(0)
  const goal = useRef<Goal | null>(null)
  const drag = useRef<DragState | null>(null)
  const noteTimer = useRef<number | null>(null)
  const addedTimer = useRef<number | null>(null)

  const stopFrame = useCallback(() => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current)
    frame.current = null
  }, [])

  const showNote = useCallback((text: string) => {
    setNote(text)
    if (noteTimer.current) window.clearTimeout(noteTimer.current)
    noteTimer.current = window.setTimeout(() => setNote(null), 3000)
  }, [])

  const measure = useCallback((): Goal | null => {
    const court = courtRef.current?.getBoundingClientRect()
    const holder = holderRef.current?.getBoundingClientRect()
    const rim = rimRef.current?.getBoundingClientRect()
    const board = boardRef.current?.getBoundingClientRect()
    if (!court || !holder || !rim || !board) return null
    const homeX = holder.left + holder.width / 2
    const homeY = holder.top + holder.height / 2
    const pad = holder.width / 2
    return {
      rimX: rim.left + rim.width / 2 - homeX,
      rimY: rim.top + rim.height / 2 - homeY,
      board: {
        left: board.left - homeX,
        right: board.right - homeX,
        top: board.top - homeY,
        bottom: board.bottom - homeY,
      },
      bounds: {
        left: court.left + pad - homeX,
        right: court.right - pad - homeX,
        top: court.top + pad - homeY,
        bottom: court.bottom - pad * 0.4 - homeY,
      },
    }
  }, [])

  const commit = useCallback(() => {
    const files = pending.current
    pending.current = []
    setCount(0)
    if (!files.length) return
    setAdded(files.length)
    if (addedTimer.current) window.clearTimeout(addedTimer.current)
    addedTimer.current = window.setTimeout(() => setAdded(null), 2400)
    onFiles(files)
  }, [onFiles])

  const score = useCallback(
    (target: Goal) => {
      stopFrame()
      x.stop()
      y.stop()
      spin.stop()
      setPhase('score')
      void animate(x, target.rimX, { duration: 0.2, ease: 'easeOut' })
      void animate(y, target.rimY - 6, { duration: 0.2, ease: 'easeOut' })
      void animate(scale, 0.44, { duration: 0.22, ease: 'easeOut' })

      window.setTimeout(() => {
        void net.start({
          scaleY: [1, 1.22, 0.94, 1],
          y: [0, 9, 2, 0],
          transition: { duration: 0.52, ease: 'easeOut' },
        })
        void animate(y, target.rimY + 62, { duration: 0.42, ease: 'easeIn' })
        void animate(scale, 0.12, { duration: 0.42, ease: 'easeIn' })
        void animate(opacity, 0, { duration: 0.36, delay: 0.2 })
      }, 140)

      window.setTimeout(() => commit(), 660)

      window.setTimeout(() => {
        pos.current = { x: 0, y: 0 }
        rotation.current = 0
        void animate(opacity, 1, { duration: 0.2 })
        void animate(x, 0, { type: 'spring', stiffness: 220, damping: 22 })
        void animate(y, 0, { type: 'spring', stiffness: 220, damping: 22 })
        void animate(spin, 0, { type: 'spring', stiffness: 220, damping: 22 })
        void animate(scale, 1, { type: 'spring', stiffness: 220, damping: 20 })
        setPhase('idle')
      }, 940)
    },
    [commit, net, opacity, scale, spin, stopFrame, x, y],
  )

  const reset = useCallback(() => {
    stopFrame()
    setPhase('idle')
    pos.current = { x: 0, y: 0 }
    rotation.current = 0
    void animate(x, 0, { type: 'spring', stiffness: 210, damping: 20 })
    void animate(y, 0, { type: 'spring', stiffness: 210, damping: 20 })
    void animate(spin, 0, { type: 'spring', stiffness: 210, damping: 20 })
  }, [spin, stopFrame, x, y])

  const runFrame = useCallback(
    function step(now: number) {
      const dt = Math.min(34, Math.max(6, now - lastTime.current)) / 16.6667
      lastTime.current = now
      vel.current.y += GRAVITY * dt
      pos.current.x += vel.current.x * dt
      pos.current.y += vel.current.y * dt
      rotation.current += vel.current.x * dt * 0.7
      x.set(pos.current.x)
      y.set(pos.current.y)
      spin.set(rotation.current)

      const target = goal.current
      // Only score on the way down, so the lob drops in instead of clipping the board.
      if (target && vel.current.y >= 0 && hitsGoal(target, pos.current, 24)) {
        score(target)
        return
      }
      if (pos.current.y > (target ? target.bounds.bottom : 300) + 70) {
        showNote('Off the rim — drag the ball back and shoot again')
        reset()
        return
      }
      frame.current = window.requestAnimationFrame(step)
    },
    [reset, score, showNote, spin, x, y],
  )

  /**
   * The release always gets the arc that lands on the rim: a high lob that
   * comes down through the hoop, whatever direction the ball was flicked.
   */
  const aimAssist = useCallback((target: Goal) => {
    const flightFrames = 46
    vel.current = {
      x: (target.rimX - pos.current.x) / flightFrames,
      y: (target.rimY - pos.current.y) / flightFrames - 0.5 * GRAVITY * flightFrames,
    }
  }, [])

  const autoShoot = useCallback(() => {
    const target = measure()
    if (!target) return
    goal.current = target
    stopFrame()
    pos.current = { x: 0, y: 0 }
    rotation.current = 0
    setPhase('fly')
    void animate(x, [0, -10, 6, target.rimX], { duration: 0.72, times: [0, 0.32, 0.68, 1], ease: 'easeOut' })
    void animate(y, [0, -110, target.rimY - 40, target.rimY], { duration: 0.72, times: [0, 0.32, 0.68, 1], ease: 'easeOut' })
    void animate(scale, [1, 0.82, 0.6, 0.46], { duration: 0.72 })
    void animate(spin, 360, { duration: 0.72, ease: 'linear' })
    window.setTimeout(() => score(target), 730)
  }, [measure, score, spin, stopFrame, x, y, scale])

  const openPicker = useCallback(() => {
    if (!disabled) inputRef.current?.click()
  }, [disabled])

  const acceptFiles = useCallback((incoming: FileList | File[]) => {
    const list = Array.from(incoming)
    if (!list.length) return
    const merged = [...pending.current]
    for (const file of list) {
      if (!merged.some((item) => item.name === file.name && item.size === file.size)) merged.push(file)
    }
    pending.current = merged.slice(0, MAX_FILES)
    setCount(pending.current.length)
    showNote(
      `${pending.current.length} file${pending.current.length === 1 ? '' : 's'} loaded — drag the ball into the hoop`,
    )
  }, [showNote])

  function onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (disabled || phase === 'fly' || phase === 'score') return
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      /* Synthetic or already-released pointers cannot be captured; dragging still works. */
    }
    drag.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: 0,
      startedAt: performance.now(),
      samples: [{ x: 0, y: 0, t: performance.now() }],
    }
  }

  function onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const state = drag.current
    if (!state || state.id !== event.pointerId) return
    const dx = event.clientX - state.startX
    const dy = event.clientY - state.startY
    state.moved = Math.max(state.moved, Math.hypot(dx, dy))
    if (state.moved > 4) setPhase('drag')

    const target = measure()
    const nextX = target ? clamp(dx, target.bounds.left, target.bounds.right) : dx
    const nextY = target ? clamp(dy, target.bounds.top, target.bounds.bottom) : dy
    pos.current = { x: nextX, y: nextY }
    x.set(nextX)
    y.set(nextY)

    state.samples.push({ x: nextX, y: nextY, t: performance.now() })
    if (state.samples.length > 8) state.samples.shift()
  }

  function onPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const state = drag.current
    if (!state || state.id !== event.pointerId) return
    drag.current = null

    if (state.moved < 5 && performance.now() - state.startedAt < 400) {
      pos.current = { x: 0, y: 0 }
      x.set(0)
      y.set(0)
      setPhase('idle')
      openPicker()
      return
    }

    const target = measure()
    if (!target) return
    goal.current = target

    const samples = state.samples
    const first = samples[0]
    const last = samples[samples.length - 1]
    const frames = Math.max(1, (last.t - first.t) / 16.6667)
    vel.current = {
      x: clamp((last.x - first.x) / frames, -MAX_SPEED, MAX_SPEED),
      y: clamp((last.y - first.y) / frames, -MAX_SPEED, MAX_SPEED),
    }
    aimAssist(target)
    rotation.current = 0
    spin.set(0)
    setPhase('fly')
    lastTime.current = performance.now()
    frame.current = window.requestAnimationFrame(runFrame)
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    if (disabled) return
    if (!count) {
      openPicker()
      return
    }
    autoShoot()
  }

  function onDrop(event: ReactDragEvent<HTMLDivElement>) {
    event.preventDefault()
    setFileOver(false)
    if (disabled) return
    if (event.dataTransfer?.files?.length) acceptFiles(event.dataTransfer.files)
  }

  useEffect(
    () => () => {
      stopFrame()
      if (noteTimer.current) window.clearTimeout(noteTimer.current)
      if (addedTimer.current) window.clearTimeout(addedTimer.current)
    },
    [stopFrame],
  )

  const holding = phase === 'drag'
  const shooting = phase === 'fly' || phase === 'score'

  return (
    <div
      ref={courtRef}
      className={`shootzone ${fileOver ? 'is-live' : ''} ${disabled ? 'is-disabled' : ''} ${holding ? 'is-holding' : ''}`}
      onDragOver={(event) => {
        event.preventDefault()
        if (!disabled) setFileOver(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFileOver(false)
      }}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        className="sr-only"
        onChange={(event) => {
          const files = event.target.files
          if (files?.length) acceptFiles(files)
          event.target.value = ''
        }}
      />

      <div className={`hoop ${fileOver ? 'is-live' : ''}`} aria-hidden="true">
        <motion.span className="aim-ring" aria-hidden="true" animate={{ opacity: holding ? 1 : 0 }} transition={{ duration: 0.16 }} />
        <svg viewBox="0 0 240 190">
          <defs>
            <linearGradient id="boardShade" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2563eb" />
              <stop offset="48%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#6366f1" />
            </linearGradient>
            <linearGradient id="rimShade" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f97316" />
              <stop offset="55%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>
          <rect x="34" y="6" width="172" height="94" rx="8" className="hoop-board" fill="url(#boardShade)" ref={boardRef} />
          <rect x="96" y="52" width="48" height="38" rx="2" className="hoop-square" />
          <path d="M60 40h120" className="hoop-stem" />
          <ellipse cx="120" cy="112" rx="46" ry="11.5" className="hoop-rim" ref={rimRef} />
          <motion.g className="hoop-net" animate={net}>
            <path d="M78 114c2 28 19 44 42 44s40-16 42-44" className="net-strand" />
            <path d="M84 116l12 38M100 119l6 40M120 120v40M140 119l-6 40M156 116l-12 38" className="net-strand" />
            <path d="M86 132c20 8 48 8 68 0M92 146c16 6 40 6 56 0" className="net-strand" />
          </motion.g>
        </svg>

        <AnimatePresence>
          {added !== null ? (
            <motion.span
              className="shot-badge"
              initial={{ opacity: 0, y: 10, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.95 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
            >
              <Icon name="check" size={12} />+{added} file{added === 1 ? '' : 's'}
            </motion.span>
          ) : null}
        </AnimatePresence>
      </div>

      <p className="court-kicker mono">
        {fileOver ? 'Release over the hoop' : holding ? 'Aim at the rim' : 'Shoot to convert'}
      </p>
      <p className="court-title">
        {count > 0
          ? holding
            ? 'Let it fly'
            : `${count} file${count === 1 ? '' : 's'} on the ball`
          : 'Drop files on the court'}
      </p>
      <p className="court-sub">
        {count > 0 ? (
          'drag the ball into the hoop — the board counts too'
        ) : (
          <>
            or{' '}
            <button type="button" className="court-pick" onClick={openPicker} disabled={disabled}>
              tap the ball
            </button>{' '}
            to pick files from this computer
          </>
        )}
      </p>
      <p className="court-hint mono">PNG · JPG · WEBP · AVIF · PDF · XLSX · CSV · JSON · YAML · MD · HTML · EPUB</p>
      <p className="court-limit">Up to 10 files, 200 MB each. Signatures are checked before anything runs.</p>
      <p className="court-note" aria-live="polite">
        {note ?? ''}
      </p>

      <motion.div
        ref={holderRef}
        className={`ball-holder ${holding ? 'is-holding' : ''}`}
        style={{ x, y, rotate: spin, scale, opacity }}
      >
        <button
          type="button"
          className={`ball-button ${shooting ? 'is-shooting' : ''}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
          disabled={disabled}
          aria-label={
            count > 0
              ? `Shoot ${count} file${count === 1 ? '' : 's'} into the hoop`
              : 'Choose files to convert'
          }
        >
          <span className="ball-float">
            <BasketballArt />
          </span>
          {count > 0 ? <span className="ball-loaded mono">{count}</span> : null}
        </button>
      </motion.div>
    </div>
  )
}
