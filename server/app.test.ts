// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";
import {
  BookingService,
  type BookingRecord,
  type BookingRepository,
  type NewBooking,
} from "./services/bookingService.js";
import {
  EventNotFoundError,
  EventService,
  type EventDetails,
  type EventRecord,
  type EventRepository,
} from "./services/eventService.js";

const now = new Date("2026-12-12T10:00:00Z");
const ADMIN = "Bearer admin-token";
const USER = "Bearer user-token";
const OTHER = "Bearer other-token";
const tokens: Record<string, string> = {
  "admin-token": "admin",
  "user-token": "u1",
  "other-token": "u2",
};

/** In-memory stand-in for the database, shared by the event and booking services. */
class FakeStore implements EventRepository, BookingRepository {
  events: EventRecord[] = [];
  bookings: BookingRecord[] = [];

  async findByCode(code: string) {
    return this.events.find((e) => e.event_code === code) ?? null;
  }
  async insert(data: Omit<EventRecord, "id">) {
    const event = { ...data, id: `e${this.events.length + 1}` };
    this.events.push(event);
    return event;
  }
  async update(id: string, data: EventDetails) {
    const index = this.events.findIndex((e) => e.id === id);
    if (index < 0) throw new EventNotFoundError();
    this.events[index] = { ...this.events[index], ...data };
    return this.events[index];
  }
  async findEvent(id: string) {
    return this.events.find((e) => e.id === id) ?? null;
  }
  async findBooking(id: string) {
    return this.bookings.find((b) => b.id === id) ?? null;
  }
  async createBooking(data: NewBooking) {
    this.events.find((e) => e.id === data.eventId)!.seats_available -=
      data.tickets;
    const booking: BookingRecord = {
      id: `b-${this.bookings.length + 1}`,
      user_id: data.userId,
      event_id: data.eventId,
      tickets: data.tickets,
      total_price: data.totalPrice,
      booked_at: data.bookedAt,
      status: "confirmed",
    };
    this.bookings.push(booking);
    return booking;
  }
  async cancelBooking(id: string) {
    const booking = this.bookings.find((b) => b.id === id)!;
    booking.status = "cancelled";
    this.events.find((e) => e.id === booking.event_id)!.seats_available +=
      booking.tickets;
    return booking;
  }
}

const newEvent = {
  eventCode: "EVT-001",
  name: "Jazz Night",
  venue: "Blue Hall",
  category: "concert",
  startsAt: "2026-12-20T18:00:00Z",
  ticketPrice: 250,
  seatsAvailable: 10,
};

function buildApp(store: FakeStore) {
  return createApp({
    authenticate: async (token) =>
      tokens[token] ? { id: tokens[token] } : null,
    isAdmin: async (user) => user.id === "admin",
    eventServiceFor: () => new EventService(store, () => now),
    bookingServiceFor: () => new BookingService(store, () => now),
  });
}

describe("authentication", () => {
  const app = buildApp(new FakeStore());

  it("rejects event creation without a token", async () => {
    const res = await request(app).post("/api/events").send(newEvent);
    expect(res.status).toBe(401);
  });

  it("rejects an invalid token", async () => {
    const res = await request(app)
      .post("/api/events")
      .set("Authorization", "Bearer nope")
      .send(newEvent);
    expect(res.status).toBe(401);
  });

  it("rejects booking without a token", async () => {
    const res = await request(app)
      .post("/api/events/e1/book")
      .send({ tickets: 1 });
    expect(res.status).toBe(401);
  });

  it("rejects cancelling without a token", async () => {
    const res = await request(app).post("/api/bookings/b-1/cancel");
    expect(res.status).toBe(401);
  });
});

