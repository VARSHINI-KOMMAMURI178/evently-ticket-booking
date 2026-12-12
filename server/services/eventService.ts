/** Shape of an event row as the service sees it. */
export interface EventRecord {
  id: string;
  event_code: string;
  name: string;
  description: string;
  venue: string;
  category: string;
  starts_at: string;
  ticket_price: number;
  seats_available: number;
}

/** Event data as received from a client request. */
export interface EventInput {
  eventCode: string;
  name: string;
  description?: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
}

/** Storage port. The service depends on this, not on Supabase. */
export interface EventRepository {
  findByCode(code: string): Promise<EventRecord | null>;
  insert(data: Omit<EventRecord, 'id'>): Promise<EventRecord>;
  update(id: string, data: Omit<EventRecord, 'id'>): Promise<EventRecord>;
}

export class DuplicateEventCodeError extends Error {
  constructor() {
    super('That event code is already in use.');
    this.name = 'DuplicateEventCodeError';
  }
}

export class InvalidEventError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidEventError';
  }
}

/** Business rules for creating and updating events. */
export class EventService {
  private readonly repository: EventRepository;
  private readonly now: () => Date;

  constructor(repository: EventRepository, now: () => Date = () => new Date()) {
    this.repository = repository;
    this.now = now;
  }

  async create(input: EventInput): Promise<EventRecord> {
    const data = this.validate(input);
    await this.assertCodeAvailable(data.event_code);
    return this.repository.insert(data);
  }

  async update(id: string, input: EventInput): Promise<EventRecord> {
    const data = this.validate(input);
    await this.assertCodeAvailable(data.event_code, id);
    return this.repository.update(id, data);
  }

  /** An event may keep its own code, so the event being updated is excluded. */
  private async assertCodeAvailable(code: string, ownId?: string): Promise<void> {
    const existing = await this.repository.findByCode(code);
    if (existing && existing.id !== ownId) throw new DuplicateEventCodeError();
  }

  private validate(input: EventInput): Omit<EventRecord, 'id'> {
    const text = (value: unknown, field: string): string => {
      if (typeof value !== 'string' || value.trim().length === 0) {
        throw new InvalidEventError(`${field} is required.`);
      }
      return value.trim();
    };

    const startsAt = new Date(text(input.startsAt, 'Start date'));
    if (Number.isNaN(startsAt.getTime()) || startsAt <= this.now()) {
      throw new InvalidEventError('Start date must be in the future.');
    }
    if (!Number.isFinite(input.ticketPrice) || input.ticketPrice < 0) {
      throw new InvalidEventError('Ticket price must be zero or higher.');
    }
    if (!Number.isInteger(input.seatsAvailable) || input.seatsAvailable < 1) {
      throw new InvalidEventError('Seats must be a whole number of at least 1.');
    }

    return {
      event_code: text(input.eventCode, 'Event code').toUpperCase(),
      name: text(input.name, 'Name'),
      description: typeof input.description === 'string' ? input.description.trim() : '',
      venue: text(input.venue, 'Venue'),
      category: text(input.category, 'Category'),
      starts_at: startsAt.toISOString(),
      ticket_price: input.ticketPrice,
      seats_available: input.seatsAvailable,
    };
  }
}
export class EventNotFoundError extends Error {
  constructor() {
    super('Event not found.');
    this.name = 'EventNotFoundError';
  }
}