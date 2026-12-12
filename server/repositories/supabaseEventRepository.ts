import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DuplicateEventCodeError,
  EventNotFoundError,
  type EventRecord, type EventDetails,
  type EventRepository,
} from '../services/eventService.js';

const UNIQUE_VIOLATION = '23505';

/** Supabase implementation of the EventRepository port. */
export class SupabaseEventRepository implements EventRepository {
  private readonly db: SupabaseClient;

  constructor(db: SupabaseClient) {
    this.db = db;
  }

  async findByCode(code: string): Promise<EventRecord | null> {
    const { data, error } = await this.db.from('events').select('*').eq('event_code', code).maybeSingle();
    if (error) throw new Error('Event could not be checked.');
    return data;
  }

  async insert(data: Omit<EventRecord, 'id'>): Promise<EventRecord> {
    const { data: row, error } = await this.db.from('events').insert(data).select().maybeSingle();
    if (error?.code === UNIQUE_VIOLATION) throw new DuplicateEventCodeError();
    if (error || !row) throw new Error('Event could not be created.');
    return row;
  }

  async update(id: string, data: EventDetails): Promise<EventRecord> {
    const { data: row, error } = await this.db.from('events').update(data).eq('id', id).select().maybeSingle();
    if (error?.code === UNIQUE_VIOLATION) throw new DuplicateEventCodeError();
    if (error) throw new Error('Event could not be updated.');
    if (!row) throw new EventNotFoundError();
    return row;
  }
}