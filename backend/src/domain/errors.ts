export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number = 400,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class EventCodeAlreadyExistsError extends DomainError {
  constructor() {
    super('EVENT_CODE_ALREADY_EXISTS', 'An event with this code already exists.', 409);
  }
}

export class InvalidTicketCountError extends DomainError {
  constructor() {
    super('INVALID_TICKET_COUNT', 'Tickets must be a whole number of at least 1.', 400);
  }
}

export class InsufficientSeatsError extends DomainError {
  constructor() {
    super('INSUFFICIENT_SEATS', 'There are not enough seats available.', 409);
  }
}

export class EventAlreadyStartedError extends DomainError {
  constructor() {
    super('EVENT_ALREADY_STARTED', 'This event has already started.', 409);
  }
}

export class BookingAlreadyCancelledError extends DomainError {
  constructor() {
    super('BOOKING_ALREADY_CANCELLED', 'This booking has already been cancelled.', 409);
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'You are not allowed to perform this action.') {
    super('FORBIDDEN', message, 403);
  }
}

export class NotFoundError extends DomainError {
  constructor(resource = 'Resource') {
    super('NOT_FOUND', `${resource} was not found.`, 404);
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'Authentication is required.') {
    super('UNAUTHORIZED', message, 401);
  }
}

export class EmailAlreadyExistsError extends DomainError {
  constructor() {
    super('EMAIL_ALREADY_EXISTS', 'An account with this email already exists.', 409);
  }
}

export class InvalidSeatCountError extends DomainError {
  constructor() {
    super('INVALID_SEAT_COUNT', 'Seats must be a whole number of at least 1.', 400);
  }
}

export class EventHasBookingsError extends DomainError {
  constructor() {
    super('EVENT_HAS_BOOKINGS', 'Cannot delete an event that has existing bookings.', 409);
  }
}
