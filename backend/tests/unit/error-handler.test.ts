import { Request, Response } from 'express';
import { ZodError, z } from 'zod';
import { ForbiddenError } from '../../src/domain/errors';
import { errorHandler } from '../../src/middleware/error-handler';

function mockRes() {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  return res as unknown as Response & { status: jest.Mock; json: jest.Mock };
}

describe('errorHandler', () => {
  const req = {} as Request;
  const next = jest.fn();

  it('formats ZodError into 400 VALIDATION_ERROR', () => {
    const res = mockRes();
    let zodErr!: ZodError;
    try {
      z.object({ count: z.number().min(1) }).parse({ count: 0 });
    } catch (err) {
      zodErr = err as ZodError;
    }

    errorHandler(zodErr, req, res, next);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: expect.stringContaining('count:'),
      },
    });
  });

  it('formats malformed JSON SyntaxError into 400 INVALID_JSON', () => {
    const res = mockRes();
    const err = new SyntaxError('Unexpected end of JSON input') as SyntaxError & { type: string };
    err.type = 'entity.parse.failed';

    errorHandler(err, req, res, next);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' },
    });
  });

  it('formats DomainError using its status and code', () => {
    const res = mockRes();
    errorHandler(new ForbiddenError('Nope'), req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'FORBIDDEN', message: 'Nope' },
    });
  });

  it('maps Prisma P2002, P2003, and P2025 error codes safely without leaking DB details', () => {
    const res1 = mockRes();
    errorHandler({ code: 'P2002' }, req, res1, next);
    expect(res1.status).toHaveBeenCalledWith(409);
    expect(res1.json).toHaveBeenCalledWith({
      error: { code: 'CONFLICT', message: 'A record with this unique value already exists.' },
    });

    const res2 = mockRes();
    errorHandler({ code: 'P2003' }, req, res2, next);
    expect(res2.status).toHaveBeenCalledWith(409);
    expect(res2.json).toHaveBeenCalledWith({
      error: { code: 'CONFLICT', message: 'Operation cannot complete because related records exist.' },
    });

    const res3 = mockRes();
    errorHandler({ code: 'P2025' }, req, res3, next);
    expect(res3.status).toHaveBeenCalledWith(404);
    expect(res3.json).toHaveBeenCalledWith({
      error: { code: 'NOT_FOUND', message: 'Requested record was not found.' },
    });
  });

  it('hides internal details on unexpected errors with 500 INTERNAL_SERVER_ERROR', () => {
    const res = mockRes();
    errorHandler(new Error('secret connection string leaked'), req, res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred.' },
    });
  });
});
