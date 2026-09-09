# Fulala — Unified Restaurant Platform

> Europe's multistore restaurant OS. Real-time + offline-first. One backend,
> Flutter everywhere there's a screen, Nuxt for the one marketing page.

## Architecture

```
┌────────────────────────────────────────────────────────┐
│              API — TS/Fastify + Drizzle + Turso        │
│              REST + WebSocket, isolated backend         │
└──────────────────────┬─────────────────────────────────┘
                       │
        ┌──────────────┼──────────────────┐
        ▼              ▼                  ▼
  ┌───────────┐  ┌───────────┐    ┌───────────┐
  │  FLUTTER  │  │  FLUTTER  │    │   NUXT    │
  │  Admin OS │  │  Screens  │    │  Landing  │
  │  (tentacle│  │  kiosks   │    │  (SEO)    │
  │   hub)    │  │  menu     │    │           │
  │           │  │  boards   │    │           │
  │  web +    │  │  KDS      │    │           │
  │  iPad +   │  │  mobile   │    │           │
  │  Android  │  │  order    │    │           │
  └───────────┘  └───────────┘    └───────────┘
```

### The tentacle model

The admin is the tentacle hub. Its visual builder edits a **canvas doc** → hits
**publish** → every screen subscribed to that doc renders it live. One
codebase (Flutter) owns both the builder and the displays, so the tentacle is a
shared widget + shared state, not an HTTP round-trip across frameworks.

### Why this split

- **Flutter** for every screen in the restaurant (kiosks, menu boards, KDS,
  admin, mobile). These are embedded/touch devices — Flutter's exact sweet spot.
  One codebase → web + iPad + Android.
- **TS/Fastify** for the isolated API. Reuses the production-grade Effect-style
  payment discipline and Drizzle schema. One source of truth.
- **Nuxt** for the landing page only — the one public, SEO-critical surface
  Flutter Web can't do well.

## Monorepo layout

```
apps/
  api/        Fastify + Drizzle + Turso (the isolated backend)
  admin/      Flutter admin OS (tentacle hub)
  screens/    Flutter kiosks / menu boards / KDS / mobile order
packages/
  domain/     Shared types + validation (TS)
```

## Getting started

```bash
pnpm install
pnpm dev:api      # API on :3000
```

API env — copy `apps/api/.env.example` to `apps/api/.env.local` and fill in
Turso + Stripe credentials.

## Scripts

| Script | What |
| --- | --- |
| `pnpm dev:api` | API in watch mode |
| `pnpm build` | Build all packages |
| `pnpm db:push` | Push schema to Turso |
| `pnpm db:seed` | Seed demo store |
| `pnpm check` | Typecheck all packages |
