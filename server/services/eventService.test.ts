// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest';
import { EventService, DuplicateEventCodeError, InvalidEventError } from './eventService.js';
import type { EventRepository, EventRecord } from './eventService.js';

class FakeEventRepository implements EventRepository {
  events: EventRecord[] = [];
  async findByCode(code: string) {
    return this.events.find((e) => e.event_code === code) ?? null;
  }
  async insert(data: Omit<EventRecord, 'id'>) {
    const event = { ...data, id: `id-${this.events.length + 1}` };
    this.events.push(event);
    return event;
  }
  async update(id: string, data: Omit<EventRecord, 'id' | 'seats_available'>) {
    const index = this.events.findIndex((e) => e.id === id);
    this.events[index] = { ...this.events[index], ...data, id };
    return this.events[index];
  }
}

const now = new Date('2026-12-12T10:00:00Z');
const input = {
  eventCode: 'EVT-001', name: 'Jazz Night', venue: 'Blue Hall', category: 'concert',
  startsAt: '2026-12-20T18:00:00Z', ticketPrice: 500, seatsAvailable: 100,
};

describe('EventService', () => {
  let repo: FakeEventRepository;
  let service: EventService;

  beforeEach(() => {
    repo = new FakeEventRepository();
    service = new EventService(repo, () => now);
  });

  it('creates an event when the code is unique', async () => {
    const event = await service.create(input);
    expect(event.event_code).toBe('EVT-001');
  });

  it('rejects a duplicate event code on create', async () => {
    await service.create(input);
    await expect(service.create(input)).rejects.toBeInstanceOf(DuplicateEventCodeError);
  });

  it('rejects an event that starts in the past', async () => {
    await expect(service.create({ ...input, startsAt: '2026-12-01T18:00:00Z' }))
      .rejects.toBeInstanceOf(InvalidEventError);
  });

  it('lets an event keep its own code on update', async () => {
    const event = await service.create(input);
    const updated = await service.update(event.id, { ...input, name: 'Jazz Night 2' });
    expect(updated.name).toBe('Jazz Night 2');
  });

  it('rejects updating to a code used by another event', async () => {
    await service.create(input);
    const other = await service.create({ ...input, eventCode: 'EVT-002' });
    await expect(service.update(other.id, input)).rejects.toBeInstanceOf(DuplicateEventCodeError);
  });
  it('treats event codes as case-insensitive when checking duplicates', async () => {
    await service.create(input);
    await expect(service.create({ ...input, eventCode: 'evt-001' }))
      .rejects.toBeInstanceOf(DuplicateEventCodeError);
  });
  it('stores event codes trimmed and upper-cased', async () => {
    const event = await service.create({ ...input, eventCode: '  evt-009 ' });
    expect(event.event_code).toBe('EVT-009');
  });  it('does not change seats_available when an event is updated', async () => {
    const event = await service.create(input);
    repo.events[0].seats_available = 40; // 60 tickets already sold
    const updated = await service.update(event.id, { ...input, name: 'Renamed' });
    expect(updated.seats_available).toBe(40);
  });
  it('allows updating an event without supplying seats', async () => {
    const event = await service.create(input);
    const { seatsAvailable, ...withoutSeats } = input;
    const updated = await service.update(event.id, withoutSeats);
    expect(updated.seats_available).toBe(100);
  });});