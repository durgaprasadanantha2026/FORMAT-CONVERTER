import JSZip from 'jszip'
import { marked } from 'marked'
import TurndownService from 'turndown'

/** Text, Markdown, HTML and EPUB extraction — all in-browser. */

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: false })

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function markdownToHtml(markdown: string, title: string): string {
  marked.setOptions({ gfm: true, breaks: false })
  const body = marked.parse(markdown, { async: false })
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0 auto; max-width: 44rem; padding: 3rem 1.25rem 5rem; font: 16px/1.7 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; color: #1f2937; background: #ffffff; }
  h1, h2, h3, h4 { line-height: 1.25; margin: 2.2rem 0 .8rem; color: #0f172a; }
  h1 { font-size: 2rem; } h2 { font-size: 1.45rem; } h3 { font-size: 1.15rem; }
  p, li { margin: .7rem 0; }
  a { color: #1d4ed8; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .9em; background: #f1f5f9; padding: .12em .35em; border-radius: 4px; }
  pre { background: #0f172a; color: #e2e8f0; padding: 1rem; border-radius: 8px; overflow-x: auto; }
  pre code { background: none; padding: 0; color: inherit; }
  blockquote { margin: 1.2rem 0; padding: .2rem 0 .2rem 1rem; border-left: 3px solid #cbd5e1; color: #475569; }
  table { border-collapse: collapse; width: 100%; margin: 1.2rem 0; }
  th, td { border: 1px solid #e2e8f0; padding: .5rem .7rem; text-align: left; }
  img { max-width: 100%; height: auto; }
  hr { border: none; border-top: 1px solid #e2e8f0; margin: 2rem 0; }
  @media (prefers-color-scheme: dark) {
    body { background: #0b0f17; color: #cbd5e1; }
    h1, h2, h3, h4 { color: #f1f5f9; }
    code { background: #1e293b; }
    a { color: #7dd3fc; }
    th, td { border-color: #334155; }
  }
</style>
</head>
<body>
${body}
</body>
</html>
`
}

/** Markdown to readable plain text, preserving list and heading structure. */
export function markdownToText(markdown: string): string {
  return (
    markdown
      .replace(/\r\n/g, '\n')
      .replace(/```[\s\S]*?```/g, (block) =>
        block
          .replace(/^```[^\n]*\n?/, '')
          .replace(/```$/, '')
          .trimEnd(),
      )
      .replace(/^---$/gm, '')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/(\*|_)(.+?)\1/g, '$2')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '• ')
      .replace(/^\s*(\d+)\.\s+/gm, '$1. ')
      .replace(/<[^>]+>/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  )
}

export function htmlToMarkdown(html: string): string {
  const turndown = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '_',
  })
  turndown.remove(['script', 'style', 'noscript'])
  return turndown.turndown(html)
}

export function htmlToText(html: string): string {
  const document = new DOMParser().parseFromString(html, 'text/html')
  document.querySelectorAll('script, style, noscript').forEach((node) => node.remove())
  const text = document.body.textContent ?? ''
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

export async function epubToText(bytes: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(bytes)
  const chapters = await orderedChapters(zip)
  if (chapters.length === 0) throw new Error('No readable chapters were found in this EPUB.')
  const parts: string[] = []
  for (const chapter of chapters) {
    const document = new DOMParser().parseFromString(chapter.html, 'text/html')
    document.querySelectorAll('script, style, noscript').forEach((node) => node.remove())
    const text = (document.body.textContent ?? '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
    if (text) parts.push(text)
  }
  return parts.join('\n\n')
}

export async function epubToHtml(bytes: Uint8Array, title: string): Promise<string> {
  const zip = await JSZip.loadAsync(bytes)
  const chapters = await orderedChapters(zip)
  if (chapters.length === 0) throw new Error('No readable chapters were found in this EPUB.')
  const sections: string[] = []
  for (const chapter of chapters) {
    const document = new DOMParser().parseFromString(chapter.html, 'text/html')
    document.querySelectorAll('script, style, noscript, iframe, object, embed').forEach((node) => node.remove())
    document.querySelectorAll('*').forEach((element) => {
      for (const attribute of Array.from(element.attributes)) {
        if (/^on/i.test(attribute.name)) element.removeAttribute(attribute.name)
      }
    })
    sections.push(document.body.innerHTML)
  }
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0 auto; max-width: 40rem; padding: 3rem 1.25rem 5rem; font: 17px/1.75 ui-serif, Georgia, serif; color: #1f2937; background: #fbfbf9; }
  h1, h2, h3 { line-height: 1.3; }
  img { max-width: 100%; height: auto; }
  section { margin-bottom: 3rem; }
</style>
</head>
<body>
${sections.map((section, index) => `<section data-chapter="${index + 1}">${section}</section>`).join('\n')}
</body>
</html>
`
}

/** XML first, then an HTML recovery parse so slightly broken manifests still open. */
function parseMarkup(text: string): Document {
  const parsed = new DOMParser().parseFromString(text, 'text/xml')
  if (parsed.querySelector('parsererror')) return new DOMParser().parseFromString(text, 'text/html')
  return parsed
}

async function orderedChapters(zip: JSZip): Promise<{ html: string }[]> {
  const containerFile = zip.file('META-INF/container.xml')
  if (!containerFile) throw new Error('This EPUB is missing its container manifest.')
  const container = parseMarkup(await containerFile.async('text'))
  const rootPath = container.querySelector('rootfile')?.getAttribute('full-path')
  if (!rootPath) throw new Error('This EPUB does not declare a package document.')

  const packageFile = zip.file(rootPath)
  if (!packageFile) throw new Error('The EPUB package document is missing.')
  const packageText = await packageFile.async('text')
  const pkg = parseMarkup(packageText)
  const baseDir = rootPath.includes('/') ? rootPath.slice(0, rootPath.lastIndexOf('/') + 1) : ''

  const manifest = new Map<string, string>()
  pkg.querySelectorAll('manifest > item').forEach((item) => {
    const id = item.getAttribute('id')
    const href = item.getAttribute('href')
    if (id && href) manifest.set(id, href)
  })

  const paths: string[] = []
  pkg.querySelectorAll('spine > itemref').forEach((item) => {
    const idref = item.getAttribute('idref')
    const href = idref ? manifest.get(idref) : null
    if (href) paths.push(decodeURIComponent(href))
  })

  // A manifest without a spine still opens: fall back to every chapter file.
  const fallback = Object.keys(zip.files)
    .filter((name) => /\.x?html?$/i.test(name) && !zip.files[name].dir)
    .sort()
  const sources = paths.length > 0 ? paths : fallback

  const chapters: { html: string }[] = []
  for (const path of sources) {
    const fullPath = path.startsWith('/') ? path.slice(1) : `${baseDir}${path}`
    const entry = zip.file(fullPath) ?? zip.file(path)
    if (!entry) continue
    chapters.push({ html: await entry.async('text') })
  }
  return chapters
}

export function textToBlob(text: string): Blob {
  return new Blob([encoder.encode(text) as BlobPart], { type: 'text/plain;charset=utf-8' })
}

export function bodyTextOf(bytes: ArrayBuffer): string {
  return decoder.decode(bytes).replace(/^\uFEFF/, '')
}
