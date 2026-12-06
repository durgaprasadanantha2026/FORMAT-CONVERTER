import type { ReactNode } from 'react'
import { format } from '../lib/formats'
import type { ConvertOptions, Job } from '../lib/types'

interface OptionsPanelProps {
  job: Job
  onChange: (patch: Partial<ConvertOptions>) => void
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  )
}

export function OptionsPanel({ job, onChange }: OptionsPanelProps) {
  const sourceCategory = job.from ? format(job.from)?.category : undefined
  const targetCategory = job.to ? format(job.to)?.category : undefined
  const target = job.to

  const isImage = sourceCategory === 'images' || targetCategory === 'images'
  const isAudio = sourceCategory === 'audio' || targetCategory === 'audio'
  const isVideo = sourceCategory === 'video' || target === 'gif'
  const isData = ['data', 'spreadsheets'].includes(sourceCategory ?? '') && ['data', 'spreadsheets'].includes(targetCategory ?? '')
  const isPdfRaster = job.from === 'pdf' && (target === 'png' || target === 'jpg')
  const qualityApplies = isImage && target !== 'png'

  const { image, data, audio, video, doc } = job.options

  return (
    <div className="options-panel">
      <div className="option-grid">
        {isImage ? (
          <>
            {qualityApplies ? (
              <Field label={`Quality · ${image.quality}`} hint="Higher keeps more detail, larger file.">
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={image.quality}
                  onChange={(event) => onChange({ image: { ...image, quality: Number(event.target.value) } })}
                />
              </Field>
            ) : null}

            <Field label="Width" hint="Pixels. Leave empty to keep the original.">
              <input
                className="field-input mono"
                type="number"
                min={1}
                max={16384}
                value={image.width ?? ''}
                placeholder="auto"
                onChange={(event) =>
                  onChange({
                    image: { ...image, width: event.target.value ? Number(event.target.value) : null },
                  })
                }
              />
            </Field>

            <Field label="Height">
              <input
                className="field-input mono"
                type="number"
                min={1}
                max={16384}
                value={image.height ?? ''}
                placeholder="auto"
                onChange={(event) =>
                  onChange({
                    image: { ...image, height: event.target.value ? Number(event.target.value) : null },
                  })
                }
              />
            </Field>

            <Field label="Aspect ratio">
              <label className="switch">
                <input
                  type="checkbox"
                  checked={image.lockAspect}
                  onChange={(event) => onChange({ image: { ...image, lockAspect: event.target.checked } })}
                />
                <span>Keep proportions</span>
              </label>
            </Field>

            {target === 'jpg' || target === 'pdf' ? (
              <Field label="Background" hint="Fills transparent pixels when the target has no alpha.">
                <input
                  className="field-color"
                  type="color"
                  value={image.background}
                  onChange={(event) => onChange({ image: { ...image, background: event.target.value } })}
                />
              </Field>
            ) : null}

            <Field label="EXIF / GPS">
              <label className="switch">
                <input type="checkbox" checked disabled />
                <span>Always stripped</span>
              </label>
            </Field>
          </>
        ) : null}

        {isPdfRaster ? (
          <>
            <Field label="Pages" hint="For example 1-3,5. Empty means every page.">
              <input
                className="field-input mono"
                type="text"
                value={doc.pageRange}
                placeholder="all"
                onChange={(event) => onChange({ doc: { ...doc, pageRange: event.target.value } })}
              />
            </Field>
            <Field label="Render scale" hint="2× is print quality; 1× is faster.">
              <select
                className="field-input"
                value={doc.scale}
                onChange={(event) => onChange({ doc: { ...doc, scale: Number(event.target.value) } })}
              >
                <option value={1}>1×</option>
                <option value={2}>2×</option>
                <option value={3}>3×</option>
                <option value={4}>4×</option>
              </select>
            </Field>
          </>
        ) : null}

        {isAudio ? (
          <>
            <Field label="Bitrate">
              <select
                className="field-input mono"
                value={audio.bitrate}
                onChange={(event) =>
                  onChange({ audio: { ...audio, bitrate: Number(event.target.value) as 128 | 192 | 256 | 320 } })
                }
              >
                <option value={128}>128 kbps</option>
                <option value={192}>192 kbps</option>
                <option value={256}>256 kbps</option>
                <option value={320}>320 kbps</option>
              </select>
            </Field>
            <Field label="Sample rate">
              <select
                className="field-input mono"
                value={audio.sampleRate}
                onChange={(event) =>
                  onChange({ audio: { ...audio, sampleRate: Number(event.target.value) as 44100 | 48000 } })
                }
              >
                <option value={44100}>44,100 Hz</option>
                <option value={48000}>48,000 Hz</option>
              </select>
            </Field>
            <Field label="Channels">
              <select
                className="field-input"
                value={audio.channels}
                onChange={(event) => onChange({ audio: { ...audio, channels: event.target.value as 'mono' | 'stereo' } })}
              >
                <option value="stereo">Stereo</option>
                <option value="mono">Mono</option>
              </select>
            </Field>
          </>
        ) : null}

        {isVideo ? (
          <>
            <Field label="Resolution">
              <select
                className="field-input"
                value={video.resolution}
                onChange={(event) =>
                  onChange({
                    video: { ...video, resolution: event.target.value as 'original' | '1080p' | '720p' | '480p' },
                  })
                }
              >
                <option value="original">Original</option>
                <option value="1080p">1080p</option>
                <option value="720p">720p</option>
                <option value="480p">480p</option>
              </select>
            </Field>
            <Field label="Speed / quality">
              <select
                className="field-input"
                value={video.preset}
                onChange={(event) =>
                  onChange({ video: { ...video, preset: event.target.value as 'fast' | 'balanced' | 'quality' } })
                }
              >
                <option value="fast">Fast</option>
                <option value="balanced">Balanced</option>
                <option value="quality">High quality</option>
              </select>
            </Field>
            {target === 'gif' ? (
              <>
                <Field label="GIF frame rate">
                  <select
                    className="field-input mono"
                    value={video.gifFps}
                    onChange={(event) =>
                      onChange({ video: { ...video, gifFps: Number(event.target.value) as 10 | 15 | 24 } })
                    }
                  >
                    <option value={10}>10 fps</option>
                    <option value={15}>15 fps</option>
                    <option value={24}>24 fps</option>
                  </select>
                </Field>
                <Field label="GIF width">
                  <select
                    className="field-input mono"
                    value={video.gifWidth}
                    onChange={(event) =>
                      onChange({ video: { ...video, gifWidth: Number(event.target.value) as 320 | 480 | 720 } })
                    }
                  >
                    <option value={320}>320 px</option>
                    <option value={480}>480 px</option>
                    <option value={720}>720 px</option>
                  </select>
                </Field>
              </>
            ) : null}
          </>
        ) : null}

        {isData ? (
          <Field label="Indentation">
            <select
              className="field-input"
              value={data.indent}
              onChange={(event) =>
                onChange({ data: { ...data, indent: Number(event.target.value) as 2 | 4 | 0 } })
              }
            >
              <option value={2}>2 spaces</option>
              <option value={4}>4 spaces</option>
              <option value={0}>Minified</option>
            </select>
          </Field>
        ) : null}

        {!isImage && !isAudio && !isVideo && !isData && !isPdfRaster ? (
          <p className="option-empty">This pair has no extra settings; the converter uses its safe defaults.</p>
        ) : null}
      </div>
    </div>
  )
}
