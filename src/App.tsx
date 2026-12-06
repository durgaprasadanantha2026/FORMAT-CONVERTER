import { useCallback, useEffect, useState } from 'react'
import { Converter } from './components/Converter'
import { Footer } from './components/Footer'
import { FormatsSection } from './components/FormatsSection'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { HistoryPanel } from './components/HistoryPanel'
import { Limitations } from './components/Limitations'
import { PairPage } from './components/PairPage'
import { ThemeWave } from './components/ThemeWave'
import {
  clearHistory,
  deleteHistoryEntry,
  listBin,
  listHistory,
  purgeHistoryEntry,
  readStoredBlob,
  restoreHistoryEntry,
  storageUsage,
  type HistoryEntry,
  type StorageUsage,
} from './lib/db'
import { downloadBlob } from './lib/formatting'
import { pairFor, parsePairSlug } from './lib/formats'
import { loadTheme, loadKeepResults, saveTheme, saveKeepResults, type Theme } from './lib/prefs'

type Route = { kind: 'home' } | { kind: 'pair'; from: string; to: string; slug: string }

function readRoute(): Route {
  const match = /^\/convert\/([a-z0-9-]+)\/?$/.exec(window.location.pathname)
  if (match) {
    const parsed = parsePairSlug(match[1])
    if (parsed) return { kind: 'pair', from: parsed.from, to: parsed.to, slug: match[1] }
  }
  return { kind: 'home' }
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => readRoute())
  const [theme, setTheme] = useState<Theme>(() => loadTheme())
  const [pendingTheme, setPendingTheme] = useState<Theme | null>(null)
  const [online, setOnline] = useState<boolean>(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  const [keepResults, setKeepResults] = useState<boolean>(() => loadKeepResults())
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [bin, setBin] = useState<HistoryEntry[]>([])
  const [usage, setUsage] = useState<StorageUsage | null>(null)
  const [historyNote, setHistoryNote] = useState<string | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    saveTheme(theme)
  }, [theme])

  useEffect(() => {
    const onPopState = () => setRoute(readRoute())
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('popstate', onPopState)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  useEffect(() => {
    if (!window.location.hash) return
    const id = window.location.hash.slice(1)
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ block: 'start' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (route.kind === 'pair') {
      const source = route.from.toUpperCase()
      const target = route.to.toUpperCase()
      document.title = `${source} to ${target} — OmniConvert`
    } else {
      document.title = 'OmniConvert — convert files offline, on your device'
    }
  }, [route])

  const toggleTheme = useCallback(() => {
    if (pendingTheme) return
    setPendingTheme(theme === 'dark' ? 'light' : 'dark')
  }, [theme, pendingTheme])

  const applyPendingTheme = useCallback(() => {
    if (pendingTheme) setTheme(pendingTheme)
  }, [pendingTheme])

  const clearPendingTheme = useCallback(() => setPendingTheme(null), [])

  const navigate = useCallback((path: string, hash?: string) => {
    const target = hash ? `${path}#${hash}` : path
    if (target !== `${window.location.pathname}${window.location.hash}`) {
      window.history.pushState({}, '', target)
    }
    setRoute(readRoute())
    if (hash) {
      window.setTimeout(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 30)
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
  }, [])

  const toggleKeep = useCallback((value: boolean) => {
    setKeepResults(value)
    saveKeepResults(value)
  }, [])

  const refreshHistory = useCallback(async () => {
    const [entries, binned, estimate] = await Promise.all([listHistory(10), listBin(), storageUsage()])
    setHistory(entries)
    setBin(binned)
    setUsage(estimate)
  }, [])

  useEffect(() => {
    void refreshHistory()
  }, [refreshHistory])

  const clearAllHistory = useCallback(async () => {
    if (
      !window.confirm(
        'Clear the conversion history, the recycle bin and every file kept in this browser? This cannot be undone.',
      )
    ) {
      return
    }
    await clearHistory()
    setHistoryNote('Local storage cleared. The meter now reads 0 B.')
    await refreshHistory()
  }, [refreshHistory])

  const removeHistoryEntry = useCallback(
    async (id: string) => {
      await deleteHistoryEntry(id)
      setHistoryNote('Moved to the recycle bin. It is kept for 30 days.')
      await refreshHistory()
    },
    [refreshHistory],
  )

  const restoreEntry = useCallback(
    async (id: string) => {
      await restoreHistoryEntry(id)
      setHistoryNote('Restored to the history list.')
      await refreshHistory()
    },
    [refreshHistory],
  )

  const purgeEntry = useCallback(
    async (id: string) => {
      await purgeHistoryEntry(id)
      setHistoryNote('Removed from the recycle bin for good.')
      await refreshHistory()
    },
    [refreshHistory],
  )

  const downloadHistoryEntry = useCallback(async (entry: HistoryEntry) => {
    const blob = await readStoredBlob(entry.id)
    if (!blob || blob.size === 0) {
      setHistoryNote('That output is no longer stored in this browser. Run the conversion again to download it.')
      return
    }
    downloadBlob(blob, entry.outName)
    setHistoryNote(`Downloaded ${entry.outName}.`)
  }, [])

  return (
    <>
      <a className="skip-link" href="#converter">
        Skip to converter
      </a>
      <Header
        online={online}
        checking={false}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={navigate}
      />

      <main>
        {route.kind === 'home' ? (
          <>
            <Hero onNavigate={navigate} />
            <Converter key="home" preset={null} keepResults={keepResults} onSaved={refreshHistory} />
            <FormatsSection onNavigate={navigate} />
            <HistoryPanel
              entries={history}
              bin={bin}
              usage={usage}
              note={historyNote}
              keepResults={keepResults}
              onToggleKeep={toggleKeep}
              onClear={() => void clearAllHistory()}
              onDelete={(id) => void removeHistoryEntry(id)}
              onRestore={(id) => void restoreEntry(id)}
              onPurge={(id) => void purgeEntry(id)}
              onDownload={(entry) => void downloadHistoryEntry(entry)}
              onRefresh={() => void refreshHistory()}
            />
            <Limitations />
          </>
        ) : (
          <PairPage
            from={route.from}
            to={route.to}
            onNavigate={navigate}
            converter={
              <Converter
                key={route.slug}
                preset={pairFor(route.from as any, route.to as any) ? { from: route.from, to: route.to } : null}
                keepResults={keepResults}
                onSaved={refreshHistory}
              />
            }
          />
        )}
      </main>

      <Footer />

      {pendingTheme ? (
        <ThemeWave
          key={`${theme}-${pendingTheme}`}
          target={pendingTheme}
          onSwitch={applyPendingTheme}
          onDone={clearPendingTheme}
        />
      ) : null}
    </>
  )
}
