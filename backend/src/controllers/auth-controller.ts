import { Request, Response } from 'express';
import { AuthService } from '../services/auth-service';
import { asyncHandler } from './async-handler';
import { loginSchema, registerSchema } from './schemas';

export const authController = (service: AuthService) => ({
  register: asyncHandler(async (req: Request, res: Response) => {
    const input = registerSchema.parse(req.body);
    res.status(201).json(await service.register(input));
  }),

  login: asyncHandler(async (req: Request, res: Response) => {
    const input = loginSchema.parse(req.body);
    res.json(await service.login(input));
  }),
});
