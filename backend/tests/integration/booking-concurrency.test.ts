import { PrismaClient } from '@prisma/client';
import { Clock } from '../../src/domain/clock';
import {
  PrismaBookingRepository,
  PrismaEventRepository,
  PrismaTransactionManager,
} from '../../src/repositories/prisma-repositories';
import { BookingService } from '../../src/services/booking-service';

const db = new PrismaClient();
const fixedNow = new Date();
const clock: Clock = { now: () => fixedNow };

describe('PostgreSQL booking and cancellation concurrency', () => {
  it('never oversells when simultaneous requests compete for limited seats', async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const user = await db.user.create({
      data: {
        name: 'Concurrency Test',
        email: `concurrency-${suffix}@example.test`,
        passwordHash: 'not-used',
      },
    });
    const event = await db.event.create({
      data: {
        code: `CC-${suffix}`,
        name: 'Concurrency Event',
        venue: 'Test Venue',
        category: 'test',
        startsAt: new Date(fixedNow.getTime() + 86_400_000),
        ticketPrice: 20,
        seatsAvailable: 3,
      },
    });

    const service = new BookingService(
      new PrismaEventRepository(db),
      new PrismaBookingRepository(db),
      clock,
      new PrismaTransactionManager(db),
    );

    try {
      const results = await Promise.allSettled(
        Array.from({ length: 8 }, () => service.book(user.id, event.id, 1)),
      );

      const succeeded = results.filter((result) => result.status === 'fulfilled');
      const failed = results.filter((result) => result.status === 'rejected');

      expect(succeeded).toHaveLength(3);
      expect(failed).toHaveLength(5);

      const stored = await db.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(stored.seatsAvailable).toBe(0);
      expect(await db.booking.count({ where: { eventId: event.id, status: 'CONFIRMED' } })).toBe(3);
    } finally {
      await db.booking.deleteMany({ where: { eventId: event.id } });
      await db.event.delete({ where: { id: event.id } });
      await db.user.delete({ where: { id: user.id } });
    }
  }, 15_000);

  it('restores seats only once when two cancellation requests race on the same booking', async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const user = await db.user.create({
      data: {
        name: 'Cancel Race Test',
        email: `cancel-race-${suffix}@example.test`,
        passwordHash: 'not-used',
      },
    });
    const event = await db.event.create({
      data: {
        code: `CR-${suffix}`,
        name: 'Cancel Race Event',
        venue: 'Test Venue',
        category: 'test',
        startsAt: new Date(fixedNow.getTime() + 86_400_000),
        ticketPrice: 25,
        seatsAvailable: 5,
      },
    });

    const service = new BookingService(
      new PrismaEventRepository(db),
      new PrismaBookingRepository(db),
      clock,
      new PrismaTransactionManager(db),
    );

    try {
      const booking = await service.book(user.id, event.id, 2);

      const results = await Promise.allSettled([
        service.cancel(user.id, booking.id),
        service.cancel(user.id, booking.id),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);

      const stored = await db.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(stored.seatsAvailable).toBe(5);
    } finally {
      await db.booking.deleteMany({ where: { eventId: event.id } });
      await db.event.delete({ where: { id: event.id } });
      await db.user.delete({ where: { id: user.id } });
    }
  }, 15_000);
});

afterAll(async () => {
  await db.$disconnect();
});
