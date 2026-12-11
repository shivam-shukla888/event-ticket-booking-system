import { Prisma, PrismaClient } from '@prisma/client';
import {
  BookingRecord,
  BookingRepository,
  EventInput,
  EventRecord,
  EventRepository,
  EventSearchFilters,
  TransactionManager,
  TransactionRepositories,
  UserRecord,
  UserRepository,
} from './contracts';

type DbClient = PrismaClient | Prisma.TransactionClient;

const eventSelect = {
  id: true,
  code: true,
  name: true,
  venue: true,
  category: true,
  startsAt: true,
  ticketPrice: true,
  seatsAvailable: true,
} as const;

type SelectedEvent = Prisma.EventGetPayload<{ select: typeof eventSelect }>;

function asEvent(event: SelectedEvent): EventRecord {
  return {
    ...event,
    ticketPrice: Number(event.ticketPrice),
  };
}

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly db: DbClient) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.db.user.findUnique({ where: { email } });
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.db.user.findUnique({ where: { id } });
  }

  async create(data: Pick<UserRecord, 'name' | 'email' | 'passwordHash'>): Promise<UserRecord> {
    return this.db.user.create({ data });
  }
}

export class PrismaEventRepository implements EventRepository {
  constructor(private readonly db: DbClient) {}

  async create(data: EventInput): Promise<EventRecord> {
    const created = await this.db.event.create({
      data: {
        ...data,
        ticketPrice: new Prisma.Decimal(data.ticketPrice.toFixed(2)),
      },
      select: eventSelect,
    });
    return asEvent(created);
  }

  async update(id: string, data: Partial<EventInput>): Promise<EventRecord> {
    const updated = await this.db.event.update({
      where: { id },
      data: {
        ...data,
        ...(data.ticketPrice !== undefined
          ? { ticketPrice: new Prisma.Decimal(data.ticketPrice.toFixed(2)) }
          : {}),
      },
      select: eventSelect,
    });
    return asEvent(updated);
  }

  async delete(id: string): Promise<void> {
    await this.db.event.delete({ where: { id } });
  }

  async findById(id: string): Promise<EventRecord | null> {
    const found = await this.db.event.findUnique({ where: { id }, select: eventSelect });
    return found ? asEvent(found) : null;
  }

  async findByCode(code: string, exceptId?: string): Promise<EventRecord | null> {
    const found = await this.db.event.findFirst({
      where: {
        code,
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: eventSelect,
    });
    return found ? asEvent(found) : null;
  }

  async listUpcoming(now: Date): Promise<EventRecord[]> {
    const events = await this.db.event.findMany({
      where: { startsAt: { gt: now } },
      orderBy: { startsAt: 'asc' },
      select: eventSelect,
    });
    return events.map(asEvent);
  }

  async search(filters: EventSearchFilters, now: Date): Promise<EventRecord[]> {
    const startsAtFilter: Prisma.DateTimeFilter<'Event'> = {
      gt: now,
      ...(filters.dateFrom ? { gte: filters.dateFrom } : {}),
      ...(filters.dateTo ? { lte: filters.dateTo } : {}),
    };

    const priceFilter: Prisma.DecimalFilter<'Event'> | undefined =
      filters.minPrice !== undefined || filters.maxPrice !== undefined
        ? {
            ...(filters.minPrice !== undefined
              ? { gte: new Prisma.Decimal(filters.minPrice.toFixed(2)) }
              : {}),
            ...(filters.maxPrice !== undefined
              ? { lte: new Prisma.Decimal(filters.maxPrice.toFixed(2)) }
              : {}),
          }
        : undefined;

    const events = await this.db.event.findMany({
      where: {
        startsAt: startsAtFilter,
        ...(filters.name ? { name: { contains: filters.name, mode: 'insensitive' } } : {}),
        ...(filters.venue ? { venue: { contains: filters.venue, mode: 'insensitive' } } : {}),
        ...(filters.category
          ? { category: { equals: filters.category, mode: 'insensitive' } }
          : {}),
        ...(priceFilter ? { ticketPrice: priceFilter } : {}),
      },
      orderBy: { startsAt: 'asc' },
      select: eventSelect,
    });

    return events.map(asEvent);
  }

  async decrementSeats(id: string, count: number, now: Date): Promise<boolean> {
    // Conditional UPDATE prevents overselling under concurrent requests on the same event row.
    const result = await this.db.event.updateMany({
      where: {
        id,
        seatsAvailable: { gte: count },
        startsAt: { gt: now },
      },
      data: {
        seatsAvailable: { decrement: count },
      },
    });
    return result.count === 1;
  }

  async incrementSeats(id: string, count: number): Promise<void> {
    await this.db.event.update({
      where: { id },
      data: {
        seatsAvailable: { increment: count },
      },
    });
  }
}

export class PrismaBookingRepository implements BookingRepository {
  constructor(private readonly db: DbClient) {}

  async create(
    data: Omit<BookingRecord, 'id' | 'bookedAt' | 'status' | 'event'>,
  ): Promise<BookingRecord> {
    const created = await this.db.booking.create({
      data: {
        ...data,
        totalPrice: new Prisma.Decimal(data.totalPrice.toFixed(2)),
      },
    });
    return {
      ...created,
      totalPrice: Number(created.totalPrice),
    };
  }

  async findById(id: string): Promise<BookingRecord | null> {
    const found = await this.db.booking.findUnique({
      where: { id },
      include: { event: { select: eventSelect } },
    });
    if (!found) return null;

    return {
      ...found,
      totalPrice: Number(found.totalPrice),
      event: found.event ? asEvent(found.event) : undefined,
    };
  }

  async listByUser(userId: string): Promise<BookingRecord[]> {
    const rows = await this.db.booking.findMany({
      where: { userId },
      include: { event: { select: eventSelect } },
      orderBy: { bookedAt: 'desc' },
    });
    return rows.map((row) => ({
      ...row,
      totalPrice: Number(row.totalPrice),
      event: asEvent(row.event),
    }));
  }

  async markCancelled(id: string, now: Date): Promise<boolean> {
    // Conditional status transition guarantees concurrent cancellations cannot restore seats twice.
    const result = await this.db.booking.updateMany({
      where: {
        id,
        status: 'CONFIRMED',
        event: {
          is: {
            startsAt: { gt: now },
          },
        },
      },
      data: {
        status: 'CANCELLED',
      },
    });
    return result.count === 1;
  }
}

export class PrismaTransactionManager implements TransactionManager {
  constructor(private readonly prisma: PrismaClient) {}

  async run<T>(work: (repos: TransactionRepositories) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) =>
      work({
        events: new PrismaEventRepository(tx),
        bookings: new PrismaBookingRepository(tx),
      }),
    );
  }
}
