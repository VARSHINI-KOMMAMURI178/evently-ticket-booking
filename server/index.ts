import 'dotenv/config';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import {
  DuplicateEventCodeError,
  EventNotFoundError,
  EventService,
  InvalidEventError,
} from './services/eventService.js';
import { SupabaseEventRepository } from './repositories/supabaseEventRepository.js';
import {
  BookingNotFoundError,
  BookingService,
  InvalidBookingError,
} from './services/bookingService.js';
import { SupabaseBookingRepository } from './repositories/supabaseBookingRepository.js';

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

/** Builds a service bound to the calling user's database session. */
function eventServiceFor(request: AuthedRequest): EventService {
  return new EventService(new SupabaseEventRepository(request.db!));
}
/** Maps domain errors to HTTP responses. */
function sendEventError(response: Response, error: unknown, fallback: string): void {
  if (error instanceof DuplicateEventCodeError) return sendError(response, 409, error.message);
  if (error instanceof InvalidEventError) return sendError(response, 400, error.message);
  if (error instanceof EventNotFoundError) return sendError(response, 404, error.message);
  sendError(response, 400, fallback);
}
function eventInputFrom(body: Record<string, unknown>) {
  return {
    eventCode: body.eventCode as string,
    name: body.name as string,
    description: body.description as string | undefined,
    venue: body.venue as string,
    category: body.category as string,
    startsAt: body.startsAt as string,
    ticketPrice: Number(body.ticketPrice),
    seatsAvailable: body.seatsAvailable as number,
  };
}
app.post('/api/events', requireUser, async (request: AuthedRequest, response) => {
  if (!(await requireAdmin(request))) return sendError(response, 403, 'Only administrators can manage events.');
  try {
    const event = await eventServiceFor(request).create(eventInputFrom(request.body));
    response.status(201).json({ event });
  } catch (error) {
    sendEventError(response, error, 'Event could not be created.');
  }
});
app.put('/api/events/:id', requireUser, async (request: AuthedRequest, response) => {
  if (!(await requireAdmin(request))) return sendError(response, 403, 'Only administrators can manage events.');
  try {
    const event = await eventServiceFor(request).update(String(request.params.id), eventInputFrom(request.body));
    response.json({ event });
  } catch (error) {
    sendEventError(response, error, 'Event could not be updated.');
  }
});

app.delete('/api/events/:id', requireUser, async (request: AuthedRequest, response) => {
  if (!(await requireAdmin(request))) return sendError(response, 403, 'Only administrators can manage events.');
  const { error } = await request.db!.from('events').delete().eq('id', request.params.id);
  if (error) return sendError(response, 400, 'Event could not be deleted.');
  response.status(204).send();
});

/** Builds a booking service bound to the calling user's database session. */
function bookingServiceFor(request: AuthedRequest): BookingService {
  return new BookingService(new SupabaseBookingRepository(request.db!, adminClient));
}
/** Maps booking domain errors to HTTP responses. */
function sendBookingError(response: Response, error: unknown, fallback: string): void {
  if (error instanceof InvalidBookingError) return sendError(response, 400, error.message);
  if (error instanceof BookingNotFoundError) return sendError(response, 404, error.message);
  if (error instanceof EventNotFoundError) return sendError(response, 404, error.message);
  sendError(response, 400, fallback);
}
app.post('/api/events/:id/book', requireUser, async (request: AuthedRequest, response) => {
  try {
    const booking = await bookingServiceFor(request).book(
      request.user!.id,
      String(request.params.id),
      request.body.tickets,
    );
    response.status(201).json({ booking });
  } catch (error) {
    sendBookingError(response, error, 'Booking failed.');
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
  try {
    const booking = await bookingServiceFor(request).cancel(request.user!.id, String(request.params.id));
    response.json({ booking });
  } catch (error) {
    sendBookingError(response, error, 'Booking could not be cancelled.');
  }
});

app.use((_request, response) => sendError(response, 404, 'Route not found.'));
app.use((error: Error, _request: Request, response: Response, _next: NextFunction) => sendError(response, 500, error.message || 'Unexpected server error.'));

app.listen(port, () => console.log(`Evently API listening on port ${port}`));
