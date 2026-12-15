# web

The self-hosted Openinary dashboard. It is a Remix single-page app built with
[Pitlane](https://pitlane.tools) (`pitlane/vite-plugin-remix` in SPA mode,
`pitlane/theme`) and icons from
[`@mcansh/vite-plugin-svg-sprite`](https://github.com/mcansh/vite-plugin-svg-sprite).
The cloud dashboard still uses `@openinary/dashboard`.

Everything on screen comes from `apps/api` over HTTP, sign-in included. The API
serves Better Auth at `/api/auth`, first-run setup and the version check.

## Develop

From the repo root, which starts the API on 3000 and this app on 3001:

```bash
pnpm dev
```

Or this app alone, assuming an API is already running:

```bash
pnpm dev:web
```

Then open <http://localhost:3001>. Port 3000 is the API, not the dashboard.
Sign-in cookies follow `BETTER_AUTH_URL`, which should be that same origin.

On a fresh database the app redirects to `/setup` to create the first admin
account.

## Layout

```bash
app/
├── entry.browser.tsx  # remix/spa run()
├── router.tsx         # Routes, redirects, the signed-in shell
├── theme.ts           # pitlane/theme tokens
├── icons/             # SVGs combined into one sprite
└── *.tsx              # Assets, get started, settings, queue, auth
```

In development Vite forwards `/api` to the API on 3000 the way the full image does in
the Docker image: `/api/auth/*` as is, every other `/api/*` without the prefix.
The browser always calls `/api/...`, so a same-origin host does not need
`NEXT_PUBLIC_API_BASE_URL`.

## What this pass leaves to the React dashboard

Drag-and-drop moves, the command palette, the full asset inspector, thumbnail
virtualization, and the exact v31 layout stay in `@openinary/dashboard` for
the cloud apps. This app covers the same routes and talks to the same endpoints.
