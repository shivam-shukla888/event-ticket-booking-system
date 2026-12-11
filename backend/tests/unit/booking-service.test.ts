import { BookingStatus } from '@prisma/client';
import { Clock } from '../../src/domain/clock';
import {
  BookingAlreadyCancelledError,
  EventAlreadyStartedError,
  ForbiddenError,
  InsufficientSeatsError,
  InvalidSeatCountError,
  InvalidTicketCountError,
  NotFoundError,
} from '../../src/domain/errors';
import {
  BookingRecord,
  BookingRepository,
  EventInput,
  EventRecord,
  EventRepository,
  EventSearchFilters,
} from '../../src/repositories/contracts';
import { BookingService } from '../../src/services/booking-service';

const now = new Date('2030-01-01T10:00:00.000Z');

class FixedClock implements Clock {
  constructor(private current = new Date(now)) {}
  now() {
    return new Date(this.current);
  }
  advanceTo(next: Date) {
    this.current = new Date(next);
  }
}

describe('BookingService', () => {
  const baseEvent: EventRecord = {
    id: 'e1',
    code: 'EV1',
    name: 'Concert',
    venue: 'Hall',
    category: 'music',
    startsAt: new Date('2030-02-01T10:00:00.000Z'),
    ticketPrice: 25.5,
    seatsAvailable: 3,
  };

  function setup() {
    const eventStore = new Map<string, EventRecord>([[baseEvent.id, { ...baseEvent }]]);
    const bookingStore = new Map<string, BookingRecord>();
    let seq = 1;
    const clock = new FixedClock();

    const events: EventRepository = {
      create: jest.fn(),
      update: jest.fn(async (id: string, data: Partial<EventInput>) => {
        const updated = { ...eventStore.get(id)!, ...data };
        eventStore.set(id, updated);
        return updated;
      }),
      delete: jest.fn(),
      findById: jest.fn(async (id: string) => {
        const found = eventStore.get(id);
        return found ? { ...found } : null;
      }),
      findByCode: jest.fn(),
      listUpcoming: jest.fn(),
      search: jest.fn(async (_f: EventSearchFilters) => []),
      decrementSeats: jest.fn(async (id: string, count: number, current: Date) => {
        const item = eventStore.get(id);
        if (!item || item.startsAt <= current || item.seatsAvailable < count) return false;
        item.seatsAvailable -= count;
        return true;
      }),
      incrementSeats: jest.fn(async (id: string, count: number) => {
        const item = eventStore.get(id);
        if (item) item.seatsAvailable += count;
      }),
    };

    const bookings: BookingRepository = {
      create: jest.fn(async (data) => {
        const record: BookingRecord = {
          id: `b-${seq++}`,
          ...data,
          bookedAt: clock.now(),
          status: BookingStatus.CONFIRMED,
        };
        bookingStore.set(record.id, record);
        return { ...record };
      }),
      findById: jest.fn(async (id: string) => {
        const b = bookingStore.get(id);
        if (!b) return null;
        const ev = eventStore.get(b.eventId);
        return { ...b, event: ev ? { ...ev } : undefined };
      }),
      listByUser: jest.fn(async (userId: string) =>
        [...bookingStore.values()]
          .filter((b) => b.userId === userId)
          .map((b) => ({ ...b, event: { ...eventStore.get(b.eventId)! } })),
      ),
      markCancelled: jest.fn(async (id: string, current: Date) => {
        const b = bookingStore.get(id);
        if (!b || b.status !== BookingStatus.CONFIRMED) return false;
        const ev = eventStore.get(b.eventId);
        if (!ev || ev.startsAt <= current) return false;
        b.status = BookingStatus.CANCELLED;
        return true;
      }),
    };

    return {
      service: new BookingService(events, bookings, clock),
      events,
      bookings,
      clock,
      eventStore,
      bookingStore,
      getSeats: () => eventStore.get('e1')!.seatsAvailable,
    };
  }

  it('snapshots totalPrice at booking time and decrements seats', async () => {
    const s = setup();

    const result = await s.service.book('u1', 'e1', 2);

    expect(result.totalPrice).toBe(51);
    expect(s.getSeats()).toBe(1);

    // Changing the event price afterward must not mutate the historical booking totalPrice.
    await s.events.update('e1', { ticketPrice: 99 });
    const history = await s.service.listMine('u1');
    expect(history[0].totalPrice).toBe(51);
  });

  it.each([0, -1, 1.5, Number.NaN])(
    'rejects invalid ticket count %s without changing inventory',
    async (tickets) => {
      const s = setup();
      await expect(s.service.book('u1', 'e1', tickets)).rejects.toBeInstanceOf(
        InvalidTicketCountError,
      );
      expect(s.getSeats()).toBe(3);
    },
  );

  it('rejects requests larger than remaining inventory', async () => {
    const s = setup();
    await expect(s.service.book('u1', 'e1', 4)).rejects.toBeInstanceOf(InsufficientSeatsError);
    expect(s.getSeats()).toBe(3);
  });

  it('rejects booking an event that has already started', async () => {
    const s = setup();
    s.clock.advanceTo(baseEvent.startsAt);
    await expect(s.service.book('u1', 'e1', 1)).rejects.toBeInstanceOf(EventAlreadyStartedError);
  });

  it('rejects booking an unknown event', async () => {
    const s = setup();
    await expect(s.service.book('u1', 'missing', 1)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('restores seats when booking persistence fails', async () => {
    const s = setup();
    (s.bookings.create as jest.Mock).mockRejectedValueOnce(new Error('db failure'));

    await expect(s.service.book('u1', 'e1', 2)).rejects.toThrow('db failure');
    expect(s.getSeats()).toBe(3);
  });

  it('prevents cancelling another users booking', async () => {
    const s = setup();
    const created = await s.service.book('u1', 'e1', 2);

    await expect(s.service.cancel('u2', created.id)).rejects.toBeInstanceOf(ForbiddenError);
    expect(s.getSeats()).toBe(1);
  });

  it('cancels an owned booking, restores seats, and rejects a second cancellation', async () => {
    const s = setup();
    const created = await s.service.book('u1', 'e1', 2);
    expect(s.getSeats()).toBe(1);

    await expect(s.service.cancel('u1', created.id)).resolves.toEqual({
      id: created.id,
      status: BookingStatus.CANCELLED,
    });
    expect(s.getSeats()).toBe(3);

    await expect(s.service.cancel('u1', created.id)).rejects.toBeInstanceOf(
      BookingAlreadyCancelledError,
    );
    expect(s.getSeats()).toBe(3);
  });

  it('rejects cancellation after the event starts', async () => {
    const s = setup();
    const created = await s.service.book('u1', 'e1', 2);
    s.clock.advanceTo(baseEvent.startsAt);

    await expect(s.service.cancel('u1', created.id)).rejects.toBeInstanceOf(
      EventAlreadyStartedError,
    );
    expect(s.getSeats()).toBe(1);
  });

  it('rejects cancellation for a missing booking', async () => {
    const s = setup();
    await expect(s.service.cancel('u1', 'missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it.each([0, -2, 1.5])('rejects invalid added seat count %s', async (seats) => {
    const s = setup();
    await expect(s.service.addSeats('e1', seats)).rejects.toBeInstanceOf(InvalidSeatCountError);
    expect(s.getSeats()).toBe(3);
  });

  it('rejects adding seats to a missing event', async () => {
    const s = setup();
    await expect(s.service.addSeats('missing', 5)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('adds valid seats to an event', async () => {
    const s = setup();
    const updated = await s.service.addSeats('e1', 5);
    expect(updated?.seatsAvailable).toBe(8);
  });

  it('lists bookings only for the requesting user', async () => {
    const s = setup();
    await s.service.book('u1', 'e1', 1);
    await s.service.book('u2', 'e1', 1);

    const mine = await s.service.listMine('u1');
    expect(mine).toHaveLength(1);
    expect(mine[0].userId).toBe('u1');
  });

  it('serializes competing reservations so inventory cannot go negative', async () => {
    const s = setup();
    const results = await Promise.allSettled([
      s.service.book('u1', 'e1', 2),
      s.service.book('u2', 'e1', 2),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(s.getSeats()).toBe(1);
  });
});
