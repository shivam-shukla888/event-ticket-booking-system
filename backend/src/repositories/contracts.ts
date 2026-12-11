import { BookingStatus, Role } from '@prisma/client';

export type UserRecord = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
};

export type EventRecord = {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPrice: number;
  seatsAvailable: number;
};

export type BookingRecord = {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  bookedAt: Date;
  status: BookingStatus;
  event?: EventRecord;
};

export type EventInput = Omit<EventRecord, 'id'>;

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  dateFrom?: Date;
  dateTo?: Date;
  minPrice?: number;
  maxPrice?: number;
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  create(data: Pick<UserRecord, 'name' | 'email' | 'passwordHash'>): Promise<UserRecord>;
  findById(id: string): Promise<UserRecord | null>;
}

export interface EventRepository {
  create(data: EventInput): Promise<EventRecord>;
  update(id: string, data: Partial<EventInput>): Promise<EventRecord>;
  delete(id: string): Promise<void>;
  findById(id: string): Promise<EventRecord | null>;
  findByCode(code: string, exceptId?: string): Promise<EventRecord | null>;
  listUpcoming(now: Date): Promise<EventRecord[]>;
  search(filters: EventSearchFilters, now: Date): Promise<EventRecord[]>;
  decrementSeats(id: string, count: number, now: Date): Promise<boolean>;
  incrementSeats(id: string, count: number): Promise<void>;
}

export interface BookingRepository {
  create(data: Omit<BookingRecord, 'id' | 'bookedAt' | 'status' | 'event'>): Promise<BookingRecord>;
  findById(id: string): Promise<BookingRecord | null>;
  listByUser(userId: string): Promise<BookingRecord[]>;
  markCancelled(id: string, now: Date): Promise<boolean>;
}

export interface TransactionRepositories {
  events: EventRepository;
  bookings: BookingRepository;
}

export interface TransactionManager {
  run<T>(work: (repos: TransactionRepositories) => Promise<T>): Promise<T>;
}
