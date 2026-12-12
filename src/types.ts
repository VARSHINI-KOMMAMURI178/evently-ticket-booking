export type UserRole = 'attendee' | 'admin';
export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre' | 'workshop' | 'festival';
export type BookingStatus = 'confirmed' | 'cancelled';

export interface Profile {
  id: string;
  full_name: string;
  role: UserRole;
}

export interface Event {
  id: string;
  event_code: string;
  name: string;
  description: string;
  venue: string;
  category: EventCategory;
  starts_at: string;
  ticket_price: number;
  seats_available: number;
}

export interface Booking {
  id: string;
  event_id: string;
  tickets: number;
  total_price: number;
  booked_at: string;
  status: BookingStatus;
  event: Event | null;
}

export interface EventFormValues {
  event_code: string;
  name: string;
  description: string;
  venue: string;
  category: EventCategory;
  starts_at: string;
  ticket_price: string;
  seats_available: string;
}
