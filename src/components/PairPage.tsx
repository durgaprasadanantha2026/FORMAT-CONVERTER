import React from 'react'
import { FORMATS, formatLabel, pairFor, CATEGORIES } from '../lib/formats'
import { Icon } from './Icon'

interface PairPageProps {
  from: string
  to: string
  converter: React.ReactNode
  onNavigate: (path: string, hash?: string) => void
}

function categoryName(id: string | undefined): string {
  return CATEGORIES.find((category) => category.id === id)?.label ?? 'Files'
}


export function PairPage({ from, to, converter, onNavigate }: PairPageProps) {
  const pair = pairFor(from as any, to as any)
  const source = pair?.from ? (FORMATS.find((f) => f.id === pair.from) as any) : null
  const target = pair?.to ? (FORMATS.find((f) => f.id === pair.to) as any) : null

  if (!pair || !source || !target) {
    return (
      <div className="shell pair-shell">
        <button type="button" className="back-link" onClick={() => onNavigate('/')}>
          <Icon name="arrowLeft" size={14} />
          All converters
        </button>
        <div className="pair-missing">
          <h1>No route for that pair</h1>
          <p>
            The format registry has no conversion from {formatLabel(from as any)} to {formatLabel(to as any)}. Pick
            a pair from the formats page instead.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('/', 'formats')}>
            Browse formats
          </button>
        </div>
      </div>
    )
  }

  const client = true

  return (
    <div className="shell pair-shell">
      <button type="button" className="back-link" onClick={() => onNavigate('/')}>
        <Icon name="arrowLeft" size={14} />
        All converters
      </button>

      <header className="pair-head">
        <p className="kicker mono">{categoryName(source?.category)} conversion</p>
        <h1 className="pair-title">
          {source?.label} to {target?.label}
        </h1>
        <p className="pair-lead">
          This conversion runs entirely in this browser: your {source?.label} file is read in a worker and the {target?.label} output is written in memory. Nothing is uploaded, and the page keeps working offline once it has loaded.
        </p>
        <ul className="badges">
          <li className="badge is-browser">
            <Icon name="cpu" size={13} />
            Runs in this browser
          </li>
          <li className="badge mono">
            .{source?.ext} → .{target?.ext}
          </li>
          <li className="badge mono">{source?.kind === 'text' ? 'text' : 'binary'} → {target?.kind === 'text' ? 'text' : 'binary'}</li>
        </ul>
      </header>

      <div className="pair-converter">{converter}</div>

      <div className="pair-detail">
        <section className="detail-block">
          <h2>How to convert {source?.label} to {target?.label}</h2>
          <ol className="steps">
            <li>
              <span className="step-index mono">01</span>
              <div>
                <p className="step-title">Drop your {source?.label} file above</p>
                <p className="step-text">
                  Up to ten files at once, 200 MB each. The first bytes are checked so a renamed file
                  cannot pose as {source?.label}.
                </p>
              </div>
            </li>
            <li>
              <span className="step-index mono">02</span>
              <div>
                <p className="step-title">Keep or change the target</p>
                <p className="step-text">
                  {target?.label} is selected for you. Per-file options cover quality, sizing,
                  indentation, bitrate or page range where they apply.
                </p>
              </div>
            </li>
            <li>
              <span className="step-index mono">03</span>
              <div>
                <p className="step-title">Convert and download</p>
                <p className="step-text">
                  {client
                    ? 'The output is built in memory and offered as a download. You can preview it first, or bundle several results into one ZIP.'
                    : `The output is built in memory and offered as a download. You can preview it first, or bundle several results into one ZIP. ${target?.label} file directly to this tab.`}
                </p>
              </div>
            </li>
          </ol>
        </section>

        <section className="detail-block">
          <h2>Format comparison</h2>
          <div className="table-scroll">
            <table className="compare-table">
              <thead>
                <tr>
                  <th scope="col">Attribute</th>
                  <th scope="col">{source?.label}</th>
                  <th scope="col">{target?.label}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Category</th>
                  <td>{categoryName(source?.category)}</td>
                  <td>{categoryName(target?.category)}</td>
                </tr>
                <tr>
                  <th scope="row">Extension</th>
                  <td className="mono">.{source?.ext}</td>
                  <td className="mono">.{target?.ext}</td>
                </tr>
                <tr>
                  <th scope="row">Content</th>
                  <td>{source?.kind === 'text' ? 'Text' : 'Binary'}</td>
                  <td>{target?.kind === 'text' ? 'Text' : 'Binary'}</td>
                </tr>
                <tr>
                  <th scope="row">Handled by</th>
                  <td>Browser</td>
                  <td>Browser</td>
                </tr>
                <tr>
                  <th scope="row">This route</th>
                  <td colSpan={2} className="mono">
                    {from}-to-{to} · {pair?.path}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Notes</th>
                  <td>{source?.note ?? '—'}</td>
                  <td>{target?.note ?? '—'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="detail-block">
          <h2>Questions</h2>
          <div className="faq">
            <details>
              <summary>Is my {source?.label} file uploaded anywhere?</summary>
              <p>
                No. The conversion runs in this tab, using canvas and Web Workers. There is no remote conversion service in this application and no analytics request carries file data.
              </p>
            </details>
            <details>
              <summary>Does this work with no internet connection?</summary>
              <p>
                Yes. The app shell is precached by a service worker, and the conversion code is bundled
                locally. The conversion uses only browser APIs, never external binaries.
              </p>
            </details>
            <details>
              <summary>What if the conversion fails?</summary>
              <p>
                The row shows the reason rather than a generic error: a signature mismatch, a truncated
                file, an unsupported encoder, or a missing native tool are reported separately. Nothing
                is retried online behind your back.
              </p>
            </details>
            <details>
              <summary>Are there size limits?</summary>
              <p>
                Ten files per batch, 200 MB per file, and a 16,384 × 16,384 pixel ceiling for image
                work. Archives are checked for expansion bombs before they are repacked.
              </p>
            </details>
          </div>
        </section>
      </div>
    </div>
  )
}