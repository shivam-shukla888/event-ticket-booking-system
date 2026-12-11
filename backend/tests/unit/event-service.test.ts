import { Clock } from '../../src/domain/clock';
import { EventCodeAlreadyExistsError, NotFoundError } from '../../src/domain/errors';
import {
  EventInput,
  EventRecord,
  EventRepository,
  EventSearchFilters,
} from '../../src/repositories/contracts';
import { EventService } from '../../src/services/event-service';

class InMemoryEventRepository implements EventRepository {
  private readonly items = new Map<string, EventRecord>();
  private seq = 1;

  seed(event: EventRecord) {
    this.items.set(event.id, { ...event });
  }

  async create(data: EventInput): Promise<EventRecord> {
    const created: EventRecord = { id: `event-${this.seq++}`, ...data };
    this.items.set(created.id, created);
    return { ...created };
  }

  async update(id: string, data: Partial<EventInput>): Promise<EventRecord> {
    const existing = this.items.get(id)!;
    const updated = { ...existing, ...data };
    this.items.set(id, updated);
    return { ...updated };
  }

  async delete(id: string): Promise<void> {
    this.items.delete(id);
  }

  async findById(id: string): Promise<EventRecord | null> {
    const found = this.items.get(id);
    return found ? { ...found } : null;
  }

  async findByCode(code: string, exceptId?: string): Promise<EventRecord | null> {
    for (const item of this.items.values()) {
      if (item.code === code && item.id !== exceptId) {
        return { ...item };
      }
    }
    return null;
  }

  async listUpcoming(now: Date): Promise<EventRecord[]> {
    return [...this.items.values()]
      .filter((e) => e.startsAt > now)
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  }

  async search(filters: EventSearchFilters, now: Date): Promise<EventRecord[]> {
    return (await this.listUpcoming(now)).filter((e) => {
      if (filters.name && !e.name.toLowerCase().includes(filters.name.toLowerCase())) return false;
      if (filters.venue && !e.venue.toLowerCase().includes(filters.venue.toLowerCase())) return false;
      if (filters.category && e.category.toLowerCase() !== filters.category.toLowerCase()) {
        return false;
      }
      if (filters.dateFrom && e.startsAt < filters.dateFrom) return false;
      if (filters.dateTo && e.startsAt > filters.dateTo) return false;
      if (filters.minPrice !== undefined && e.ticketPrice < filters.minPrice) return false;
      if (filters.maxPrice !== undefined && e.ticketPrice > filters.maxPrice) return false;
      return true;
    });
  }

  async decrementSeats(id: string, count: number, now: Date): Promise<boolean> {
    const item = this.items.get(id);
    if (!item || item.startsAt <= now || item.seatsAvailable < count) return false;
    item.seatsAvailable -= count;
    return true;
  }

  async incrementSeats(id: string, count: number): Promise<void> {
    const item = this.items.get(id);
    if (item) item.seatsAvailable += count;
  }
}

describe('EventService', () => {
  const clock: Clock = { now: () => new Date('2030-01-01T00:00:00.000Z') };

  function setup() {
    const repo = new InMemoryEventRepository();
    repo.seed({
      id: 'e1',
      code: 'A1',
      name: 'Jazz Night',
      venue: 'Blue Hall',
      category: 'music',
      startsAt: new Date('2030-02-01T18:00:00.000Z'),
      ticketPrice: 50,
      seatsAvailable: 20,
    });
    repo.seed({
      id: 'e2',
      code: 'TAKEN',
      name: 'Tech Conf',
      venue: 'Expo Center',
      category: 'tech',
      startsAt: new Date('2030-03-01T10:00:00.000Z'),
      ticketPrice: 120,
      seatsAvailable: 100,
    });
    repo.seed({
      id: 'e-past',
      code: 'PAST',
      name: 'Past Show',
      venue: 'Old Theater',
      category: 'music',
      startsAt: new Date('2029-12-31T23:59:59.000Z'),
      ticketPrice: 30,
      seatsAvailable: 10,
    });
    return { repo, service: new EventService(repo, clock) };
  }

  it('creates a new event with an unused code', async () => {
    const { service } = setup();
    const created = await service.create({
      code: 'NEW1',
      name: 'Indie Fest',
      venue: 'Park',
      category: 'music',
      startsAt: new Date('2030-04-01T18:00:00.000Z'),
      ticketPrice: 40,
      seatsAvailable: 50,
    });
    expect(created.code).toBe('NEW1');
  });

  it('rejects duplicate codes on create', async () => {
    const { service } = setup();
    await expect(
      service.create({
        code: 'TAKEN',
        name: 'Duplicate',
        venue: 'Park',
        category: 'music',
        startsAt: new Date('2030-04-01T18:00:00.000Z'),
        ticketPrice: 40,
        seatsAvailable: 50,
      }),
    ).rejects.toBeInstanceOf(EventCodeAlreadyExistsError);
  });

  it('rejects duplicate codes belonging to another event on update', async () => {
    const { service } = setup();
    await expect(service.update('e1', { code: 'TAKEN' })).rejects.toBeInstanceOf(
      EventCodeAlreadyExistsError,
    );
  });

  it('allows an event to retain its own code on update', async () => {
    const { service } = setup();
    await expect(service.update('e1', { code: 'A1', name: 'Jazz Night Live' })).resolves.toMatchObject({
      id: 'e1',
      code: 'A1',
      name: 'Jazz Night Live',
    });
  });

  it('lists only upcoming events using the injected clock', async () => {
    const { service } = setup();
    const upcoming = await service.listUpcoming();
    expect(upcoming.map((e) => e.id)).toEqual(['e1', 'e2']);
  });

  it('searches upcoming events using the injected clock and filters', async () => {
    const { service } = setup();
    const found = await service.search({ category: 'music', maxPrice: 60 });
    expect(found.map((e) => e.id)).toEqual(['e1']);
  });

  it('rejects updating a missing event', async () => {
    const { service } = setup();
    await expect(service.update('missing', { name: 'Changed' })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rejects deleting a missing event', async () => {
    const { service } = setup();
    await expect(service.delete('missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('deletes an existing event', async () => {
    const { repo, service } = setup();
    await service.delete('e1');
    expect(await repo.findById('e1')).toBeNull();
  });
});