describe("admin-only event routes", () => {
  let store: FakeStore;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    store = new FakeStore();
    app = buildApp(store);
  });

  it("forbids a normal user from creating an event", async () => {
    const res = await request(app)
      .post("/api/events")
      .set("Authorization", USER)
      .send(newEvent);
    expect(res.status).toBe(403);
    expect(store.events).toHaveLength(0);
  });

  it("lets an admin create an event", async () => {
    const res = await request(app)
      .post("/api/events")
      .set("Authorization", ADMIN)
      .send(newEvent);
    expect(res.status).toBe(201);
    expect(res.body.event.event_code).toBe("EVT-001");
  });

  it("answers 409 for a duplicate event code", async () => {
    await request(app)
      .post("/api/events")
      .set("Authorization", ADMIN)
      .send(newEvent);
    const res = await request(app)
      .post("/api/events")
      .set("Authorization", ADMIN)
      .send(newEvent);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already in use/i);
  });

  it("answers 400 for an event in the past", async () => {
    const res = await request(app)
      .post("/api/events")
      .set("Authorization", ADMIN)
      .send({ ...newEvent, startsAt: "2026-12-01T18:00:00Z" });
    expect(res.status).toBe(400);
  });

  it("forbids a normal user from updating an event", async () => {
    const res = await request(app)
      .put("/api/events/e1")
      .set("Authorization", USER)
      .send(newEvent);
    expect(res.status).toBe(403);
  });

  it("answers 404 when updating an unknown event", async () => {
    const res = await request(app)
      .put("/api/events/missing")
      .set("Authorization", ADMIN)
      .send(newEvent);
    expect(res.status).toBe(404);
  });

  it("does not restore sold seats when an event is edited", async () => {
    await request(app)
      .post("/api/events")
      .set("Authorization", ADMIN)
      .send(newEvent);
    store.events[0].seats_available = 4;
    const res = await request(app)
      .put("/api/events/e1")
      .set("Authorization", ADMIN)
      .send({ ...newEvent, name: "Renamed" });
    expect(res.status).toBe(200);
    expect(res.body.event.seats_available).toBe(4);
  });
});

describe("booking routes", () => {
  let store: FakeStore;
  let app: ReturnType<typeof buildApp>;
  let eventId: string;

  beforeEach(async () => {
    store = new FakeStore();
    app = buildApp(store);
    const created = await request(app)
      .post("/api/events")
      .set("Authorization", ADMIN)
      .send(newEvent);
    eventId = created.body.event.id;
  });

  it("books tickets, prices the booking and reduces seats", async () => {
    const res = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", USER)
      .send({ tickets: 3 });
    expect(res.status).toBe(201);
    expect(res.body.booking.total_price).toBe(750);
    expect(store.events[0].seats_available).toBe(7);
  });

  it.each([0, -2, 1.5, "2"])(
    "rejects tickets=%s and leaves seats unchanged",
    async (tickets) => {
      const res = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", USER)
        .send({ tickets });
      expect(res.status).toBe(400);
      expect(store.events[0].seats_available).toBe(10);
    },
  );

  it("rejects more tickets than seats available", async () => {
    const res = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", USER)
      .send({ tickets: 11 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/only 10/i);
    expect(store.events[0].seats_available).toBe(10);
  });

  it("answers 404 when booking an unknown event", async () => {
    const res = await request(app)
      .post("/api/events/missing/book")
      .set("Authorization", USER)
      .send({ tickets: 1 });
    expect(res.status).toBe(404);
  });

  it("lets the owner cancel and returns the seats", async () => {
    const booked = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", USER)
      .send({ tickets: 3 });
    const res = await request(app)
      .post(`/api/bookings/${booked.body.booking.id}/cancel`)
      .set("Authorization", USER);
    expect(res.status).toBe(200);
    expect(res.body.booking.status).toBe("cancelled");
    expect(store.events[0].seats_available).toBe(10);
  });

  it("answers 404 when another user tries to cancel", async () => {
    const booked = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", USER)
      .send({ tickets: 3 });
    const res = await request(app)
      .post(`/api/bookings/${booked.body.booking.id}/cancel`)
      .set("Authorization", OTHER);
    expect(res.status).toBe(404);
    expect(store.events[0].seats_available).toBe(7);
  });

  it("answers 400 when cancelling twice", async () => {
    const booked = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", USER)
      .send({ tickets: 3 });
    await request(app)
      .post(`/api/bookings/${booked.body.booking.id}/cancel`)
      .set("Authorization", USER);
    const res = await request(app)
      .post(`/api/bookings/${booked.body.booking.id}/cancel`)
      .set("Authorization", USER);
    expect(res.status).toBe(400);
    expect(store.events[0].seats_available).toBe(10);
  });
});

describe("unknown routes", () => {
  it("answers 404 with a JSON error", async () => {
    const res = await request(buildApp(new FakeStore())).get(
      "/api/nothing-here",
    );
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("Route not found.");
  });
});
