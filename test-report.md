# Test report

Executed in the assessment workspace on 2026-12-12.

## Automated checks

- `npm test`: passed — 1 test file, 7 tests.
- `npm run server:typecheck`: passed.
- `npm run build`: passed — production bundle generated successfully.

## Covered behavior

- Ticket counts must be whole numbers of at least one.
- Ticket counts cannot exceed available seats.
- Started events cannot be booked.
- Sold-out events cannot be booked.
- Confirmed bookings can be cancelled before the event starts.
- Cancelled bookings and bookings after an event starts cannot be cancelled.
