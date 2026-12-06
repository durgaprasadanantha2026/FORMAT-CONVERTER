import { useEffect, useState } from 'react'
import { isTextual } from '../lib/formatting'
import { formatBytes } from '../lib/formatting'
import type { ResultFile } from '../lib/types'
import { Icon } from './Icon'

type PreviewKind = 'image' | 'pdf' | 'audio' | 'video' | 'text' | 'none'

function kindOf(file: ResultFile): PreviewKind {
  if (file.mime.startsWith('image/')) return 'image'
  if (file.mime === 'application/pdf') return 'pdf'
  if (file.mime.startsWith('audio/')) return 'audio'
  if (file.mime.startsWith('video/')) return 'video'
  if (isTextual(file.mime, file.name)) return 'text'
  return 'none'
}

export function PreviewDialog({ file, onClose }: { file: ResultFile; onClose: () => void }) {
  const kind = kindOf(file)
  const [url, setUrl] = useState<string | null>(null)
  const [text, setText] = useState<string | null>(null)
  const [truncated, setTruncated] = useState(false)
  const [textError, setTextError] = useState<string | null>(null)

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file.blob)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file])

  useEffect(() => {
    if (kind !== 'text') return
    let cancelled = false
    file.blob
      .text()
      .then((content) => {
        if (cancelled) return
        const limit = 200_000
        setTruncated(content.length > limit)
        setText(content.slice(0, limit))
      })
      .catch(() => {
        if (!cancelled) setTextError('This text output could not be read back.')
      })
    return () => {
      cancelled = true
    }
  }, [file, kind])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [onClose])

  return (
    <div className="overlay" role="presentation" onMouseDown={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`Preview of ${file.name}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="dialog-head">
          <div className="dialog-title">
            <h2>{file.name}</h2>
            <p className="mono">
              {file.mime || 'application/octet-stream'} · {formatBytes(file.blob.size)}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close preview" autoFocus>
            <Icon name="close" size={16} />
          </button>
        </header>

        <div className="dialog-body">
          {kind === 'image' && url ? <img src={url} alt={`Converted output ${file.name}`} /> : null}
          {kind === 'pdf' && url ? <iframe src={url} title={`PDF preview of ${file.name}`} /> : null}
          {kind === 'audio' && url ? <audio src={url} controls /> : null}
          {kind === 'video' && url ? <video src={url} controls /> : null}
          {kind === 'text' ? (
            textError ? (
              <p className="error-line">{textError}</p>
            ) : (
              <>
                <pre className="text-preview">{text ?? 'Reading…'}</pre>
                {truncated ? <p className="preview-note">Showing the first 200,000 characters.</p> : null}
              </>
            )
          ) : null}
          {kind === 'none' ? (
            <p className="preview-note">
              This format has no in-browser preview. Download the file to open it with your own tools.
            </p>
          ) : null}
        </div>

        <footer className="dialog-foot">
          <p className="mono muted">Preview is rendered from the converted blob in this tab.</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Close
          </button>
        </footer>
      </div>
    </div>
  )
}
