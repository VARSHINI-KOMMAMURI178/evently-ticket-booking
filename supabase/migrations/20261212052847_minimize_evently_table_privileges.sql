/*
# Minimize Evently table privileges

1. Purpose
- Align grants with the actual application operations after the booking functions were introduced.

2. Security changes
- Keep authenticated SELECT access to profiles and bookings.
- Remove direct INSERT, UPDATE, and DELETE privileges from profiles and bookings because their writes are handled by the auth trigger and locked database functions.
- Leave event table CRUD grants in place because the admin UI and REST API use them with admin-only RLS policies.

3. Important notes
- This migration changes permissions only; it does not delete or modify any user data.
- Booking and cancellation continue to work through their authenticated RPC functions.
*/

REVOKE INSERT, UPDATE, DELETE ON TABLE public.profiles FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.bookings FROM authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT SELECT ON TABLE public.bookings TO authenticated;