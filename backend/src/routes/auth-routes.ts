import { Router } from 'express';
import { authController } from '../controllers/auth-controller';
import { AuthService } from '../services/auth-service';

export function createAuthRoutes(service: AuthService) {
  const router = Router();
  const controller = authController(service);

  router.post('/register', controller.register);
  router.post('/login', controller.login);

  return router;
}
