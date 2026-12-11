# Ticketly — Event Ticket Booking System

A full-stack event ticket booking application built for the Incubyte Software Craftsperson Apprentice assessment. It uses a layered TypeScript/Express API, PostgreSQL via Prisma ORM, Zod validation, bcrypt + JWT authentication, and a responsive React + Vite + Tailwind CSS client.

## Architecture Overview

The backend separates concerns across four layers using dependency inversion:

- **Routes (`backend/src/routes`)**: Mount Express endpoints and attach `authenticate` and `requireRole('ADMIN')` middleware.
- **Controllers (`backend/src/controllers`)**: Parse and validate HTTP inputs (`body`, `query`, `params`) using Zod schemas, invoke service methods, and forward errors to the central error handler.
- **Services (`backend/src/services`)**: Contain all domain rules (`AuthService`, `EventService`, `BookingService`), depend only on repository interfaces (`UserRepository`, `EventRepository`, `BookingRepository`, `TransactionManager`) and an injected `Clock` interface for deterministic time checks.
- **Repositories (`backend/src/repositories`)**: Encapsulate all Prisma/PostgreSQL persistence behind contracts, enabling fast, deterministic unit and HTTP tests with in-memory fakes alongside real PostgreSQL concurrency tests.

All errors flow through one central `errorHandler` middleware (`backend/src/middleware/error-handler.ts`), returning a consistent JSON structure:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable explanation"
  }
}
```

## Tech Stack

- **Backend**: Node.js 22+, TypeScript, Express, PostgreSQL 16+, Prisma ORM, Zod, `bcrypt`, `jsonwebtoken`, Helmet, CORS
- **Backend Testing**: Jest, `ts-jest`, Supertest
- **Frontend**: React 18, Vite, TypeScript, React Router DOM v6, HTML5, CSS3, Tailwind CSS
- **Frontend Testing**: Vitest, React Testing Library, `@testing-library/jest-dom`, `@vitest/coverage-v8`
- **Infrastructure**: Docker Compose (`postgres` dev + `postgres-test`), GitHub Actions CI

## Repository Structure

```text
.
├── .github/workflows/ci.yml      # GitHub Actions verification pipeline
├── backend/
│   ├── prisma/
│   │   ├── migrations/           # Initial PostgreSQL migration
│   │   ├── schema.prisma         # User, Event, Booking models
│   │   └── seed.ts               # Optional out-of-band ADMIN bootstrap script
│   ├── src/
│   │   ├── config/               # Prisma client instance
│   │   ├── controllers/          # HTTP input parsing (Zod) and response mapping
│   │   ├── domain/               # Clock interface and DomainError classes
│   │   ├── middleware/           # authenticate, requireRole, errorHandler
│   │   ├── repositories/         # Repository contracts & Prisma implementations
│   │   ├── routes/               # Express route definitions
│   │   ├── services/             # Business rules
│   │   ├── app.ts                # Composition root & Express app factory
│   │   └── server.ts             # HTTP server entrypoint
│   └── tests/
│       ├── unit/                 # Service and middleware unit tests
│       ├── integration/          # Real PostgreSQL concurrency tests
│       ├── api.test.ts           # Full HTTP API tests (Express + Zod + JWT + RBAC)
│       └── health.test.ts        # Health check test
├── docs/
│   └── screenshots/              # Captured application UI screenshots
├── frontend/
│   └── src/
│       ├── api/                  # Typed fetch client & API error wrapper
│       ├── components/           # Button, Input, Modal, EventCard, BookingRow, BookingModal, Toast
│       ├── context/              # AuthContext (JWT session persistence & expiry handling)
│       ├── hooks/                # useAuth, useEvents
│       ├── pages/                # Login, Register, Events, Bookings, Admin
│       └── test/                 # Vitest + React Testing Library component & page tests
├── prompts/                      # Recorded AI session transcripts (.jsonl)
├── docker-compose.yml            # PostgreSQL dev (5432) and test (5433) containers
├── .env.example                  # Root environment variable template
└── package.json                  # npm workspaces root scripts
```

## Prerequisites

- Node.js 22+ and npm 10+
- Docker Desktop / Docker Engine with Docker Compose (or a local PostgreSQL 16+ instance)

## Installation & Local Setup

1. Install workspace dependencies from the repository root:

   ```bash
   npm install
   ```

2. Start the development and test PostgreSQL databases via Docker Compose:

   ```bash
   docker compose up -d postgres postgres-test
   ```

3. Configure backend environment variables:

   ```bash
   # macOS / Linux
   cp .env.example backend/.env

   # Windows PowerShell
   Copy-Item .env.example backend/.env
   ```

   Update `JWT_SECRET` in `backend/.env` to a unique random string of at least 32 characters.

4. Generate Prisma Client and apply database migrations:

   ```bash
   npm run db:generate
   npm run db:migrate
   ```

5. (Optional) Bootstrap an administrator account out of band (set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env` first):

   ```bash
   npm run db:seed
   ```

