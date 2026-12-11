import { BookingStatus, Role } from '@prisma/client';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app';
import { Clock } from '../src/domain/clock';
import {
  BookingRecord,
  BookingRepository,
  EventInput,
  EventRecord,
  EventRepository,
  EventSearchFilters,
  TransactionManager,
  UserRecord,
  UserRepository,
} from '../src/repositories/contracts';

const TEST_SECRET = 'integration-http-test-secret-minimum-32-chars';

function createTestHarness(initialNow = new Date('2030-01-01T10:00:00.000Z')) {
  let now = new Date(initialNow);
  const clock: Clock = { now: () => new Date(now) };

  const usersMap = new Map<string, UserRecord>();
  const eventsMap = new Map<string, EventRecord>();
  const bookingsMap = new Map<string, BookingRecord>();
  let seq = 1;

  const users: UserRepository = {
    async findByEmail(email) {
      for (const u of usersMap.values()) {
        if (u.email === email) return u;
      }
      return null;
    },
    async findById(id) {
      return usersMap.get(id) ?? null;
    },
    async create(data) {
      const user: UserRecord = {
        id: `user-${seq++}`,
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash,
        role: Role.USER,
      };
      usersMap.set(user.id, user);
      return user;
    },
  };

  const events: EventRepository = {
    async create(data: EventInput) {
      const event: EventRecord = { id: `event-${seq++}`, ...data };
      eventsMap.set(event.id, event);
      return { ...event };
    },
    async update(id, data) {
      const existing = eventsMap.get(id)!;
      const updated = { ...existing, ...data };
      eventsMap.set(id, updated);
      return { ...updated };
    },
    async delete(id) {
      for (const b of bookingsMap.values()) {
        if (b.eventId === id) {
          const err = new Error('Foreign key constraint') as Error & { code: string };
          err.code = 'P2003';
          throw err;
        }
      }
      eventsMap.delete(id);
    },
    async findById(id) {
      const found = eventsMap.get(id);
      return found ? { ...found } : null;
    },
    async findByCode(code, exceptId) {
      for (const e of eventsMap.values()) {
        if (e.code === code && e.id !== exceptId) return { ...e };
      }
      return null;
    },
    async listUpcoming(current) {
      return [...eventsMap.values()]
        .filter((e) => e.startsAt > current)
        .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
        .map((e) => ({ ...e }));
    },
    async search(filters: EventSearchFilters, current) {
      return (await this.listUpcoming(current)).filter((e) => {
        if (filters.name && !e.name.toLowerCase().includes(filters.name.toLowerCase())) {
          return false;
        }
        if (filters.venue && !e.venue.toLowerCase().includes(filters.venue.toLowerCase())) {
          return false;
        }
        if (filters.category && e.category.toLowerCase() !== filters.category.toLowerCase()) {
          return false;
        }
        if (filters.dateFrom && e.startsAt < filters.dateFrom) return false;
        if (filters.dateTo && e.startsAt > filters.dateTo) return false;
        if (filters.minPrice !== undefined && e.ticketPrice < filters.minPrice) return false;
        if (filters.maxPrice !== undefined && e.ticketPrice > filters.maxPrice) return false;
        return true;
      });
    },
    async decrementSeats(id, count, current) {
      const e = eventsMap.get(id);
      if (!e || e.startsAt <= current || e.seatsAvailable < count) return false;
      e.seatsAvailable -= count;
      return true;
    },
    async incrementSeats(id, count) {
      const e = eventsMap.get(id);
      if (e) e.seatsAvailable += count;
    },
  };

  const bookings: BookingRepository = {
    async create(data) {
      const record: BookingRecord = {
        id: `booking-${seq++}`,
        ...data,
        bookedAt: clock.now(),
        status: BookingStatus.CONFIRMED,
      };
      bookingsMap.set(record.id, record);
      return { ...record };
    },
    async findById(id) {
      const b = bookingsMap.get(id);
      if (!b) return null;
      const e = eventsMap.get(b.eventId);
      return { ...b, event: e ? { ...e } : undefined };
    },
    async listByUser(userId) {
      return [...bookingsMap.values()]
        .filter((b) => b.userId === userId)
        .map((b) => ({ ...b, event: { ...eventsMap.get(b.eventId)! } }));
    },
    async markCancelled(id, current) {
      const b = bookingsMap.get(id);
      if (!b || b.status !== BookingStatus.CONFIRMED) return false;
      const e = eventsMap.get(b.eventId);
      if (!e || e.startsAt <= current) return false;
      b.status = BookingStatus.CANCELLED;
      return true;
    },
  };

  const transactions: TransactionManager = {
    run: (work) => work({ events, bookings }),
  };

  const app = createApp({
    jwtSecret: TEST_SECRET,
    jwtExpiresIn: '1h',
    clock,
    users,
    events,
    bookings,
    transactions,
  });

  async function seedAdmin(email = 'admin@example.com', password = 'AdminPassword123') {
    const passwordHash = await bcrypt.hash(password, 4);
    const admin: UserRecord = {
      id: `admin-${seq++}`,
      name: 'Admin User',
      email,
      passwordHash,
      role: Role.ADMIN,
    };
    usersMap.set(admin.id, admin);
    const loginRes = await request(app).post('/api/auth/login').send({ email, password });
    return { admin, token: loginRes.body.token as string };
  }

  return {
    app,
    seedAdmin,
    setClock: (next: Date) => {
      now = new Date(next);
    },
  };
}

