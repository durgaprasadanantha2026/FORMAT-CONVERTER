import { clientFormatCount } from '../lib/formats'
import { SectionHead } from './SectionHead'

interface EnginePanelProps {
  health: null
  checking: boolean
  onApplyUrl: (url: string) => void
  onCheck: () => void
}

export function EnginePanel(_props: EnginePanelProps) {
  const noteText = `${clientFormatCount} formats convert in this page with nothing installed.`

  return (
    <section className="section" id="engine">
      <SectionHead
        index="03"
        title="Local engine"
        note={noteText}
      />

      <div className="engine-panel">
        <div className="engine-copy">
          <h3 className="engine-title">This page works without a local helper</h3>
          <p className="engine-text">
            27 formats convert entirely in your browser — no native tools, no uploads, no external servers. All conversions stay on your device.
          </p>
        </div>

        <div className="engine-status">
          <div className="engine-state is-off">
            <span className="status-dot" aria-hidden="true" />
            <div>
              <p className="engine-state-title">Not running</p>
              <p className="engine-state-sub mono">—</p>
            </div>
          </div>

          <p className="engine-footnote">
            Browsers handle PDF text/pages, images, audio, video, spreadsheets, archives, and data formats entirely in JavaScript.
          </p>
        </div>
      </div>
    </section>
  )
}