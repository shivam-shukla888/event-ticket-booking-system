import { Request, Response } from 'express';
import { EventService } from '../services/event-service';
import { asyncHandler } from './async-handler';
import { eventSchema, eventUpdateSchema, idParamSchema, searchSchema } from './schemas';

export const eventController = (service: EventService) => ({
  create: asyncHandler(async (req: Request, res: Response) => {
    const input = eventSchema.parse(req.body);
    res.status(201).json(await service.create(input));
  }),

  list: asyncHandler(async (_req: Request, res: Response) => {
    res.json(await service.listUpcoming());
  }),

  search: asyncHandler(async (req: Request, res: Response) => {
    const filters = searchSchema.parse(req.query);
    res.json(await service.search(filters));
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const id = idParamSchema.parse(req.params.id);
    const input = eventUpdateSchema.parse(req.body);
    res.json(await service.update(id, input));
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    const id = idParamSchema.parse(req.params.id);
    await service.delete(id);
    res.status(204).send();
  }),
});
