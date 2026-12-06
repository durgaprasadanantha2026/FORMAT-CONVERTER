import { BIN_DAYS, type HistoryEntry, type StorageUsage } from '../lib/db'
import { formatLabel } from '../lib/formats'
import { formatBytes, formatDuration } from '../lib/formatting'
import { Icon } from './Icon'
import { SectionHead } from './SectionHead'

interface HistoryPanelProps {
  entries: HistoryEntry[]
  bin: HistoryEntry[]
  usage: StorageUsage | null
  note: string | null
  keepResults: boolean
  onToggleKeep: (value: boolean) => void
  onClear: () => void
  onDelete: (id: string) => void
  onRestore: (id: string) => void
  onPurge: (id: string) => void
  onDownload: (entry: HistoryEntry) => void
  onRefresh: () => void
}

function daysLeft(deletedAt: number | undefined): number {
  if (!deletedAt) return BIN_DAYS
  const elapsed = Date.now() - deletedAt
  return Math.max(0, Math.ceil((BIN_DAYS * 24 * 60 * 60 * 1000 - elapsed) / (24 * 60 * 60 * 1000)))
}

function when(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function HistoryPanel({
  entries,
  bin,
  usage,
  note,
  keepResults,
  onToggleKeep,
  onClear,
  onDelete,
  onRestore,
  onPurge,
  onDownload,
  onRefresh,
}: HistoryPanelProps) {
  const percent = usage && usage.quota > 0 ? Math.min(100, (usage.usage / usage.quota) * 100) : 0
  const empty = entries.length === 0 && bin.length === 0

  return (
    <section className="section" id="history">
      <SectionHead
        index="04"
        title="History"
        note="Conversion metadata stays in this browser's IndexedDB. Output files are kept only if you ask."
        aside={
          <button type="button" className="btn btn-ghost btn-sm" onClick={onRefresh}>
            <Icon name="refresh" size={14} />
            Refresh
          </button>
        }
      />

      <div className="history-panel">
        <div className="history-controls">
          <label className="switch">
            <input
              type="checkbox"
              checked={keepResults}
              onChange={(event) => onToggleKeep(event.target.checked)}
            />
            <span>Keep converted files in this browser</span>
          </label>

          <div className="storage">
            <div className="storage-head">
              <span className="mono">
                {usage ? `${formatBytes(usage.usage)} of ${formatBytes(usage.quota)} used` : 'Storage estimate unavailable'}
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClear} disabled={empty}>
                <Icon name="trash" size={14} />
                Clear local cache
              </button>
            </div>
            <div className="meter" aria-hidden="true">
              <span style={{ width: `${percent}%` }} />
            </div>
          </div>
        </div>

        {note ? <p className="history-note">{note}</p> : null}

        {entries.length === 0 ? (
          <p className="history-empty">
            {bin.length > 0
              ? `No conversions in the history. ${bin.length} item${bin.length === 1 ? '' : 's'} waiting in the recycle bin below.`
              : 'Nothing has been converted on this device yet. Finished jobs appear here with their sizes and timings.'}
          </p>
        ) : (
          <ul className="history-list">
            {entries.map((entry) => (
              <li key={entry.id} className="history-item">
                <div className="history-main">
                  <p className="history-name" title={entry.outName}>
                    {entry.outName}
                  </p>
                  <p className="history-meta mono">
                    {formatLabel(entry.from as any)} → {formatLabel(entry.to as any)} · {formatBytes(entry.sizeIn)} →{' '}
                    {formatBytes(entry.sizeOut)} · {formatDuration(entry.durationMs ?? 0)} ·{' '}
                    browser
                  </p>
                </div>
                <span className="history-time mono">{when(entry.at)}</span>
                <div className="history-actions">
                  {entry.kept ?? false ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDownload(entry)}>
                      <Icon name="download" size={14} />
                      Download
                    </button>
                  ) : (
                    <span className="history-kept mono">metadata only</span>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onDelete(entry.id)}
                    aria-label={`Delete history entry for ${entry.outName}`}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {bin.length > 0 ? (
          <div className="recycle-bin">
            <p className="recycle-head">
              <Icon name="trash" size={14} />
              Recycle bin
              <span className="recycle-note mono">kept for {BIN_DAYS} days</span>
            </p>
            <ul className="history-list">
              {bin.map((entry) => (
                <li key={entry.id} className="history-item is-binned">
                  <div className="history-main">
                    <p className="history-name" title={entry.outName}>
                      {entry.outName}
                    </p>
                    <p className="history-meta mono">
                      deleted {when(entry.deletedAt ?? entry.at)} · {daysLeft(entry.deletedAt)} day
                      {daysLeft(entry.deletedAt) === 1 ? '' : 's'} left · {formatBytes(entry.sizeOut)}
                    </p>
                  </div>
                  <div className="history-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRestore(entry.id)}>
                      Restore
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onPurge(entry.id)}
                      aria-label={`Delete ${entry.outName} forever`}
                    >
                      Delete forever
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  )
}
