# Deploy notes

Hosted on Freebuff Sites (Cloudflare Workers + static assets).

- Site ID: `7c1f4a2e-5b3d-4e8a-9f61-2d4c8b7a0e13`
- Production: https://omniconvert-mk36ar.freebuff.site
- Preview: https://omniconvert-mk36ar-preview.freebuff.site

The app is a static Vite build. `deploy/worker.js` only serves `env.ASSETS`, and
`sites.manifest.json` points at `dist/` with `spa: true` so deep links such as
`/convert/bin-to-zip` fall back to `index.html`.

To publish a new build:

1. `bun run build`
2. Deploy `sites.manifest.json` to the preview environment and check it.
3. Deploy the same manifest to production, then publish production.
