import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { prisma } from './config/prisma';
import { Clock, SystemClock } from './domain/clock';
import { NotFoundError } from './domain/errors';
import { authenticate } from './middleware/authenticate';
import { errorHandler } from './middleware/error-handler';
import {
  BookingRepository,
  EventRepository,
  TransactionManager,
  UserRepository,
} from './repositories/contracts';
import {
  PrismaBookingRepository,
  PrismaEventRepository,
  PrismaTransactionManager,
  PrismaUserRepository,
} from './repositories/prisma-repositories';
import { createAuthRoutes } from './routes/auth-routes';
import { createBookingRoutes } from './routes/booking-routes';
import { createEventRoutes } from './routes/event-routes';
import { AuthService } from './services/auth-service';
import { BookingService } from './services/booking-service';
import { EventService } from './services/event-service';

export interface AppDependencies {
  jwtSecret?: string;
  jwtExpiresIn?: string;
  clientOrigin?: string;
  clock?: Clock;
  users?: UserRepository;
  events?: EventRepository;
  bookings?: BookingRepository;
  transactions?: TransactionManager;
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  const secret = deps.jwtSecret ?? process.env.JWT_SECRET ?? '';

  if (secret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters.');
  }

  const clock = deps.clock ?? new SystemClock();
  const users = deps.users ?? new PrismaUserRepository(prisma);
  const events = deps.events ?? new PrismaEventRepository(prisma);
  const bookings = deps.bookings ?? new PrismaBookingRepository(prisma);
  const transactions = deps.transactions ?? new PrismaTransactionManager(prisma);

  const authService = new AuthService(users, {
    jwtSecret: secret,
    jwtExpiresIn: deps.jwtExpiresIn ?? process.env.JWT_EXPIRES_IN ?? '1d',
  });
  const eventService = new EventService(events, clock);
  const bookingService = new BookingService(events, bookings, clock, transactions);

  app.use(helmet());
  app.use(cors({ origin: deps.clientOrigin ?? process.env.CLIENT_ORIGIN ?? 'http://localhost:5173' }));
  app.use(express.json());

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  app.use('/api/auth', createAuthRoutes(authService));
  app.use('/api', authenticate(secret));
  app.use('/api/events', createEventRoutes(eventService));
  app.use('/api', createBookingRoutes(bookingService));

  app.use((_req, _res, next) => next(new NotFoundError('Route')));
  app.use(errorHandler);

  return app;
}
