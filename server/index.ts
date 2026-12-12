import 'dotenv/config';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import { createClient, SupabaseClient, User } from '@supabase/supabase-js';

const app = express();
const port = Number(process.env.PORT ?? 3001);
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
  throw new Error('Supabase server configuration is missing.');
}

const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);
const authClient = createClient(supabaseUrl, supabaseAnonKey);

type AuthedRequest = Request & { user?: User; token?: string; db?: SupabaseClient };

app.use(cors());
app.use(express.json({ limit: '32kb' }));

function sendError(response: Response, status: number, message: string): void {
  response.status(status).json({ error: message });
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`${field} is required.`);
  return value.trim();
}

function requirePositiveInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) throw new Error(`${field} must be a whole number of at least 1.`);
  return value;
}

async function requireUser(request: AuthedRequest, response: Response, next: NextFunction): Promise<void> {
  const authorization = request.header('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : null;
  if (!token) return sendError(response, 401, 'A valid access token is required.');
  const { data, error } = await adminClient.auth.getUser(token);
  if (error || !data.user) return sendError(response, 401, 'A valid access token is required.');
  request.user = data.user;
  request.token = token;
  request.db = createClient(supabaseUrl as string, supabaseAnonKey as string, { global: { headers: { Authorization: `Bearer ${token}` } } });
  next();
}

async function requireAdmin(request: AuthedRequest): Promise<boolean> {
  if (!request.user || !request.db) return false;
  const { data } = await request.db.from('profiles').select('role').eq('id', request.user.id).maybeSingle();
  return data?.role === 'admin';
}

app.post('/api/auth/register', async (request, response) => {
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

app.post('/api/auth/login', async (request, response) => {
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

app.get('/api/events/search', requireUser, async (request: AuthedRequest, response) => {
  const query = request.query;
  let builder = request.db!.from('events').select('*').gt('starts_at', new Date().toISOString()).order('starts_at');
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

app.get('/api/events', requireUser, async (request: AuthedRequest, response) => {
  const { data, error } = await request.db!.from('events').select('*').gt('starts_at', new Date().toISOString()).order('starts_at');
  if (error) return sendError(response, 400, 'Events could not be loaded.');
  response.json({ events: data ?? [] });
});

app.post('/api/events', requireUser, async (request: AuthedRequest, response) => {
  if (!(await requireAdmin(request))) return sendError(response, 403, 'Only administrators can manage events.');
  try {
    const body = request.body;
    const startsAt = new Date(requireString(body.startsAt, 'Start date'));
    if (Number.isNaN(startsAt.getTime()) || startsAt <= new Date()) throw new Error('Start date must be in the future.');
    const payload = { event_code: requireString(body.eventCode, 'Event code'), name: requireString(body.name, 'Name'), description: typeof body.description === 'string' ? body.description.trim() : '', venue: requireString(body.venue, 'Venue'), category: requireString(body.category, 'Category'), starts_at: startsAt.toISOString(), ticket_price: Number(body.ticketPrice), seats_available: requirePositiveInteger(body.seatsAvailable, 'Seats') };
    if (!Number.isFinite(payload.ticket_price) || payload.ticket_price < 0) throw new Error('Ticket price must be zero or higher.');
    const { data, error } = await request.db!.from('events').insert(payload).select().maybeSingle();
    if (error) return sendError(response, error.code === '23505' ? 409 : 400, error.code === '23505' ? 'That event code is already in use.' : 'Event could not be created.');
    response.status(201).json({ event: data });
  } catch (error) {
    sendError(response, 400, error instanceof Error ? error.message : 'Event could not be created.');
  }
});

app.put('/api/events/:id', requireUser, async (request: AuthedRequest, response) => {
  if (!(await requireAdmin(request))) return sendError(response, 403, 'Only administrators can manage events.');
  try {
    const body = request.body;
    const startsAt = new Date(requireString(body.startsAt, 'Start date'));
    if (Number.isNaN(startsAt.getTime()) || startsAt <= new Date()) throw new Error('Start date must be in the future.');
    const payload = { event_code: requireString(body.eventCode, 'Event code'), name: requireString(body.name, 'Name'), description: typeof body.description === 'string' ? body.description.trim() : '', venue: requireString(body.venue, 'Venue'), category: requireString(body.category, 'Category'), starts_at: startsAt.toISOString(), ticket_price: Number(body.ticketPrice), seats_available: requirePositiveInteger(body.seatsAvailable, 'Seats') };
    if (!Number.isFinite(payload.ticket_price) || payload.ticket_price < 0) throw new Error('Ticket price must be zero or higher.');
    const { data, error } = await request.db!.from('events').update(payload).eq('id', request.params.id).select().maybeSingle();
    if (error) return sendError(response, error.code === '23505' ? 409 : 400, error.code === '23505' ? 'That event code is already in use.' : 'Event could not be updated.');
    if (!data) return sendError(response, 404, 'Event not found.');
    response.json({ event: data });
  } catch (error) {
    sendError(response, 400, error instanceof Error ? error.message : 'Event could not be updated.');
  }
});

app.delete('/api/events/:id', requireUser, async (request: AuthedRequest, response) => {
  if (!(await requireAdmin(request))) return sendError(response, 403, 'Only administrators can manage events.');
  const { error } = await request.db!.from('events').delete().eq('id', request.params.id);
  if (error) return sendError(response, 400, 'Event could not be deleted.');
  response.status(204).send();
});

app.post('/api/events/:id/book', requireUser, async (request: AuthedRequest, response) => {
  try {
    const tickets = requirePositiveInteger(request.body.tickets, 'Tickets');
    const { data, error } = await request.db!.rpc('book_event', { p_event_id: request.params.id, p_tickets: tickets });
    if (error) return sendError(response, 400, error.message);
    response.status(201).json({ booking: data });
  } catch (error) {
    sendError(response, 400, error instanceof Error ? error.message : 'Booking failed.');
  }
});

app.post('/api/events/:id/add-seats', requireUser, async (request: AuthedRequest, response) => {
  if (!(await requireAdmin(request))) return sendError(response, 403, 'Only administrators can add seats.');
  try {
    const seats = requirePositiveInteger(request.body.seats, 'Seats');
    const { data, error } = await request.db!.rpc('add_event_seats', { p_event_id: request.params.id, p_seats: seats });
    if (error) return sendError(response, 400, error.message);
    response.json({ event: data });
  } catch (error) {
    sendError(response, 400, error instanceof Error ? error.message : 'Seats could not be added.');
  }
});

app.get('/api/bookings/me', requireUser, async (request: AuthedRequest, response) => {
  const { data, error } = await request.db!.from('bookings').select('id, event_id, tickets, total_price, booked_at, status, event:events(*)').order('booked_at', { ascending: false });
  if (error) return sendError(response, 400, 'Bookings could not be loaded.');
  response.json({ bookings: data ?? [] });
});

app.post('/api/bookings/:id/cancel', requireUser, async (request: AuthedRequest, response) => {
  const { data, error } = await request.db!.rpc('cancel_booking', { p_booking_id: request.params.id });
  if (error) return sendError(response, 400, error.message);
  response.json({ booking: data });
});

app.use((_request, response) => sendError(response, 404, 'Route not found.'));
app.use((error: Error, _request: Request, response: Response, _next: NextFunction) => sendError(response, 500, error.message || 'Unexpected server error.'));

app.listen(port, () => console.log(`Evently API listening on port ${port}`));
