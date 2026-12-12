import 'dotenv/config';
import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { createApp, sendError, type AuthedRequest, type Guards } from './app.js';
import { EventService } from './services/eventService.js';
import { SupabaseEventRepository } from './repositories/supabaseEventRepository.js';
import { BookingService } from './services/bookingService.js';
import { SupabaseBookingRepository } from './repositories/supabaseBookingRepository.js';
const port = Number(process.env.PORT ?? 3001);
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
  throw new Error('Supabase server configuration is missing.');
}
const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);
const authClient = createClient(supabaseUrl, supabaseAnonKey);
/** A client that acts as the signed-in user, so row-level security applies. */
function dbFor(token: string) {
  return createClient(supabaseUrl as string, supabaseAnonKey as string, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}
function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`${field} is required.`);
  return value.trim();
}
function requirePositiveInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new Error(`${field} must be a whole number of at least 1.`);
  }
  return value;
}
/** Routes that talk to Supabase directly. They move behind services in later refactors. */
function supabaseRoutes({ requireUser, requireAdmin }: Guards): Router {
  const router = Router();
  router.post('/api/auth/register', async (request, response) => {
    try {
      const email = requireString(request.body.email, 'Email');
      const password = requireString(request.body.password, 'Password');
      const fullName = requireString(request.body.fullName, 'Full name');
      const { data, error } = await authClient.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
      if (error) return sendError(response, 400, error.message);
      response.status(201).json({ user: data.user, session: data.session });
    } catch (error) {
      sendError(response, 400, error instanceof Error ? error.message : 'Registration failed.');
    }
  });
  router.post('/api/auth/login', async (request, response) => {
    try {
      const email = requireString(request.body.email, 'Email');
      const password = requireString(request.body.password, 'Password');
      const { data, error } = await authClient.auth.signInWithPassword({ email, password });
      if (error) return sendError(response, 401, 'Invalid email or password.');
      response.json({ user: data.user, session: data.session });
    } catch (error) {
      sendError(response, 400, error instanceof Error ? error.message : 'Login failed.');
    }
  });
  router.get('/api/events/search', requireUser, async (request: AuthedRequest, response) => {
    const query = request.query;
    let builder = dbFor(request.token!).from('events').select('*').gt('starts_at', new Date().toISOString()).order('starts_at');
    if (typeof query.name === 'string') builder = builder.ilike('name', `%${query.name}%`);
    if (typeof query.venue === 'string') builder = builder.ilike('venue', `%${query.venue}%`);
    if (typeof query.category === 'string') builder = builder.eq('category', query.category);
    if (typeof query.from === 'string') builder = builder.gte('starts_at', query.from);
    if (typeof query.to === 'string') builder = builder.lte('starts_at', query.to);
    if (typeof query.minPrice === 'string') builder = builder.gte('ticket_price', Number(query.minPrice));
    if (typeof query.maxPrice === 'string') builder = builder.lte('ticket_price', Number(query.maxPrice));
    const { data, error } = await builder;
    if (error) return sendError(response, 400, 'Events could not be searched.');
    response.json({ events: data ?? [] });
  });
  router.get('/api/events', requireUser, async (request: AuthedRequest, response) => {
    const { data, error } = await dbFor(request.token!).from('events').select('*').gt('starts_at', new Date().toISOString()).order('starts_at');
    if (error) return sendError(response, 400, 'Events could not be loaded.');
    response.json({ events: data ?? [] });
  });
  router.delete('/api/events/:id', requireUser, requireAdmin('Only administrators can manage events.'), async (request: AuthedRequest, response) => {
    const { error } = await dbFor(request.token!).from('events').delete().eq('id', request.params.id);
    if (error) return sendError(response, 400, 'Event could not be deleted.');
    response.status(204).send();
  });
  router.post('/api/events/:id/add-seats', requireUser, requireAdmin('Only administrators can add seats.'), async (request: AuthedRequest, response) => {
    try {
      const seats = requirePositiveInteger(request.body.seats, 'Seats');
      const { data, error } = await dbFor(request.token!).rpc('add_event_seats', { p_event_id: request.params.id, p_seats: seats });
      if (error) return sendError(response, 400, error.message);
      response.json({ event: data });
    } catch (error) {
      sendError(response, 400, error instanceof Error ? error.message : 'Seats could not be added.');
    }
  });
  router.get('/api/bookings/me', requireUser, async (request: AuthedRequest, response) => {
    const { data, error } = await dbFor(request.token!).from('bookings').select('id, event_id, tickets, total_price, booked_at, status, event:events(*)').order('booked_at', { ascending: false });
    if (error) return sendError(response, 400, 'Bookings could not be loaded.');
    response.json({ bookings: data ?? [] });
  });
  return router;
}
const app = createApp({
  authenticate: async (token) => {
    const { data, error } = await adminClient.auth.getUser(token);
    return error || !data.user ? null : { id: data.user.id };
  },
  isAdmin: async (user, token) => {
    const { data } = await dbFor(token).from('profiles').select('role').eq('id', user.id).maybeSingle();
    return data?.role === 'admin';
  },
  eventServiceFor: (token) => new EventService(new SupabaseEventRepository(dbFor(token))),
  bookingServiceFor: (token) => new BookingService(new SupabaseBookingRepository(dbFor(token), adminClient)),
  extraRoutes: supabaseRoutes,
});
app.listen(port, () => console.log(`Evently API listening on port ${port}`));