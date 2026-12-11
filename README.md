# Ticketly — Event Ticket Booking System

A full-stack event ticket booking application built for the Incubyte Software Craftsperson Apprentice hiring assessment. It uses a layered TypeScript/Express API, PostgreSQL via Prisma ORM, Zod validation, bcrypt + JWT authentication, and a responsive React + Vite + Tailwind CSS client.

> **Assessment transparency:** The `prompts/` directory is intentionally reserved for your exact, unedited AI conversation exports required by the assessment.

## Architecture Overview

The backend strictly separates concerns across four layers using dependency inversion:

- **Routes (`backend/src/routes`)**: Mount Express endpoints and attach `authenticate` and `requireRole('ADMIN')` middleware.
- **Controllers (`backend/src/controllers`)**: Parse and validate HTTP inputs (`body`, `query`, `params`) using Zod schemas, invoke service methods, and forward exceptions to the central error handler.
- **Services (`backend/src/services`)**: Contain all domain rules (`AuthService`, `EventService`, `BookingService`), depend only on repository interfaces (`UserRepository`, `EventRepository`, `BookingRepository`, `TransactionManager`) and an injected `Clock` interface for deterministic time checks.
- **Repositories (`backend/src/repositories`)**: Encapsulate all Prisma/PostgreSQL persistence behind contracts, enabling fast, deterministic unit and HTTP tests with in-memory fakes alongside real PostgreSQL concurrency tests.

All errors flow through one central `errorHandler` middleware (`backend/src/middleware/error-handler.ts`), returning a uniform payload:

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
├── frontend/
│   └── src/
│       ├── api/                  # Typed fetch client & API error wrapper
│       ├── components/           # Button, Input, Modal, EventCard, BookingRow, BookingModal, Toast
│       ├── context/              # AuthContext (JWT session persistence & expiry handling)
│       ├── hooks/                # useAuth, useEvents
│       ├── pages/                # Login, Register, Events, Bookings, Admin
│       └── test/                 # Vitest + React Testing Library component & page tests
├── prompts/                      # Add exact AI conversation exports here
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
   cp .env.example backend/.env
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
# Backend unit + HTTP API integration tests with coverage (no database required)
npm run test:backend:unit

# Backend real PostgreSQL concurrency tests (requires test DB on DATABASE_URL)
DATABASE_URL=postgresql://event_app:event_app_test@localhost:5433/event_ticket_booking_test?schema=public npm run test:integration --workspace backend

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

- Passwords are hashed with `bcrypt` (12 salt rounds); `passwordHash` is never serialized in API responses.
- Public registration (`POST /api/auth/register`) strictly creates `USER` accounts; `ADMIN` accounts are provisioned solely through `npm run db:seed` or controlled database administration.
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

Commands executed in this workspace after final code changes:

- **TypeScript (`npm run typecheck`)**: **PASS** (backend `tsc -p tsconfig.json --noEmit` and frontend `tsc -b --noEmit`).
- **Production Builds (`npm run build`)**: **PASS** (backend Prisma Client generation + `tsc`, frontend `tsc -b && vite build`).
- **Backend Unit & HTTP API Suite (`npm run test:backend:unit`)**: **PASS** — 6 test suites passed, 46 tests passed.
  - Coverage (`backend/src` excluding `server.ts`, `config/prisma.ts`, `repositories/prisma-repositories.ts`): **95.01% Statements**, **84.46% Branches**, **96.92% Functions**, **94.88% Lines** (`AuthService`: 100%, `EventService`: 100%, `BookingService`: 88.13%).
- **Frontend Test & Coverage Suite (`npm run test:coverage --workspace frontend`)**: **PASS** — 2 test files passed, 15 tests passed.
  - Coverage (`v8`): **84.47% Statements**, **76.49% Branches**, **74.22% Functions**, **84.47% Lines**.
- **Backend Real PostgreSQL Concurrency Tests (`npm run test:integration --workspace backend`)**: **BLOCKED in current environment** — Docker is unavailable on this host and the local PostgreSQL service did not accept the configured `event_app` credentials. Run `docker compose up -d postgres-test` and `npm run test:backend` (or run CI) to verify live database migrations and concurrency tests.

## Known Limitations

- Live PostgreSQL migration (`prisma migrate deploy`) and PostgreSQL concurrency tests (`tests/integration/booking-concurrency.test.ts`) could not execute in this environment because Docker is not installed and local PostgreSQL credentials for `event_app` are not provisioned.
- ESLint and Prettier are not configured in this repository; code quality is enforced via TypeScript `strict` checks, `noUnusedLocals`, `noUnusedParameters`, and test suites.
- `npm audit` reports upstream transitive advisories (e.g., `tar`, `react-router`, `zod` v3, `vitest`/`vite` dev tooling) that require major-version upgrades or upstream package updates.
- Replace the screenshot placeholders below and fill in your personal **My AI Usage** section before final submission.

## Screenshots

Add genuine screenshots captured from the running application:

- `docs/screenshots/login.png` — Login page
- `docs/screenshots/events.png` — Events dashboard and search filters
- `docs/screenshots/booking.png` — Ticket booking modal
- `docs/screenshots/bookings.png` — My bookings and cancellation confirmation
- `docs/screenshots/admin.png` — Admin event and inventory management panel

## My AI Usage

<!-- Shivam: Complete this section yourself. Describe the AI tools and sessions you actually used, the specific tasks they helped with, what you reviewed or changed, and your honest reflection. Do not claim work you did not perform. -->
