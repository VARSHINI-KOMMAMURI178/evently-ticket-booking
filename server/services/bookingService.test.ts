// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest';
import {
  BookingService,
  BookingNotFoundError,
  InvalidBookingError,
  type BookingRecord,
  type BookingRepository,
  type NewBooking,
} from './bookingService.js';
import { EventNotFoundError, type EventRecord } from './eventService.js';
/** In-memory repository that mimics the atomic seat changes done by the database. */
class FakeBookingRepository implements BookingRepository {
  events: EventRecord[] = [];
  bookings: BookingRecord[] = [];
  async findEvent(id: string) {
    return this.events.find((e) => e.id === id) ?? null;
  }
  async findBooking(id: string) {
    return this.bookings.find((b) => b.id === id) ?? null;
  }
  async createBooking(data: NewBooking) {
    this.events.find((e) => e.id === data.eventId)!.seats_available -= data.tickets;
    const booking: BookingRecord = {
      id: `b-${this.bookings.length + 1}`,
      user_id: data.userId,
      event_id: data.eventId,
      tickets: data.tickets,
      total_price: data.totalPrice,
      booked_at: data.bookedAt,
      status: 'confirmed',
    };
    this.bookings.push(booking);
    return booking;
  }
  async cancelBooking(id: string) {
    const booking = this.bookings.find((b) => b.id === id)!;
    booking.status = 'cancelled';
    this.events.find((e) => e.id === booking.event_id)!.seats_available += booking.tickets;
    return booking;
  }
}
const now = new Date('2026-12-12T10:00:00Z');
const baseEvent: EventRecord = {
  id: 'e1', event_code: 'EVT-001', name: 'Jazz Night', description: '', venue: 'Blue Hall',
  category: 'concert', starts_at: '2026-12-20T18:00:00Z', ticket_price: 250, seats_available: 10,
};
describe('BookingService.book', () => {
  let repo: FakeBookingRepository;
  let service: BookingService;
  beforeEach(() => {
    repo = new FakeBookingRepository();
    repo.events = [
      { ...baseEvent },
      { ...baseEvent, id: 'e2', event_code: 'EVT-002', starts_at: '2026-12-01T18:00:00Z' },
    ];
    service = new BookingService(repo, () => now);
  });
  it('stores the booking with user, event, tickets, total price, time and status', async () => {
    const booking = await service.book('u1', 'e1', 3);
    expect(booking).toMatchObject({
      user_id: 'u1', event_id: 'e1', tickets: 3, total_price: 750,
      booked_at: now.toISOString(), status: 'confirmed',
    });
  });
  it('reduces the seats available by the number of tickets', async () => {
    await service.book('u1', 'e1', 3);
    expect(repo.events[0].seats_available).toBe(7);
  });
  it('allows booking exactly the remaining seats', async () => {
    await service.book('u1', 'e1', 10);
    expect(repo.events[0].seats_available).toBe(0);
  });
  it.each([0, -1, 1.5, NaN, '2', null])('rejects %s tickets and leaves seats unchanged', async (tickets) => {
    await expect(service.book('u1', 'e1', tickets)).rejects.toBeInstanceOf(InvalidBookingError);
    expect(repo.events[0].seats_available).toBe(10);
  });
  it('rejects more tickets than seats available and leaves seats unchanged', async () => {
    await expect(service.book('u1', 'e1', 11)).rejects.toBeInstanceOf(InvalidBookingError);
    expect(repo.events[0].seats_available).toBe(10);
  });
  it('rejects booking an event that has already started', async () => {
    await expect(service.book('u1', 'e2', 1)).rejects.toBeInstanceOf(InvalidBookingError);
  });
  it('rejects booking an unknown event', async () => {
    await expect(service.book('u1', 'missing', 1)).rejects.toBeInstanceOf(EventNotFoundError);
  });
});
describe('BookingService.cancel', () => {
  let repo: FakeBookingRepository;
  let service: BookingService;
  beforeEach(() => {
    repo = new FakeBookingRepository();
    repo.events = [{ ...baseEvent }];
    service = new BookingService(repo, () => now);
  });
  it('lets the owner cancel, marks it cancelled and returns the seats', async () => {
    const booking = await service.book('u1', 'e1', 3);
    const cancelled = await service.cancel('u1', booking.id);
    expect(cancelled.status).toBe('cancelled');
    expect(repo.events[0].seats_available).toBe(10);
  });
  it('does not let another user cancel the booking', async () => {
    const booking = await service.book('u1', 'e1', 3);
    await expect(service.cancel('u2', booking.id)).rejects.toBeInstanceOf(BookingNotFoundError);
    expect(repo.events[0].seats_available).toBe(7);
  });
  it('does not allow cancelling twice and does not return seats twice', async () => {
    const booking = await service.book('u1', 'e1', 3);
    await service.cancel('u1', booking.id);
    await expect(service.cancel('u1', booking.id)).rejects.toBeInstanceOf(InvalidBookingError);
    expect(repo.events[0].seats_available).toBe(10);
  });
  it('does not allow cancelling after the event has started', async () => {
    const booking = await service.book('u1', 'e1', 3);
    const later = new BookingService(repo, () => new Date('2026-12-21T00:00:00Z'));
    await expect(later.cancel('u1', booking.id)).rejects.toBeInstanceOf(InvalidBookingError);
    expect(repo.events[0].seats_available).toBe(7);
  });
});