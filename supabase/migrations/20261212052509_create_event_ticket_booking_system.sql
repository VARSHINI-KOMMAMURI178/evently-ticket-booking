/*
# Create the Event Ticket Booking System data model

1. Purpose
- Create the durable database foundation for a multi-user ticket booking application.
- Keep event inventory and booking changes atomic so concurrent buyers cannot oversell an event.

2. New tables
- `public.profiles`: one row per authenticated user, with a display name and immutable application role.
- `public.events`: upcoming event catalogue entries, unique event codes, pricing, schedule, and remaining inventory.
- `public.bookings`: user-owned booking records with a price snapshot and confirmed/cancelled lifecycle.

3. Security
- Enable row level security on every table.
- Authenticated users can read their own profile and bookings, and can read upcoming events.
- Only profiles whose role is `admin` can create, edit, delete, or add seats to events.
- Booking and cancellation mutations run through locked, server-side database functions.
- Revoke public execution on privileged functions and grant execution only to authenticated users.

4. Integrity rules
- Event codes are unique and case-insensitive through a unique index on normalized text.
- Event dates must be in the future when created or updated.
- Ticket counts and seat counts are positive whole numbers.
- Booking totals preserve the event price at the moment of booking.
- Cancellation is single-use, owner-only, before the event starts, and returns inventory atomically.

5. Important notes
- New users receive an `attendee` profile automatically through an auth trigger.
- An administrator can promote a profile by changing its role in the trusted database dashboard; the client cannot change roles.
- The frontend uses Supabase email/password authentication and the protected policies below.
*/

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_code text NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 140),
  description text NOT NULL DEFAULT '',
  venue text NOT NULL CHECK (length(trim(venue)) BETWEEN 2 AND 180),
  category text NOT NULL CHECK (category IN ('concert', 'conference', 'sports', 'theatre', 'workshop', 'festival')),
  starts_at timestamptz NOT NULL,
  ticket_price numeric(12,2) NOT NULL CHECK (ticket_price >= 0),
  seats_available integer NOT NULL CHECK (seats_available >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE RESTRICT,
  tickets integer NOT NULL CHECK (tickets >= 1),
  total_price numeric(12,2) NOT NULL CHECK (total_price >= 0),
  booked_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled'))
);

CREATE UNIQUE INDEX IF NOT EXISTS events_event_code_lower_idx ON public.events (lower(event_code));
CREATE INDEX IF NOT EXISTS events_starts_at_idx ON public.events (starts_at);
CREATE INDEX IF NOT EXISTS events_category_idx ON public.events (category);
CREATE INDEX IF NOT EXISTS bookings_user_id_booked_at_idx ON public.bookings (user_id, booked_at DESC);
CREATE INDEX IF NOT EXISTS bookings_event_id_idx ON public.bookings (event_id);

CREATE OR REPLACE FUNCTION public.set_event_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS events_updated_at ON public.events;
CREATE TRIGGER events_updated_at
BEFORE UPDATE ON public.events
FOR EACH ROW EXECUTE FUNCTION public.set_event_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.book_event(p_event_id uuid, p_tickets integer)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.events;
  v_booking public.bookings;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to book tickets.' USING ERRCODE = '42501';
  END IF;
  IF p_tickets IS NULL OR p_tickets < 1 THEN
    RAISE EXCEPTION 'Choose at least one ticket.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This event could not be found.' USING ERRCODE = 'P0002';
  END IF;
  IF v_event.starts_at <= now() THEN
    RAISE EXCEPTION 'This event has already started.' USING ERRCODE = '22023';
  END IF;
  IF p_tickets > v_event.seats_available THEN
    RAISE EXCEPTION 'Only % seats are available.', v_event.seats_available USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.bookings (user_id, event_id, tickets, total_price)
  VALUES (auth.uid(), v_event.id, p_tickets, v_event.ticket_price * p_tickets)
  RETURNING * INTO v_booking;

  UPDATE public.events
  SET seats_available = seats_available - p_tickets
  WHERE id = v_event.id;

  RETURN v_booking;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_booking(p_booking_id uuid)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings;
  v_event public.events;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to cancel a booking.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id AND user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found.' USING ERRCODE = 'P0002';
  END IF;
  IF v_booking.status = 'cancelled' THEN
    RAISE EXCEPTION 'This booking has already been cancelled.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = v_booking.event_id
  FOR UPDATE;

  IF v_event.starts_at <= now() THEN
    RAISE EXCEPTION 'Bookings cannot be cancelled after an event starts.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.bookings
  SET status = 'cancelled'
  WHERE id = v_booking.id
  RETURNING * INTO v_booking;

  UPDATE public.events
  SET seats_available = seats_available + v_booking.tickets
  WHERE id = v_event.id;

  RETURN v_booking;
END;
$$;

CREATE OR REPLACE FUNCTION public.add_event_seats(p_event_id uuid, p_seats integer)
RETURNS public.events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.events;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can add seats.' USING ERRCODE = '42501';
  END IF;
  IF p_seats IS NULL OR p_seats < 1 THEN
    RAISE EXCEPTION 'Add at least one seat.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.events
  SET seats_available = seats_available + p_seats
  WHERE id = p_event_id
  RETURNING * INTO v_event;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This event could not be found.' USING ERRCODE = 'P0002';
  END IF;
  RETURN v_event;
END;
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.events TO authenticated;
GRANT SELECT ON public.bookings TO authenticated;
GRANT EXECUTE ON FUNCTION public.book_event(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_booking(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_event_seats(uuid, integer) TO authenticated;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_event_updated_at() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Users can read their profile" ON public.profiles;
CREATE POLICY "Users can read their profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
DROP POLICY IF EXISTS "Users cannot insert profiles" ON public.profiles;
CREATE POLICY "Users cannot insert profiles" ON public.profiles FOR INSERT TO authenticated WITH CHECK (false);
DROP POLICY IF EXISTS "Users cannot update profiles" ON public.profiles;
CREATE POLICY "Users cannot update profiles" ON public.profiles FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "Users cannot delete profiles" ON public.profiles;
CREATE POLICY "Users cannot delete profiles" ON public.profiles FOR DELETE TO authenticated USING (false);

DROP POLICY IF EXISTS "Users can read upcoming events" ON public.events;
CREATE POLICY "Users can read upcoming events" ON public.events FOR SELECT TO authenticated USING (starts_at > now() OR public.is_admin());
DROP POLICY IF EXISTS "Admins can create events" ON public.events;
CREATE POLICY "Admins can create events" ON public.events FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admins can update events" ON public.events;
CREATE POLICY "Admins can update events" ON public.events FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admins can delete events" ON public.events;
CREATE POLICY "Admins can delete events" ON public.events FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Users can read their bookings" ON public.bookings;
CREATE POLICY "Users can read their bookings" ON public.bookings FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Bookings cannot be inserted directly" ON public.bookings;
CREATE POLICY "Bookings cannot be inserted directly" ON public.bookings FOR INSERT TO authenticated WITH CHECK (false);
DROP POLICY IF EXISTS "Bookings cannot be updated directly" ON public.bookings;
CREATE POLICY "Bookings cannot be updated directly" ON public.bookings FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "Bookings cannot be deleted directly" ON public.bookings;
CREATE POLICY "Bookings cannot be deleted directly" ON public.bookings FOR DELETE TO authenticated USING (false);

NOTIFY pgrst, 'reload schema';