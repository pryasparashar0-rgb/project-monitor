# Project Monitor

**Spot late and over-budget projects before they slip.**

Project Monitor is a web app for tracking projects and tasks. You log progress and spending, and it forecasts when each project will really finish and what it will cost, using earned value management (the standard method project managers use).

Designed and built by **Pryas Parashar**.

## Features

- **Risk engine.** Each project gets a 0–100 risk score with the reasons behind it: schedule index (SPI), cost index (CPI), forecast late finish, passed deadline, overdue tasks and stale data.
- **Forecast finish date.** A least-squares trend line through recent progress check-ins predicts the real finish date. The cost at finish is forecast as budget ÷ CPI.
- **Task board.** Kanban with drag and drop. It also works on phones through a status menu on each card.
- **Timeline.** Gantt view of all projects, with today's line and the forecast delay drawn past each deadline.
- **Site photos.** Upload with automatic resizing, a full-screen viewer (keyboard and swipe) and a before/after comparison slider.
- **Public status page with QR code.** A read-only link for any project, reachable only with an unguessable token that can be turned off.
- **Reports.** Health, task and budget charts, CSV export, and print to PDF.
- **Assistant.** Answers questions like "which project is riskiest?" from your own data.
- **More.** Global search, alerts, dark and light theme, JSON backup and restore, and a mobile layout.
- **Demo mode.** Try everything without an account. Sample data is stored in the browser (localStorage and IndexedDB).

## Tech

- React 19 + TypeScript + Vite
- Supabase: Postgres with **row level security** on every table, Auth (email and password) and private Storage for photos
- Recharts, qrcode.react, lucide-react
- Hosted on Vercel

### Architecture

```
src/
  lib/metrics.ts        Risk engine (EVM + regression forecast), pure functions
  lib/store.ts          DataStore interface
  lib/localStore.ts     Demo mode: localStorage + IndexedDB for photos
  lib/supabaseStore.ts  Real accounts: Supabase
  state/AppContext.tsx  App state, optimistic task updates
  pages/, components/   UI
```

The UI talks only to the `DataStore` interface, so demo mode and real accounts share every screen.

### Security

- Every table has RLS: `owner = auth.uid()`. Inserts are also checked against the owner of the parent project.
- Photos are in a private bucket under `<user id>/…` and are served through short-lived signed URLs.
- The public page goes through one `security definer` function that returns a single project, and only for its share token.

## Run locally

```bash
npm install
npm run dev
```
