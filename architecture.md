# Architecture

A full-stack notes application. Each user signs up, logs in, and manages rich-text notes that only they can see.

```
React SPA (Vite + TypeScript)
  │  REST /api/*        Bearer access token; refresh token in an httpOnly cookie
  │  WebSocket          Socket.IO, authenticated at handshake
  ▼
Node.js API (Express 5 + TypeScript)
  routes → validation (Zod) → controller → service → repository
  cross-cutting: Pino request logging, JWT auth, rate limiting,
  security headers, global error middleware
  │  mysql2 pool — parameterized SQL, transactions
  ▼
MySQL 8: users, notes, refresh_tokens
```

## Repository layout

```
backend/    Express 5 API (TypeScript, Mocha/Chai/Supertest tests)
frontend/   React SPA (Vite, TypeScript, Jest/RTL tests, Playwright E2E)
docs/       SonarQube report and screenshots
```

## Backend layering

- **routes** — HTTP verbs, paths, Zod validation middleware.
- **controller** — reads validated input, calls the service, sets the response. No business rules.
- **service** — business rules and authorization. Throws typed `AppError` subclasses; never touches `req`/`res` or SQL.
- **repository** — parameterized SQL and row mapping. Nothing else.

A single global error middleware converts every failure into one JSON envelope (`code`, `message`, `details`, `requestId`). Pino logs every request, response, auth event, and user activity, with secrets redacted.

## Frontend

Feature folders (`auth`, `notes`, `profile`) own their pages, hooks, and API calls. TanStack Query holds all server state; a single typed `fetch` wrapper is the only code that talks to the API. Note content is edited and rendered exclusively through Tiptap.

## Key decisions

- **TypeScript everywhere**, strict mode.
- **Auth**: short-lived JWT access token held in memory; long-lived refresh token in an httpOnly cookie, stored hashed and rotated on every refresh. Passwords hashed with bcrypt.
- **Ownership**: the user id comes only from the verified token; every note query filters by it. Another user's note returns 404.
- **Input safety**: all SQL parameterized; sort keys from a fixed allowlist; rich-text documents checked against a server-side node allowlist.
- **Testing**: Mocha/Chai/Supertest (backend), Jest/RTL (frontend), Playwright (E2E), with coverage thresholds enforced in CI.
- **Quality**: ESLint + Prettier; SonarQube runs at the end of the project and the final report is committed under `docs/`.
