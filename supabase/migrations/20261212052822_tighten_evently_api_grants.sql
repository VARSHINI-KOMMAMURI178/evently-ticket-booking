/*
# Tighten Evently API grants

1. Purpose
- Remove inherited anonymous access from all Evently tables and privileged booking functions.

2. Security changes
- Revoke table privileges from `anon` on profiles, events, and bookings.
- Revoke default PUBLIC and anonymous execution on booking, cancellation, and seat-management functions.
- Keep only the authenticated grants required by the application and its row-level policies.

3. Important notes
- This does not change any rows or business rules.
- Signed-in users continue to use the same frontend and REST API flows.
- Anonymous users can still reach the public registration and login endpoints, but cannot read or mutate application data.
*/

REVOKE ALL ON TABLE public.profiles FROM anon;
REVOKE ALL ON TABLE public.events FROM anon;
REVOKE ALL ON TABLE public.bookings FROM anon;

REVOKE ALL ON FUNCTION public.book_event(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_booking(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.add_event_seats(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.book_event(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_booking(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_event_seats(uuid, integer) TO authenticated;