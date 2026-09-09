# CLAUDE.md — Project Operating Manual

Binding workflow contract for every AI-assisted session on this project.

## Architecture at a glance

- **API** (`apps/api`): Fastify + Drizzle + Turso/libsql. Isolated backend, the
  single source of truth. REST + WebSocket. Serverless-deployed on Vercel.
- **Admin** (`apps/admin`): Flutter. The tentacle hub — visual builder, QR mgmt,
  screen control, analytics, staff. Runs web + iPad + Android.
- **Screens** (`apps/screens`): Flutter. Kiosks, menu boards, KDS, mobile order.
  Offline-first (local cache, sync when back).
- **Landing** (Nuxt, separate repo): the one SEO-critical marketing page.

The tentacle model: admin edits a canvas doc → publish → screens render it live.
Admin and screens share a Flutter codebase, so the tentacle is a shared widget.

## Core disciplines

- **Result<T, E> everywhere.** Fallible operations in `apps/api/src` return a
  `Result` (`lib/result.ts`); callers branch on `ok`, never catch strings.
  Ports the Effect-typed-error discipline from the predecessor stack.
- **Strict TS.** `noUncheckedIndexedAccess`, no `any`, no compiler bypass.
- **Data-oriented.** Immutable generic structures; UI = f(state).
- **UI/logic segregation.** Components dispatch + render; business logic lives
  in isolated, testable services (`src/services/*`).
- **One backend, one truth.** No second data store. Turso is the DB.

## Branch + session workflow

- `main` is always green and deployable. Never commit directly.
- One branch = one coherent piece of work: `feature/<slug>`.
- Verify before merge: `pnpm check` (typecheck all), build passes.
- Log the session in `SESSIONS.md`.

## Environment

- `apps/api/.env.local` — Turso + Stripe. Never commit. See `.env.example`.
- Turso is serverless-friendly (HTTP driver) — safe behind Vercel functions.

## Conventions

- JSON columns in Drizzle use `mode: "json"` and come back as `unknown` — cast
  at the read boundary (`as string`), never trust them inline.
- Prefer core queries (`db.select().from(...).where(...)`) over the relational
  query API for predictable typing.
- Idempotency keys on every Stripe operation (payment + refund).
