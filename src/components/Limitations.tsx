import { useCapabilities } from '../lib/capabilities'
import { CATEGORIES, dormantFormats } from '../lib/formats'
import { SectionHead } from './SectionHead'

/** Formats the catalogue lists but this build cannot convert, grouped by category. */
function dormantByCategory() {
  return CATEGORIES.map((category) => ({
    label: category.label,
    formats: dormantFormats.filter((spec) => spec.category === category.id),
  })).filter((group) => group.formats.length > 0)
}

export function Limitations() {
  const caps = useCapabilities()
  const groups = dormantByCategory()

  return (
    <section className="section" id="limitations">
      <SectionHead
        index="04"
        title="Limitations"
        note="Everything this build cannot do, written down instead of hidden in an error message."
      />

      <div className="limits">
        <div className="limits-block">
          <h2 className="pair-heading">Formats with no in-browser route</h2>
          <p className="limits-lead">
            These stay in the catalogue for reference. Dropping one gives a clear message and converts
            nothing.
          </p>
          <ul className="limit-list">
            {groups.map((group) => (
              <li key={group.label} className="limit-group">
                <span className="limit-category mono">{group.label}</span>
                <div className="limit-chips">
                  {group.formats.map((spec) => (
                    <span key={spec.id} className="fmt-chip mono">
                      {spec.label}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <p className="limits-foot">
            They need a native codec or document engine (LibreOffice, FFmpeg, 7-Zip). This build has no
            local engine and no server, so it does not pretend otherwise. ZIP is write-only: a BIN file
            can be wrapped into a ZIP here, but an existing ZIP cannot be opened.
          </p>
        </div>

        <div className="limits-block">
          <h2 className="pair-heading">Browser and batch limits</h2>
          <ul className="limit-list">
            <li className="limit-row">
              <span className="limit-title">AVIF output</span>
              <span className="limit-text">
                {caps.avif === false
                  ? 'This browser cannot write AVIF from canvas, so the target is hidden. PNG, JPG, WEBP and PDF still work.'
                  : 'Writing AVIF depends on the browser encoder; the target is hidden when the canvas probe says no.'}
              </span>
            </li>
            <li className="limit-row">
              <span className="limit-title">PDF → PNG / JPG</span>
              <span className="limit-text">
                Page rendering needs a visible tab. In a background tab it pauses, and the conversion is
                stopped at the 60-second limit rather than left hanging.
              </span>
            </li>
            <li className="limit-row">
              <span className="limit-title">Animated images</span>
              <span className="limit-text">
                GIF is read as its first frame only; animations are not preserved.
              </span>
            </li>
            <li className="limit-row">
              <span className="limit-title">Batch size</span>
              <span className="limit-text">
                Ten files and 200 MB per file per batch. Resized images and SVGs are capped at 16,384 ×
                16,384 pixels.
              </span>
            </li>
            <li className="limit-row">
              <span className="limit-title">History retention</span>
              <span className="limit-text">
                The newest 40 entries are kept; recycled entries are purged after 30 days, and kept files
                count toward the storage meter.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  )
}
