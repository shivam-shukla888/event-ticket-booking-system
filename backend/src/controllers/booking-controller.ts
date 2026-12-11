import { Request, Response } from 'express';
import { BookingService } from '../services/booking-service';
import { asyncHandler } from './async-handler';
import { idParamSchema, seatsSchema, ticketsSchema } from './schemas';

export const bookingController = (service: BookingService) => ({
  book: asyncHandler(async (req: Request, res: Response) => {
    const eventId = idParamSchema.parse(req.params.id);
    const { tickets } = ticketsSchema.parse(req.body);
    res.status(201).json(await service.book(req.user!.id, eventId, tickets));
  }),

  addSeats: asyncHandler(async (req: Request, res: Response) => {
    const eventId = idParamSchema.parse(req.params.id);
    const { seats } = seatsSchema.parse(req.body);
    res.json(await service.addSeats(eventId, seats));
  }),

  mine: asyncHandler(async (req: Request, res: Response) => {
    res.json(await service.listMine(req.user!.id));
  }),

  cancel: asyncHandler(async (req: Request, res: Response) => {
    const bookingId = idParamSchema.parse(req.params.id);
    res.json(await service.cancel(req.user!.id, bookingId));
  }),
});