describe('HTTP API integration (Express + Zod + JWT + RBAC + ErrorHandler)', () => {
  it('enforces registration security (ignores role mass assignment, hides passwordHash, rejects duplicates)', async () => {
    const { app } = createTestHarness();

    const res = await request(app).post('/api/auth/register').send({
      name: 'Bob',
      email: 'Bob@Example.com',
      password: 'Password123',
      role: 'ADMIN',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toEqual({
      id: expect.any(String),
      name: 'Bob',
      email: 'bob@example.com',
      role: 'USER',
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Bob 2',
      email: 'bob@example.com',
      password: 'Password123',
    });
    expect(dup.status).toBe(409);
    expect(dup.body).toEqual({
      error: {
        code: 'EMAIL_ALREADY_EXISTS',
        message: expect.any(String),
      },
    });
  });

  it('rejects unauthenticated, invalid, and expired JWT tokens', async () => {
    const { app } = createTestHarness();

    const noAuth = await request(app).get('/api/events');
    expect(noAuth.status).toBe(401);
    expect(noAuth.body.error.code).toBe('UNAUTHORIZED');

    const badAuth = await request(app)
      .get('/api/events')
      .set('Authorization', 'Bearer not-a-jwt');
    expect(badAuth.status).toBe(401);
    expect(badAuth.body.error.code).toBe('UNAUTHORIZED');

    const expiredToken = jwt.sign({ sub: 'u1', role: 'USER' }, TEST_SECRET, { expiresIn: -10 });
    const expiredRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('enforces ADMIN role on event CRUD and add-seats while protecting unique codes', async () => {
    const { app, seedAdmin } = createTestHarness();
    const { token: adminToken } = await seedAdmin();

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Regular User',
      email: 'user@example.com',
      password: 'Password123',
    });
    const userToken = reg.body.token as string;

    const payload = {
      code: 'ROCK-01',
      name: 'Rock Arena',
      venue: 'Metro Stadium',
      category: 'Music',
      startsAt: '2030-05-10T18:00:00.000Z',
      ticketPrice: 75,
      seatsAvailable: 10,
    };

    const userCreate = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send(payload);
    expect(userCreate.status).toBe(403);
    expect(userCreate.body.error.code).toBe('FORBIDDEN');

    const created = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload);
    expect(created.status).toBe(201);
    const eventId = created.body.id as string;

    const dupCreate = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload);
    expect(dupCreate.status).toBe(409);
    expect(dupCreate.body.error.code).toBe('EVENT_CODE_ALREADY_EXISTS');

    const second = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...payload, code: 'TECH-02', name: 'Tech Summit' });
    expect(second.status).toBe(201);

    const collideUpdate = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'TECH-02' });
    expect(collideUpdate.status).toBe(409);
    expect(collideUpdate.body.error.code).toBe('EVENT_CODE_ALREADY_EXISTS');

    const keepSameCode = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'ROCK-01', venue: 'Grand Metro Stadium' });
    expect(keepSameCode.status).toBe(200);
    expect(keepSameCode.body.venue).toBe('Grand Metro Stadium');

    const userAddSeats = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ seats: 5 });
    expect(userAddSeats.status).toBe(403);

    const adminAddSeats = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 5 });
    expect(adminAddSeats.status).toBe(200);
    expect(adminAddSeats.body.seatsAvailable).toBe(15);

    const userDelete = await request(app)
      .delete(`/api/events/${second.body.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(userDelete.status).toBe(403);

    const adminDelete = await request(app)
      .delete(`/api/events/${second.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminDelete.status).toBe(204);
  });

  it('filters upcoming events accurately and rejects invalid search parameters', async () => {
    const { app, seedAdmin } = createTestHarness(new Date('2030-01-01T00:00:00.000Z'));
    const { token: adminToken } = await seedAdmin();

    const events = [
      {
        code: 'PAST-1',
        name: 'Past Jazz',
        venue: 'Old Hall',
        category: 'Music',
        startsAt: '2029-12-01T18:00:00.000Z',
        ticketPrice: 20,
        seatsAvailable: 10,
      },
      {
        code: 'MUS-1',
        name: 'Indie Night',
        venue: 'Blue Note Club',
        category: 'Music',
        startsAt: '2030-03-10T19:00:00.000Z',
        ticketPrice: 50,
        seatsAvailable: 10,
      },
      {
        code: 'TECH-1',
        name: 'Cloud Conf',
        venue: 'Blue Convention Hall',
        category: 'Tech',
        startsAt: '2030-06-15T09:00:00.000Z',
        ticketPrice: 150,
        seatsAvailable: 10,
      },
    ];

    for (const ev of events) {
      await request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send(ev);
    }

    const listRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.map((e: EventRecord) => e.code)).toEqual(['MUS-1', 'TECH-1']);

    const byName = await request(app)
      .get('/api/events/search?name=indie')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byName.body.map((e: EventRecord) => e.code)).toEqual(['MUS-1']);

    const byVenueAndPrice = await request(app)
      .get('/api/events/search?venue=blue&minPrice=100&maxPrice=200')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byVenueAndPrice.body.map((e: EventRecord) => e.code)).toEqual(['TECH-1']);

    const byDateOnly = await request(app)
      .get('/api/events/search?dateFrom=2030-03-01&dateTo=2030-03-31&name=&minPrice=')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byDateOnly.status).toBe(200);
    expect(byDateOnly.body.map((e: EventRecord) => e.code)).toEqual(['MUS-1']);

    const invalidDate = await request(app)
      .get('/api/events/search?dateFrom=not-a-date')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invalidDate.status).toBe(400);
    expect(invalidDate.body.error.code).toBe('VALIDATION_ERROR');

    const invertedRange = await request(app)
      .get('/api/events/search?minPrice=200&maxPrice=50')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invertedRange.status).toBe(400);
    expect(invertedRange.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('books tickets with preserved historical pricing, isolates user bookings, and enforces owner cancellation rules', async () => {
    const harness = createTestHarness(new Date('2030-01-01T00:00:00.000Z'));
    const { app, seedAdmin } = harness;
    const { token: adminToken } = await seedAdmin();

    const userARes = await request(app).post('/api/auth/register').send({
      name: 'User A',
      email: 'a@example.com',
      password: 'Password123',
    });
    const userBRes = await request(app).post('/api/auth/register').send({
      name: 'User B',
      email: 'b@example.com',
      password: 'Password123',
    });
    const tokenA = userARes.body.token as string;
    const tokenB = userBRes.body.token as string;

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'CONF-1',
        name: 'Craft Conf',
        venue: 'Main Hall',
        category: 'Tech',
        startsAt: '2030-04-01T09:00:00.000Z',
        ticketPrice: 40,
        seatsAvailable: 5,
      });
    const eventId = eventRes.body.id as string;

    const invalidTickets = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ tickets: 1.5 });
    expect(invalidTickets.status).toBe(400);
    expect(invalidTickets.body.error.code).toBe('VALIDATION_ERROR');

    const bookA = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ tickets: 2 });
    expect(bookA.status).toBe(201);
    expect(bookA.body.totalPrice).toBe(80);

    // Update ticket price later; User A's historical booking must stay at 80.
    await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPrice: 120 });

    const mineA = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(mineA.status).toBe(200);
    expect(mineA.body).toHaveLength(1);
    expect(mineA.body[0].totalPrice).toBe(80);

    const mineB = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(mineB.status).toBe(200);
    expect(mineB.body).toEqual([]);

    const cancelByOther = await request(app)
      .post(`/api/bookings/${bookA.body.id}/cancel`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(cancelByOther.status).toBe(403);
    expect(cancelByOther.body.error.code).toBe('FORBIDDEN');

    const cancelA = await request(app)
      .post(`/api/bookings/${bookA.body.id}/cancel`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(cancelA.status).toBe(200);
    expect(cancelA.body.status).toBe('CANCELLED');

    const cancelAgain = await request(app)
      .post(`/api/bookings/${bookA.body.id}/cancel`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(cancelAgain.status).toBe(409);
    expect(cancelAgain.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');

    // Verify seats were restored back to 5 so User B can book all 5 seats.
    const bookAll5 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ tickets: 5 });
    expect(bookAll5.status).toBe(201);

    // After event starts, booking and cancelling fail.
    harness.setClock(new Date('2030-04-01T09:00:00.000Z'));
    const cancelStarted = await request(app)
      .post(`/api/bookings/${bookAll5.body.id}/cancel`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(cancelStarted.status).toBe(409);
    expect(cancelStarted.body.error.code).toBe('EVENT_ALREADY_STARTED');
  });

  it('returns consistent JSON errors for malformed JSON and unknown routes', async () => {
    const { app, seedAdmin } = createTestHarness();
    const { token } = await seedAdmin();

    const badJson = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(badJson.status).toBe(400);
    expect(badJson.body).toEqual({
      error: {
        code: 'INVALID_JSON',
        message: expect.any(String),
      },
    });

    const unknownRoute = await request(app)
      .get('/api/does-not-exist')
      .set('Authorization', `Bearer ${token}`);
    expect(unknownRoute.status).toBe(404);
    expect(unknownRoute.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: expect.any(String),
      },
    });
  });
});
