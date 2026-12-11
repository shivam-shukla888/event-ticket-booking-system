import { Clock } from '../domain/clock';
import { EventCodeAlreadyExistsError, NotFoundError } from '../domain/errors';
import { EventInput, EventRepository, EventSearchFilters } from '../repositories/contracts';

export class EventService {
  constructor(
    private readonly events: EventRepository,
    private readonly clock: Clock,
  ) {}

  /**
   * Creates a new event after verifying that its event code is not already in use.
   */
  async create(input: EventInput) {
    if (await this.events.findByCode(input.code)) {
      throw new EventCodeAlreadyExistsError();
    }
    return this.events.create(input);
  }

  /**
   * Updates an existing event while ensuring any updated event code does not collide with another event.
   */
  async update(id: string, input: Partial<EventInput>) {
    if (!(await this.events.findById(id))) {
      throw new NotFoundError('Event');
    }

    if (input.code && (await this.events.findByCode(input.code, id))) {
      throw new EventCodeAlreadyExistsError();
    }

    return this.events.update(id, input);
  }

  /**
   * Deletes an existing event by identifier.
   */
  async delete(id: string) {
    if (!(await this.events.findById(id))) {
      throw new NotFoundError('Event');
    }
    return this.events.delete(id);
  }

  /**
   * Lists upcoming events whose start timestamp is strictly after the injected clock's current time.
   */
  async listUpcoming() {
    return this.events.listUpcoming(this.clock.now());
  }

  /**
   * Searches upcoming events matching the supplied filter criteria.
   */
  async search(filters: EventSearchFilters) {
    return this.events.search(filters, this.clock.now());
  }
}
