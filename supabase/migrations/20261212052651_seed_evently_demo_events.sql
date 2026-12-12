/*
# Seed the Evently discovery calendar

1. Purpose
- Add three polished sample events so a newly opened assessment app has meaningful content immediately.
- Keep the rows safe to re-run without duplicating event codes.

2. Data
- Add a live music event, a product conference, and a theatre production.
- Dates are relative to the migration time so they remain upcoming on a fresh installation.

3. Security
- No policy changes are made.
- Existing authenticated event read policies control visibility.

4. Important notes
- The insert ignores any conflicting row, including the case-insensitive event-code index.
- Administrators can edit or delete these examples from Event studio.
*/

INSERT INTO public.events (event_code, name, description, venue, category, starts_at, ticket_price, seats_available)
VALUES
  ('EVT-LIVE-001', 'Midnight Jazz Sessions', 'An intimate evening of modern jazz, candlelight, and late-night city energy.', 'The Glasshouse', 'concert', now() + interval '18 days', 48.00, 180),
  ('EVT-CONF-001', 'Northstar Product Forum', 'One focused day for people building thoughtful products that improve everyday life.', 'Riverside Exchange', 'conference', now() + interval '32 days', 125.00, 320),
  ('EVT-THEATRE-001', 'A Map of Small Things', 'A warm, beautifully staged story about the places and people that shape us.', 'The Lantern Theatre', 'theatre', now() + interval '47 days', 62.50, 96)
ON CONFLICT DO NOTHING;