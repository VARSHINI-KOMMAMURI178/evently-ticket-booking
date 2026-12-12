/*
# Allow booking history to show completed event details

1. Purpose
- Let authenticated users read event metadata for their own booking history even after an event has passed.

2. Security
- Events contain only catalogue information and remain protected from anonymous access.
- All authenticated users can read event details; only administrators retain write access through the existing policies.

3. Important notes
- The discover page still filters upcoming events in the application.
- This read rule is needed so historical bookings do not show blank event names or venues.
*/

DROP POLICY IF EXISTS "Users can read upcoming events" ON public.events;
DROP POLICY IF EXISTS "Users can read event catalogue" ON public.events;
CREATE POLICY "Users can read event catalogue" ON public.events FOR SELECT TO authenticated USING (true);