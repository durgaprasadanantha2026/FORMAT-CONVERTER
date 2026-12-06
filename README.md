# OmniConvert

An offline-first file format converter built with React, TypeScript, Vite, and Capacitor, with an optional local Node.js conversion engine.

## Features

- **Offline-First Browser Conversion**: Converts images, documents, spreadsheets, PDFs, archives, and structured data formats (JSON, YAML, TOML, XML, CSV, Markdown, HTML) directly in the browser using Web Workers and client-side libraries.
- **Optional Local Engine (`server/engine.mjs`)**: A local HTTP service on `127.0.0.1:8787` that delegates heavy conversions to LibreOffice, FFmpeg, 7-Zip, and ImageMagick without making outbound network requests.
- **PWA & Android Support**: Configured with `vite-plugin-pwa` for installable web use and Capacitor (`com.omniconverter.offline`) for Android builds.
- **Interactive UI**: Includes drag-and-drop / shoot-zone queuing, live file previews, conversion history, and light/dark theme support.

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Motion
- **Client-Side Engines**: `pdfjs-dist`, `xlsx`, `jszip`, `marked`, `turndown`, `papaparse`, `js-yaml`, `smol-toml`, `fast-xml-parser`
- **Mobile**: Capacitor (`@capacitor/core`, `@capacitor/android`)
- **Local Server**: Node.js (`server/engine.mjs`)

## Getting Started

### Prerequisites

- Node.js (v18+ recommended)
- npm or bun

### Installation

```bash
npm install
```

### Development

Start the Vite development server:

```bash
npm run dev
```

Optionally, start the local offline conversion engine in a separate terminal:

```bash
npm run engine
```

### Build & Preview

```bash
npm run build
npm run preview
```

## Project Structure

```text
├── android/            # Capacitor Android project
├── public/             # Static assets and PWA icons
├── server/
│   └── engine.mjs      # Optional local HTTP conversion engine
├── src/
│   ├── components/     # UI components
│   ├── engine/         # Client-side conversion modules
│   ├── hooks/          # React hooks
│   ├── lib/            # Utilities, format definitions, and DB/prefs
│   └── workers/        # Web Workers for image and data processing
├── capacitor.config.ts # Capacitor configuration
├── package.json        # Scripts and dependencies
└── vite.config.ts      # Vite & PWA configuration
```
