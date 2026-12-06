import { useState } from 'react'
import { useQueue } from '../hooks/useQueue'
import { bundleResults } from '../engine/convert'
import { formatLabel } from '../lib/formats'
import { downloadBlob, formatBytes } from '../lib/formatting'
import type { Job } from '../lib/types'
import { ShootZone } from './ShootZone'
import { FileRow } from './FileRow'
import { Icon } from './Icon'
import { PreviewDialog } from './PreviewDialog'
import { SectionHead } from './SectionHead'

interface ConverterProps {
  preset: { from: string; to: string } | null
  keepResults: boolean
  onSaved: () => void
}

export function Converter({ preset, keepResults, onSaved }: ConverterProps) {
  const queue = useQueue({
    keepResults,
    preferredTarget: preset?.to ?? null,
    onSaved,
  })
  const [preview, setPreview] = useState<Job | null>(null)
  const [zipping, setZipping] = useState(false)
  const [batchTarget, setBatchTarget] = useState('')

  const ready = queue.jobs.filter((job) => job.status === 'ready' && job.from && job.to)
  const doneJobs = queue.jobs.filter((job) => job.status === 'done' && job.result)
  const commonTargets = queue.commonTargets()
  const totalBytes = queue.jobs.reduce((sum, job) => sum + job.size, 0)

  async function downloadAll() {
    const results = doneJobs.flatMap((job) => (job.result ? [job.result] : []))
    if (results.length === 0) return
    setZipping(true)
    try {
      if (results.length === 1) {
        downloadBlob(results[0].blob, results[0].name)
      } else {
        const blob = await bundleResults(results)
        downloadBlob(blob, 'omniconvert-converted.zip')
      }
    } finally {
      setZipping(false)
    }
  }

  return (
    <section className="section" id="converter">
      <SectionHead
        index="01"
        title="Convert"
        note="Signature check, then a Web Worker converts. Nothing is uploaded."
      />

      <div className="converter-card">
        <ShootZone onFiles={(files) => void queue.addFiles(files)} disabled={queue.busy} />

        {preset ? (
          <p className="preset-note">
            New files on this page default to{' '}
            <span className="mono">
              {formatLabel(preset.from as any)} → {formatLabel(preset.to as any)}
            </span>
            . Change the target on any row.
          </p>
        ) : null}

        {queue.notice ? <p className="notice">{queue.notice}</p> : null}

        {queue.jobs.length === 0 ? (
          <div className="capabilities-block">
            <p className="capabilities-label mono">Why this is different</p>
            <ul className="capabilities">
              <li className="tone-ok">
                <span className="cap-icon">
                  <Icon name="shield" size={16} />
                </span>
                <span className="cap-text">
                  Renamed executables are rejected by magic-byte checks
                </span>
              </li>
              <li className="tone-accent">
                <span className="cap-icon">
                  <Icon name="cpu" size={16} />
                </span>
                <span className="cap-text">
                  Conversions run in a worker so the interface stays responsive
                </span>
              </li>
              <li className="tone-primary">
                <span className="cap-icon">
                  <Icon name="file" size={16} />
                </span>
                <span className="cap-text">
                  Results live in this tab, never on a server
                </span>
              </li>
            </ul>
          </div>
        ) : (
          <>
            <ul className="file-list">
              {queue.jobs.map((job, index) => (
                <FileRow
                  key={job.id}
                  job={job}
                  index={index}
                  busy={queue.busy}
                  onTargetChange={(to) => queue.setTarget(job.id, to)}
                  onOptionsChange={(patch) => queue.patchOptions(job.id, patch)}
                  onConvert={() => void queue.convertJobs([job.id])}
                  onRemove={() => queue.removeJob(job.id)}
                  onPreview={() => setPreview(job)}
                />
              ))}
            </ul>

            <div className="queue-footer">
              <p className="queue-summary mono">
                {queue.jobs.length} file{queue.jobs.length === 1 ? '' : 's'} · {formatBytes(totalBytes)} in
                {doneJobs.length > 0 ? ` · ${doneJobs.length} converted` : ''}
              </p>
              <div className="queue-buttons">
                {commonTargets.length > 0 && ready.length > 1 ? (
                  <span className="select-wrap">
                    <select
                      className="target-select mono"
                      value={batchTarget}
                      onChange={(event) => {
                        const value = event.target.value
                        setBatchTarget(value)
                        if (value) queue.applyBatchTarget(value)
                      }}
                      aria-label="Convert all files to"
                      disabled={queue.busy}
                    >
                      <option value="">Convert all to…</option>
                      {commonTargets.map((target) => (
                        <option key={target.id} value={target.id}>
                          {target.label}
                        </option>
                      ))}
                    </select>
                  </span>
                ) : null}
                <button type="button" className="btn btn-ghost" onClick={queue.clearJobs} disabled={queue.busy}>
                  Clear
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => void downloadAll()}
                  disabled={doneJobs.length === 0 || zipping}
                >
                  <Icon name="download" size={14} />
                  {zipping ? 'Bundling…' : 'Download all (.zip)'}
                </button>
                {ready.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void queue.convertAll()}
                  >
                    Convert {ready.length} file{ready.length === 1 ? '' : 's'}
                  </button>
                ) : null}
              </div>
            </div>
          </>
        )}
      </div>

      {preview?.result ? <PreviewDialog file={preview.result} onClose={() => setPreview(null)} /> : null}
  </section>
)
}