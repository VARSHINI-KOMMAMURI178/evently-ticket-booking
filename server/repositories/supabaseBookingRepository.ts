import type { SupabaseClient } from '@supabase/supabase-js';
import {
  BookingNotFoundError,
  InvalidBookingError,
  type BookingRecord,
  type BookingRepository,
  type NewBooking,
} from '../services/bookingService.js';
import { EventNotFoundError, type EventRecord } from '../services/eventService.js';
const INVALID_TEXT_REPRESENTATION = '22P02'; // e.g. a malformed uuid
const INVALID_PARAMETER = '22023'; // rule violations raised by the SQL functions
const NOT_FOUND = 'P0002';
/**
 * Supabase implementation of BookingRepository.
 * The SQL functions book_event and cancel_booking stay the atomic authority:
 * they lock the rows, so two buyers can never oversell the same seats.
 */
export class SupabaseBookingRepository implements BookingRepository {
  private readonly userDb: SupabaseClient;
  private readonly readerDb: SupabaseClient;
  /** userDb acts as the signed-in user; readerDb can read events that already started. */
  constructor(userDb: SupabaseClient, readerDb: SupabaseClient) {
    this.userDb = userDb;
    this.readerDb = readerDb;
  }
  async findEvent(eventId: string): Promise<EventRecord | null> {
    const { data, error } = await this.readerDb.from('events').select('*').eq('id', eventId).maybeSingle();
    if (error?.code === INVALID_TEXT_REPRESENTATION) return null;
    if (error) throw new Error('Event could not be loaded.');
    return data;
  }
  async findBooking(bookingId: string): Promise<BookingRecord | null> {
    const { data, error } = await this.userDb.from('bookings').select('*').eq('id', bookingId).maybeSingle();
    if (error?.code === INVALID_TEXT_REPRESENTATION) return null;
    if (error) throw new Error('Booking could not be loaded.');
    return data;
  }
  async createBooking(data: NewBooking): Promise<BookingRecord> {
    // The function re-checks every rule inside one transaction and prices the booking itself.
    const { data: row, error } = await this.userDb.rpc('book_event', {
      p_event_id: data.eventId,
      p_tickets: data.tickets,
    });
    if (error?.code === INVALID_PARAMETER) throw new InvalidBookingError(error.message);
    if (error?.code === NOT_FOUND) throw new EventNotFoundError();
    if (error || !row) throw new Error('Booking failed.');
    return row;
  }
  async cancelBooking(bookingId: string): Promise<BookingRecord> {
    const { data: row, error } = await this.userDb.rpc('cancel_booking', { p_booking_id: bookingId });
    if (error?.code === INVALID_PARAMETER) throw new InvalidBookingError(error.message);
    if (error?.code === NOT_FOUND) throw new BookingNotFoundError();
    if (error || !row) throw new Error('Booking could not be cancelled.');
    return row;
  }
}