import { describe, expect, it } from 'vitest';
import { canBookEvent, canCancelBooking, validateTicketCount } from './bookingRules';

describe('validateTicketCount', () => {
  it('accepts a whole number within inventory', () => {
    expect(validateTicketCount(2, 4)).toBeNull();
  });

  it('rejects zero, negative, and fractional tickets', () => {
    expect(validateTicketCount(0, 4)).toContain('at least one');
    expect(validateTicketCount(-1, 4)).toContain('at least one');
    expect(validateTicketCount(1.5, 4)).toContain('whole');
  });

  it('rejects a request larger than inventory', () => {
    expect(validateTicketCount(5, 4)).toContain('Only 4');
  });
});

describe('canBookEvent', () => {
  const now = new Date('2027-01-01T12:00:00Z');

  it('allows future events with seats', () => {
    expect(canBookEvent('2027-01-01T13:00:00Z', 1, now)).toBe(true);
  });

  it('blocks started events and sold-out events', () => {
    expect(canBookEvent('2027-01-01T11:59:00Z', 1, now)).toBe(false);
    expect(canBookEvent('2027-01-01T13:00:00Z', 0, now)).toBe(false);
  });
});

describe('canCancelBooking', () => {
  const now = new Date('2027-01-01T12:00:00Z');

  it('allows confirmed bookings before the event starts', () => {
    expect(canCancelBooking('confirmed', '2027-01-01T13:00:00Z', now)).toBe(true);
  });

  it('blocks cancelled bookings and events that already started', () => {
    expect(canCancelBooking('cancelled', '2027-01-01T13:00:00Z', now)).toBe(false);
    expect(canCancelBooking('confirmed', '2027-01-01T11:00:00Z', now)).toBe(false);
    expect(canCancelBooking('confirmed', null, now)).toBe(false);
  });
});
