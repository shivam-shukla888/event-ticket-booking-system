import { Router } from 'express';
import { eventController } from '../controllers/event-controller';
import { requireRole } from '../middleware/authenticate';
import { EventService } from '../services/event-service';

export function createEventRoutes(service: EventService) {
  const router = Router();
  const controller = eventController(service);

  router.post('/', requireRole('ADMIN'), controller.create);
  router.get('/', controller.list);
  router.get('/search', controller.search);
  router.put('/:id', requireRole('ADMIN'), controller.update);
  router.delete('/:id', requireRole('ADMIN'), controller.remove);

  return router;
}
