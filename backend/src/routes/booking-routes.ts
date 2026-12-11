import { Router } from 'express';
import { bookingController } from '../controllers/booking-controller';
import { requireRole } from '../middleware/authenticate';
import { BookingService } from '../services/booking-service';

export function createBookingRoutes(service: BookingService) {
  const router = Router();
  const controller = bookingController(service);

  router.post('/events/:id/book', controller.book);
  router.post('/events/:id/add-seats', requireRole('ADMIN'), controller.addSeats);
  router.get('/bookings/me', controller.mine);
  router.post('/bookings/:id/cancel', controller.cancel);

  return router;
}
