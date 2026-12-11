import { Clock } from '../domain/clock';
import {
  BookingAlreadyCancelledError,
  EventAlreadyStartedError,
  ForbiddenError,
  InsufficientSeatsError,
  InvalidSeatCountError,
  InvalidTicketCountError,
  NotFoundError,
} from '../domain/errors';
import {
  BookingRepository,
  EventRepository,
  TransactionManager,
} from '../repositories/contracts';

export class BookingService {
  private readonly transactions: TransactionManager;

  constructor(
    private readonly events: EventRepository,
    private readonly bookings: BookingRepository,
    private readonly clock: Clock,
    transactions?: TransactionManager,
  ) {
    // Fallback executes directly against injected repositories when unit tests omit a TransactionManager.
    this.transactions = transactions ?? {
      run: (work) => work({ events: this.events, bookings: this.bookings }),
    };
  }

  /**
   * Books whole-number tickets for an upcoming event with atomic seat reservation and price snapshotting.
   */
  async book(userId: string, eventId: string, tickets: number) {
    if (!Number.isInteger(tickets) || tickets < 1) {
      throw new InvalidTicketCountError();
    }

    return this.transactions.run(async ({ events, bookings }) => {
      const now = this.clock.now();
      const event = await events.findById(eventId);
      if (!event) {
        throw new NotFoundError('Event');
      }
      if (event.startsAt <= now) {
        throw new EventAlreadyStartedError();
      }
      if (tickets > event.seatsAvailable) {
        throw new InsufficientSeatsError();
      }

      // Repeat the seat and start-time predicate inside the database UPDATE to close concurrency races.
      const reserved = await events.decrementSeats(eventId, tickets, now);
      if (!reserved) {
        const latest = await events.findById(eventId);
        if (!latest) {
          throw new NotFoundError('Event');
        }
        if (latest.startsAt <= now) {
          throw new EventAlreadyStartedError();
        }
        throw new InsufficientSeatsError();
      }

      // Snapshot price in integer cents first to avoid floating-point multiplication drift.
      const totalPrice = (Math.round(event.ticketPrice * 100) * tickets) / 100;

      try {
        return await bookings.create({ userId, eventId, tickets, totalPrice });
      } catch (error) {
        // Compensate when running without a real database rollback (e.g. non-transactional unit fakes).
        await events.incrementSeats(eventId, tickets);
        throw error;
      }
    });
  }

  /**
   * Adds positive whole-number seat capacity to an existing event.
   */
  async addSeats(eventId: string, seats: number) {
    if (!Number.isInteger(seats) || seats < 1) {
      throw new InvalidSeatCountError();
    }
    if (!(await this.events.findById(eventId))) {
      throw new NotFoundError('Event');
    }

    await this.events.incrementSeats(eventId, seats);
    return this.events.findById(eventId);
  }

  /**
   * Lists all bookings owned by the specified user.
   */
  async listMine(userId: string) {
    return this.bookings.listByUser(userId);
  }

  /**
   * Cancels an owned confirmed booking before the event starts and atomically restores seats once.
   */
  async cancel(userId: string, bookingId: string) {
    return this.transactions.run(async ({ events, bookings }) => {
      const now = this.clock.now();
      const booking = await bookings.findById(bookingId);
      if (!booking) {
        throw new NotFoundError('Booking');
      }
      if (booking.userId !== userId) {
        throw new ForbiddenError('You can only cancel your own bookings.');
      }
      if (booking.status === 'CANCELLED') {
        throw new BookingAlreadyCancelledError();
      }
      if (!booking.event) {
        throw new NotFoundError('Event');
      }
      if (booking.event.startsAt <= now) {
        throw new EventAlreadyStartedError();
      }

      // Conditional status flip ensures simultaneous cancellation requests never double-restore seats.
      const cancelled = await bookings.markCancelled(booking.id, now);
      if (!cancelled) {
        const latest = await bookings.findById(booking.id);
        if (latest?.status === 'CANCELLED') {
          throw new BookingAlreadyCancelledError();
        }
        throw new EventAlreadyStartedError();
      }

      await events.incrementSeats(booking.eventId, booking.tickets);
      return { id: booking.id, status: 'CANCELLED' as const };
    });
  }
}
