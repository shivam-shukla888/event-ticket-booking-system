import { EventItem } from '../api/client';
import { Button } from './Button';

export function EventCard({
  event,
  onBook,
}: {
  event: EventItem;
  onBook: (event: EventItem) => void;
}) {
  const started = new Date(event.startsAt) <= new Date();
  const soldOut = event.seatsAvailable === 0;
  const disabled = started || soldOut;

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-sm">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-brand">
            {event.category}
          </span>
          <span className="text-xs text-muted">{event.code}</span>
        </div>
        <h3 className="text-lg font-bold text-ink">{event.name}</h3>
        <p className="mt-1 text-sm text-muted">{event.venue}</p>
        <p className="mt-4 text-sm text-muted">{new Date(event.startsAt).toLocaleString()}</p>
      </div>
      <div className="mt-6 flex items-end justify-between gap-3">
        <div>
          <p className="text-xl font-bold">₹{event.ticketPrice.toFixed(2)}</p>
          <p className="text-xs text-muted">{event.seatsAvailable} seats left</p>
        </div>
        <Button disabled={disabled} onClick={() => onBook(event)}>
          {started ? 'Started' : soldOut ? 'Sold out' : 'Book tickets'}
        </Button>
      </div>
    </article>
  );
}
