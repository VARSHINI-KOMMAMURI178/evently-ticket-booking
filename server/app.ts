import cors from "cors";
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
  type Router,
} from "express";
import {
  DuplicateEventCodeError,
  EventNotFoundError,
  InvalidEventError,
  type EventService,
} from "./services/eventService.js";
import {
  BookingNotFoundError,
  InvalidBookingError,
  type BookingService,
} from "./services/bookingService.js";

export interface AuthUser {
  id: string;
}

export type AuthedRequest = Request & { user?: AuthUser; token?: string };

type Middleware = (
  request: AuthedRequest,
  response: Response,
  next: NextFunction,
) => Promise<void>;

/** Guards handed to routes that are registered outside this file. */
export interface Guards {
  requireUser: Middleware;
  requireAdmin: (message: string) => Middleware;
}

/** Everything the HTTP layer needs from the outside world. Tests pass fakes. */
export interface AppDependencies {
  /** Returns the user for a valid access token, otherwise null. */
  authenticate(token: string): Promise<AuthUser | null>;
  isAdmin(user: AuthUser, token: string): Promise<boolean>;
  eventServiceFor(token: string): EventService;
  bookingServiceFor(token: string): BookingService;
  /** Routes that still talk to Supabase directly (auth, search, list, delete, add-seats, my bookings). */
  extraRoutes?: (guards: Guards) => Router;
}

export function sendError(
  response: Response,
  status: number,
  message: string,
): void {
  response.status(status).json({ error: message });
}

/** Maps event domain errors to HTTP responses. */
function sendEventError(
  response: Response,
  error: unknown,
  fallback: string,
): void {
  if (error instanceof DuplicateEventCodeError)
    return sendError(response, 409, error.message);
  if (error instanceof InvalidEventError)
    return sendError(response, 400, error.message);
  if (error instanceof EventNotFoundError)
    return sendError(response, 404, error.message);
  sendError(response, 400, fallback);
}

/** Maps booking domain errors to HTTP responses. */
function sendBookingError(
  response: Response,
  error: unknown,
  fallback: string,
): void {
  if (error instanceof InvalidBookingError)
    return sendError(response, 400, error.message);
  if (error instanceof BookingNotFoundError)
    return sendError(response, 404, error.message);
  if (error instanceof EventNotFoundError)
    return sendError(response, 404, error.message);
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

const MANAGE_EVENTS = "Only administrators can manage events.";

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "32kb" }));

  const requireUser: Middleware = async (request, response, next) => {
    const authorization = request.header("authorization");
    const token = authorization?.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;
    if (!token)
      return sendError(response, 401, "A valid access token is required.");
    const user = await deps.authenticate(token);
    if (!user)
      return sendError(response, 401, "A valid access token is required.");
    request.user = user;
    request.token = token;
    next();
  };

  const requireAdmin =
    (message: string): Middleware =>
    async (request, response, next) => {
      if (!(await deps.isAdmin(request.user!, request.token!)))
        return sendError(response, 403, message);
      next();
    };

  app.post(
    "/api/events",
    requireUser,
    requireAdmin(MANAGE_EVENTS),
    async (request: AuthedRequest, response) => {
      try {
        const event = await deps
          .eventServiceFor(request.token!)
          .create(eventInputFrom(request.body));
        response.status(201).json({ event });
      } catch (error) {
        sendEventError(response, error, "Event could not be created.");
      }
    },
  );

  app.put(
    "/api/events/:id",
    requireUser,
    requireAdmin(MANAGE_EVENTS),
    async (request: AuthedRequest, response) => {
      try {
        const event = await deps
          .eventServiceFor(request.token!)
          .update(String(request.params.id), eventInputFrom(request.body));
        response.json({ event });
      } catch (error) {
        sendEventError(response, error, "Event could not be updated.");
      }
    },
  );

  app.post(
    "/api/events/:id/book",
    requireUser,
    async (request: AuthedRequest, response) => {
      try {
        const booking = await deps
          .bookingServiceFor(request.token!)
          .book(
            request.user!.id,
            String(request.params.id),
            request.body.tickets,
          );
        response.status(201).json({ booking });
      } catch (error) {
        sendBookingError(response, error, "Booking failed.");
      }
    },
  );

  app.post(
    "/api/bookings/:id/cancel",
    requireUser,
    async (request: AuthedRequest, response) => {
      try {
        const booking = await deps
          .bookingServiceFor(request.token!)
          .cancel(request.user!.id, String(request.params.id));
        response.json({ booking });
      } catch (error) {
        sendBookingError(response, error, "Booking could not be cancelled.");
      }
    },
  );

  if (deps.extraRoutes)
    app.use(deps.extraRoutes({ requireUser, requireAdmin }));

  app.use((_request, response) => sendError(response, 404, "Route not found."));
  app.use(
    (
      error: Error,
      _request: Request,
      response: Response,
      _next: NextFunction,
    ) => sendError(response, 500, error.message || "Unexpected server error."),
  );

  return app;
}
