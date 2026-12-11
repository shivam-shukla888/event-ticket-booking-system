import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ForbiddenError, UnauthorizedError } from '../domain/errors';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: 'USER' | 'ADMIN';
      };
    }
  }
}

export function authenticate(secret: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const header = req.header('authorization');
      if (!header?.startsWith('Bearer ')) {
        throw new UnauthorizedError();
      }

      const token = header.slice(7).trim();
      if (!token) {
        throw new UnauthorizedError();
      }

      const payload = jwt.verify(token, secret) as jwt.JwtPayload;
      if (typeof payload.sub !== 'string' || (payload.role !== 'USER' && payload.role !== 'ADMIN')) {
        throw new UnauthorizedError('Invalid or expired token.');
      }

      req.user = { id: payload.sub, role: payload.role };
      next();
    } catch (error) {
      next(error instanceof UnauthorizedError ? error : new UnauthorizedError('Invalid or expired token.'));
    }
  };
}

export function requireRole(role: 'ADMIN') {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || req.user.role !== role) {
      next(new ForbiddenError());
      return;
    }
    next();
  };
}
