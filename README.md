# Evently — Event Ticket Booking System

Evently is a full-stack event ticket booking application built for the Incubyte TDD assessment. It gives attendees a polished way to discover upcoming events, search by name, venue, category, and price, reserve tickets, and manage cancellations. Administrators get a focused event studio for publishing events, editing details, deleting events, and adding inventory.

## What is included

- React single-page application styled with Tailwind CSS.
- Supabase email/password registration and login.
- PostgreSQL persistence with row-level security.
- Atomic, concurrency-safe booking and cancellation functions.
- Express REST API with the assessment endpoint surface under `/api`.
- Admin-only event mutation and inventory management.
- Rule tests covering ticket validation, booking eligibility, and cancellation eligibility.
- A seeded discovery calendar with three upcoming demo events.

## Local setup

1. Install Node.js 20 or newer.
2. Install dependencies with `npm install`.
3. Start the Vite application with `npm run dev`.
4. To run the REST API separately, use `npm run server`.
5. Run the automated checks with `npm test` and create a production build with `npm run build`.

Supabase connection values are supplied by the project environment. The database migrations have already been applied to the connected project. If you are reproducing the project in another Supabase project, apply the SQL migrations from the project history before starting the app.

## Authentication and roles

New accounts start as attendees. The trusted database dashboard can promote an account by changing its row in `public.profiles` from `attendee` to `admin`. The browser cannot change this role, and every admin action is protected by both the database policy and the API authorization check.

## REST API

| Method | Route | Access |
| --- | --- | --- |
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| GET | `/api/events` | Authenticated |
| GET | `/api/events/search` | Authenticated |
| POST | `/api/events` | Admin |
| PUT | `/api/events/:id` | Admin |
| DELETE | `/api/events/:id` | Admin |
| POST | `/api/events/:id/book` | Authenticated |
| POST | `/api/events/:id/add-seats` | Admin |
| GET | `/api/bookings/me` | Authenticated owner |
| POST | `/api/bookings/:id/cancel` | Booking owner |

All protected routes expect the Supabase access token as `Authorization: Bearer <token>`. Booking, cancellation, and seat additions use database functions that lock the relevant event row before changing inventory.

## Test report

The rule suite covers:

- Whole-number ticket validation.
- Ticket requests above available inventory.
- Booking prevention for past and sold-out events.
- Cancellation prevention after an event starts.
- Cancellation prevention for already-cancelled bookings.

Run `npm test` to generate the current result locally. The build is verified with `npm run build`.

## Screenshots

The application is designed for a responsive browser preview with a desktop discovery dashboard, a mobile-friendly navigation bar, booking dialog, booking history, and admin event studio. Screenshots should be captured from the final hosted preview and added here before submission.

## My AI Usage

I used the Bolt AI coding assistant during this assessment to:

- Break the assessment into the database, authentication, booking rules, REST API, frontend, testing, and documentation concerns.
- Review the existing workspace and choose a maintainable folder structure for a blank project.
- Draft the Supabase schema and security model, including row-level access, administrator checks, and transaction-safe database functions.
- Generate an initial UI direction and then refine the visual hierarchy, responsive layout, accessible forms, and booking interactions.
- Write focused tests for the ticket and cancellation rules.
- Diagnose TypeScript and build errors, including nested Supabase relation typing and Vite/Vitest configuration compatibility.
- Review the final deliverables for missing assessment requirements.

AI accelerated exploration and helped surface edge cases, but the implementation was reviewed and shaped around the assessment rules. I kept database authorization server-enforced, avoided trusting client-side roles, and verified the final project with a production build and automated tests. I also used the assistant as a reviewer rather than treating generated output as automatically correct.

## Submission notes

This repository is a fresh assessment workspace. The `prompts/` directory contains the AI conversation record available from the build environment. Before submitting, add final screenshots and include the generated test output if the evaluator requires a checked-in report file.
