import { EventNotFoundError, type EventRecord } from './eventService.js';
export interface BookingRecord {
  id: string;
  user_id: string;
  event_id: string;
  tickets: number;
  total_price: number;
  booked_at: string;
  status: 'confirmed' | 'cancelled';
}
export interface NewBooking {
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  bookedAt: string;
}
/** Storage port. The service depends on this, not on Supabase. */
export interface BookingRepository {
  findEvent(eventId: string): Promise<EventRecord | null>;
  findBooking(bookingId: string): Promise<BookingRecord | null>;
  /** Must atomically store the booking and reserve the seats. */
  createBooking(data: NewBooking): Promise<BookingRecord>;
  /** Must atomically mark the booking cancelled and return its seats. */
  cancelBooking(bookingId: string): Promise<BookingRecord>;
}
export class InvalidBookingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidBookingError';
  }
}
export class BookingNotFoundError extends Error {
  constructor() {
    super('Booking not found.');
    this.name = 'BookingNotFoundError';
  }
}
/** Business rules for booking and cancelling tickets. */
export class BookingService {
  private readonly repository: BookingRepository;
  private readonly now: () => Date;
  constructor(repository: BookingRepository, now: () => Date = () => new Date()) {
    this.repository = repository;
    this.now = now;
  }
  async book(userId: string, eventId: string, tickets: unknown): Promise<BookingRecord> {
    if (typeof tickets !== 'number' || !Number.isInteger(tickets) || tickets < 1) {
      throw new InvalidBookingError('Tickets must be a whole number of at least 1.');
    }
    const event = await this.repository.findEvent(eventId);
    if (!event) throw new EventNotFoundError();
    if (this.hasStarted(event)) throw new InvalidBookingError('This event has already started.');
    if (tickets > event.seats_available) {
      throw new InvalidBookingError(`Only ${event.seats_available} seats are available.`);
    }
    // The price is captured now so later price changes never alter this booking.
    const totalPrice = Math.round(event.ticket_price * tickets * 100) / 100;
    return this.repository.createBooking({
      userId,
      eventId,
      tickets,
      totalPrice,
      bookedAt: this.now().toISOString(),
    });
  }
  async cancel(userId: string, bookingId: string): Promise<BookingRecord> {
    const booking = await this.repository.findBooking(bookingId);
    // Someone else's booking looks the same as a missing one, so ids are not leaked.
    if (!booking || booking.user_id !== userId) throw new BookingNotFoundError();
    if (booking.status === 'cancelled') {
      throw new InvalidBookingError('This booking has already been cancelled.');
    }
    const event = await this.repository.findEvent(booking.event_id);
    if (!event) throw new EventNotFoundError();
    if (this.hasStarted(event)) {
      throw new InvalidBookingError('Bookings cannot be cancelled after an event starts.');
    }
    return this.repository.cancelBooking(bookingId);
  }
  private hasStarted(event: EventRecord): boolean {
    return new Date(event.starts_at) <= this.now();
  }
}