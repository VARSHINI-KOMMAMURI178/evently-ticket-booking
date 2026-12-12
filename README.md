# Evently: Event Ticket Booking System

A full-stack event ticket booking app built for the Incubyte TDD kata. Attendees browse and search upcoming events, book tickets and cancel bookings. Admins create, edit and delete events and add seats.

**Live app:** TODO (add the link if you deploy)

## Tech stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** Node.js, TypeScript, Express (REST API under `/api`)
- **Database and auth:** Supabase (PostgreSQL, email/password auth, JWT access tokens)
- **Tests:** Vitest and Supertest
- **CI:** GitHub Actions (type-check and tests on every push)

## Architecture

```
server/
  app.ts                  HTTP layer: routes and auth guards, built by createApp(deps)
  index.ts                Wires Supabase into createApp and starts the server
  services/               Business rules (EventService, BookingService)
  repositories/           Supabase implementations of the repository interfaces
src/                      React SPA
supabase/migrations/      Tables, row-level security, atomic booking functions
```

- Business rules live in services that depend on repository interfaces, not on Supabase, so they are unit tested with in-memory fakes.
- `createApp(deps)` takes its dependencies as arguments, so the HTTP layer is tested with Supertest and no database.
- Booking and cancelling run in database functions that lock the event row, so two buyers cannot oversell the last seats.

## Business rules

- Event codes are unique (case-insensitive) on create and update.
- Tickets must be a whole number of at least 1 and no more than the seats available. A rejected request leaves seats unchanged.
- Past events cannot be booked.
- Each booking stores the user, event, tickets, total price (price at booking time times tickets), booking time and status.
- Only the booking owner can cancel, only before the event starts, and only once. Cancelling returns the seats.
- Updating an event never changes its seats. Seats change only through booking, cancelling and add-seats.
- Event create, update, delete and add-seats are admin-only.

## API

| Method | Path                        | Access                                                     |
| ------ | --------------------------- | ---------------------------------------------------------- |
| POST   | `/api/auth/register`        | public                                                     |
| POST   | `/api/auth/login`           | public                                                     |
| GET    | `/api/events`               | user                                                       |
| GET    | `/api/events/search`        | user (name, venue, category, from, to, minPrice, maxPrice) |
| POST   | `/api/events`               | admin                                                      |
| PUT    | `/api/events/:id`           | admin                                                      |
| DELETE | `/api/events/:id`           | admin                                                      |
| POST   | `/api/events/:id/book`      | user, body `{ "tickets": 2 }`                              |
| POST   | `/api/events/:id/add-seats` | admin, body `{ "seats": 50 }`                              |
| GET    | `/api/bookings/me`          | user                                                       |
| POST   | `/api/bookings/:id/cancel`  | booking owner                                              |

## Setup

Requires Node.js 20 or newer and a Supabase project.

1. Install dependencies: `npm install`
2. Create a Supabase project and run the files in `supabase/migrations/` in order in the SQL Editor.
3. Copy `.env.example` to `.env` and fill in your Supabase URL, anon key and service role key. Never commit `.env`.
4. Start the API: `npm run server` (port 3001)
5. In a second terminal, start the frontend: `npm run dev`
6. To make a user an admin, set `role` to `admin` in the `profiles` table in the Supabase dashboard.

## Tests

```
npm test
npx vitest run --coverage
```

54 tests pass: the rule helpers, EventService, BookingService and the HTTP layer (Supertest).

```
Test Files  4 passed (4)
     Tests  54 passed (54)

-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |   52.94 |    86.73 |   81.25 |   52.94 |
 server            |   52.87 |    89.47 |    87.5 |   52.87 |
  app.ts           |   93.87 |    91.89 |     100 |   93.87 | ...,85-86,203-207
  index.ts         |       0 |        0 |       0 |       0 | 1-114
 server/repos      |       0 |        0 |       0 |       0 |
  event repo       |       0 |        0 |       0 |       0 | 1-56
  booking repo     |       0 |        0 |       0 |       0 | 1-39
 server/services   |   95.12 |    89.13 |   88.88 |   95.12 |
  bookingService   |     100 |    95.83 |   85.71 |     100 | 75
  eventService.ts  |    91.3 |    81.81 |    90.9 |    91.3 | 78-79,85-86,94-95
 src/lib           |   48.38 |    83.33 |      75 |   48.38 |
  bookingRules.ts  |     100 |     90.9 |     100 |     100 | 6
  supabase.ts      |       0 |        0 |       0 |       0 | 1-16
-------------------|---------|----------|---------|---------|-------------------
```

The business-rule code is covered at 91 to 100%. The React UI and the Supabase wiring (`index.ts`, the repositories and `supabase.ts`) are verified manually, not by automated tests.

## Screenshots

TODO: add images from `docs/screenshots/`.

## Development process

The first commit imports the baseline generated with Bolt. Every change after it follows red, green, refactor, visible as `test:`, `feat:` and `refactor:` commits: unique event codes, the seat-overwrite fix, `BookingService`, the Supabase repositories and the testable `createApp`.

## My AI Usage

**Tools used:** Bolt (initial app generation) and Claude (guidance, tests, services, debugging).

**How I used them:**

- Bolt generated the baseline: frontend, Express API, Supabase schema and the first rule tests. I downloaded it and ran it locally.
- Claude helped me set up the repo, find gaps in the booking rules, and write failing tests and the code that makes them pass. It also helped with terminal and git errors.
- TODO: add anything else you did yourself.

**Reflection:** TODO: write this in your own words (what AI sped up, what you had to check or fix yourself, what you learned about TDD).

**Chat history:** raw conversations are in `prompts/`. Bolt has no export or public share option, so I copied its conversation by hand. Commits made with AI help carry a `Co-authored-by:` trailer.
