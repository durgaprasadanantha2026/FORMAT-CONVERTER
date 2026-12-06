import { useState } from 'react'
import { filterTargets, useCapabilities } from '../lib/capabilities'
import { FORMATS, formatLabel } from '../lib/formats'
import { downloadBlob, formatBytes, formatDuration, sizeDelta } from '../lib/formatting'
import type { ConvertOptions, Job } from '../lib/types'
import { Icon } from './Icon'
import { OptionsPanel } from './OptionsPanel'

interface FileRowProps {
  job: Job
  index: number
  busy: boolean
  onTargetChange: (to: string) => void
  onOptionsChange: (patch: Partial<ConvertOptions>) => void
  onConvert: () => void
  onRemove: () => void
  onPreview: () => void
}

export function FileRow({
  job,
  index,
  busy,
  onTargetChange,
  onOptionsChange,
  onConvert,
  onRemove,
  onPreview,
}: FileRowProps) {
  const [optionsOpen, setOptionsOpen] = useState(false)
  const caps = useCapabilities()
  const targets = filterTargets(
    FORMATS.filter((f) => f.id !== job.from),
    (target) => target.id,
    caps,
  )
  const done = job.status === 'done' && job.result
  const converting = job.status === 'converting'
  const errored = job.status === 'error'
  const delta = done && job.result ? sizeDelta(job.size, job.result.blob.size) : ''

  return (
    <li className="file-row" data-status={job.status}>
      <div className="file-main">
        <span className="row-index mono" aria-hidden="true">
          {String(index + 1).padStart(2, '0')}
        </span>

        <div className="file-id">
          <p className="file-name" title={job.name}>
            {job.name}
          </p>
          <p className="file-meta mono">
            {formatBytes(job.size)}
            {job.from ? ` · ${String(job.from).toUpperCase()}` : ''}
            {done && job.result ? ' · in-browser' : ''}
          </p>
        </div>

        <div className="file-route">
          <span className="fmt-chip mono">{job.from ? formatLabel(job.from as any) : '—'}</span>
          <Icon name="arrowRight" size={14} className="route-arrow" />
          <span className="select-wrap">
            <select
              className="target-select mono"
              value={job.to ?? ''}
              onChange={(event) => onTargetChange(event.target.value)}
              disabled={!job.from || errored || converting || busy}
              aria-label={`Convert ${job.name} to`}
            >
              {!job.to ? <option value="">Target</option> : null}
              {targets.map((target) => {
                return (
                  <option key={target.id} value={target.id}>
                    {target.label}
                  </option>
                )
              })}
            </select>
          </span>
        </div>

        <div className="file-actions">
          {job.status === 'ready' ? (
            <>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setOptionsOpen((open) => !open)}
                aria-expanded={optionsOpen}
              >
                Options
                <Icon name="chevron" size={13} className={optionsOpen ? 'chevron-up' : ''} />
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={onConvert} disabled={busy || !job.to}>
                Convert
              </button>
            </>
          ) : null}

          {converting ? (
            <span className="converting mono">
              <span className="spinner" aria-hidden="true" />
              {Math.round(job.progress)}%
            </span>
          ) : null}

          {done && job.result ? (
            <>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onPreview}>
                Preview
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => job.result && downloadBlob(job.result.blob, job.result.name)}
              >
                <Icon name="download" size={14} />
                Download
              </button>
            </>
          ) : null}

          <button
            type="button"
            className="icon-btn"
            onClick={onRemove}
            disabled={converting || busy}
            aria-label={`Remove ${job.name} from the queue`}
          >
            <Icon name="close" size={15} />
          </button>
        </div>
      </div>

      {converting ? (
        <div
          className="progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(job.progress)}
          aria-label={`Converting ${job.name}`}
        >
          <span style={{ width: `${job.progress}%` }} />
        </div>
      ) : null}

      {done && job.result ? (
        <div className="result-line mono">
          <span className="result-name">{job.result.name}</span>
          <span className="dot-sep" aria-hidden="true">
            ·
          </span>
          <span>
            {formatBytes(job.size)} → {formatBytes(job.result.blob.size)}
          </span>
          {delta ? (
            <span className={job.result.blob.size <= job.size ? 'delta is-smaller' : 'delta is-larger'}>{delta}</span>
          ) : null}
          {job.durationMs ? <span className="muted">{formatDuration(job.durationMs)}</span> : null}
          <span className="muted">in-browser</span>
        </div>
      ) : null}

      {errored ? (
        <p className="error-line">
          <Icon name="alert" size={14} />
          {job.error}
        </p>
      ) : null}

      {optionsOpen && job.status === 'ready' ? (
        <OptionsPanel job={job} onChange={onOptionsChange} />
      ) : null}
    </li>
  )
}