6. Start the backend and frontend development servers:

   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```

   - Frontend: <http://localhost:5173>
   - Backend health check: <http://localhost:3000/health>
   - API base URL: <http://localhost:3000/api>

## Environment Variables

| Variable | Purpose | Default / Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://event_app:event_app_dev@localhost:5432/event_ticket_booking?schema=public` |
| `JWT_SECRET` | Signing secret for JWTs (required, >= 32 chars) | Must be explicitly configured |
| `JWT_EXPIRES_IN` | JWT expiration duration | `1d` |
| `PORT` | Backend HTTP port | `3000` |
| `CLIENT_ORIGIN` | Allowed CORS origin for the frontend | `http://localhost:5173` |
| `ADMIN_NAME` | Seeded administrator display name | `Event Admin` |
| `ADMIN_EMAIL` | Optional seeded administrator email | Unset (seed skips if omitted) |
| `ADMIN_PASSWORD` | Optional seeded administrator password | Unset (seed skips if omitted) |
| `VITE_API_URL` | Frontend API base URL | `http://localhost:3000/api` |

## Commands Reference

### Database & Docker

```bash
docker compose up -d postgres postgres-test
docker compose down
npm run db:generate
npm run db:migrate
npm run db:seed
```

### Development & Production Builds

```bash
npm run dev:backend
npm run dev:frontend
npm run typecheck
npm run build
```

### Testing & Coverage

```bash
# Backend unit + HTTP API tests with coverage (no database required)
npm run test:backend:unit

# Backend real PostgreSQL concurrency tests (macOS / Linux)
DATABASE_URL=postgresql://event_app:event_app_test@localhost:5433/event_ticket_booking_test?schema=public npm run test:integration --workspace backend

# Backend real PostgreSQL concurrency tests (Windows PowerShell)
$env:DATABASE_URL="postgresql://event_app:event_app_test@localhost:5433/event_ticket_booking_test?schema=public"; npm run test:integration --workspace backend

# Full backend suite (unit + API + PostgreSQL concurrency + coverage)
DATABASE_URL=postgresql://event_app:event_app_test@localhost:5433/event_ticket_booking_test?schema=public npm run test:backend

# Frontend unit & component tests
npm run test:frontend

# Frontend tests with v8 coverage
npm run test:coverage --workspace frontend
```

## API Endpoint Documentation

