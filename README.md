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

<img width="1318" height="806" alt="Screenshot 2026-12-12 204017" src="https://github.com/user-attachments/assets/28c98a26-5852-4eca-929f-9bb95b46ce74" />

<img width="1375" height="733" alt="Screenshot 2026-12-12 204012" src="https://github.com/user-attachments/assets/7e88555c-fc84-42a0-aadf-06df3f976b89" />

<img width="1318" height="622" alt="Screenshot 2026-12-12 203545" src="https://github.com/user-attachments/assets/4c2f1621-571e-47bf-948f-2aa6cf11c964" />

<img width="1202" height="687" alt="Screenshot 2026-12-12 203600" src="https://github.com/user-attachments/assets/f52e4283-9943-4662-9451-b069041c2d2d" />

<img width="516" height="518" alt="Screenshot 2026-12-12 203550" src="https://github.com/user-attachments/assets/8ca38303-6a8a-4d21-823c-1261e8d69363" />


### Development Process

The project was developed in stages, following the requirements of the Incubyte TDD assessment.

1. **Requirement Analysis:** Reviewed the assessment requirements and identified the core features, including authentication, event management, ticket booking, and cancellation.

2. **Database Design:** Set up the Supabase PostgreSQL database, user roles, Row Level Security policies, and database functions for booking and cancellation.

3. **Backend Development:** Implemented the Express REST API with authentication, event management, booking, cancellation, and inventory endpoints.

4. **Frontend Development:** Built the React application with event discovery, search and filtering, booking dialogs, booking history, and administrator functionality.

5. **Test-Driven Development:** Developed tests for ticket validation, booking eligibility, inventory limits, and cancellation rules.

6. **Integration and Debugging:** Connected the frontend, backend, and Supabase services, resolved integration issues, and refined the application.

7. **Final Verification:** Ran the automated test suite, checked the production build, and reviewed the application against the assessment requirements.

### AI Assistance

Bolt AI was used during development for planning, code generation, debugging, test creation, and reviewing implementation decisions. The generated code was reviewed and adapted throughout development.

**How I used them:**

- Bolt generated the baseline: frontend, Express API, Supabase schema and the first rule tests. I downloaded it and ran it locally.
- Claude helped me set up the repo, find gaps in the booking rules, and write failing tests and the code that makes them pass. It also helped with terminal and git errors.
- TODO: add anything else you did yourself.

**Reflection:** TODO: write this in your own words (what AI sped up, what you had to check or fix yourself, what you learned about TDD).

**Chat history:** raw conversations are in `prompts/`. Bolt has no export or public share option, so I copied its conversation by hand. Commits made with AI help carry a `Co-authored-by:` trailer.