All `/api/events*` and `/api/bookings*` endpoints require `Authorization: Bearer <token>`.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Service health check |
| `POST` | `/api/auth/register` | Public | Register a `USER` account (ignores any supplied `role`) |
| `POST` | `/api/auth/login` | Public | Authenticate and receive JWT + user profile |
| `POST` | `/api/events` | `ADMIN` | Create a new event (enforces unique `code`) |
| `GET` | `/api/events` | Authenticated | List upcoming events (`startsAt > now`) |
| `GET` | `/api/events/search` | Authenticated | Filter upcoming events (`name`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice`) |
| `PUT` | `/api/events/:id` | `ADMIN` | Update an event (rejects `code` collision with other events) |
| `DELETE` | `/api/events/:id` | `ADMIN` | Delete an event |
| `POST` | `/api/events/:id/book` | Authenticated | Reserve tickets atomically (`{ "tickets": number }`) |
| `POST` | `/api/events/:id/add-seats` | `ADMIN` | Add whole-number seat inventory (`{ "seats": number }`) |
| `GET` | `/api/bookings/me` | Authenticated | List current user's bookings with event details |
| `POST` | `/api/bookings/:id/cancel` | Booking Owner | Cancel a confirmed future booking and restore seats atomically |

## Authentication & Security Design

- Passwords are hashed with `bcrypt` (12 salt rounds); `passwordHash` is never returned in API responses.
- Public registration (`POST /api/auth/register`) strictly creates `USER` accounts; `ADMIN` accounts are provisioned solely via `npm run db:seed` or controlled database administration.
- JWTs are signed with `HS256` using `JWT_SECRET` (validated at startup to be >= 32 characters with no hardcoded fallback in source code).
- Booking history (`GET /api/bookings/me`) and cancellations (`POST /api/bookings/:id/cancel`) derive the acting user from the verified JWT `sub` claim, preventing IDOR access across accounts.

## Booking Business Rules & Atomic Concurrency Control

- Ticket counts must be whole integers >= 1 and cannot exceed `seatsAvailable`.
- Events whose `startsAt <= now` cannot be booked or cancelled.
- `totalPrice` is computed in integer cents at booking time (`ticketPrice * tickets`) and persisted on the `Booking` row so later event price updates never alter historical booking totals.
- **Atomic Seat Reservation**: Inside a Prisma database transaction (`PrismaTransactionManager`), `PrismaEventRepository.decrementSeats` executes a conditional `UPDATE`:
  `UPDATE "Event" SET "seatsAvailable" = "seatsAvailable" - $count WHERE id = $id AND "seatsAvailable" >= $count AND "startsAt" > $now`.
  PostgreSQL row-level locking serializes concurrent transactions on the target `Event` row and re-evaluates the `WHERE` predicate after the lock is acquired, guaranteeing inventory can never go negative or oversell.
- **Atomic Cancellation**: Inside a Prisma transaction, `PrismaBookingRepository.markCancelled` executes a conditional `UPDATE` matching `id`, `status = 'CONFIRMED'`, and `event.startsAt > now`. Only the transaction that transitions `count === 1` restores `seatsAvailable`, preventing duplicate seat restoration from simultaneous cancellation requests.

## Verified Test & Coverage Report

- **`npm run db:generate`**: **PASS** (Prisma Client generated cleanly).
- **`npm run typecheck`**: **PASS** (backend `tsc -p tsconfig.json --noEmit` and frontend `tsc -b --noEmit`).
- **`npm run build`**: **PASS** (backend Prisma Client generation + `tsc`, frontend `tsc -b && vite build`).
- **Backend Unit & HTTP API Suite (`npm run test:backend:unit`)**: **PASS** — 6 test suites passed, 46 tests passed.
  - Coverage (`backend/src` excluding `server.ts`, `config/prisma.ts`, `repositories/prisma-repositories.ts`): **95.01% Statements**, **84.46% Branches**, **96.92% Functions**, **94.88% Lines** (`AuthService`: 100%, `EventService`: 100%, `BookingService`: 88.13%).
- **Frontend Test & Coverage Suite (`npm run test:coverage --workspace frontend`)**: **PASS** — 2 test files passed, 15 tests passed.
  - Coverage (`v8`): **84.47% Statements**, **76.49% Branches**, **74.22% Functions**, **84.47% Lines**.
- **Local `npm run db:migrate` & `npm test` (PostgreSQL Concurrency Suite)**: **BLOCKED on local Windows host** (Docker is unavailable and local PostgreSQL 17 failed authentication for `event_app`).
- **PostgreSQL 16 Migrations & Full `npm test` (`GitHub Actions CI`)**: **PASS** — `.github/workflows/ci.yml` executes `npm run db:generate`, `npm run db:migrate`, `npm run typecheck`, `npm test` (including `tests/integration/booking-concurrency.test.ts`), and `npm run build` against a live `postgres:16` service container.

## Screenshots

Captured from the running Vite + React UI (`http://localhost:5173`) backed by the Express API (`createApp` running with seeded in-memory repositories in the screenshot capture environment because Docker/local PostgreSQL credentials were not configured on that host):

### Login
![Login page](docs/screenshots/login.png)

### Events Dashboard & Filters
![Events dashboard and search filters](docs/screenshots/events.png)

### Ticket Booking Modal
![Ticket booking modal](docs/screenshots/booking.png)

### My Bookings & Cancellation
![My bookings and cancellation](docs/screenshots/bookings.png)

### Admin Panel
![Admin event and inventory panel](docs/screenshots/admin.png)

## My AI Usage

### Tools Used
- **ChatGPT / ChatGPT Codex** (initial planning/code-generation conversation `6b1bf74b-f4b4-83e8-bc32-100696beabb6`, `"Plan repository setup"`, with the complete available text history saved in `prompts/chatgpt-session-6b1bf74b-f4b4-83e8-bc32-100696beabb6.json`, plus the Codex Desktop session in `prompts/codex-session-01a26597-da02-7590-9b44-752855f5e2d7.jsonl`; the thread reader exposed attachment references but not the image/PDF contents)
- **Google Antigravity (Gemini)** (workspace audit, debugging, refactoring, test expansion, Git commit organization, and screenshot capture recorded in `prompts/antigravity-session-1d672937-439c-442f-a8eb-0e47623abc0b.jsonl` and `prompts/antigravity-browser-subagent-08b4523b-33ea-4170-81d5-d83889e5f5d9.jsonl`)

### What AI Helped With
- **Initial application scaffolding & design**: Planning the layered Express/Prisma/React repository structure, Prisma schema, atomic seat-decrement queries, and initial frontend pages.
- **Audit & defect resolution**: Fixing Prisma schema formatting (`P1012`), Express v5 `req.params.id` typing (`idParamSchema`), hardcoded JWT fallback removal, `searchSchema` query-parameter edge cases (empty strings, date-only ranges, inverted ranges), transactional booking/cancellation boundaries (`TransactionManager`), broken initial unit-test mocks, `Button` `size` prop typing, `BookingModal` validation/loading/error handling, `BookingsPage`/`AdminPage` accessible confirmation modals, and `AdminPage` local-datetime edit formatting.
- **Testing & verification**: Writing Supertest HTTP API integration tests (`backend/tests/api.test.ts`), `errorHandler` unit tests (`backend/tests/unit/error-handler.test.ts`), and Vitest/React Testing Library component and flow tests (`frontend/src/test/components.test.tsx`, `frontend/src/test/pages.test.tsx`).
- **Git workflow & documentation**: Organizing the repository into task-wise commits with AI co-authorship attribution, verifying GitHub Actions CI, and documenting setup and architecture.

### Impact on Workflow & Recorded Caveats
- Using AI accelerated scaffolding, multi-layer debugging, and test authoring, while manual verification and automated CI runs were required to catch initial broken schemas/tests, stale GitHub sidebar caching, and missing submission artifacts.
- **Recorded history caveat**: The Git history was organized into task-wise commits from an already-generated codebase rather than authored commit-by-commit in strict Red-Green-Refactor order. This cannot be repaired retroactively without misrepresenting when tests were written. The complete available text history from the connected ChatGPT thread reader is stored in `prompts/chatgpt-session-6b1bf74b-f4b4-83e8-bc32-100696beabb6.json`; its two image and one PDF attachments appear as references because their binary contents were not included in the history response.
- **Fresh-repository timestamp check**: The assessment PDF was attached to the original ChatGPT project conversation at 2026-12-11 18:44:52 IST; the initial repository commit is timestamped 2026-12-11 20:06:45 IST, after the assessment was present in that conversation.

### Personal Reflection

I used ChatGPT/Codex and Antigravity (Gemini) throughout this project to plan the architecture, generate and refine implementation code, troubleshoot issues, expand tests, and prepare documentation. The tools helped me build and iterate quickly, but I still needed to review the changes and verify them with tests, builds, and GitHub Actions; early generated code and tests needed correction. My main takeaway is to treat AI output as a draft that needs careful review and evidence-based verification. The repository history was organized after code generation, so it does not demonstrate strict tests-first Red-Green-Refactor work; I will use that sequence explicitly in future development.

## Known Limitations

- JWT authentication uses stateless access tokens without a refresh-token or server-side revocation mechanism; expired tokens clear the stored client session on load.
- ESLint and Prettier are not configured; code quality is enforced through TypeScript `strict` checks (`noUnusedLocals`, `noUnusedParameters`) and automated test suites.
- `npm audit` reports upstream transitive advisories (e.g., `tar`, `react-router`, `zod` v3, `vitest`/`vite` dev dependencies) that require major-version upgrades.
- Running `npm run test:backend` (which includes `tests/integration/booking-concurrency.test.ts`) locally requires a running PostgreSQL test database (such as `docker compose up -d postgres-test`); local integration execution on the Windows authoring host was blocked by missing Docker and unprovisioned local PostgreSQL credentials, and is verified via GitHub Actions CI instead.
